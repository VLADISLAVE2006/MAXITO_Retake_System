import { SessionLayout } from "@/components/retakes/RetakeSession/SessionLayout";
import { MobileTabs } from "@/components/layout/MobileTabs";
import { useMobileLayout } from "@/components/layout/useMobileLayout";
import { StudentList, type StudentRow } from "@/components/retakes/StudentList";
import { participantRow } from "@/components/retakes/StudentList/participantRow";
import { useTeacherSubjectData } from "./useTeacherSubjectData";
import type { ReactNode } from "react";
import type { DisciplineRead, TeacherRetakeRead } from "@/api";
import { useTeacherRetakePaths } from "@/components/teacher/useTeacherRetakePaths";
import { Link } from "react-router";
import { ArrowLeft } from "lucide-react";
import { Alert, Breadcrumb, Card, Tag } from "antd";
import { colors } from "@/assets/theme";
import { assessmentLabels } from "@/api/assessment";
import { formatIsoDateRu } from "@/schedule";
import "@/pages/SubjectPage/SubjectPage.scss";
import "@/components/retakes/SubjectOverview/SubjectOverview.scss";
import "./TeacherSubjectView.scss";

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
  const { home, subject, back } = useTeacherRetakePaths();
  const { debtors, stats, participants, loading, error } = useTeacherSubjectData(
    discipline.id,
    selected?.id,
  );
  const roster: StudentRow[] = selected
    ? participants
        .filter((p) => p.status !== "cancelled" || selected.status === "cancelled")
        .map(participantRow)
    : debtors.map((d) => ({
        key: String(d.debt_id),
        name: d.full_name,
        group: d.group_name,
        state: !d.eligible ? "blocked" : d.registered ? "registered" : "unregistered",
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
  const mobile = useMobileLayout();

  const overview = (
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
  );
  const dates = (
    <section className="teacher-dates" aria-label="Даты пересдач">
      {children}
    </section>
  );
  const list = (
    <StudentList roster={roster} selected={!!selected} stats={stats} loading={loading} />
  );
  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        items={[
          { title: <Link to={home}>Мои пересдачи</Link> },
          ...(selected
            ? [
                { title: <Link to={subject}>{discipline.name}</Link> },
                { title: formatIsoDateRu(selected.date) },
              ]
            : [{ title: discipline.name }]),
        ]}
      />
      <div className="subject-page">
        <div className="subject-heading">
          <Link
            className="page-back"
            to={back}
            aria-label={back === subject ? "К дисциплине" : "К моим пересдачам"}
          >
            <ArrowLeft size={20} />
          </Link>
          <h1>{selected ? formatIsoDateRu(selected.date) : discipline.name}</h1>
        </div>

        {error && <Alert type="error" message={error} showIcon />}
        {selected ? (
          <SessionLayout key={selected.id} overview={overview} students={list}>
            {dates}
          </SessionLayout>
        ) : mobile ? (
          <MobileTabs
            defaultActiveKey="dates"
            items={[
              { key: "info", label: "Информация", children: overview },
              { key: "dates", label: "Даты", children: dates },
              { key: "debts", label: "Должники", children: list },
            ]}
          />
        ) : (
          <>
            {overview}
            <div className="teacher-content">
              {dates}
              {list}
            </div>
          </>
        )}
      </div>
    </>
  );
}
