import { Breadcrumb, Button, Card, Tag } from "antd";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import {
  api,
  type AdminDisciplineDetail,
  type ParticipantRead,
  type AdminCalendarRetake as Entry,
} from "@/api";
import { assessmentLabels } from "@/api/assessment";
import { useEffect, useState } from "react";
import { StudentList } from "@/components/teacher/TeacherSubjectView";
import { colors } from "@/assets/theme";
import { formatIsoDateRu, shortName } from "@/schedule";
import { RetakeSession } from "@/components/retakes/RetakeSession";
import "./AdminRetakePage.scss";

export function AdminRetakePage({
  entry,
  rows,
  refresh,
  search,
}: {
  entry: Entry;
  rows: Entry[];
  refresh: () => void;
  search: string;
}) {
  const [detail, setDetail] = useState<AdminDisciplineDetail | null>();
  const [participants, setParticipants] = useState<ParticipantRead[] | null>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.admin
      .discipline(entry.discipline_id, { signal })
      .then(setDetail)
      .catch(() => {
        if (!signal.aborted) setDetail(null);
      });
    if (entry.registered_count > 0) {
      api.admin
        .participants(entry.id, { signal })
        .then(setParticipants)
        .catch(() => {
          if (!signal.aborted) setParticipants(null);
        });
    }
    return () => controller.abort();
  }, [entry.discipline_id, entry.id, entry.registered_count]);
  const roster = (entry.registered_count ? (participants ?? []) : [])
    .filter((p) => p.status !== "cancelled")
    .map((p) => ({
      key: String(p.registration_id),
      name: shortName(p.full_name),
      fullName: p.full_name,
      group: p.group_name,
      state: p.status === "archived" ? "В архиве" : "Записан",
    }));
  const back = "/admin/retakes/schedule" + search;
  const sessions = rows.filter((r) => r.discipline_id === entry.discipline_id);
  const now = Date.now();
  const editable =
    Date.parse(entry.date + "T" + entry.time_slot.start_time + "+03:00") - now >= 86400000;
  const elapsed = Date.parse(entry.date + "T" + entry.time_slot.end_time + "+03:00") <= now;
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
          <Link className="subject-back" to={back} aria-label="К расписанию пересдач">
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
              Назначено пересдач <strong>{sessions.length}</strong>
            </p>
            <p>
              Всего задолженностей <strong>{detail?.debts?.length ?? "—"}</strong>
            </p>
            <p>
              Закрыто задолженностей <strong>{detail?.closed_debts ?? "—"}</strong>
            </p>
          </div>{" "}
        </Card>
        <div className="teacher-content session-content">
          <section className="teacher-dates">
            <RetakeSession
              key={entry.id}
              role="admin"
              selected={selected}
              disciplineRetakes={sessions}
              refresh={refresh}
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
