import { participantClient } from "./browserAnalytics";

export type ReviewAction =
  | { event: "participant_suggestion_list_viewed" }
  | { event: "participant_suggestion_filter_changed"; filter: "all" | "attention_check" | "not_attention_check" }
  | { event: "participant_suggestion_opened"; exposure_id: string; attention_check: boolean | null }
  | { event: "participant_suggestion_timeline_navigated"; exposure_id: string; direction: "forward" | "backward" }
  | { event: "participant_suggestion_closed"; exposure_id: string };

// Dashboard verifies the profile against the signed-in account before mounting the view.
export function captureReview(accountId: string | undefined, { event, ...properties }: ReviewAction) {
  participantClient(accountId)?.capture(event, properties);
}
