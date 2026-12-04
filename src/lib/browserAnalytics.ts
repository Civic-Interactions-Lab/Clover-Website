import posthog from "posthog-js/dist/module.no-external";

const token = import.meta.env.VITE_POSTHOG_KEY?.trim();
const host = import.meta.env.VITE_POSTHOG_HOST?.trim();
let initialized = false;
let page = "/website";
let lastView = "";

// Only send fields used for sessions, account linkage, and explicit review actions.
// SDK defaults can otherwise include survey URLs, referrers and editor file names.
const permitted = new Set(["token", "distinct_id", "$session_id", "$window_id", "$device_id", "$anon_distinct_id", "$user_id", "$lib", "$lib_version", "$insert_id", "$time", "$is_identified", "$process_person_profile", "exposure_id", "attention_check", "direction", "filter"]);

function client() {
  if (!token || !host) return;
  if (!initialized) {
    // Send before the SDK drains its queue during unload.
    window.addEventListener("pagehide", leavePage);
    posthog.init(token, {
      api_host: host, defaults: "2026-08-30", persistence: "localStorage",
      capture_pageview: false, capture_pageleave: false, autocapture: false,
      disable_session_recording: true, disable_surveys: true, advanced_disable_flags: true,
      disable_external_dependency_loading: true, capture_performance: false,
      save_referrer: false, save_campaign_params: false,
      before_send: (payload) => {
        if (!payload || !["$identify", "$pageview", "$pageleave"].includes(payload.event) && !payload.event.startsWith("participant_suggestion_")) return null;
        const properties = Object.fromEntries(Object.entries(payload.properties).filter(([key]) => permitted.has(key)));
        return { uuid: payload.uuid, timestamp: payload.timestamp, event: payload.event, properties: {
          ...properties, $host: location.host, $pathname: page, $current_url: location.origin + page,
        } };
      },
    });
    initialized = true;
  }
  return posthog;
}

function leavePage() {
  if (lastView) posthog.capture("$pageleave", {}, { transport: "sendBeacon", send_instantly: true });
  lastView = "";
}

export function participantClient(accountId: string | undefined) {
  if (!accountId) return;
  const sdk = client();
  if (sdk && sdk.get_distinct_id() !== accountId) {
    if (sdk.get_property("$user_id")) { leavePage(); sdk.reset(true); }
    sdk.identify(accountId);
  }
  return sdk;
}

export function resetBrowserAnalytics() {
  const sdk = client();
  if (sdk?.get_property("$user_id")) { leavePage(); sdk.reset(true); }
}

export function recordPage(accountId: string, pathname: string) {
  const sdk = participantClient(accountId);
  if (!sdk) return;
  // Never send a dynamic path segment, search string, or hash.
  const next = ["/dashboard/participant", "/survey", "/anonymous", "/code-server"].includes(pathname) ? pathname : "/website";
  const key = `${accountId}:${pathname}`;
  if (lastView === key) return;
  leavePage();
  page = next;
  lastView = key;
  sdk.capture("$pageview");
}

export function appendBrowserSession(form: HTMLFormElement, accountId: string) {
  const id = participantClient(accountId)?.get_session_id();
  if (!id) return;
  const field = document.createElement("input");
  field.type = "hidden";
  field.name = "posthogSessionId";
  field.value = id;
  form.append(field);
}
