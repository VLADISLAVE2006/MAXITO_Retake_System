import { useState } from "react";
import { Outlet, Navigate, useParams, useMatch } from "react-router";
import { disciplines, type TeacherDate } from "@/teacherRetakes";
export function TeacherRetakesLayout() {
  const { subjectId, sessionId } = useParams();
  const [dates, setDates] = useState<TeacherDate[][]>(() =>
    disciplines.map((item) =>
      item.scheduled
        ? ["2026-12-14", "2026-12-19"].map((date) => ({
            date,
            period: 4,
            room: "А-219",
            id: date,
            capacity: 30,
            count: date.endsWith("14") ? 6 : 10,
          }))
        : [],
    ),
  );
  function save(index: number, slot: TeacherDate) {
    setDates((current) =>
      current.map((list, i) =>
        i === index
          ? [...list.filter((s) => s.id !== slot.id), slot].sort(
              (a, b) => a.date.localeCompare(b.date) || a.period - b.period,
            )
          : list,
      ),
    );
  }

  const index = Number(subjectId) - 1;
  const assigning = useMatch("/teacher/retakes/:subjectId/new");
  if (subjectId && (!disciplines[index] || (assigning && disciplines[index].students === 30)))
    return <Navigate to="/teacher/retakes" replace />;
  return <Outlet key={[subjectId, sessionId].join(":")} context={{ dates, save, index }} />;
}
