import posthog from "posthog-js/dist/module.no-external";
import "posthog-js/dist/posthog-recorder";

const token = import.meta.env.VITE_POSTHOG_KEY?.trim();
const host = import.meta.env.VITE_POSTHOG_HOST?.trim();
let initialized = false;
let page = "/website";
let lastView = "";
let replayAccount: string | undefined;

// rrweb stores inlined stylesheets in _cssText. The timeline and workbench also
// use ID, state, and SVG selectors to draw dialogs, panels, and navigation icons.
const replayLayoutAttributes = new Set([
  "_csstext", "class", "id", "style", "width", "height", "type", "value", "placeholder", "title", "role", "aria-label",
  "rel", "media", "dir", "hidden", "open", "disabled", "checked", "aria-expanded", "aria-hidden", "aria-selected",
  "data-state", "data-side", "data-orientation", "data-align", "data-disabled", "data-highlighted", "data-sidebar", "data-collapsible",
  "viewbox", "d", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "transform", "points", "x", "y", "cx", "cy", "r", "x1", "x2", "y1", "y2",
]);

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
      disable_session_recording: true, disable_surveys: true, advanced_disable_feature_flags: true,
      enable_recording_console_log: false,
      session_recording: {
        inlineStylesheet: true,
        maskAllInputs: false, maskInputOptions: { password: true }, recordHeaders: false, recordBody: false,
        // The recorder also calls this for its document URL (a name-only entry).
        maskCapturedNetworkRequestFn: (entry) => Object.keys(entry).length === 1 && entry.name === location.href.split("#")[0]
          ? { ...entry, name: location.origin + page } : null,
        // Exclude non-visual bootstrap data. Block password elements as well as masking their values.
        blockSelector: "script, meta, input[type=hidden], input[type=password], [autocomplete~=current-password], [autocomplete~=new-password]",
        maskAttributeFn: (name, value, element) => {
          if (replayLayoutAttributes.has(name.toLowerCase())) return value;
          if (name === "href" && element instanceof HTMLLinkElement && element.relList.contains("stylesheet")) {
            try {
              const url = new URL(value, location.href);
              if (url.origin === location.origin) return url.origin + url.pathname;
            } catch { /* omit malformed stylesheet URLs */ }
          }
          return "";
        },
      },
      disable_external_dependency_loading: true, capture_performance: false,
      save_referrer: false, save_campaign_params: false,
      before_send: (payload) => {
        if (payload?.event === "$snapshot") return replayAccount && payload.properties.distinct_id === replayAccount ? payload : null;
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
    if (sdk.get_property("$user_id")) { stopReplay(); leavePage(); sdk.reset(true); }
    sdk.identify(accountId);
  }
  return sdk;
}

export function resetBrowserAnalytics() {
  stopReplay();
  const sdk = client();
  if (sdk?.get_property("$user_id")) { leavePage(); sdk.reset(true); }
}

function stopReplay() {
  if (!replayAccount) return;
  posthog.stopSessionRecording();
  replayAccount = undefined;
}

export function startParticipantReplay(accountId: string) {
  const sdk = participantClient(accountId);
  if (!sdk) return;
  replayAccount = accountId;
  sdk.startSessionRecording();
  // A workbench tab can outlive a sign-out or account switch in the website tab.
  const identityChanged = (event: StorageEvent) => {
    if (event.key === null || event.key === `ph_${token}_posthog`) {
      try { if (JSON.parse(event.newValue ?? "null")?.distinct_id === accountId) return; } catch { /* cleared */ }
      stopReplay();
    }
  };
  window.addEventListener("storage", identityChanged);
  return () => { window.removeEventListener("storage", identityChanged); stopReplay(); };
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
