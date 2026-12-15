import { useEffect, useState } from "react";
import { api, type AdminCalendarRetake as Entry } from "@/api";
import { groupByDiscipline } from "@/schedule";
function getSessionPositions(rows: Entry[]) {
  const positions = new Map<number, { position: number; total: number }>();
  for (const sessions of groupByDiscipline(rows).values()) {
    sessions.forEach((e, i) => positions.set(e.id, { position: i + 1, total: sessions.length }));
  }
  return positions;
}
export function useAdminSchedule() {
  const [entries, setEntries] = useState<Entry[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.admin
      .retakes({}, { signal })
      .then((rows) => {
        if (!signal.aborted)
          setEntries(
            rows
              .filter((r) => r.status === "scheduled")
              .sort(
                (a, b) =>
                  a.date.localeCompare(b.date) || a.time_slot.para_number - b.time_slot.para_number,
              ),
          );
      })
      .catch(() => {
        if (!signal.aborted) setError("Не удалось загрузить расписание");
      });
    return () => controller.abort();
  }, [revision]);
  async function download() {
    setBusy(true);
    setError("");
    try {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await api.admin.exportRetakes());
      link.download = "Расписание пересдач.xlsx";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      setError("Не удалось экспортировать расписание");
    } finally {
      setBusy(false);
    }
  }
  const rows = entries ?? [];
  function reload() {
    setError("");
    setRevision((v) => v + 1);
  }
  return { entries, rows, positions: getSessionPositions(rows), error, reload, download, busy };
}
