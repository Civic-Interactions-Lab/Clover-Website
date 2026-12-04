import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createStudyHandoff } from "@/api/auth";
import { getAdminSurvey, getParticipantSurvey, submitParticipantSurvey } from "@/api/surveys";
import SurveyView from "@/pages/SurveyView";
jest.mock("@/lib/browserAnalytics", () => ({ appendBrowserSession: jest.fn() }));

jest.mock("@/api/auth", () => ({ createStudyHandoff: jest.fn() }));
jest.mock("@/api/surveys", () => ({
  getAdminSurvey: jest.fn(),
  getParticipantSurvey: jest.fn(),
  submitParticipantSurvey: jest.fn(),
}));
jest.mock("@/lib/supabaseClient.ts", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: "test-token" } } }) } },
}));

const survey = {
  id: "survey",
  title: "Study Survey",
  description: null,
  is_active: true,
  created_at: "",
  questions: [{ id: "experience", type: "text" as const, prompt: "How was the activity?", required: true }],
};
const user = { id: "participant", first_name: "Test", pid: "Test PID" };
const loadSurvey = jest.mocked(getParticipantSurvey);
const submitSurvey = jest.mocked(submitParticipantSurvey);
const handoff = jest.mocked(createStudyHandoff);

function openSurvey(query: string) {
  render(
    <MemoryRouter initialEntries={[`/survey?surveyId=survey&userId=participant${query}`]}>
      <Routes>
        <Route path="/survey" element={<SurveyView />} />
        <Route path="/dashboard/participant" element={<h1>Event Timeline</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function fillAndSubmitSurvey() {
  fireEvent.change(await screen.findByPlaceholderText("Your answer"), { target: { value: "It went well." } });
  fireEvent.click(screen.getByRole("button", { name: "Submit Survey" }));
}

beforeEach(() => {
  jest.resetAllMocks();
  loadSurvey.mockResolvedValue({ survey, user, alreadySubmitted: false, isPostSurvey: true });
});

it("shows the disclosure and dashboard link only after the post-survey save succeeds", async () => {
  let finishSave!: (result: Awaited<ReturnType<typeof submitParticipantSurvey>>) => void;
  submitSurvey.mockImplementation(() => new Promise((resolve) => { finishSave = resolve; }));
  openSurvey("");

  await fillAndSubmitSurvey();
  expect(screen.queryByRole("heading", { name: "Study Debrief" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Open Dashboard" })).not.toBeInTheDocument();

  await act(async () => finishSave({ success: true }));
  const debrief = await screen.findByRole("region", { name: "Study Debrief" });
  expect(debrief).toHaveTextContent("deliberately included some incorrect or misleading code suggestions");
  expect(debrief).toHaveTextContent("Attention Checks are marked “Yes”");
  expect(handoff).not.toHaveBeenCalled();
  expect(screen.queryByRole("heading", { name: "Event Timeline" })).not.toBeInTheDocument();

  const dashboard = screen.getByRole("link", { name: "Open Dashboard" });
  expect(dashboard).toHaveAttribute("href", "/dashboard/participant?surveyId=survey");
  fireEvent.click(dashboard);
  expect(await screen.findByRole("heading", { name: "Event Timeline" })).toBeInTheDocument();
});

it("keeps the debrief available when a participant reopens a submitted post-survey", async () => {
  loadSurvey.mockResolvedValue({ survey: { ...survey, is_active: false }, user, alreadySubmitted: true, isPostSurvey: true });
  openSurvey("");

  expect(await screen.findByRole("heading", { name: "Already Submitted" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Open Dashboard" })).toBeInTheDocument();
  expect(submitSurvey).not.toHaveBeenCalled();
});

it("continues to the workspace after a pre-survey without revealing the debrief", async () => {
  loadSurvey.mockResolvedValue({ survey, user, alreadySubmitted: false, isPostSurvey: false });
  submitSurvey.mockResolvedValue({ success: true });
  handoff.mockResolvedValue({ error: "Workspace unavailable" });
  openSurvey("&studySlug=study&surveyType=post");

  await fillAndSubmitSurvey();
  expect(await screen.findByRole("alert")).toHaveTextContent("Workspace unavailable");
  expect(handoff).toHaveBeenCalledWith("study", "test-token");
  expect(screen.queryByRole("heading", { name: "Study Debrief" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Open Dashboard" })).not.toBeInTheDocument();
});
