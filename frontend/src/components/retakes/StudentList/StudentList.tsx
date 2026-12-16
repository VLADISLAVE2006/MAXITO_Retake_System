import { shortName } from "@/utils/shortName";
import { useState } from "react";
import { ConfigProvider, Input, Select, Spin } from "antd";
import type { DisciplineStatistics } from "@/api";
import { colors, statusFilterTheme } from "@/assets/theme";
import { searchableFilterProps } from "@/components/retakes/RetakeStatusFilter/filterSelectProps";
import "./StudentList.scss";
const studentPlural = new Intl.PluralRules("ru");
const statuses = {
  registered: { label: "Записан", color: colors.booked },
  blocked: { label: "Нет допуска", color: colors.blocked },
  unregistered: { label: "Не записан", color: colors.unbooked },
  cancelled: { label: "Отменена", color: colors.blocked },
  archived: { label: "В архиве", color: colors.unbooked },
};
export interface StudentRow {
  key: string;
  name: string;
  group: string;
  state: keyof typeof statuses;
  points?: number;
}

export function StudentList({
  roster,
  selected,
  stats,
  loading,
  unavailable,
  count = roster.length,
}: {
  roster: StudentRow[];
  selected: boolean;
  stats?: DisciplineStatistics | null;
  loading: boolean;
  unavailable?: string;
  count?: number;
}) {
  const form = studentPlural.select(count);
  const groups = [...new Set(roster.map((s) => s.group))].sort();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StudentRow["state"] | "all">("all");
  const [group, setGroup] = useState("Все группы");

  const visible = roster.filter(
    (s) =>
      (group === "Все группы" || s.group === group) &&
      (status === "all" || s.state === status) &&
      (s.name + " " + shortName(s.name)).toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <section className="debtors">
      <div className="schedule-card-line">
        <h2>{selected ? "Список записанных" : "Список должников"}</h2>
        {unavailable ? null : loading ? (
          <span role="status" aria-label="Загрузка списка студентов">
            <Spin size="small" />
          </span>
        ) : (
          <span>
            {selected ? (
              <>
                {form === "one" ? "Записался" : form === "few" ? "Записались" : "Записалось"}{" "}
                <b>{count}</b>{" "}
                {form === "one" ? "студент" : form === "few" ? "студента" : "студентов"}
              </>
            ) : (
              <>
                Записано <b>{stats?.registered_debts ?? 0}</b> из {stats?.total_debts ?? 0}
              </>
            )}
          </span>
        )}
      </div>
      <ConfigProvider theme={statusFilterTheme} componentDisabled={!!unavailable}>
        <Input
          allowClear
          aria-label="Поиск студента"
          placeholder="Поиск студента"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="student-filters">
          <Select
            {...searchableFilterProps}
            aria-label="Статус"
            value={status}
            onChange={setStatus}
            options={[
              { value: "all", label: "Все" },
              ...Array.from(new Set(roster.map((s) => s.state)), (value) => ({
                value,
                label: statuses[value].label,
              })),
            ]}
          />
          <Select
            {...searchableFilterProps}
            aria-label="Группа"
            value={group}
            onChange={setGroup}
            options={["Все группы", ...groups].map((value) => ({ value, label: value }))}
          />
        </div>
      </ConfigProvider>
      {unavailable ? (
        <p role="status">{unavailable}</p>
      ) : loading ? null : (
        <>
          <ul key={search + group + status} tabIndex={0} aria-label="Студенты">
            {visible.map((s) => (
              <li key={s.key}>
                <div>
                  <strong>{s.name}</strong>
                  {s.group}
                </div>
                {!selected && (
                  <div>
                    <span>
                      <i style={{ background: statuses[s.state].color }} />
                      {statuses[s.state].label}
                    </span>
                    {s.state === "blocked" && s.points !== undefined && (
                      <small>Баллы {s.points}/10</small>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {!visible.length && <p role="status">Студенты не найдены</p>}
        </>
      )}
    </section>
  );
}
