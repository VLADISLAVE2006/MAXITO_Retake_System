import { useSearchParams } from "react-router";
import { hasElapsed } from "@/schedule";
import { useEffect, useState } from "react";
import { Alert, Button, Spin } from "antd";
import { api, type AdminDashboard, type AdminCalendarRetake } from "@/api";
import { RetakesDashboard } from "@/components/retakes/RetakesDashboard";
import { colors } from "@/assets/theme";
import "./AdminRetakesPage.scss";

const debtCategories = [
  { key: "booked_debts", label: "Есть запись", color: colors.booked },
  { key: "unbooked_debts", label: "Нет записи", color: colors.unbooked },
  { key: "blocked_debts", label: "Не набран порог", color: colors.blocked },
] as const;

function DebtSummary({
  statistics,
}: {
  statistics: AdminDashboard["statistics"] &
    Partial<Record<(typeof debtCategories)[number]["key"], number>>;
}) {
  const counts = debtCategories.map(({ key }) => statistics[key]);
  const total = counts.every((n) => typeof n === "number")
    ? counts.reduce((sum, n) => sum + n, 0)
    : undefined;
  return (
    <li className="admin-debts">
      <div className="summary-label">Задолженности</div>
      <div className="summary-progress" aria-hidden="true">
        {total === undefined ? (
          <span>Нет данных</span>
        ) : (
          debtCategories.map(({ key, color }) =>
            statistics[key] ? (
              <div key={key} style={{ flex: statistics[key], background: color }} />
            ) : null,
          )
        )}
      </div>
      <div className="admin-debt-legend">
        {debtCategories.map(({ key, label, color }) => {
          const count = statistics[key];
          return (
            <div key={key} style={{ borderColor: color }}>
              <span>{label}</span>
              {total === undefined || count === undefined ? (
                "—"
              ) : (
                <>
                  {count} из {total} <span>{total ? Math.round((count / total) * 100) : 0}%</span>
                </>
              )}
            </div>
          );
        })}
      </div>
    </li>
  );
}

export function AdminRetakesPage() {
  const [params] = useSearchParams();
  const [data, setData] = useState<{ dashboard: AdminDashboard; entries: AdminCalendarRetake[] }>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([api.admin.disciplines({}, { signal }), api.admin.retakes({}, { signal })])
      .then(([dashboard, entries]) => {
        if (!signal.aborted) setData({ dashboard, entries });
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [attempt]);
  if (failed)
    return (
      <Alert
        type="error"
        title="Не удалось загрузить пересдачи"
        action={
          <Button
            onClick={() => {
              setFailed(false);
              retry((n) => n + 1);
            }}
          >
            Повторить
          </Button>
        }
      />
    );
  if (!data) return <Spin />;
  const { dashboard, entries } = data;
  const now = Date.now();
  const retakes = entries.map((e) => ({
    ...e,
    elapsed: hasElapsed(e, now),
  }));
  const sessions = params.get("tab") === "sessions";
  const sessionPath = (item: { date: string; discipline_id: number }) =>
    `/admin/retakes/schedule?date=${item.date}&discipline=${item.discipline_id}${sessions ? "&tab=sessions" : ""}`;
  return (
    <RetakesDashboard
      role="admin"
      actionPath={sessions ? "schedule?tab=sessions" : "schedule"}
      sessionPath={sessionPath}
      disciplinePath={(id, next) => (next ? sessionPath(next) : "schedule?discipline=" + id)}
      disciplines={dashboard.disciplines}
      retakes={retakes}
      adminSummary={<DebtSummary statistics={dashboard.statistics} />}
    />
  );
}
