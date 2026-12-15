import { AdminRetakesPage } from "@/pages/AdminRetakesPage";
import { AdminSchedulePage } from "@/pages/AdminSchedulePage";
import { TeacherRetakesLayout } from "@/components/teacher/TeacherRetakesLayout";
import { TeacherSubjectPage } from "@/pages/TeacherSubjectPage";
import { TeacherRetakePage } from "@/pages/TeacherRetakePage";
import { TeacherRetakeAssignmentPage } from "@/pages/TeacherRetakeAssignmentPage";
import { ApiError, api, type DebtRead, type RegistrationRead, type StudentStatistics } from "@/api";
import { SessionProvider, useSession } from "@/api/session";
import {
  buildStudentSummary,
  debtToRetake,
  registrationToArchiveRetake,
  retakeReadToSlot,
} from "@/api/studentAdapter";
import { LoginPage } from "@/pages/LoginPage";
import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Alert, ConfigProvider, Spin } from "antd";
import ruRU from "antd/locale/ru_RU";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { PortalHeader } from "../components/layout/PortalHeader";
import type { RetakeFilter } from "../components/retakes/RetakeStatusFilter";
import { RetakesPage } from "../pages/RetakesPage";
import { SchedulePage, useSchedulePlanner } from "../pages/SchedulePage";
import { SubjectPage } from "../pages/SubjectPage";
import { appTheme } from "../assets/theme";
import { TeacherRetakesPage } from "../pages/TeacherRetakesPage";
import "./App.scss";

function StudentRoutes() {
  const { hash } = useLocation();
  const [debts, setDebts] = useState<DebtRead[]>([]);
  const [stats, setStats] = useState<StudentStatistics | null>(null);
  const [registrations, setRegistrations] = useState<RegistrationRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<RetakeFilter>("all");
  const planner = useSchedulePlanner();

  const loadStudentData = useCallback(async () => {
    setError(null);
    try {
      const [debtList, studentStats, regList] = await Promise.all([
        api.student.debts(),
        api.student.statistics(),
        api.student.registrations.list(),
      ]);
      setDebts(debtList);
      setStats(studentStats);
      setRegistrations(regList);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось загрузить данные студента");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStudentData();
  }, [loadStudentData]);

  if (loading) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: 280 }}>
        <Spin size="large" />
      </div>
    );
  }

  const activeByDebt = new Map(
    registrations.filter((reg) => reg.status === "active").map((reg) => [reg.student_debt_id, reg]),
  );
  const archivedRegistrations = registrations.filter((reg) => reg.status === "archived");

  const entries = [
    ...debts.map((debt) => debtToRetake(debt, activeByDebt.get(debt.id))),
    ...archivedRegistrations.map(registrationToArchiveRetake),
  ];

  const bookings = registrations
    .filter((reg) => reg.status === "active")
    .map((reg) => retakeReadToSlot(reg.retake));

  const courses = debts.map((debt) => ({
    id: debt.discipline_id,
    title: debt.discipline_name,
    status: !debt.eligible
      ? ("blocked" as const)
      : debt.active_registration_id !== null
        ? ("booked" as const)
        : ("unbooked" as const),
  }));

  return (
    <>
      {error && (
        <Alert type="error" message={error} showIcon style={{ marginTop: 16, marginBottom: 8 }} />
      )}
      <Routes>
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
              counts={buildStudentSummary(stats, archivedRegistrations.length)}
            />
          }
        />
        <Route
          path="/retakes/schedule"
          element={
            <SchedulePage
              courses={courses}
              bookings={bookings}
              onApply={() => {
                void loadStudentData();
              }}
              planner={planner}
            />
          }
        />
        <Route
          path="/retakes/:retakeId"
          element={
            <SubjectPage
              entries={entries}
              registrations={registrations}
              onRefresh={loadStudentData}
            />
          }
        />
        <Route path="*" element={<Navigate to="/retakes" replace />} />
      </Routes>
    </>
  );
}

function AppRoutes() {
  const { user, loading, login, logout } = useSession();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  if (loading) {
    return (
      <>
        <PortalHeader />
        <main
          className="page shell"
          style={{ display: "grid", placeItems: "center", minHeight: 320 }}
        >
          <Spin size="large" />
        </main>
      </>
    );
  }

  if (!user) {
    return (
      <>
        <PortalHeader />
        <main className="page shell">
          <LoginPage onLogin={login} />
        </main>
      </>
    );
  }

  const isTeacher = user.role === "teacher";

  return (
    <>
      <PortalHeader
        retakesPath={user.role === "student" ? "/retakes" : "/" + user.role + "/retakes"}
        student={user.full_name}
        onLogout={logout}
      />
      <main className="page shell">
        {user.role === "admin" ? (
          <Routes>
            <Route path="/admin/retakes" element={<AdminRetakesPage />} />
            <Route path="/admin/retakes/schedule/:sessionId?" element={<AdminSchedulePage />} />
            <Route path="*" element={<Navigate to="/admin/retakes" replace />} />
          </Routes>
        ) : isTeacher ? (
          <Routes>
            <Route path="/teacher/retakes" element={<TeacherRetakesLayout />}>
              <Route index element={<TeacherRetakesPage />} />
              <Route path="new" element={<TeacherRetakeAssignmentPage />} />
              <Route path=":subjectId" element={<TeacherSubjectPage />} />
              <Route path=":subjectId/new" element={<TeacherRetakeAssignmentPage />} />
              <Route path=":subjectId/:sessionId" element={<TeacherRetakePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/teacher/retakes" replace />} />
          </Routes>
        ) : (
          <StudentRoutes />
        )}
      </main>
    </>
  );
}

export default function App() {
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
      <SessionProvider>
        <AppRoutes />
      </SessionProvider>
    </ConfigProvider>
  );
}
