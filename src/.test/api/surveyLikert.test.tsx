import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SurveyPreview, {
  type Survey,
  type SurveyQuestion,
} from "@/pages/dashboard/ui/components/SurveyPreview";

jest.mock("@/api/surveys", () => ({ submitParticipantSurvey: jest.fn() }));

const survey: Omit<Survey, "questions"> = {
  id: "survey",
  title: "Attitudes toward AI",
  description: null,
  is_active: true,
  created_at: "",
};

function renderLikert(question: SurveyQuestion, onSubmit = jest.fn()) {
  render(
    <SurveyPreview
      survey={{ ...survey, questions: [question] }}
      userId="participant"
      onSubmit={onSubmit}
    />,
  );
  return onSubmit;
}

it("submits -1 separately from a Likert scale numbered 0 through 4", async () => {
  const onSubmit = renderLikert({
    id: "attitude",
    type: "likert",
    prompt: "How do you feel about AI?",
    required: true,
    points: 5,
    min: 0,
    includeNoAnswer: true,
  });

  for (let value = 0; value <= 4; value++) {
    expect(screen.getByRole("button", { name: String(value) })).toBeInTheDocument();
  }
  const noAnswer = screen.getByRole("button", {
    name: "-1: Cannot do or do not want to answer",
  });
  expect(noAnswer).toBeInTheDocument();

  fireEvent.click(noAnswer);
  fireEvent.click(screen.getByRole("button", { name: "Submit Survey" }));

  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ attitude: "-1" }));
});

it("keeps existing Likert questions on their 1-based scale", () => {
  renderLikert({
    id: "legacy",
    type: "likert",
    prompt: "Legacy scale",
    required: false,
    points: 5,
  });

  for (let value = 1; value <= 5; value++) {
    expect(screen.getByRole("button", { name: String(value) })).toBeInTheDocument();
  }
  expect(
    screen.queryByRole("button", {
      name: "-1: Cannot do or do not want to answer",
    }),
  ).not.toBeInTheDocument();
});
