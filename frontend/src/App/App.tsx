import { lazy, Suspense, useEffect } from "react";
import { useSession } from "@/api/sessionContext";
import { SessionProvider } from "@/api/session";

import { ChevronDown } from "lucide-react";
import { ConfigProvider, Spin } from "antd";
import ruRU from "antd/locale/ru_RU";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { PortalHeader } from "../components/layout/PortalHeader";
import { appTheme } from "../assets/theme";
import "./App.scss";
const NotificationsPage = lazy(() =>
  import("@/pages/NotificationsPage").then((m) => ({ default: m.NotificationsPage })),
);
const ProfilePage = lazy(() =>
  import("@/pages/ProfilePage").then((m) => ({ default: m.ProfilePage })),
);
const LoginPage = lazy(() => import("@/pages/LoginPage").then((m) => ({ default: m.LoginPage })));
const CalendarPage = lazy(() => import("@/pages/CalendarPage"));
const StudentRoutes = lazy(() => import("./StudentRoutes"));
const AdminRetakesPage = lazy(() =>
  import("@/pages/AdminRetakesPage").then((m) => ({ default: m.AdminRetakesPage })),
);
const AdminRetakePage = lazy(() =>
  import("@/pages/AdminRetakePage").then((m) => ({ default: m.AdminRetakePage })),
);
const AdminSchedulePage = lazy(() =>
  import("@/pages/AdminSchedulePage").then((m) => ({ default: m.AdminSchedulePage })),
);
const TeacherRetakesLayout = lazy(() =>
  import("@/components/teacher/TeacherRetakesLayout").then((m) => ({
    default: m.TeacherRetakesLayout,
  })),
);
const TeacherRetakesPage = lazy(() =>
  import("@/pages/TeacherRetakesPage").then((m) => ({ default: m.TeacherRetakesPage })),
);
const TeacherSubjectPage = lazy(() =>
  import("@/pages/TeacherSubjectPage").then((m) => ({ default: m.TeacherSubjectPage })),
);
const TeacherRetakeAssignmentPage = lazy(() =>
  import("@/pages/TeacherRetakeAssignmentPage").then((m) => ({
    default: m.TeacherRetakeAssignmentPage,
  })),
);
const TeacherRetakePage = lazy(() =>
  import("@/pages/TeacherRetakePage").then((m) => ({ default: m.TeacherRetakePage })),
);
function AppRoutes() {
  const { user, loading, login } = useSession();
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
          <Suspense fallback={<Spin />}>
            <LoginPage onLogin={login} />
          </Suspense>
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
      />
      <main className="page shell">
        <Suspense fallback={<Spin size="large" />}>
          <Routes>
            {user.role !== "admin" && (
              <Route
                path="/calendar"
                element={<CalendarPage role={isTeacher ? "teacher" : "student"} />}
              />
            )}
            <Route path="/profile" element={<ProfilePage user={user} />} />
            <Route
              path="/notifications"
              element={<NotificationsPage student={user.role === "student"} />}
            />
            <Route
              path="*"
              element={
                user.role === "admin" ? (
                  <Routes>
                    <Route path="/admin/retakes" element={<AdminRetakesPage />} />
                    <Route
                      path="/admin/retakes/schedule/:sessionId"
                      element={<AdminRetakePage />}
                    />
                    <Route
                      path="/admin/retakes/schedule/:sessionId/edit"
                      element={<AdminRetakePage key="edit" />}
                    />
                    <Route path="/admin/retakes/schedule" element={<AdminSchedulePage />} />
                    <Route path="*" element={<Navigate to="/admin/retakes" replace />} />
                  </Routes>
                ) : isTeacher ? (
                  <Routes>
                    <Route path="/teacher/retakes" element={<TeacherRetakesLayout />}>
                      <Route index element={<TeacherRetakesPage />} />
                      <Route path="new" element={<TeacherRetakeAssignmentPage />} />
                      <Route path=":subjectId" element={<TeacherSubjectPage />} />
                      <Route path=":subjectId/new" element={<TeacherRetakeAssignmentPage />} />
                      <Route
                        path=":subjectId/:sessionId/edit"
                        element={<TeacherRetakePage editing />}
                      />
                      <Route path=":subjectId/:sessionId" element={<TeacherRetakePage />} />
                    </Route>
                    <Route path="*" element={<Navigate to="/teacher/retakes" replace />} />
                  </Routes>
                ) : (
                  <StudentRoutes />
                )
              }
            />
          </Routes>
        </Suspense>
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
