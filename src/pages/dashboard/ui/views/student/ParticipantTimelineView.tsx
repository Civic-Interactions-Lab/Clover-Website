import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getParticipantTimeline, type ParticipantTimelineEvent } from "@/api/logs";
import Loading from "@/components/Loading";
import TypingLogs from "@/components/TypingLogs";
import { useUser } from "@/context/UserContext";
import SuggestionTable from "@/pages/dashboard/ui/components/SuggestionTable";
import UserDataViewer from "@/pages/dashboard/ui/components/UserDataViewer";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

function Timeline({ surveyId }: { surveyId: string | null }) {
  const { userData } = useUser();
  const [events, setEvents] = useState<ParticipantTimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const openedBy = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    async function loadTimeline() {
      const timeline: ParticipantTimelineEvent[] = [];
      try {
        // Load all authorized event pages so timeline jumps span the activity.
        while (!cancelled) {
          const result = await getParticipantTimeline(surveyId, timeline.length);
          if (cancelled) return;
          if (result.error) throw new Error(result.error);
          const page = result.events ?? [];
          timeline.push(...page);
          if (!result.hasMore || page.length === 0) break;
        }
        if (!cancelled) setEvents(timeline);
      } catch (error) {
        if (!cancelled) setError(error instanceof Error ? error.message : "Could not load your timeline.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadTimeline();
    return () => { cancelled = true; };
  }, [surveyId, reload]);

  if (loading) return <Loading text="Loading your timeline…" />;
  if (error) return <p role="alert" className="text-muted-foreground">{error}</p>;

  const selectedEventIndex = events.findIndex((entry) => entry.id === selectedEventId);
  return (
    <>
      <section aria-labelledby="about-attention-checks" className="space-y-3 rounded-lg border p-4 text-sm text-muted-foreground">
        <h2 id="about-attention-checks" className="text-base font-semibold text-foreground">Attention Checks</h2>
        <p>
          During the programming activity, CLOVER deliberately included some incorrect or
          misleading code suggestions. We call these suggestions “Attention Checks.”
          They help us understand how participants check and respond to AI-generated code.
        </p>
        <p>Attention Checks are marked “Yes” in the “Attention Check” column.</p>
        <p>Select any suggestion to open <strong>Suggestion Details</strong> and review it in context.</p>
      </section>
      {userData && <UserDataViewer mode="participant" user={userData} />}
      <SuggestionTable
        exposures={events}
        onExposureClick={(id, trigger) => {
          openedBy.current = trigger;
          setSelectedEventId(id);
        }}
      />
      <Dialog open={selectedEventIndex >= 0} onOpenChange={(open) => {
        if (!open) setSelectedEventId(null);
      }}>
        <DialogContent
          className="max-h-[90dvh] w-[92vw] max-w-5xl overflow-y-auto pt-10"
          onCloseAutoFocus={(event) => {
            if (openedBy.current?.isConnected) {
              event.preventDefault();
              openedBy.current.focus();
            }
          }}
        >
          <DialogTitle className="sr-only">Event Timeline</DialogTitle>
          <DialogDescription className="sr-only">Review the selected suggestion and nearby editor events.</DialogDescription>
          {selectedEventId !== null && selectedEventIndex >= 0 && (
            <TypingLogs
              key={selectedEventId}
              participantEvents={events}
              participantPid={userData?.pid}
              initialEventIndex={selectedEventIndex}
              onReload={() => setReload((value) => value + 1)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function ParticipantTimelineView() {
  const [params] = useSearchParams();
  const surveyId = params.get("surveyId");

  return (
    <div className="space-y-4">
      <Timeline key={surveyId ?? ""} surveyId={surveyId} />
    </div>
  );
}
