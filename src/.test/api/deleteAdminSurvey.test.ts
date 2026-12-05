jest.mock("@/api/endpoints", () => ({ BASE_ENDPOINT: "/api/v2" }));
jest.mock("@/lib/supabaseClient", () => ({
  supabase: { auth: { getSession: jest.fn().mockResolvedValue({ data: { session: null } }) } },
}));

import { deleteAdminSurvey } from "@/api/surveys";

describe("deleteAdminSurvey", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  it("accepts the API's empty 204 response", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204 } as Response);

    await expect(deleteAdminSurvey("survey id/1")).resolves.toEqual({});
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v2/admin/surveys/survey%20id%2F1",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("returns the API's conflict message when a survey is still in use", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 409,
      json: jest.fn().mockResolvedValue({ error: "Remove the survey from its study first." }),
    } as unknown as Response);

    await expect(deleteAdminSurvey("survey-1")).resolves.toEqual({
      error: "Remove the survey from its study first.",
    });
  });
});
