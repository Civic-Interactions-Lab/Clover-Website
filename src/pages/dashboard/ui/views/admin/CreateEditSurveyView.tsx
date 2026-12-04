import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { getAdminSurvey, listAdminSurveys, updateAdminSurvey } from "@/api/surveys";
import type { Survey, SurveyQuestion } from "@/api/surveys";
import { getVideoQuestion, INTRO_LINK_ID, introLink, parseYouTubeVideoId, videoQuestion } from "@/lib/surveyVideo";
import { DEFAULT_LIKERT_NO_ANSWER_LABEL, LIKERT_NO_ANSWER_VALUE } from "@/lib/surveyLikert";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Edit, X, Save, Trash2, Eye, GripVertical, Plus } from "lucide-react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

// ── Types ─────────────────────────────────────────────────────────────────────

const QUESTION_TYPES = [
  "text",
  "long_text",
  "likert",
  "rating",
  "multiple_choice",
  "checkbox",
  "nasa_tlx",
] as const;

type QuestionType = SurveyQuestion["type"];

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  text: "Short answer",
  long_text: "Long answer",
  likert: "Likert scale",
  rating: "Rating (slider)",
  multiple_choice: "Multiple choice",
  checkbox: "Checkboxes",
  nasa_tlx: "NASA-TLX",
};

const TYPES_WITH_OPTIONS: QuestionType[] = ["multiple_choice", "checkbox"];

const NASA_TLX_DIMENSIONS = [
  "Mental Demand",
  "Physical Demand",
  "Temporal Demand",
  "Performance",
  "Effort",
  "Frustration",
] as const;

const QUESTION_DEFAULTS: Record<QuestionType, Partial<SurveyQuestion>> = {
  text: {},
  long_text: {},
  likert: {
    points: 5,
    min: 0,
    labels: ["Strongly Disagree", "", "", "", "Strongly Agree"],
  },
  rating: { min: 1, max: 10, step: 1 },
  multiple_choice: { options: [] },
  checkbox: { options: [] },
  nasa_tlx: { min: 0, max: 100, step: 5 },
};

function likertScaleConflictsWithNoAnswer(question: SurveyQuestion) {
  if (question.type !== "likert" || !question.includeNoAnswer) return false;
  const min = question.min ?? 1;
  const max = min + (question.points ?? 5) - 1;
  const noAnswerValue = Number(LIKERT_NO_ANSWER_VALUE);
  return min <= noAnswerValue && max >= noAnswerValue;
}

function generateId() {
  // getRandomValues is available on the local HTTP dashboard.
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// ── Question config ───────────────────────────────────────────────────────────

function QuestionConfig({
  question,
  onChange,
}: {
  question: SurveyQuestion;
  onChange: (q: SurveyQuestion) => void;
}) {
  const [newOption, setNewOption] = useState("");

  const addOption = () => {
    const t = newOption.trim();
    if (!t) return;
    onChange({ ...question, options: [...(question.options ?? []), t] });
    setNewOption("");
  };

  if (question.type === "likert") {
    const pts = question.points ?? 5;
    const min = question.min ?? 1;
    const max = min + pts - 1;
    const includeNoAnswer = question.includeNoAnswer ?? false;
    const labels = question.labels ?? [];
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <Label className="text-sm font-medium w-32">Scale Size</Label>
          <Select
            value={String(pts)}
            onValueChange={(v) => {
              const n = Number(v);
              const defaultLabels = QUESTION_DEFAULTS.likert.labels ?? [];
              onChange({
                ...question,
                points: n,
                labels: Array.from(
                  { length: n },
                  (_, i) => labels[i] ?? defaultLabels[i] ?? `${i + 1}`,
                ),
              });
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[3, 5, 7, 9].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n}-point scale
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor={`likert-min-${question.id}`} className="block text-sm font-medium mb-2">
              First value
            </Label>
            <Input
              id={`likert-min-${question.id}`}
              type="number"
              step={1}
              value={min}
              onChange={(e) =>
                onChange({ ...question, min: Math.trunc(Number(e.target.value)) })
              }
            />
            <p className="text-xs text-muted-foreground mt-1">
              {pts}-point scale: {min}–{max}
            </p>
          </div>
          <div className="flex items-center gap-2 pt-6">
            <Switch
              id={`likert-no-answer-${question.id}`}
              checked={includeNoAnswer}
              onCheckedChange={(checked) =>
                onChange({ ...question, includeNoAnswer: checked })
              }
            />
            <Label
              htmlFor={`likert-no-answer-${question.id}`}
              className="text-sm cursor-pointer"
            >
              Include {LIKERT_NO_ANSWER_VALUE} option
            </Label>
          </div>
          {includeNoAnswer && (
            <div className="col-span-2">
              <Label htmlFor={`likert-no-answer-label-${question.id}`} className="block text-sm font-medium mb-2">
                {LIKERT_NO_ANSWER_VALUE} option label
              </Label>
              <Input
                id={`likert-no-answer-label-${question.id}`}
                value={question.noAnswerLabel ?? DEFAULT_LIKERT_NO_ANSWER_LABEL}
                onChange={(e) =>
                  onChange({ ...question, noAnswerLabel: e.target.value })
                }
              />
            </div>
          )}
          {likertScaleConflictsWithNoAnswer(question) && (
            <p role="alert" className="col-span-2 text-sm text-destructive">
              The separate {LIKERT_NO_ANSWER_VALUE} option cannot also be part of the scale.
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4">
          {[
            { label: "Left end", index: 0 },
            { label: "Right end", index: pts - 1 },
          ].map(({ label, index }) => (
            <div key={index}>
              <Label className="block text-sm font-medium mb-2">{label}</Label>
              <Input
                value={labels[index] ?? ""}
                onChange={(e) => {
                  const next = [...labels];
                  next[index] = e.target.value;
                  onChange({ ...question, labels: next });
                }}
                placeholder={label}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (question.type === "rating") {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-4">
          {(["min", "max", "step"] as const).map((field) => (
            <div key={field}>
              <Label className="block text-sm font-medium mb-2 capitalize">
                {field}
              </Label>
              <Input
                type="number"
                value={
                  question[field] ??
                  (field === "min" ? 1 : field === "max" ? 10 : 1)
                }
                onChange={(e) =>
                  onChange({ ...question, [field]: Number(e.target.value) })
                }
              />
            </div>
          ))}
        </div>
        <div>
          <Label className="block text-sm font-medium mb-2">Preview</Label>
          <Slider
            min={question.min ?? 1}
            max={question.max ?? 10}
            step={question.step ?? 1}
            defaultValue={[question.min ?? 1]}
            className="w-full"
          />
          <div className="flex justify-between text-xs text-muted-foreground mt-1">
            <span>{question.min ?? 1}</span>
            <span>{question.max ?? 10}</span>
          </div>
        </div>
      </div>
    );
  }

  if (TYPES_WITH_OPTIONS.includes(question.type)) {
    return (
      <div>
        <Label className="block text-sm font-medium mb-2">Options</Label>
        <div className="space-y-2">
          {question.options?.map((opt, i) => (
            <div key={i} className="flex gap-2 items-center">
              <Input
                value={opt}
                onChange={(e) => {
                  const newOptions = [...(question.options ?? [])];
                  newOptions[i] = e.target.value;
                  onChange({ ...question, options: newOptions });
                }}
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  onChange({
                    ...question,
                    options: question.options?.filter((_, idx) => idx !== i),
                  })
                }
                className="text-red-600 hover:text-red-700"
              >
                <Trash2 size={16} />
              </Button>
            </div>
          ))}
          <div className="flex gap-2">
            <Input
              value={newOption}
              onChange={(e) => setNewOption(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addOption();
                }
              }}
              placeholder="Add option..."
            />
            <Button variant="outline" size="sm" onClick={addOption}>
              Add
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (question.type === "nasa_tlx") {
    const selected = question.options ?? [];
    const toggle = (dim: string) => {
      const next = selected.includes(dim)
        ? selected.filter((d) => d !== dim)
        : [...selected, dim];
      onChange({ ...question, options: next });
    };
    return (
      <div>
        <Label className="block text-sm font-medium mb-2">Dimensions</Label>
        <div className="flex flex-wrap gap-2">
          {NASA_TLX_DIMENSIONS.map((d) => {
            const active = selected.includes(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() => toggle(d)}
                className={`text-xs px-3 py-1.5 rounded border transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted text-muted-foreground border-transparent hover:border-border"
                }`}
              >
                {d}
              </button>
            );
          })}
        </div>
        {selected.length === 0 && (
          <p className="text-xs text-amber-600 mt-2">
            Select at least one dimension.
          </p>
        )}
        <p className="text-xs text-muted-foreground mt-2">
          {selected.length} selected · 0–100 slider · step 5
        </p>
      </div>
    );
  }

  return null;
}

// ── Sortable question card ────────────────────────────────────────────────────

function SortableQuestionCard({
  question,
  index,
  isEditing,
  onToggleEdit,
  onChange,
  onDelete,
}: {
  question: SurveyQuestion;
  index: number;
  isEditing: boolean;
  onToggleEdit: () => void;
  onChange: (q: SurveyQuestion) => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: question.id });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        zIndex: isDragging ? 10 : undefined,
      }}
      className="border p-4 rounded-lg"
    >
      {/* Header row */}
      <div className="flex justify-between items-center mb-3">
        <div className="flex items-center gap-2">
          <button
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground transition-colors"
          >
            <GripVertical size={16} />
          </button>
          <span className="text-xs px-2 py-1 rounded bg-muted">
            {QUESTION_TYPE_LABELS[question.type]}
          </span>
          {question.required && (
            <span className="text-xs bg-red-100 text-red-800 px-2 py-1 rounded">
              Required
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={isEditing ? "outline" : "default"}
            onClick={onToggleEdit}
          >
            {isEditing ? (
              <span className="flex items-center gap-1.5">
                <X size={16} /> Close
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Edit size={16} /> Edit
              </span>
            )}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onDelete}
            className="bg-red-50 hover:bg-red-100 text-red-700 hover:text-red-700/70 border-red-200 hover:border-red-300"
          >
            <Trash2 size={16} />
          </Button>
        </div>
      </div>

      {/* Collapsed preview */}
      {!isEditing && (
        <p className="text-sm text-gray-600 dark:text-gray-400 ml-6">
          {question.prompt || (
            <span className="italic text-muted-foreground">No prompt set</span>
          )}
        </p>
      )}

      {/* Expanded edit form */}
      {isEditing && (
        <div className="space-y-4 border-t pt-4">
          <div>
            <Label className="block text-sm font-medium mb-2">
              Question Text
            </Label>
            <Textarea
              value={question.prompt}
              onChange={(e) =>
                onChange({ ...question, prompt: e.target.value })
              }
              placeholder="Enter your question..."
              rows={2}
            />
          </div>

          <div className="flex items-center gap-4">
            <div className="flex-1">
              <Label className="block text-sm font-medium mb-2">Type</Label>
              <Select
                value={question.type}
                onValueChange={(v) => {
                  const type = v as QuestionType;
                  onChange({
                    id: question.id,
                    type,
                    prompt: question.prompt,
                    required: question.required,
                    ...QUESTION_DEFAULTS[type],
                  });
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {QUESTION_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {QUESTION_TYPE_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch
                id={`req-${question.id}`}
                checked={question.required}
                onCheckedChange={(v) => onChange({ ...question, required: v })}
              />
              <Label
                htmlFor={`req-${question.id}`}
                className="text-sm cursor-pointer"
              >
                Required
              </Label>
            </div>
          </div>

          <QuestionConfig question={question} onChange={onChange} />
        </div>
      )}
    </div>
  );
}

// ── Main view ─────────────────────────────────────────────────────────────────

const CreateEditSurveyView = () => {
  const { surveyId } = useParams<{ surveyId: string }>();
  const navigate = useNavigate();

  const [questions, setQuestions] = useState<SurveyQuestion[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null);
  const [videoPage, setVideoPage] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [introId, setIntroId] = useState("");
  const [videoSurveys, setVideoSurveys] = useState<Survey[]>([]);
  const [catalogError, setCatalogError] = useState("");
  const [saveError, setSaveError] = useState("");

  const initialized = useRef(false);

  useEffect(() => {
    if (!surveyId || initialized.current) return;
    initialized.current = true;

    const load = async () => {
      try {
        const { survey, error } = await getAdminSurvey(surveyId);
        if (error) throw new Error(error);
        if (!survey) throw new Error("Survey not found.");

        setTitle(survey.title);
        setDescription(survey.description ?? "");
        setIsActive(survey.is_active);
        const questions = survey.questions ?? [];
        const video = getVideoQuestion(questions);
        setVideoPage(!!video);
        setVideoUrl(video?.options?.[0] ?? "");
        setIntroId(questions.find((q) => q.id === INTRO_LINK_ID)?.options?.[0] ?? "");
        setQuestions(questions.filter((q) => q.id !== INTRO_LINK_ID));

        if (!video) {
          const { surveys, error } = await listAdminSurveys();
          setVideoSurveys((surveys ?? []).filter((entry) =>
            entry.id !== surveyId && entry.is_active && getVideoQuestion(entry.questions),
          ));
          if (error) setCatalogError("Could not load available video pages.");
        }
      } catch (err) {
        console.error("Error loading survey:", err);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [surveyId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setQuestions((prev) => {
      const oldIndex = prev.findIndex((q) => q.id === active.id);
      const newIndex = prev.findIndex((q) => q.id === over.id);
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  const handleSave = useCallback(async () => {
    if (!surveyId) return;
    setSaveError("");
    if (!videoPage && questions.some(likertScaleConflictsWithNoAnswer)) {
      setSaveError(
        `The separate ${LIKERT_NO_ANSWER_VALUE} option cannot also be part of a Likert scale.`,
      );
      return;
    }
    const videoId = videoPage ? parseYouTubeVideoId(videoUrl) : undefined;
    if (videoPage && !videoId) {
      setSaveError("Enter a valid YouTube video link.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await updateAdminSurvey(surveyId, {
        title: title.trim(),
        description: description.trim() || null,
        is_active: isActive,
        questions: videoId ? [videoQuestion(videoId)] : introId ? [introLink(introId), ...questions] : questions,
      });

      if (error) setSaveError(error);
    } catch (err) {
      console.error("Error saving survey:", err);
      setSaveError("Could not save the survey.");
    } finally {
      setSaving(false);
    }
  }, [surveyId, title, description, isActive, questions, videoPage, videoUrl, introId]);

  const addQuestion = () => {
    const newQ: SurveyQuestion = {
      id: generateId(),
      type: "text",
      prompt: "",
      required: false,
    };
    setQuestions((prev) => [...prev, newQ]);
    setEditingId(newQ.id);
  };

  const updateQuestion = (i: number, q: SurveyQuestion) =>
    setQuestions((prev) => prev.map((x, idx) => (idx === i ? q : x)));

  const deleteQuestion = (i: number) => {
    setQuestions((prev) => prev.filter((_, idx) => idx !== i));
    setDeleteIndex(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="w-8 h-8 animate-spin mx-auto mb-4 border-2 border-primary border-t-transparent rounded-full" />
          <p>Loading survey editor...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-16">
      <div className="container mx-auto px-4 py-8 max-w-3xl">
        {/* Header bar */}
        <div className="flex justify-between items-center rounded-t-lg bg-gray-300 dark:bg-gray-800 border border-b-0 p-6">
          <div>
            <h2 className="text-xl font-semibold">Edit Survey</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              {videoPage ? "YouTube video page" : `${questions.length} question${questions.length !== 1 ? "s" : ""}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                navigate(
                  `/survey?surveyId=${encodeURIComponent(surveyId ?? "")}&preview=1`,
                )
              }
              className="flex items-center gap-2"
            >
              <Eye size={16} />
              Preview
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              size="sm"
              className="flex items-center gap-2"
            >
              <Save size={16} />
              {saving ? "Saving..." : "Save Survey"}
            </Button>
          </div>
        </div>

        <div className="border border-t-0 rounded-b-lg space-y-6 p-6">
          {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
          {/* Overview */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Overview</h3>
            <div className="border p-6 rounded-lg space-y-4">
              <div>
                <Label className="block text-sm font-medium mb-2">Title</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter survey title"
                />
              </div>
              <div>
                <Label className="block text-sm font-medium mb-2">
                  Description
                </Label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Enter survey description"
                  rows={3}
                />
              </div>
              {videoPage ? (
                <div className="space-y-2">
                  <Label htmlFor="survey-video-url">YouTube video link</Label>
                  <Input id="survey-video-url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} />
                  <p className="text-sm text-muted-foreground">
                    Use a video that allows embedding. This page records a response when playback ends.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="survey-intro-page">Intro video page (optional)</Label>
                  <Select value={introId || "none"} onValueChange={(value) => setIntroId(value === "none" ? "" : value)}>
                    <SelectTrigger id="survey-intro-page" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No intro video</SelectItem>
                      {introId && !videoSurveys.some((entry) => entry.id === introId) && (
                        <SelectItem value={introId}>Current video page (unavailable)</SelectItem>
                      )}
                      {videoSurveys.map((entry) => (
                        <SelectItem key={entry.id} value={entry.id}>{entry.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-sm text-muted-foreground">
                    Create and open a YouTube video page first, then select it here. Participants see it before the survey questions.
                  </p>
                  {catalogError && <p role="alert" className="text-sm text-destructive">{catalogError}</p>}
                </div>
              )}
              <div className="flex items-center gap-3">
                <Switch
                  id="survey-active"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                />
                <Label
                  htmlFor="survey-active"
                  className="text-sm cursor-pointer"
                >
                  Open for responses
                </Label>
              </div>
            </div>
          </div>

          {/* Questions */}
          {!videoPage && <div className="space-y-4">
            <h3 className="text-lg font-semibold">Questions</h3>

            {questions.length === 0 && (
              <div className="text-center text-gray-500 py-8 border-2 border-dashed border-gray-300 rounded-lg">
                No questions yet. Add some questions to get started.
              </div>
            )}

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={questions.map((q) => q.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-4">
                  {questions.map((q, i) => (
                    <SortableQuestionCard
                      key={q.id}
                      question={q}
                      index={i}
                      isEditing={editingId === q.id}
                      onToggleEdit={() =>
                        setEditingId(editingId === q.id ? null : q.id)
                      }
                      onChange={(updated) => updateQuestion(i, updated)}
                      onDelete={() => setDeleteIndex(i)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>

            <Button
              variant="outline"
              className="w-full flex items-center gap-2 mt-2"
              onClick={addQuestion}
            >
              <Plus size={16} />
              Add question
            </Button>
          </div>}
        </div>
      </div>

      {/* Delete confirmation */}
      <AlertDialog
        open={deleteIndex !== null}
        onOpenChange={(o) => !o && setDeleteIndex(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove question?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove Q{(deleteIndex ?? 0) + 1}. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                deleteIndex !== null && deleteQuestion(deleteIndex)
              }
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default CreateEditSurveyView;
