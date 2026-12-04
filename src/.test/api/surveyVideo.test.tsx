import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SurveyView from "@/pages/SurveyView";
jest.mock("@/lib/browserAnalytics", () => ({ appendBrowserSession: jest.fn() }));
import type { Survey, SurveyQuestion } from "@/api/surveys";
import { introLink, parseYouTubeVideoId, videoQuestion } from "@/lib/surveyVideo";

jest.mock("@/api/endpoints", () => ({ BASE_ENDPOINT: "/api" }));
jest.mock("@/api/auth", () => ({ createStudyHandoff: jest.fn() }));
jest.mock("@/lib/supabaseClient.ts", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: "test-token" } } }) } },
}));

const videoId = "M7lc1UVf-VE";
const user = { id: "participant", first_name: "Test", pid: "Test PID" };
const question: SurveyQuestion = { id: "purpose", type: "text", prompt: "What brings you here?", required: true };
const makeSurvey = (id: string, title: string, questions: SurveyQuestion[]): Survey => ({
  id, title, questions, description: null, is_active: true, created_at: "",
});
const preSurvey = makeSurvey("pre", "Pre-survey", [introLink("video"), question]);
const introSurvey = { ...makeSurvey("video", "Study introduction", [videoQuestion(videoId)]), description: "Watch the study walkthrough." };
const json = (body: unknown, ok = true) => ({ ok, json: async () => body });
const fetchSurvey = jest.fn();
const destroyPlayer = jest.fn();
const seekTo = jest.fn();
const playVideo = jest.fn();
type Events = {
  onReady(): void;
  onStateChange(event: { data: number; target: { getVideoUrl(): string } }): void;
};
let events: Events;

function renderParticipant(preview = false) {
  const url = preview ? "/survey?surveyId=pre&preview=1" : "/survey?surveyId=pre&userId=participant";
  return render(<MemoryRouter initialEntries={[url]}><SurveyView /></MemoryRouter>);
}

async function showPlayer() {
  await screen.findByTitle("Study video");
  act(() => events.onReady());
}

function playbackState(data: number, id = videoId) {
  act(() => events.onStateChange({ data, target: { getVideoUrl: () => `https://www.youtube.com/watch?v=${id}` } }));
}

beforeEach(() => {
  Object.assign(window, {
    YT: {
      PlayerState: { ENDED: 0 },
      Player: jest.fn((_iframe: HTMLIFrameElement, config: { events: Events }) => {
        events = config.events;
        return { destroy: destroyPlayer, seekTo, playVideo };
      }),
    },
    fetch: fetchSurvey,
  });
  fetchSurvey.mockReset();
  destroyPlayer.mockClear();
  seekTo.mockClear();
  playVideo.mockClear();
  fetchSurvey.mockImplementation(async (path) => {
    if (path === "/api/survey/pre/participant?userId=participant") return json({ survey: preSurvey, user });
    if (path === "/api/survey/video/participant?userId=participant") return json({ survey: introSurvey, user });
    throw new Error(`Unexpected request: ${path}`);
  });
});

it("allows rewatching after completion and advances only after Next page saves", async () => {
  let confirmSave!: (response: unknown) => void;
  fetchSurvey
    .mockResolvedValueOnce(json({ survey: preSurvey, user }))
    .mockResolvedValueOnce(json({ survey: introSurvey, user }))
    .mockImplementationOnce(() => new Promise((resolve) => { confirmSave = resolve; }));
  renderParticipant();
  await showPlayer();
  expect(screen.getByTitle("Study video")).toHaveAttribute("src", expect.stringContaining(`/embed/${videoId}?`));
  expect(screen.getByRole("heading", { name: "Study introduction" })).toBeInTheDocument();
  expect(screen.getByText(introSurvey.description)).toBeInTheDocument();
  const next = screen.getByRole("button", { name: "Next page" });
  expect(next).toBeDisabled();
  expect(screen.queryByText(question.prompt)).not.toBeInTheDocument();
  playbackState(2);
  playbackState(0, "bHQqvYy5KYo");
  expect(fetchSurvey).toHaveBeenCalledTimes(2);
  expect(next).toBeDisabled();

  playbackState(0);
  expect(next).toBeEnabled();
  expect(fetchSurvey).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(question.prompt)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Rewatch video" }));
  expect(seekTo).toHaveBeenCalledWith(0, true);
  expect(playVideo).toHaveBeenCalledTimes(1);
  playbackState(0);
  expect(fetchSurvey).toHaveBeenCalledTimes(2);
  fireEvent.click(next);
  await screen.findByText("Saving playback completion…");
  expect(screen.queryByText(question.prompt)).not.toBeInTheDocument();
  await waitFor(() => expect(fetchSurvey).toHaveBeenCalledTimes(3));
  const [path, request] = fetchSurvey.mock.calls[2];
  expect(path).toBe("/api/survey/video/responses?userId=participant");
  expect(request.headers.get("Authorization")).toBe("Bearer test-token");
  expect(JSON.parse(request.body)).toEqual({
    answers: [{ questionId: videoQuestion(videoId).id, value: `Playback completed (YouTube: ${videoId})` }],
  });
  await act(async () => confirmSave(json({ success: true })));
  expect(await screen.findByText(question.prompt)).toBeInTheDocument();
  expect(screen.queryByText("Intro video page")).not.toBeInTheDocument();
  expect(destroyPlayer).toHaveBeenCalledTimes(1);
});

it("keeps the pre-survey closed on a failed save and retries without replaying", async () => {
  fetchSurvey
    .mockResolvedValueOnce(json({ survey: preSurvey, user }))
    .mockResolvedValueOnce(json({ survey: introSurvey, user }))
    .mockResolvedValueOnce(json({ error: "Could not save" }, false))
    .mockResolvedValueOnce(json({ survey: introSurvey, user, alreadySubmitted: false }))
    .mockResolvedValueOnce(json({ success: true }));
  renderParticipant();
  await showPlayer();
  playbackState(0);
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("You do not need to replay");
  expect(screen.queryByText(question.prompt)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry saving" }));
  expect(await screen.findByText(question.prompt)).toBeInTheDocument();
});

it("resumes at the pre-survey for a participant with a saved playback completion", async () => {
  fetchSurvey
    .mockResolvedValueOnce(json({ survey: preSurvey, user }))
    .mockResolvedValueOnce(json({ survey: introSurvey, user, alreadySubmitted: true }));
  renderParticipant();
  expect(await screen.findByText(question.prompt)).toBeInTheDocument();
  expect(screen.queryByTitle("Study video")).not.toBeInTheDocument();
  expect(fetchSurvey).toHaveBeenCalledTimes(2);
});

it("opens an ordinary survey directly and submits its answers to the original survey", async () => {
  fetchSurvey
    .mockResolvedValueOnce(json({ survey: { ...preSurvey, questions: [question] }, user }))
    .mockResolvedValueOnce(json({ success: true }));
  renderParticipant();
  fireEvent.change(await screen.findByPlaceholderText("Your answer"), { target: { value: "To participate" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit Survey" }));
  expect(await screen.findByText("Survey Submitted")).toBeInTheDocument();
  expect(fetchSurvey.mock.calls[1][0]).toBe("/api/survey/pre/responses?userId=participant");
});

it("lets admins preview the transition without submitting a response", async () => {
  fetchSurvey
    .mockResolvedValueOnce(json({ survey: preSurvey }))
    .mockResolvedValueOnce(json({ survey: introSurvey }));
  renderParticipant(true);
  await showPlayer();
  playbackState(0);
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(await screen.findByText(question.prompt)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Submit Survey" })).toBeDisabled();
  expect(fetchSurvey.mock.calls.map(([path]) => path)).toEqual(["/api/admin/surveys/pre", "/api/admin/surveys/video"]);
});

it("accepts video links and rejects lookalike hosts, playlists, and embed markup", () => {
  expect(parseYouTubeVideoId(`https://youtu.be/${videoId}?t=30`)).toBe(videoId);
  expect(parseYouTubeVideoId(`https://www.youtube-nocookie.com/embed/${videoId}`)).toBe(videoId);
  expect(parseYouTubeVideoId(`https://www.youtube.com.example/watch?v=${videoId}`)).toBeUndefined();
  expect(parseYouTubeVideoId(`https://www.youtube.com/playlist?list=${videoId}`)).toBeUndefined();
  expect(parseYouTubeVideoId(`<iframe src="https://www.youtube.com/embed/${videoId}"></iframe>`)).toBeUndefined();
});
