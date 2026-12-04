export type ReviewAction =
  | { event: "participant_suggestion_list_viewed" }
  | { event: "participant_suggestion_filter_changed"; filter: "all" | "attention_check" | "not_attention_check" }
  | { event: "participant_suggestion_opened"; exposure_id: string; attention_check: boolean | null }
  | { event: "participant_suggestion_timeline_navigated"; exposure_id: string; direction: "forward" | "backward" }
  | { event: "participant_suggestion_closed"; exposure_id: string };

// Dashboard verifies the profile against the signed-in account before mounting the view.
// Pass that ID per event: there is no persisted analytics identity to reset or alias.
export function captureReview(accountId: string | undefined, { event, ...properties }: ReviewAction) {
  const key = import.meta.env.VITE_POSTHOG_KEY?.trim();
  const host = import.meta.env.VITE_POSTHOG_HOST?.trim();
  if (!accountId || !key || !host) return;
  void fetch(`${host.replace(/\/$/, "")}/i/v0/e/`, {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: key, distinct_id: accountId, event, properties }),
  }).catch(() => {});
}
