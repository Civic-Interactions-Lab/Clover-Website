import { useState, useEffect } from "react";
import { appendBrowserSession } from "@/lib/browserAnalytics";
import { Link, useSearchParams } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import SurveyPreview, {
  Participant,
  Survey,
} from "./dashboard/ui/components/SurveyPreview";
import { supabase } from "@/lib/supabaseClient.ts";
import { AlertTriangle, CheckCircle } from "lucide-react";
import { createStudyHandoff } from "@/api/auth";
import { Button } from "@/components/ui/button";
import { getAdminSurvey, getParticipantSurvey, submitParticipantSurvey } from "@/api/surveys";
import { getVideoQuestion, INTRO_LINK_ID, parseYouTubeVideoId } from "@/lib/surveyVideo";
import VideoSurveyPage from "./VideoSurveyPage";

function SurveyFlow({ surveyId, userId, studySlug, preview }: {
  surveyId: string | null;
  userId: string | null;
  studySlug: string | null;
  preview: boolean;
}) {
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [user, setUser] = useState<Participant | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [isPostSurvey, setIsPostSurvey] = useState(false);
  const [videoPage, setVideoPage] = useState<Survey | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [continueError, setContinueError] = useState("");
  const showDebrief = isPostSurvey && !preview;
  const canContinueToStudy = studySlug && !isPostSurvey && !preview;

  useEffect(() => {
    if (!surveyId || (!userId && !preview)) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const load = (id: string): Promise<{
      survey?: Survey; user?: Participant; alreadySubmitted?: boolean; isPostSurvey?: boolean; error?: string;
    }> => preview
      ? getAdminSurvey(id)
      : getParticipantSurvey(id, userId!);

    void (async () => {
      try {
        const result = await load(surveyId);
        if (result.error || !result.survey) throw new Error(result.error || "Could not load the survey.");
        if (cancelled) return;
        const submitted = result.alreadySubmitted === true;
        const questions = result.survey.questions ?? [];
        const intro = questions.find((question) => question.id === INTRO_LINK_ID);
        let video: Survey | null = null;

        if (!submitted && (result.survey.is_active || preview)) {
          if (getVideoQuestion(questions)) {
            video = result.survey;
          } else if (intro) {
            const introId = intro.options?.[0];
            if (!introId || introId === surveyId) throw new Error("The intro video page is not configured correctly.");
            const introResult = await load(introId);
            if (introResult.error || !introResult.survey || (!introResult.survey.is_active && !preview)
              || !getVideoQuestion(introResult.survey.questions)) {
              throw new Error("The intro video page is unavailable. Please contact the study organizer.");
            }
            if (!introResult.alreadySubmitted) {
              video = introResult.survey;
            }
          }
        }

        if (!cancelled) {
          setSurvey(result.survey);
          setUser(result.user ?? null);
          setAlreadySubmitted(submitted);
          setIsPostSurvey(result.isPostSurvey === true);
          setVideoPage(video);
        }
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Could not load the survey.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [surveyId, userId, preview]);

  const handleSuccess = () => {
    setShowSuccess(true);
    if (canContinueToStudy) void continueToStudy();
  };

  const continueToStudy = async () => {
    if (!studySlug) return;
    setContinuing(true);
    setContinueError("");
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !data.session?.access_token) {
        throw new Error("Sign in again to continue to the study workspace.");
      }
      const handoff = await createStudyHandoff(studySlug, data.session.access_token);
      if (handoff.error) throw new Error(handoff.error);
      if (handoff.surveyId) {
        throw new Error("The pre-survey response is not recorded yet. Submit it again to continue.");
      }
      if (!handoff.handoffCode || !handoff.continueUrl) {
        throw new Error("The study handoff response was incomplete.");
      }
      const form = document.createElement("form");
      form.method = "POST";
      form.action = handoff.continueUrl;
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = "handoffCode";
      input.value = handoff.handoffCode;
      form.append(input);
      appendBrowserSession(form, data.session.user.id);
      document.body.append(form);
      form.submit();
    } catch (error) {
      setContinueError(error instanceof Error ? error.message : "Could not start the workspace.");
      setContinuing(false);
    }
  };

  const submitSurvey = async (answers: Record<string, string>) => {
    const { error } = await submitParticipantSurvey(surveyId!,
      Object.entries(answers).map(([questionId, value]) => ({ questionId, value })), userId!);
    if (error) throw new Error(error);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 animate-spin mx-auto mb-4 border-2 border-blue-500 border-t-transparent rounded-full" />
          <p>Loading survey...</p>
        </div>
      </div>
    );
  }

  if (!surveyId || (!userId && !preview)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="max-w-md">
          <CardContent className="text-center py-8">
            <AlertTriangle className="w-12 h-12 text-destructive mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Invalid Survey Link</h2>
            <p className="text-muted-foreground">
              This survey link is missing required parameters. Please check your
              URL.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!survey || (!user && !preview)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="max-w-md">
          <CardContent className="text-center py-8">
            <AlertTriangle className="w-12 h-12 text-destructive mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Survey Not Found</h2>
            <p className="text-muted-foreground">
              {loadError || "The survey or user data could not be loaded. Please check your access permissions."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!survey.is_active && !preview && !(showDebrief && alreadySubmitted)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="max-w-md">
          <CardContent className="text-center py-8">
            <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Survey Unavailable</h2>
            <p className="text-muted-foreground">
              This survey is not currently open for responses.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (showSuccess || alreadySubmitted) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="max-w-2xl pt-2 gap-3">
          <CardContent className="text-center py-8 m-8">
            <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">
              {preview ? "Preview Complete" : alreadySubmitted && !showSuccess
                ? "Already Submitted"
                : "Survey Submitted"}
            </h2>
            <p className="text-muted-foreground">
              {preview ? "No response was saved." : alreadySubmitted && !showSuccess
                ? "You have already submitted a response for this survey."
                : "Thank you for completing the survey. Your response has been recorded."}
            </p>
            {showDebrief && (
              <section className="mt-6 space-y-3 border-t pt-6 text-left" aria-labelledby="study-debrief">
                <h3 id="study-debrief" className="text-lg font-semibold">Study Debrief</h3>
                <p className="text-muted-foreground">
                  During the programming activity, CLOVER deliberately included some incorrect or
                  misleading code suggestions. We call these suggestions “Attention Checks.”
                  They help us understand how participants check and respond to AI-generated code.
                </p>
                <p className="text-muted-foreground">
                  In your dashboard’s Event Timeline, you can review the suggestions you were shown.
                  Attention Checks are marked “Yes” in the “Attention Check” column.
                </p>
                <Button asChild>
                  <Link to={`/dashboard/participant?${new URLSearchParams({ surveyId: surveyId! })}`}>Open Dashboard</Link>
                </Button>
              </section>
            )}
            {canContinueToStudy && (
              <div className="mt-6 space-y-3">
                {continueError && <p role="alert" className="text-destructive">{continueError}</p>}
                <Button onClick={() => void continueToStudy()} disabled={continuing}>
                  {continuing ? "Starting workspace..." : "Continue to workspace"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (videoPage) {
    const question = getVideoQuestion(videoPage.questions)!;
    const videoId = parseYouTubeVideoId(question.options?.[0] ?? "");
    return (
      <div className="min-h-screen max-w-4xl mx-auto px-4 py-8 sm:p-12">
        {videoId ? (
          <VideoSurveyPage
            videoId={videoId}
            title={videoPage.title}
            description={videoPage.description}
            onComplete={async () => {
              if (!preview) {
                const result = await submitParticipantSurvey(videoPage.id, [{
                  questionId: question.id,
                  value: `Playback completed (YouTube: ${videoId})`,
                }], userId!);
                if (!result.success) {
                  // The server may have saved the response before the connection was lost.
                  const status = await getParticipantSurvey(videoPage.id, userId!);
                  if (!status.alreadySubmitted) throw new Error(result.error || "Could not save playback completion.");
                }
              }
              setVideoPage(null);
              if (videoPage.id === survey.id) handleSuccess();
            }}
          />
        ) : (
          <p role="alert">The video is not configured correctly. Please contact the study organizer.</p>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen max-w-6xl mx-auto p-16">
      <SurveyPreview
        survey={survey}
        user={user ?? undefined}
        userId={preview ? undefined : userId!}
        onSuccess={handleSuccess}
        onSubmit={submitSurvey}
      />
    </div>
  );
}

function SurveyView() {
  const [params] = useSearchParams();
  return (
    <SurveyFlow
      key={params.toString()}
      surveyId={params.get("surveyId")}
      userId={params.get("userId")}
      studySlug={params.get("studySlug")}
      preview={params.get("preview") === "1"}
    />
  );
}

export default SurveyView;
