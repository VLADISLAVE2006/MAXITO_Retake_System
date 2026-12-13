import { TeacherRetakesLayout } from "@/components/teacher/TeacherRetakesLayout";
import { TeacherSubjectPage } from "@/pages/TeacherSubjectPage";
import { TeacherRetakePage } from "@/pages/TeacherRetakePage";
import { TeacherRetakeAssignmentPage } from "@/pages/TeacherRetakeAssignmentPage";
import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { ConfigProvider } from "antd";
import ruRU from "antd/locale/ru_RU";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { PortalHeader } from "../components/layout/PortalHeader";
import type { RetakeFilter } from "../components/retakes/RetakeStatusFilter";
import { RetakesPage } from "../pages/RetakesPage";
import { SchedulePage, useSchedulePlanner } from "../pages/SchedulePage";
import { SubjectPage } from "../pages/SubjectPage";
import { retakes, summary } from "../retakes";
import { lessonTime, periods, shortDate, slots, type Slot } from "../schedule";
import { appTheme } from "../assets/theme";
import { TeacherRetakesPage } from "../pages/TeacherRetakesPage";
import "./App.scss";

const initialBookings = slots.filter(({ id }) => id === "database-17");

export default function App() {
  const { pathname, hash } = useLocation();
  const [bookings, setBookings] = useState(initialBookings);
  const [filter, setFilter] = useState<RetakeFilter>("all");
  const planner = useSchedulePlanner(initialBookings[0]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const entries = retakes.map((entry) => {
    const booking = bookings.find(({ course }) => course === entry.courseId);
    if (!booking) return entry;
    return {
      ...entry,
      status: "booked" as const,
      slot: {
        date: `2026-12-${booking.day}T${periods[booking.period][0]}`,
        label: `${shortDate(booking.day)}.26  ${lessonTime(booking.period)}`,
        room: booking.room,
      },
    };
  });

  const courses = [1, 3].map((id) => {
    const entry = entries.find((item) => item.id === id)!;
    return { id, title: entry.subject, status: entry.status };
  });

  function bookSubject(slot: Slot) {
    setBookings((current) =>
      [...current.filter(({ course }) => course !== slot.course), slot].sort(
        (a, b) => a.day - b.day || a.period - b.period,
      ),
    );
    if (planner.phase === "draft") {
      planner.setDraft([]);
      planner.setPhase("select");
    }
    if (planner.phase === "applied" && planner.view.slot.course === slot.course) {
      planner.setView({ day: slot.day, slot });
    }
  }

  return (
    <ConfigProvider
      locale={ruRU}
      theme={appTheme}
      select={{
        suffix: (
          <ChevronDown
            className="select-chevron"
            size={16}
            strokeWidth={1.6}
            color="#535966"
            aria-hidden="true"
          />
        ),
      }}
    >
      <PortalHeader teacher={pathname.startsWith("/teacher/")} student="Иванов. И. И." />
      <main className="page shell">
        <Routes>
          <Route path="/teacher/retakes" element={<TeacherRetakesLayout />}>
            <Route index element={<TeacherRetakesPage />} />
            <Route path=":subjectId" element={<TeacherSubjectPage />} />
            <Route path=":subjectId/new" element={<TeacherRetakeAssignmentPage />} />
            <Route path=":subjectId/:sessionId" element={<TeacherRetakePage />} />
          </Route>
          <Route
            path="/"
            element={
              <Navigate to={hash === "#schedule" ? "/retakes/schedule" : "/retakes"} replace />
            }
          />
          <Route
            path="/retakes"
            element={
              <RetakesPage
                entries={entries}
                filter={filter}
                onFilterChange={setFilter}
                counts={{
                  ...summary,
                  booked: bookings.length,
                  unbooked: summary.unbooked + initialBookings.length - bookings.length,
                }}
              />
            }
          />
          <Route
            path="/retakes/schedule"
            element={
              <SchedulePage
                courses={[...courses, { id: 5, title: "Операционные системы", status: "blocked" }]}
                bookings={bookings}
                onApply={setBookings}
                planner={planner}
              />
            }
          />
          <Route
            path="/retakes/:retakeId"
            element={<SubjectPage entries={entries} bookings={bookings} onBook={bookSubject} />}
          />
          <Route path="*" element={<Navigate to="/retakes" replace />} />
        </Routes>
      </main>
    </ConfigProvider>
  );
}
