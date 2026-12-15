import type {
  CalendarRead,
  SlotAvailabilityRead,
  AdminCalendarQuery,
  AdminCalendarRetake,
  AdminDashboard,
  AdminDisciplineCard,
  AdminDisciplineDetail,
  AdminRetakeCreate,
  AdminRetakeResult,
  AppliedRecommendations,
  ApplyRecommendations,
  NotificationRead,
  RecommendationQuery,
  RecommendationRead,
  SchedulePeriodRead,
  SchedulePeriodUpdate,
  TeacherRecommendationQuery,
  TeacherRecommendationRead,
  ApiErrorDetail,
  CurrentUserRead,
  DebtorRead,
  DebtRead,
  DisciplineRead,
  DisciplineStatistics,
  LoginRequest,
  ParticipantRead,
  RegistrationCreate,
  RegistrationRead,
  RegistrationUpdate,
  ReplacementTeacher,
  RetakeCreate,
  RetakeRead,
  RetakeUpdate,
  StudentProfile,
  StudentStatistics,
  TeacherProfile,
  TeacherRetakeRead,
  TimeSlotRead,
  TokenRead,
} from "./types";

export const sessionEvents = new EventTarget();
const TOKEN_STORAGE_KEY = "retakes_access_token";

export const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api/v1";

function formatErrorMessage(status: number, detail: ApiErrorDetail | null | undefined): string {
  if (typeof detail === "string" && detail.length > 0) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((item) => item.msg).join("; ");
  }
  return `HTTP ${status}`;
}

export class ApiError extends Error {
  status: number;
  detail: ApiErrorDetail | null;

  constructor(status: number, detail: ApiErrorDetail | null = null) {
    super(formatErrorMessage(status, detail));
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

export function getAccessToken(): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(TOKEN_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

export function setAccessToken(token: string): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

export function clearAccessToken(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

export interface RequestOptions extends RequestInit {
  token?: string | null;
}

async function fetchResponse(path: string, options: RequestOptions = {}): Promise<Response> {
  const { token, headers: rawHeaders, ...init } = options;
  const headers = new Headers(rawHeaders);

  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const authToken = token !== undefined ? token : getAccessToken();
  if (authToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });

  if (
    response.status === 401 &&
    authToken &&
    headers.get("Authorization") === "Bearer " + authToken &&
    getAccessToken() === authToken
  ) {
    clearAccessToken();
    sessionEvents.dispatchEvent(new Event("expired"));
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { detail?: ApiErrorDetail } | null;
    throw new ApiError(response.status, payload?.detail ?? null);
  }

  return response;
}

export async function request<T>(path: string, options?: RequestOptions): Promise<T> {
  const response = await fetchResponse(path, options);
  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

function jsonRequest<T>(
  path: string,
  method: "POST" | "PATCH" | "PUT",
  body: unknown,
  options?: RequestOptions,
): Promise<T> {
  return request<T>(path, {
    ...options,
    method,
    body: JSON.stringify(body),
  });
}

function queryString(params: object) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      query.append(key, String(item));
    }
  }
  return query.size ? "?" + query.toString() : "";
}

function notifications(role: "student" | "teacher") {
  const path = `/${role}/notifications`;
  return {
    list: (params: { unread_only?: boolean } = {}, options?: RequestOptions) =>
      request<NotificationRead[]>(path + queryString(params), options),
    markRead: (id: number, options?: RequestOptions) =>
      request<NotificationRead>(`${path}/${id}/read`, {
        ...options,
        method: "PATCH",
      }),
    markAllRead: (options?: RequestOptions) =>
      request<{ updated_count: number }>(path + "/read-all", {
        ...options,
        method: "POST",
      }),
  };
}

function availability(role: "teacher" | "admin") {
  return (discipline_id: number, date: string, options?: RequestOptions) =>
    request<SlotAvailabilityRead[]>(
      `/${role}/availability` + queryString({ discipline_id, date }),
      options,
    );
}

export const api = {
  timeSlots: {
    list: (options?: RequestOptions) => request<TimeSlotRead[]>("/time-slots", options),
  },

  auth: {
    login: async (data: LoginRequest, options?: RequestOptions): Promise<TokenRead> => {
      const token = await jsonRequest<TokenRead>("/auth/login", "POST", data, {
        ...options,
        token: null,
      });
      setAccessToken(token.access_token);
      return token;
    },
    me: (options?: RequestOptions) => request<CurrentUserRead>("/auth/me", options),
    logout: () => clearAccessToken(),
  },

  calendar: (
    owner: "student" | "teacher" | number,
    date_from: string,
    date_to: string,
    options?: RequestOptions,
  ) => {
    const path = typeof owner === "number" ? "/admin/teachers/" + owner : "/" + owner;
    return request<CalendarRead>(path + "/calendar" + queryString({ date_from, date_to }), options);
  },
  student: {
    recommendations: (params: RecommendationQuery, options?: RequestOptions) =>
      request<RecommendationRead>("/student/recommendations" + queryString(params), options),
    applyRecommendations: (data: ApplyRecommendations, options?: RequestOptions) =>
      jsonRequest<AppliedRecommendations>("/student/recommendations/apply", "POST", data, options),
    notifications: notifications("student"),
    profile: (options?: RequestOptions) => request<StudentProfile>("/student/profile", options),
    debts: (options?: RequestOptions) => request<DebtRead[]>("/student/debts", options),
    debt: (debtId: number, options?: RequestOptions) =>
      request<DebtRead>(`/student/debts/${debtId}`, options),
    statistics: (options?: RequestOptions) =>
      request<StudentStatistics>("/student/statistics", options),
    availableRetakes: (debtId: number, options?: RequestOptions) =>
      request<RetakeRead[]>(`/student/debts/${debtId}/retakes`, options),
    retake: (retakeId: number, options?: RequestOptions) =>
      request<RetakeRead>(`/student/retakes/${retakeId}`, options),
    registrations: {
      list: (options?: RequestOptions) =>
        request<RegistrationRead[]>("/student/registrations", options),
      create: (data: RegistrationCreate, options?: RequestOptions) =>
        jsonRequest<RegistrationRead>("/student/registrations", "POST", data, options),
      transfer: (registrationId: number, data: RegistrationUpdate, options?: RequestOptions) =>
        jsonRequest<RegistrationRead>(
          `/student/registrations/${registrationId}`,
          "PATCH",
          data,
          options,
        ),
      cancel: (registrationId: number, options?: RequestOptions) =>
        request<void>(`/student/registrations/${registrationId}`, { ...options, method: "DELETE" }),
    },
  },

  admin: {
    availability: availability("admin"),
    participants: (id: number, options?: RequestOptions) =>
      request<ParticipantRead[]>(`/admin/retakes/${id}/participants`, options),
    disciplines: (
      params: { status?: AdminDisciplineCard["status"] } = {},
      options?: RequestOptions,
    ) => request<AdminDashboard>("/admin/disciplines" + queryString(params), options),
    discipline: (id: number, options?: RequestOptions) =>
      request<AdminDisciplineDetail>(`/admin/disciplines/${id}`, options),
    disciplineTeachers: (id: number, options?: RequestOptions) =>
      request<ReplacementTeacher[]>(`/admin/disciplines/${id}/teachers`, options),
    retakes: (params: AdminCalendarQuery = {}, options?: RequestOptions) =>
      request<AdminCalendarRetake[]>("/admin/retakes" + queryString(params), options),
    retake: (id: number, options?: RequestOptions) =>
      request<AdminCalendarRetake>(`/admin/retakes/${id}`, options),
    createRetake: (data: AdminRetakeCreate, options?: RequestOptions) =>
      jsonRequest<AdminRetakeResult>("/admin/retakes", "POST", data, options),
    updateRetake: (id: number, data: RetakeUpdate, options?: RequestOptions) =>
      jsonRequest<AdminRetakeResult>(`/admin/retakes/${id}`, "PATCH", data, options),
    cancelRetake: (id: number, options?: RequestOptions) =>
      request<void>(`/admin/retakes/${id}`, { ...options, method: "DELETE" }),
    exportRetakes: async (options?: RequestOptions) =>
      (await fetchResponse("/admin/retakes/export.xlsx", options)).blob(),
    schedulePeriod: (options?: RequestOptions) =>
      request<SchedulePeriodRead>("/admin/schedule-period", options),
    updateSchedulePeriod: (data: SchedulePeriodUpdate, options?: RequestOptions) =>
      jsonRequest<SchedulePeriodRead>("/admin/schedule-period", "PUT", data, options),
  },

  teacher: {
    notifications: notifications("teacher"),
    availability: availability("teacher"),
    schedulePeriod: (options?: RequestOptions) =>
      request<SchedulePeriodRead>("/teacher/schedule-period", options),
    recommendations: (params: TeacherRecommendationQuery, options?: RequestOptions) =>
      request<TeacherRecommendationRead>("/teacher/recommendations" + queryString(params), options),
    profile: (options?: RequestOptions) => request<TeacherProfile>("/teacher/profile", options),
    disciplines: (options?: RequestOptions) =>
      request<DisciplineRead[]>("/teacher/disciplines", options),
    debtors: (disciplineId: number, options?: RequestOptions) =>
      request<DebtorRead[]>(`/teacher/disciplines/${disciplineId}/debtors`, options),
    statistics: (disciplineId: number, options?: RequestOptions) =>
      request<DisciplineStatistics>(`/teacher/disciplines/${disciplineId}/statistics`, options),
    replacementTeachers: (disciplineId: number, options?: RequestOptions) =>
      request<ReplacementTeacher[]>(`/teacher/disciplines/${disciplineId}/teachers`, options),
    retakes: (options?: RequestOptions) =>
      request<TeacherRetakeRead[]>("/teacher/retakes", options),
    retake: (retakeId: number, options?: RequestOptions) =>
      request<TeacherRetakeRead>(`/teacher/retakes/${retakeId}`, options),
    createRetake: (data: RetakeCreate, options?: RequestOptions) =>
      jsonRequest<TeacherRetakeRead>("/teacher/retakes", "POST", data, options),
    updateRetake: (retakeId: number, data: RetakeUpdate, options?: RequestOptions) =>
      jsonRequest<TeacherRetakeRead>(`/teacher/retakes/${retakeId}`, "PATCH", data, options),
    cancelRetake: (retakeId: number, options?: RequestOptions) =>
      request<void>(`/teacher/retakes/${retakeId}`, { ...options, method: "DELETE" }),
    participants: (retakeId: number, options?: RequestOptions) =>
      request<ParticipantRead[]>(`/teacher/retakes/${retakeId}/participants`, options),
  },
};
