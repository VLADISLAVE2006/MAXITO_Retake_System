import { AdminRetakePage } from "@/pages/AdminRetakePage";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { statusFilterTheme } from "@/assets/theme";
import { searchableFilterProps } from "@/components/retakes/RetakeStatusFilter/filterSelectProps";
import { useEffect, useState } from "react";
import { Alert, Breadcrumb, Button, ConfigProvider, Empty, Select, Spin } from "antd";
import { ArrowLeft, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { api, type AdminCalendarRetake as Entry } from "@/api";
import { assessmentLabels } from "@/api/assessment";
import { formatTimeSlot } from "@/api/session";
import { AdminCreate } from "./AdminCreate";
import "./AdminSchedulePage.scss";

const title = "Расписание пересдач";
const iso = (date: Date) => date.toLocaleDateString("sv-SE");
const weekdays = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
function monday(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
}
function options(pairs: [number, string][]) {
  return Array.from(new Map(pairs), ([value, label]) => ({ value, label })).sort((a, b) =>
    a.label.localeCompare(b.label, "ru"),
  );
}

function Month({
  day,
  select,
  entries,
}: {
  day: Date;
  select: (d: Date) => void;
  entries: Entry[];
}) {
  const year = day.getFullYear(),
    month = day.getMonth();
  const start = monday(new Date(year, month, 1));
  const term = monday(new Date(month < 8 ? year - 1 : year, 8, 1));
  const week = 1 + Math.round((+monday(day) - +term) / 604800000);
  const counts = new Map<string, number>();
  for (const e of entries) counts.set(e.date, (counts.get(e.date) ?? 0) + 1);
  return (
    <div className="admin-month">
      <div className="month-bar">
        <Button
          type="text"
          aria-label="Предыдущий месяц"
          icon={<ChevronLeft size={17} />}
          onClick={() => select(new Date(year, month - 1, 1))}
        />
        <strong>
          {day.toLocaleDateString("ru", { month: "long" })} {year}
        </strong>
        <Button
          type="text"
          aria-label="Следующий месяц"
          icon={<ChevronRight size={17} />}
          onClick={() => select(new Date(year, month + 1, 1))}
        />
        <span>{week} неделя</span>
        <b>{day.toLocaleDateString("ru-RU")}</b>
      </div>
      <div className="month-grid">
        {weekdays.map((w) => (
          <span key={w}>{w}</span>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
          const key = iso(d),
            count = counts.get(key) ?? 0;
          return (
            <button
              key={key}
              type="button"
              className={d.getMonth() !== month ? "outside" : ""}
              aria-pressed={key === iso(day)}
              aria-label={d.toLocaleDateString("ru-RU") + ", пересдач " + count}
              onClick={() => select(d)}
            >
              <span>{d.getDate()}</span>
              <small>
                {Array.from({ length: Math.min(count, 5) }, (_, n) => (
                  <i key={n} />
                ))}
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Retake({ entry: e, dates }: { entry: Entry; dates: string[] }) {
  const { search } = useLocation();
  const groups = e.groups.map((g) => g.name);
  const extra = groups.length - 2;
  const name = e.teacher_name.trim().split(/\s+/);
  return (
    <article className="admin-entry">
      <div>
        <span className={e.assessment_type}>{assessmentLabels[e.assessment_type]}</span>
        <span>
          Дата {dates.indexOf(e.date) + 1}/{dates.length}
        </span>
        <aside>
          <Users size={16} /> {e.registered_count}/{e.projected_count}
        </aside>
      </div>
      <h2>
        <Link
          className="retake-card-link"
          to={"/admin/retakes/schedule/" + e.id + search}
          aria-label={e.discipline_name + ", " + formatTimeSlot(e.time_slot) + ", " + e.aud_number}
        >
          {e.discipline_name}
        </Link>
      </h2>
      {groups.length > 1 && (
        <p title={groups.join(", ")}>
          {groups.slice(0, 2).join(", ")}
          {extra > 0 &&
            " и ещё " +
              extra +
              " " +
              {
                one: "группа",
                few: "группы",
                many: "групп",
                other: "групп",
                zero: "групп",
                two: "группы",
              }[new Intl.PluralRules("ru").select(extra)]}
        </p>
      )}
      <footer>
        <span>
          {e.aud_number}
          {groups.length === 1 && " · " + groups[0]}
        </span>
        <span title={e.teacher_name}>
          {name[0]}{" "}
          {name
            .slice(1)
            .map((s) => s[0] + ".")
            .join(" ")}
        </span>
      </footer>
    </article>
  );
}

export function AdminSchedulePage() {
  const [entries, setEntries] = useState<Entry[]>();
  const { sessionId } = useParams();
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const initialSubject = Number(params.get("discipline")) || undefined;
  const parsed = new Date(params.get("date") + "T12:00:00");
  const day = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const subject = initialSubject;
  const teacher = Number(params.get("teacher")) || undefined;
  const group = Number(params.get("group")) || undefined;
  function change(key: string, value: number | string | undefined) {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete(key);
    else next.set(key, String(value));
    setParams(next, { replace: true, state });
  }
  const [creating, create] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, reload] = useState(0);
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
  const filtered = rows.filter(
    (e) =>
      (!subject || subject === e.discipline_id) &&
      (!teacher || teacher === e.responsible_teacher_id) &&
      (!group || e.groups.some((g) => g.id === group)),
  );
  const today = filtered.filter((e) => e.date === iso(day));
  if (sessionId) {
    const entry = rows.find((e) => e.id === Number(sessionId));
    if (!entry && !entries && !error) return <Spin />;
    const query = new URLSearchParams(params);
    if (!query.has("date") && entry) query.set("date", entry.date);
    const search = "?" + query.toString();
    if (!entry)
      return (
        <Alert
          type="warning"
          title={error || "Пересдача не найдена"}
          action={<Link to={"/admin/retakes/schedule" + search}>К расписанию</Link>}
        />
      );
    return (
      <AdminRetakePage
        key={entry.id}
        entry={entry}
        rows={rows}
        search={search}
        refresh={() => reload((v) => v + 1)}
      />
    );
  }
  return (
    <ConfigProvider theme={statusFilterTheme}>
      <Breadcrumb
        className="breadcrumb"
        items={[{ title: <Link to="/admin/retakes">Мои пересдачи</Link> }, { title }]}
      />
      <section className="schedule-page admin-schedule">
        <div className="schedule-heading">
          <Link
            to="/admin/retakes"
            className="schedule-back"
            aria-label="Вернуться к моим пересдачам"
          >
            <ArrowLeft size={20} />
          </Link>
          <h1>{title}</h1>
          <Button type="primary" loading={busy} onClick={download}>
            Экспортировать
          </Button>
        </div>
        {error && (
          <Alert
            type="error"
            title={error}
            action={
              <Button
                onClick={() => {
                  setError("");
                  reload((v) => v + 1);
                }}
              >
                Обновить
              </Button>
            }
          />
        )}
        {!entries && !error && <Spin />}
        <div className="admin-columns">
          <div>
            <Month day={day} select={(d) => change("date", iso(d))} entries={filtered} />
            <Button type="primary" onClick={() => create(true)}>
              Добавить пересдачу
            </Button>
          </div>
          <div>
            <div className="admin-filters">
              <Select
                {...searchableFilterProps}
                allowClear
                aria-label="Дисциплина"
                placeholder="Все дисциплины"
                value={subject}
                onChange={(value) => change("discipline", value)}
                options={options([
                  ...rows.map((e) => [e.discipline_id, e.discipline_name] as [number, string]),
                  ...(initialSubject &&
                  state?.disciplineName &&
                  !rows.some((r) => r.discipline_id === initialSubject)
                    ? [[initialSubject, state.disciplineName] as [number, string]]
                    : []),
                ])}
              />
              <Select
                {...searchableFilterProps}
                allowClear
                aria-label="Преподаватель"
                placeholder="Все преподаватели"
                value={teacher}
                onChange={(value) => change("teacher", value)}
                options={options(rows.map((e) => [e.responsible_teacher_id, e.teacher_name]))}
              />
              <Select
                {...searchableFilterProps}
                allowClear
                aria-label="Группа"
                placeholder="Все группы"
                value={group}
                onChange={(value) => change("group", value)}
                options={options(
                  rows.flatMap((e) => e.groups.map((g) => [g.id, g.name] as [number, string])),
                )}
              />
            </div>
            <div aria-live="polite">
              {entries && !today.length && (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="На выбранную дату пересдач нет"
                />
              )}
              {today.map((e, i) => (
                <div key={e.id}>
                  {today[i - 1]?.time_slot.id !== e.time_slot.id && (
                    <p className="admin-period">
                      {e.time_slot.para_number} пара, {formatTimeSlot(e.time_slot)}
                    </p>
                  )}
                  <Retake
                    entry={e}
                    dates={[
                      ...new Set(
                        rows.filter((r) => r.discipline_id === e.discipline_id).map((r) => r.date),
                      ),
                    ]}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
        {creating && (
          <AdminCreate
            date={iso(day)}
            discipline={subject}
            close={() => create(false)}
            saved={(date) => {
              create(false);
              setParams({ date }, { replace: true });

              setError("");
              reload((v) => v + 1);
            }}
          />
        )}
      </section>
    </ConfigProvider>
  );
}
