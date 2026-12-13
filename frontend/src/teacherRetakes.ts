import { useOutletContext } from "react-router";
const database = { subject: "Базы данных", type: "ЗАЧ", groups: "АААА-01-24 и ещё 2 группы" };
export const disciplines = [
  {
    subject: "Математический анализ",
    type: "ЭКЗ",
    groups: "АААА-01-24 и ещё 10 групп",
    students: 0,
    scheduled: 0,
  },
  { ...database, students: 10, scheduled: 2 },
  { ...database, students: 10, scheduled: 2 },
  { ...database, students: 30, scheduled: 0 },
];
export type TeacherDate = {
  id: string;
  date: string;
  period: number;
  room: string;
  capacity: number;
  count: number;
};
export const label = (date: string) =>
  new Date(date).toLocaleDateString("ru", { day: "numeric", month: "long" });
export const past = {
  id: "2026-10-12",
  date: "2026-10-12",
  period: 4,
  room: "А-219",
  capacity: 30,
  count: 20,
};

export function useTeacherRetakes() {
  return useOutletContext<{
    dates: TeacherDate[][];
    save: (index: number, slot: TeacherDate) => void;
    index: number;
  }>();
}
