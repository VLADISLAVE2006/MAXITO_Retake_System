import { it, expect } from "vite-plus/test";
import { formatDayGap, hasDayNotice, addDaysIso, weekDates, moscowToday } from "./schedule";
it("keeps the selected Sunday in the Monday-based week across years", () => {
  expect(weekDates("2027-01-03")).toEqual([
    "2026-12-28",
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
  ]);
  expect(addDaysIso("2028-03-01", -1)).toBe("2028-02-29");
});
it("uses Moscow midnight", () =>
  expect(moscowToday(new Date("2026-12-31T21:05:00Z"))).toBe("2027-01-01"));

it("accepts exactly 24 hours before a Moscow slot but no less", () => {
  const now = Date.parse("2026-12-15T12:00:00Z");
  expect(hasDayNotice("2026-12-16", "15:00:00", now)).toBe(true);
  expect(hasDayNotice("2026-12-16", "15:00:00", now + 1)).toBe(false);
  expect(hasDayNotice("2026-12-16", "14:59:59", now)).toBe(false);
});

it("declines Russian day counts including teens and compound numbers", () => {
  expect([1, 2, 5, 11, 12, 21, 22, 111].map(formatDayGap)).toEqual([
    "1 день",
    "2 дня",
    "5 дней",
    "11 дней",
    "12 дней",
    "21 день",
    "22 дня",
    "111 дней",
  ]);
});
