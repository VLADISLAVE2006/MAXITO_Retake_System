import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ApiError, api, clearAccessToken, getAccessToken } from "./index";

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
      message: "Debt already has an active registration",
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
      expect((error as ApiError).message).toBe("Input should be greater than 0");
    }
  });
});
