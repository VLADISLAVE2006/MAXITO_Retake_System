import { colors } from "./assets/theme";

export const retakeStatuses = {
  closed: { label: "Архив", badge: "Архив", color: colors.accent },
  blocked: {
    label: "Не набран порог",
    badge: "Не набран порог",
    color: colors.blocked,
  },
  unbooked: {
    label: "Нет записи",
    badge: "Нет записи",
    color: colors.unbooked,
  },
  booked: { label: "Есть запись", badge: "Запись", color: colors.booked },
};

export type RetakeStatus = keyof typeof retakeStatuses;

export type RetakeCounts = Record<Exclude<RetakeStatus, "closed">, number>;

export interface Retake {
  id: number;
  courseId: number;
  expired?: boolean;
  details?: {
    semester?: number;
    semesters?: number;
    score: number;
    maxScore: number;
    minScore: number;
    courseUrl?: string;
  };
  subject: string;
  type: "—" | "ЭКЗ" | "ЗАЧ" | "КУР";
  status: RetakeStatus;
  teacher: string;
  slot?: { date: string; label: string; room: string };
}
