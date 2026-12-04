import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { captureReview } from "@/lib/suggestionAnalytics";
import { startParticipantReplay } from "@/lib/browserAnalytics";
import { getParticipantTimeline } from "@/api/logs";
import ParticipantTimelineView from "@/pages/dashboard/ui/views/student/ParticipantTimelineView";

jest.mock("@/api/logs", () => ({ getParticipantTimeline: jest.fn() }));
jest.mock("@/lib/suggestionAnalytics", () => ({ captureReview: jest.fn() }));
jest.mock("@/lib/browserAnalytics", () => ({ startParticipantReplay: jest.fn() }));
jest.mock("@/context/UserContext", () => ({ useUser: () => ({ userData: { id: "signed-in-account", role: "STUDENT" } }) }));
jest.mock("@/pages/dashboard/ui/components/UserDataViewer", () => () => null);
jest.mock("@/components/TypingLogs", () => () => null);

const open = () => render(<MemoryRouter initialEntries={["/dashboard/participant?userId=untrusted"]}><ParticipantTimelineView /></MemoryRouter>);

beforeEach(() => jest.clearAllMocks());

it("links review to the signed-in account and sends only the exposure ID and recorded label", async () => {
  jest.mocked(getParticipantTimeline).mockResolvedValue({ hasMore: false, events: [{
    id: "synthetic-exposure", timestamp: 0, suggestion: "example text", attentionCheck: null, snapshot: "example snapshot",
  }] });
  const stop = jest.fn();
  jest.mocked(startParticipantReplay).mockReturnValue(stop);
  const { unmount } = open();
  fireEvent.click(await screen.findByRole("button", { name: /suggestion details/i }));
  expect(jest.mocked(captureReview).mock.calls).toEqual([
    ["signed-in-account", { event: "participant_suggestion_list_viewed" }],
    ["signed-in-account", { event: "participant_suggestion_opened", exposure_id: "synthetic-exposure", attention_check: null }],
  ]);
  expect(startParticipantReplay).toHaveBeenCalledWith("signed-in-account");
  unmount();
  expect(stop).toHaveBeenCalledTimes(1);
});

it("does not report a view when the participant timeline API denies access", async () => {
  jest.mocked(getParticipantTimeline).mockResolvedValue({ events: [], hasMore: false, error: "Not eligible" });
  open();
  await screen.findByRole("alert");
  expect(captureReview).not.toHaveBeenCalled();
  expect(startParticipantReplay).not.toHaveBeenCalled();
});
