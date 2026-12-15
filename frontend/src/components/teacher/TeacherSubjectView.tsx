import { searchableFilterProps } from "@/components/retakes/RetakeStatusFilter/filterSelectProps";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { Alert, Breadcrumb, Card, ConfigProvider, Input, Select, Spin, Tag } from "antd";
import {
  ApiError,
  api,
  type DebtorRead,
  type DisciplineRead,
  type DisciplineStatistics,
  type ParticipantRead,
  type TeacherRetakeRead,
} from "@/api";
import { colors, statusFilterTheme } from "@/assets/theme";
import { assessmentLabels } from "@/api/assessment";
import { formatIsoDateRu } from "@/schedule";
import "@/pages/SubjectPage/SubjectPage.scss";
import "@/components/retakes/SubjectOverview/SubjectOverview.scss";
import "./TeacherSubjectView.scss";

const statusColors: Record<string, string> = {
  Записан: colors.booked,
  "Нет допуска": colors.blocked,
  "Не записан": colors.unbooked,
  Отменена: colors.blocked,
};

const home = "/teacher/retakes";

interface StudentRow {
  key: string;
  name: string;
  fullName?: string;
  group: string;
  state: string;
  points?: number;
}

export function TeacherSubjectView({
  discipline,
  retakes,
  selected,
  children,
}: {
  discipline: DisciplineRead;
  retakes: TeacherRetakeRead[];
  selected?: TeacherRetakeRead;
  children: ReactNode;
}) {
  const { subjectId } = useParams();
  const parent = `${home}/${subjectId}`;
  const [debtors, setDebtors] = useState<DebtorRead[]>([]);
  const [stats, setStats] = useState<DisciplineStatistics | null>(null);
  const [participants, setParticipants] = useState<ParticipantRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    async function load() {
      const [debtorList, disciplineStats, participantList] = await Promise.all([
        api.teacher.debtors(discipline.id),
        api.teacher.statistics(discipline.id),
        selected ? api.teacher.participants(selected.id) : Promise.resolve([]),
      ]);
      if (!active) return;
      setDebtors(debtorList);
      setStats(disciplineStats);
      setParticipants(participantList);
    }

    load()
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Не удалось загрузить список студентов");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [discipline.id, selected]);

  const roster: StudentRow[] = selected
    ? participants
        .filter((p) => p.status === "active" || selected.status === "cancelled")
        .map((p) => ({
          key: String(p.registration_id),
          name: p.full_name,
          group: p.group_name,
          state: p.status === "cancelled" ? "Отменена" : "Записан",
        }))
    : debtors.map((d) => ({
        key: String(d.debt_id),
        name: d.full_name,
        group: d.group_name,
        state: !d.eligible ? "Нет допуска" : d.registered ? "Записан" : "Не записан",
        points: d.current_points,
      }));

  const participantDebts = new Set(
    participants.filter((p) => p.status !== "cancelled").map((p) => p.debt_id),
  );
  const semesters = [
    ...new Set(
      debtors
        .filter((d) => !participantDebts.size || participantDebts.has(d.debt_id))
        .map((d) => d.semester),
    ),
  ].sort((a, b) => a - b);
  const groups = [...new Set(roster.map((s) => s.group))].sort();
  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        items={[
          { title: <Link to={home}>Мои пересдачи</Link> },
          ...(selected
            ? [
                { title: <Link to={parent}>{discipline.name}</Link> },
                { title: formatIsoDateRu(selected.date) },
              ]
            : [{ title: discipline.name }]),
        ]}
      />
      <div className="subject-page">
        <div className="subject-heading">
          <Link
            className="subject-back"
            to={selected ? parent : home}
            aria-label={selected ? "К дисциплине" : "К моим пересдачам"}
          >
            <ArrowLeft size={20} />
          </Link>
          <h1>{selected ? formatIsoDateRu(selected.date) : discipline.name}</h1>
        </div>
        <Card className="subject-overview teacher-overview">
          <div className="subject-identity">
            <div className="subject-meta">
              <Tag variant="solid" color={colors.booked}>
                ОТКРЫТО
              </Tag>
              <Tag variant="filled">{assessmentLabels[discipline.assessment_type]}</Tag>
            </div>
            <h2>{discipline.name}</h2>
            {!loading && (
              <p>
                {semesters.length === 1
                  ? `Семестр ${semesters[0]} из 2`
                  : semesters.length
                    ? `Семестры ${semesters.join(" и ")}`
                    : "Семестр не указан"}
              </p>
            )}
          </div>
          <div className="course-groups">
            Учебные группы
            <p>{groups.length ? groups.join(", ") : "Нет данных"}</p>
          </div>
          <div className="course-totals">
            <p>
              Назначено пересдач{" "}
              <strong>
                {stats?.upcoming_retakes ??
                  retakes.filter((r) => r.status === "scheduled" && !r.elapsed).length}
              </strong>
            </p>
            <p>
              Всего задолженностей <strong>{stats?.total_debts ?? 0}</strong>
            </p>
            <p>
              Записано на пересдачи <strong>{stats?.registered_debts ?? 0}</strong>
            </p>
          </div>
        </Card>
        {error && <Alert type="error" message={error} showIcon />}
        <div className={selected ? "teacher-content session-content" : "teacher-content"}>
          <section className="teacher-dates" aria-label="Даты пересдач">
            {children}
          </section>
          <StudentList roster={roster} selected={!!selected} stats={stats} loading={loading} />
        </div>
      </div>
    </>
  );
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
  const groups = [...new Set(roster.map((s) => s.group))].sort();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("Все");
  const [group, setGroup] = useState("Все группы");

  const visible = roster.filter(
    (s) =>
      (group === "Все группы" || s.group === group) &&
      (status === "Все" || s.state === status) &&
      (s.name + " " + (s.fullName ?? "")).toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <section className="debtors">
      <div className="schedule-card-line">
        <h2>{selected ? "Список записанных" : "Список должников"}</h2>
        <span>
          {selected ? (
            <>
              Записалось <b>{count}</b> студентов
            </>
          ) : (
            <>
              Записано <b>{stats?.registered_debts ?? 0}</b> из {stats?.total_debts ?? 0}
            </>
          )}
        </span>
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
            options={["Все", ...new Set(roster.map((s) => s.state))].map((value) => ({
              value,
              label: value,
            }))}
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
      ) : loading ? (
        <div style={{ display: "grid", placeItems: "center", padding: 24 }}>
          <Spin />
        </div>
      ) : (
        <>
          <ul key={search + group + status} tabIndex={0} aria-label="Студенты">
            {visible.map((s) => (
              <li key={s.key}>
                <div>
                  <strong title={s.fullName}>{s.name}</strong>
                  {s.group}
                </div>
                {!selected && (
                  <div>
                    <span>
                      <i style={{ background: statusColors[s.state] ?? colors.unbooked }} />
                      {s.state}
                    </span>
                    {s.state === "Нет допуска" && s.points !== undefined && (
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
