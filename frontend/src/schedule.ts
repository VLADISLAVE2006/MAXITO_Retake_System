export type SchedulePhase = "empty" | "select" | "draft" | "applied";

export type LessonKind = "ЛК" | "ПР" | "ЛАБ" | "ПЕР";
export interface Lesson {
  subject: string;
  kind: LessonKind;
  period: number;
  room: string;
  teacher: string;
}

export interface Slot extends Lesson {
  id: string;
  day: number;
  date?: string;
  timeLabel?: string;
  course: number;
  capacity?: number;
  occupied: number;
}

export const periods: Record<number, [string, string]> = {
  1: ["09:00", "10:30"],
  2: ["10:40", "12:10"],
  3: ["12:40", "14:10"],
  4: ["14:20", "15:50"],
  5: ["16:00", "17:30"],
  6: ["17:40", "19:10"],
};

export const lessonTime = (period: number) => (periods[period] ?? ["", ""]).join("–");
export const dateLabel = (day: number) => `${day} декабря`;
export const shortDate = (day: number) => `${day}.12`;

export function shortName(name: string) {
  const [surname, ...rest] = name.trim().split(/\s+/);
  return [surname, ...rest.map((part) => part[0] + ".")].join(" ");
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

const networks: Lesson = {
  subject: "Компьютерные сети",
  kind: "ЛК",
  period: 3,
  room: "А-309",
  teacher: "Лебедев И. С.",
};
const web: Lesson = {
  subject: "Веб-разработка",
  kind: "ПР",
  period: 4,
  room: "А-310",
  teacher: "Орлова М. В.",
};

export const lessons: Record<number, Lesson[]> = {
  13: [{ ...networks, subject: "Структуры данных", room: "А-207", teacher: "Крылов Р. П." }, web],
  17: [
    networks,
    web,
    {
      subject: "Операционные системы",
      kind: "ЛАБ",
      period: 5,
      room: "А-412",
      teacher: "Смирнов Д. Н.",
    },
  ],
  19: [networks, { ...web, subject: "Системный анализ", room: "А-306", teacher: "Иванова Н. А." }],
};

const database = {
  subject: "Базы данных",
  course: 1,
  kind: "ПЕР",
  room: "А-219",
  teacher: "Волкова Е. А.",
  occupied: 10,
  capacity: 30,
} as const;

export const slots: Slot[] = [
  {
    ...database,
    id: "history-13",
    course: 3,
    subject: "История России",
    teacher: "Петрова Н. А.",
    day: 13,
    period: 3,
  },
  { ...database, id: "database-13", day: 13, period: 3 },
  { ...database, id: "database-17", day: 17, period: 4 },
  { ...database, id: "database-19", day: 19, period: 6 },
];

export const conflict = (slot: Slot) =>
  lessons[slot.day]?.find(({ period }) => period === slot.period);
export const hasGap = (slot: Slot) => {
  const previous = lessons[slot.day]?.filter(({ period }) => period < slot.period).at(-1);
  return Boolean(previous && slot.period - previous.period > 1);
};

export function buildSchedule(courses: number[], bookings: Slot[], keep: boolean) {
  const result = keep ? [...bookings] : bookings.filter(({ course }) => !courses.includes(course));
  for (const course of courses) {
    if (result.some((slot) => slot.course === course)) continue;
    const available = slots.filter(
      (slot) =>
        slot.course === course &&
        !result.some((other) => other.day === slot.day && other.period === slot.period),
    );
    const recommended = available.find((slot) => !conflict(slot)) ?? available[0];
    if (recommended) result.push(recommended);
  }
  return result.sort((a, b) => a.day - b.day || a.period - b.period);
}
