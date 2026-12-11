import { colors } from "./assets/theme";

export const retakeStatuses = {
  closed: { label: "Закрыто долгов", badge: "Закрыто", color: colors.accent },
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

export interface Retake {
  id: number;
  courseId: number;
  details?: {
    semester?: number;
    semesters?: number;
    score: number;
    maxScore: number;
    minScore: number;
    courseUrl?: string;
  };
  subject: string;
  type: "ЭКЗ" | "ЗАЧ" | "КУР";
  status: RetakeStatus;
  teacher: string;
  slot?: { date: string; label: string; room: string };
}

const databaseExam = {
  courseId: 1,
  details: {
    semester: 1,
    semesters: 2,
    score: 42,
    maxScore: 100,
    minScore: 10,
    courseUrl: "https://online-edu.mirea.ru/course/view.php?id=18555",
  },
  subject: "Базы данных",
  type: "ЭКЗ",
  status: "booked",
  teacher: "Волкова Е. А.",
  slot: {
    date: "2026-12-17T14:20",
    label: "17.12.26  14:20–15:50",
    room: "А-219",
  },
} satisfies Omit<Retake, "id">;

// Демонстрационные данные повторяют карточки и сводку макета.
export const retakes: Retake[] = [
  { id: 1, ...databaseExam },
  { id: 2, ...databaseExam },
  {
    id: 3,
    courseId: 3,
    subject: "История России",
    type: "ЗАЧ",
    status: "unbooked",
    teacher: "Петрова Н. А.",
  },
  {
    id: 4,
    courseId: 4,
    details: { score: 8, maxScore: 100, minScore: 10 },
    subject: "Базы данных",
    type: "КУР",
    status: "blocked",
    teacher: "Волкова Е. А.",
  },
];

export const summary: Record<RetakeStatus, number> = {
  closed: 3,
  blocked: 2,
  unbooked: 4,
  booked: 1,
};
