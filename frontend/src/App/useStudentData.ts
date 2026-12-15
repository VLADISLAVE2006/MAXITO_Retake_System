import { ApiError, api, type DebtRead, type RegistrationRead, type StudentStatistics } from "@/api";

import {
  buildStudentSummary,
  debtToRetake,
  registrationToArchiveRetake,
} from "@/api/studentAdapter";
import { useCallback, useEffect, useState } from "react";
function buildStudentEntries(debts: DebtRead[], registrations: RegistrationRead[]) {
  const activeByDebt = new Map(
    registrations.filter((reg) => reg.status === "active").map((reg) => [reg.student_debt_id, reg]),
  );
  const archivedRegistrations = registrations.filter((reg) => reg.status === "archived");

  const current = debts.map((debt) => debtToRetake(debt, activeByDebt.get(debt.id)));
  const byId = new Map(debts.map((d) => [d.id, d]));
  const entries = [
    ...current,
    ...archivedRegistrations.map((r) =>
      registrationToArchiveRetake(r, byId.get(r.student_debt_id)),
    ),
  ];
  const courses = current.map((e) => ({
    id: e.id,
    title: e.subject + " · " + e.details?.semester + " сем.",
    status: e.status,
    assessment: e.type,
    expired: e.expired,
  }));
  return { entries, courses, archivedCount: archivedRegistrations.length };
}
export function useStudentData() {
  const [debts, setDebts] = useState<DebtRead[]>([]);
  const [stats, setStats] = useState<StudentStatistics | null>(null);
  const [registrations, setRegistrations] = useState<RegistrationRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadStudentData = useCallback(async () => {
    try {
      const [debtList, studentStats, regList] = await Promise.all([
        api.student.debts(),
        api.student.statistics(),
        api.student.registrations.list(),
      ]);
      setError(null);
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
  function applied(rows: RegistrationRead[]) {
    const changed = new Set(rows.map((r) => r.student_debt_id));
    setRegistrations((prev) => [
      ...prev.filter((r) => r.status !== "active" || !changed.has(r.student_debt_id)),
      ...rows,
    ]);
    void loadStudentData();
  }
  const { entries, courses, archivedCount } = buildStudentEntries(debts, registrations);
  return {
    entries,
    courses,
    registrations,
    counts: buildStudentSummary(stats, archivedCount),
    loading,
    error,
    refresh: loadStudentData,
    applied,
  };
}
