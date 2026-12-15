import { participantRow } from "@/components/retakes/StudentList/participantRow";
import { useAdminSessionDetails } from "./useAdminSessionDetails";
import { Alert, Spin, Breadcrumb, Button, Card, Tag } from "antd";
import { ArrowLeft } from "lucide-react";
import { Link, useParams, useLocation } from "react-router";
import { api, type AdminRetakeResult, type AdminCalendarRetake as Entry } from "@/api";
import { assessmentLabels } from "@/api/assessment";
import { useEffect, useState } from "react";
import { StudentList } from "@/components/retakes/StudentList";
import { colors } from "@/assets/theme";
import { hasElapsed, formatIsoDateRu } from "@/schedule";
import { shortName } from "@/utils/shortName";
import { RetakeSession } from "@/components/retakes/RetakeSession";
import "@/pages/SubjectPage/SubjectPage.scss";
import "@/components/retakes/SubjectOverview/SubjectOverview.scss";
import "@/components/teacher/TeacherSubjectView.scss";
import "./AdminRetakePage.scss";

export function AdminRetakePage() {
  const { sessionId } = useParams();
  const { state, search } = useLocation();
  const id = Number(sessionId);
  return (
    <AdminSession
      key={id}
      id={id}
      initial={state?.entry?.id === id ? state.entry : undefined}
      search={search}
    />
  );
}
function AdminSession({ id, initial, search }: { id: number; initial?: Entry; search: string }) {
  const [entry, setEntry] = useState(initial);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.admin
      .retake(id, { signal })
      .then((value) => {
        if (!signal.aborted) setEntry((old) => (old === initial ? value : old));
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [id, initial]);
  if (failed && !entry)
    return (
      <Alert
        type="error"
        title="Не удалось загрузить пересдачу"
        action={<Link to={"/admin/retakes/schedule" + search}>К расписанию</Link>}
      />
    );
  if (!entry) return <Spin />;
  const query = new URLSearchParams(search);
  if (!query.has("date")) query.set("date", entry.date);
  return (
    <>
      {failed && <Alert type="warning" title="Не удалось обновить данные пересдачи" />}
      <SessionDetail
        entry={entry}
        search={"?" + query}
        update={(updated) => setEntry({ ...entry, ...updated })}
      />
    </>
  );
}
function SessionDetail({
  entry,
  search,
  update,
}: {
  entry: Entry;
  search: string;
  update: (updated: AdminRetakeResult) => void;
}) {
  const { detail, participants } = useAdminSessionDetails(entry);
  const roster = (entry.registered_count ? (participants ?? []) : [])
    .filter((p) => p.status !== "cancelled")
    .map((p) => ({
      ...participantRow(p),
      name: shortName(p.full_name),
      fullName: p.full_name,
    }));
  const back = "/admin/retakes/schedule" + search;
  const sessions = [
    ...(detail?.retakes ?? [])
      .filter((r) => r.id !== entry.id && r.status === "scheduled")
      .map((r) => ({ ...r, discipline_name: entry.discipline_name })),
    entry,
  ].sort(
    (a, b) => a.date.localeCompare(b.date) || a.time_slot.para_number - b.time_slot.para_number,
  );
  const now = Date.now();
  const editable =
    entry.status === "scheduled" &&
    Date.parse(entry.date + "T" + entry.time_slot.start_time + "+03:00") - now >= 86400000;
  const elapsed = hasElapsed(entry, now);
  const selected = {
    ...entry,
    elapsed,
    can_edit: editable,
    can_cancel: editable,
    load_warning: entry.registered_count >= entry.projected_count,
  };
  const title = formatIsoDateRu(entry.date);
  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        items={[
          { title: <Link to="/admin/retakes">Мои пересдачи</Link> },
          { title: <Link to={back}>Расписание пересдач</Link> },
          { title },
        ]}
      />
      <div className="subject-page admin-retake">
        <div className="subject-heading">
          <Link className="page-back" to={back} aria-label="К расписанию пересдач">
            <ArrowLeft size={20} />
          </Link>
          <h1>{title}</h1>
        </div>
        <Card className="subject-overview teacher-overview">
          <div className="subject-identity">
            <div className="subject-meta">
              <Tag variant="solid" color={elapsed ? colors.accent : colors.booked}>
                {elapsed ? "ЗАКРЫТО" : "ОТКРЫТО"}
              </Tag>
              <Tag variant="filled">{assessmentLabels[entry.assessment_type]}</Tag>
            </div>
            <h2>{entry.discipline_name}</h2>
            <p>Семестр {detail?.semester ? detail.semester + " из 2" : "—"}</p>
            <Button
              disabled={!detail?.sdo_url}
              href={detail?.sdo_url ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
            >
              Курс в СДО
            </Button>
          </div>
          <div className="course-groups">
            Учебные группы<p>{entry.groups.map((g) => g.name).join(", ") || "Нет данных"}</p>
          </div>
          <div className="course-totals">
            <p>
              Назначено пересдач <strong>{detail ? sessions.length : "—"}</strong>
            </p>
            <p>
              Всего задолженностей <strong>{detail?.debts?.length ?? "—"}</strong>
            </p>
            <p>
              Закрыто задолженностей <strong>{detail?.closed_debts ?? "—"}</strong>
            </p>
          </div>{" "}
        </Card>
        {detail === null && <Alert type="warning" title="Не удалось загрузить данные дисциплины" />}
        <div className="teacher-content session-content">
          <section className="teacher-dates">
            <RetakeSession
              key={entry.id}
              role="admin"
              selected={selected}
              disciplineRetakes={sessions}
              refresh={(updated) => {
                if (updated?.status === "scheduled") update(updated);
              }}
              back={back}
            />
          </section>
          <StudentList
            roster={roster}
            selected
            count={entry.registered_count}
            loading={entry.registered_count > 0 && participants === undefined}
            unavailable={
              entry.registered_count > 0 && participants === null
                ? "Список записанных пока недоступен"
                : undefined
            }
          />
        </div>
      </div>
    </>
  );
}
