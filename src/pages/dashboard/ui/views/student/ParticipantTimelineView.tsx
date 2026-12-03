import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getParticipantTimeline, type ParticipantTimelineEvent } from "@/api/logs";
import Loading from "@/components/Loading";
import TypingLogs from "@/components/TypingLogs";
import { useUser } from "@/context/UserContext";
import SuggestionTable from "@/pages/dashboard/ui/components/SuggestionTable";

function Timeline({ surveyId }: { surveyId: string | null }) {
  const { userData } = useUser();
  const [events, setEvents] = useState<ParticipantTimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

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

  return (
    <>
      <TypingLogs
        participantEvents={events}
        participantPid={userData?.pid}
        onReload={() => setReload((value) => value + 1)}
      />
      <SuggestionTable exposures={events} />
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
