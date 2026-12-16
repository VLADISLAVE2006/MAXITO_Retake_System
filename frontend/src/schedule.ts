import type { TimeSlotRead, LessonType } from "@/api";
export type SchedulePhase = "empty" | "select" | "draft" | "applied";
export interface Slot {
  id: string;
  debtId: number;
  date: string;
  timeLabel: string;
  period: number;
  subject: string;
  room: string;
  teacher: string;
  capacity: number;
  occupied: number;
  conflict: LessonType | null;
  hasGap?: boolean;
  conflictingDiscipline?: string | null;
}
export function moscowToday(now = new Date()) {
  return now.toLocaleDateString("sv-SE", { timeZone: "Europe/Moscow" });
}
export function addDaysIso(date: string, offset: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
export function weekDates(date: string) {
  const weekday = new Date(date + "T00:00:00Z").getUTCDay() || 7;
  return Array.from({ length: 7 }, (_, i) => addDaysIso(date, i + 1 - weekday));
}
export function formatIsoDateRu(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("ru", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

export function formatShortIsoDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}.${month}.${year.slice(2)}`;
}

export function hasElapsed(entry: { date: string; time_slot: { end_time: string } }, now: number) {
  return Date.parse(entry.date + "T" + entry.time_slot.end_time + "+03:00") <= now;
}
export function groupByDiscipline<T extends { discipline_id: number }>(rows: T[]) {
  const result = new Map<number, T[]>();
  for (const row of rows) {
    const group = result.get(row.discipline_id);
    if (group) group.push(row);
    else result.set(row.discipline_id, [row]);
  }
  return result;
}

export function formatTimeSlot(slot: TimeSlotRead): string {
  return `${slot.start_time.slice(0, 5)}–${slot.end_time.slice(0, 5)}`;
}

export function monday(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
}

export function hasDayNotice(date: string, startTime: string, now = Date.now()) {
  return Date.parse(date + "T" + startTime + "+03:00") - now >= 24 * 60 * 60 * 1000;
}

const dayPlural = new Intl.PluralRules("ru");

export function formatDayGap(days: number) {
  const form = dayPlural.select(days);
  return `${days} ${form === "one" ? "день" : form === "few" ? "дня" : "дней"}`;
}
