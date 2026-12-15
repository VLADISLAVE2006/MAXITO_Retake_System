import { it, expect } from "vite-plus/test";
import { addDaysIso, weekDates, moscowToday } from "./schedule";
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
