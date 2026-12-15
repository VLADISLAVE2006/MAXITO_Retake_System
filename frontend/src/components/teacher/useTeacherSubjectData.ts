import { useEffect, useState } from "react";
import {
  ApiError,
  api,
  type DebtorRead,
  type DisciplineStatistics,
  type ParticipantRead,
} from "@/api";
export function useTeacherSubjectData(disciplineId: number, sessionId?: number) {
  const [subject, setSubject] = useState<{
    id: number;
    debtors: DebtorRead[];
    stats: DisciplineStatistics | null;
    error?: string;
  }>();
  const [session, setSession] = useState<{ id: number; rows: ParticipantRead[]; error?: string }>();
  useEffect(() => {
    if (sessionId === undefined) return;
    let active = true;
    api.teacher
      .participants(sessionId)
      .then((rows) => {
        if (active) setSession({ id: sessionId, rows });
      })
      .catch((err) => {
        if (active)
          setSession({
            id: sessionId,
            rows: [],
            error: err instanceof ApiError ? err.message : "Не удалось загрузить участников",
          });
      });
    return () => {
      active = false;
    };
  }, [sessionId]);
  useEffect(() => {
    let active = true;

    async function load() {
      const [debtorList, disciplineStats] = await Promise.all([
        api.teacher.debtors(disciplineId),
        api.teacher.statistics(disciplineId),
      ]);
      if (!active) return;
      setSubject({ id: disciplineId, debtors: debtorList, stats: disciplineStats });
    }

    load().catch((err) => {
      if (!active) return;
      setSubject({
        id: disciplineId,
        debtors: [],
        stats: null,
        error: err instanceof ApiError ? err.message : "Не удалось загрузить список студентов",
      });
    });

    return () => {
      active = false;
    };
  }, [disciplineId]);
  const current = session?.id === sessionId ? session : undefined;
  const discipline = subject?.id === disciplineId ? subject : undefined;
  return {
    debtors: discipline?.debtors ?? [],
    stats: discipline?.stats ?? null,
    participants: current?.rows ?? [],
    loading: sessionId === undefined ? !discipline : !current,
    error: discipline?.error ?? current?.error,
  };
}
