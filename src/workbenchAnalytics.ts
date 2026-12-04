import { recordPage, startParticipantReplay } from "./lib/browserAnalytics";

// Loaded only by the top-level workbench, never the extension host or webviews.
if (window.top === window && import.meta.env.VITE_POSTHOG_KEY && import.meta.env.VITE_POSTHOG_HOST) {
  void fetch("/__clover/analytics/account", { cache: "no-store", credentials: "same-origin" })
    .then(async (response) => {
      if (!response.ok) return;
      const { accountId } = await response.json();
      if (typeof accountId === "string" && accountId) {
        recordPage(accountId, "/code-server");
        startParticipantReplay(accountId);
      }
    }).catch(() => {});
}
