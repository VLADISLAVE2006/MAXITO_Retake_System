import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  setAccessToken,
  API_BASE_URL,
  ApiError,
  api,
  clearAccessToken,
  getAccessToken,
} from "./index";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => Array.from(store.keys())[index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe("api client", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createMemoryStorage());
  });

  afterEach(() => {
    clearAccessToken();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("localizes credentials, schedule conflicts and unexpected errors", () => {
    expect(new ApiError(401, "Invalid credentials").message).toBe("Неверная почта или пароль.");
    expect(new ApiError(409, "Teacher has a lecture in this slot").message).toContain("лекция");
    expect(new ApiError(503, "Service Unavailable").message).toContain("повторите");
    expect(new ApiError(409, "Конфликт").message).toBe("Конфликт");
  });

  it("expires only the session that sent the request", async () => {
    setAccessToken("first");
    let release!: (r: Response) => void;
    vi.stubGlobal(
      "fetch",
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    const stale = api.auth.me();
    setAccessToken("second");
    release(new Response(null, { status: 401 }));
    await expect(stale).rejects.toMatchObject({ status: 401 });
    expect(getAccessToken()).toBe("second");
    const current = api.auth.me();
    release(new Response(null, { status: 401 }));
    await expect(current).rejects.toMatchObject({ status: 401 });
    expect(getAccessToken()).toBeNull();
  });
  it("logs in, stores token, and sends Authorization header on subsequent requests", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "jwt-123", token_type: "bearer" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 1,
            full_name: "Демо Студент",
            email: "student@example.invalid",
            role: "student",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const token = await api.auth.login({
      email: "student@example.invalid",
      password: "DemoRetakes2026!",
    });

    expect(token.access_token).toBe("jwt-123");
    expect(getAccessToken()).toBe("jwt-123");

    const me = await api.auth.me();
    expect(me.role).toBe("student");

    const secondCallInit = fetchMock.mock.calls[1]?.[1];
    const headers = new Headers(secondCallInit?.headers);
    expect(headers.get("Authorization")).toBe("Bearer jwt-123");
  });

  it("handles 204 No Content without parsing JSON", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await api.student.registrations.cancel(42);
    expect(result).toBeUndefined();
  });

  it("throws ApiError with parsed string or validation array detail", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "Debt already has an active registration" }), {
          status: 409,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            detail: [
              {
                loc: ["body", "projected_count"],
                msg: "Input should be greater than 0",
                type: "greater_than",
              },
            ],
          }),
          { status: 422, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      api.student.registrations.create({ student_debt_id: 1, day_retake_id: 2 }),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 409,
      detail: "Debt already has an active registration",
      message: "По этой задолженности вы уже записаны на пересдачу.",
    });

    try {
      await api.teacher.createRetake({
        discipline_id: 1,
        date: "2026-12-19",
        time_slot_id: 1,
        aud_number: "А-101",
        projected_count: 0,
      });
      expect.unreachable("Expected ApiError");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(422);
      expect((error as ApiError).message).toBe("Укажите количество студентов больше нуля.");
    }
  });
  it("requests recommendations with repeated debt IDs and applies the selected items", async () => {
    const mock = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({}));
    vi.stubGlobal("fetch", mock);
    await api.student.recommendations({ debt_ids: [2, 7], allow_transfer: true });
    const data = {
      items: [{ student_debt_id: 2, day_retake_id: 4, expected_registration_id: null }],
    };
    await api.student.applyRecommendations(data);
    expect(mock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/student/recommendations?debt_ids=2&debt_ids=7&allow_transfer=true"),
      expect.anything(),
    );
    expect(mock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/student/recommendations/apply"),
      expect.objectContaining({ method: "POST", body: JSON.stringify(data) }),
    );
  });

  it("serializes teacher availability, notifications and admin filters", async () => {
    const mock = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({}));
    vi.stubGlobal("fetch", mock);
    await api.teacher.recommendations({ discipline_id: 1, date: "2026-12-17", time_slot_id: 4 });
    await api.student.notifications.list({ unread_only: false });
    await api.student.notifications.markRead(5);
    await api.admin.retakes({ group_id: 3, date_from: "2026-12-17", teacher_id: undefined });
    expect(
      mock.mock.calls.map(([url]) =>
        typeof url === "string" ? url.slice(API_BASE_URL.length) : url,
      ),
    ).toEqual([
      "/teacher/recommendations?discipline_id=1&date=2026-12-17&time_slot_id=4",
      "/student/notifications?unread_only=false",
      "/student/notifications/5/read",
      "/admin/retakes?group_id=3&date_from=2026-12-17",
    ]);
    expect(mock.mock.calls[2][1]?.method).toBe("PATCH");
  });

  it("updates the period and downloads authenticated XLSX without JSON parsing", async () => {
    const mock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(new Response(new Uint8Array([80, 75, 0, 255])))
      .mockResolvedValueOnce(Response.json({ detail: "Forbidden" }, { status: 403 }));
    vi.stubGlobal("fetch", mock);
    const period = { start_date: "2026-12-01", end_date: "2026-12-31" };
    await api.admin.updateSchedulePeriod(period);
    expect(mock.mock.calls[0][1]).toMatchObject({ method: "PUT", body: JSON.stringify(period) });
    const file = await api.admin.exportRetakes({ token: "test" });
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(new Uint8Array([80, 75, 0, 255]));
    expect(new Headers(mock.mock.calls[1][1]?.headers).get("Authorization")).toBe("Bearer test");
    await expect(api.admin.exportRetakes()).rejects.toMatchObject({
      status: 403,
      message: "Недостаточно прав для этого действия.",
    });
  });
});
