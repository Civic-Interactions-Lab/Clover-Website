import type { SurveyQuestion } from "@/pages/dashboard/ui/components/SurveyPreview";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
export const VIDEO_QUESTION_ID = "clover-video-playback";
export const INTRO_LINK_ID = "clover-intro-survey";

export function parseYouTubeVideoId(input: string): string | undefined {
  const value = input.trim();
  if (VIDEO_ID.test(value)) return value;

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return;

    let id: string | null | undefined;
    if (url.hostname === "youtu.be") {
      id = /^\/([^/]+)\/?$/.exec(url.pathname)?.[1];
    } else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
      id = url.pathname === "/watch"
        ? url.searchParams.get("v")
        : /^\/(?:embed|shorts)\/([^/]+)\/?$/.exec(url.pathname)?.[1];
    } else if (url.hostname === "www.youtube-nocookie.com") {
      id = /^\/embed\/([^/]+)\/?$/.exec(url.pathname)?.[1];
    }
    return id && VIDEO_ID.test(id) ? id : undefined;
  } catch {
    return undefined;
  }
}

// Both entries use the existing question JSON shape so they survive study
// survey copies and the playback answer uses the normal response endpoint.
export function videoQuestion(videoId: string): SurveyQuestion {
  return {
    id: VIDEO_QUESTION_ID,
    type: "text",
    prompt: "YouTube playback",
    required: true,
    options: [videoId],
  };
}

export function introLink(surveyId: string): SurveyQuestion {
  return {
    id: INTRO_LINK_ID,
    type: "text",
    prompt: "Intro video page",
    required: false,
    options: [surveyId],
  };
}

export function getVideoQuestion(questions: SurveyQuestion[] = []) {
  return questions.find((question) => question.id === VIDEO_QUESTION_ID);
}
