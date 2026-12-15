import { lazy, useState } from "react";
import { useStudentData } from "./useStudentData";
import { Alert, Spin } from "antd";
import { Navigate, Route, Routes, useLocation } from "react-router";
import type { RetakeFilter } from "@/components/retakes/RetakeStatusFilter";
import { RetakesPage } from "@/pages/RetakesPage";
const SchedulePage = lazy(() =>
  import("@/pages/SchedulePage").then((m) => ({ default: m.SchedulePage })),
);
const SubjectPage = lazy(() =>
  import("@/pages/SubjectPage").then((m) => ({ default: m.SubjectPage })),
);
export default function StudentRoutes() {
  const { hash } = useLocation();
  const [filter, setFilter] = useState<RetakeFilter>("all");
  const { entries, courses, registrations, counts, loading, error, refresh, applied } =
    useStudentData();
  if (loading) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: 280 }}>
        <Spin size="large" />
      </div>
    );
  }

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
              counts={counts}
            />
          }
        />
        <Route
          path="/retakes/schedule"
          element={
            <SchedulePage courses={courses} registrations={registrations} onApplied={applied} />
          }
        />
        <Route
          path="/retakes/:retakeId"
          element={
            <SubjectPage entries={entries} registrations={registrations} onRefresh={refresh} />
          }
        />
        <Route path="*" element={<Navigate to="/retakes" replace />} />
      </Routes>
    </>
  );
}
