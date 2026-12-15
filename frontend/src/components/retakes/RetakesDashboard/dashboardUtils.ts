import type { DisciplineRead, AdminRetakeResult, AdminCalendarRetake } from "@/api";
import { groupByDiscipline, formatIsoDateRu } from "@/schedule";
export type DashboardRetake = AdminRetakeResult &
  Partial<Pick<AdminCalendarRetake, "groups" | "assessment_type">> & {
    discipline_name: string;
    elapsed: boolean;
  };
export function buildDashboard(disciplineList: DisciplineRead[], retakes: DashboardRetake[]) {
  const disciplineById = new Map(disciplineList.map((d) => [d.id, d]));
  const scheduledRetakes = retakes.filter((r) => r.status === "scheduled");
  const upcomingRetakes = scheduledRetakes.filter((r) => !r.elapsed);
  const elapsedRetakes = scheduledRetakes.filter((r) => r.elapsed);
  const upcomingByDiscipline = groupByDiscipline(upcomingRetakes);
  const disciplines = disciplineList.map((item) => {
    const { upcoming_retakes, registered_count, projected_count } = item;
    if (upcoming_retakes != null && registered_count != null && projected_count != null) {
      return { ...item, upcoming_retakes, registered_count, projected_count };
    }
    const upcoming = upcomingByDiscipline.get(item.id) ?? [];
    return {
      ...item,
      upcoming_retakes: upcoming_retakes ?? upcoming.length,
      registered_count:
        registered_count ?? upcoming.reduce((total, r) => total + r.registered_count, 0),
      projected_count:
        projected_count ?? upcoming.reduce((total, r) => total + r.projected_count, 0),
    };
  });
  const withDates = disciplines.filter((item) => item.upcoming_retakes > 0);
  const groupedByDate = new Map<string, typeof scheduledRetakes>();
  for (const retake of upcomingRetakes) {
    const list = groupedByDate.get(retake.date) ?? [];
    list.push(retake);
    groupedByDate.set(retake.date, list);
  }
  const sessionDays = [...groupedByDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([iso, entries]) => ({
      iso,
      date: formatIsoDateRu(iso),
      entries: [...entries].sort((a, b) => a.time_slot.para_number - b.time_slot.para_number),
    }));
  return {
    disciplineById,
    scheduledRetakes,
    elapsedRetakes,
    upcomingByDiscipline,
    disciplines,
    withDates,
    sessionDays,
  };
}
