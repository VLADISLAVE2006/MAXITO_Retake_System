import { useCallback, useEffect, useState } from "react";
import { Alert, Spin } from "antd";
import { Navigate, Outlet, useOutletContext, useParams } from "react-router";
import { ApiError, api, type DisciplineRead, type TeacherRetakeRead } from "@/api";

export interface TeacherOutletContext {
  teacherId: number | undefined;
  disciplines: DisciplineRead[];
  retakes: TeacherRetakeRead[];
  refresh: () => Promise<void>;
}

export function useTeacherContext(): TeacherOutletContext {
  return useOutletContext<TeacherOutletContext>();
}

export function TeacherRetakesLayout() {
  const { subjectId, sessionId } = useParams();
  const [teacherId, setTeacherId] = useState<number>();
  const [disciplines, setDisciplines] = useState<DisciplineRead[]>([]);
  const [retakes, setRetakes] = useState<TeacherRetakeRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const [profile, disciplineList, retakeList] = await Promise.all([
        api.teacher.profile(),
        api.teacher.disciplines(),
        api.teacher.retakes(),
      ]);
      setTeacherId(profile.id);
      setDisciplines(disciplineList);
      setRetakes(retakeList);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось загрузить данные преподавателя");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (loading) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: 280 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (
    subjectId &&
    disciplines.length > 0 &&
    !disciplines.some((item) => item.id === Number(subjectId))
  ) {
    return <Navigate to="/teacher/retakes" replace />;
  }

  return (
    <>
      {error && (
        <Alert type="error" message={error} showIcon style={{ marginTop: 16, marginBottom: 8 }} />
      )}
      <Outlet
        key={[subjectId, sessionId].join(":")}
        context={{ teacherId, disciplines, retakes, refresh } satisfies TeacherOutletContext}
      />
    </>
  );
}
