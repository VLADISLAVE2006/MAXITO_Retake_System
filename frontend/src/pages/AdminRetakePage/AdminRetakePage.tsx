import { SessionLayout } from "@/components/retakes/RetakeSession/SessionLayout";
import { participantRow } from "@/components/retakes/StudentList/participantRow";
import { useAdminSessionDetails } from "./useAdminSessionDetails";
import { Alert, Spin, Breadcrumb, Button, Card, Tag, Modal, Select } from "antd";
import { ArrowLeft } from "lucide-react";
import { EditAssignmentPage } from "../TeacherRetakeAssignmentPage/EditAssignmentPage";
import { Link, useParams, useLocation, useMatch } from "react-router";
import {
  api,
  ApiError,
  type ReplacementTeacher,
  type AdminRetakeResult,
  type AdminCalendarRetake as Entry,
} from "@/api";
import { assessmentLabels } from "@/api/assessment";
import { useEffect, useState } from "react";
import { StudentList } from "@/components/retakes/StudentList";
import { colors } from "@/assets/theme";
import { formatIsoDateRu } from "@/schedule";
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
  const editing = useMatch("/admin/retakes/schedule/:sessionId/edit");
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
  if (editing)
    return (
      <EditAssignmentPage
        admin
        entry={entry}
        onSave={async (data) => {
          await api.admin.updateRetake(id, data);
        }}
      />
    );
  const query = new URLSearchParams(search);
  if (!query.has("date")) query.set("date", entry.date);
  return (
    <>
      {failed && <Alert type="warning" title="Не удалось обновить данные пересдачи" />}
      <SessionDetail
        entry={entry}
        search={"?" + query}
        update={async (updated) => {
          setEntry({
            ...entry,
            ...updated,
            can_edit: false,
            can_cancel: false,
            can_replace_teacher: false,
          });
          try {
            setEntry(await api.admin.retake(id));
            setFailed(false);
          } catch {
            setFailed(true);
          }
        }}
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
  update: (updated: AdminRetakeResult) => Promise<void>;
}) {
  const { detail, participants } = useAdminSessionDetails(entry);
  const roster = (participants ?? []).filter((p) => p.status !== "cancelled").map(participantRow);
  const from = new URLSearchParams(search).get("from");
  const home = "/admin/retakes" + (from === "sessions" || from === "archive" ? "?tab=" + from : "");
  const back = from ? home : "/admin/retakes/schedule" + search;
  const sessions = [
    ...(detail?.retakes ?? [])
      .filter((r) => r.id !== entry.id && r.status === "scheduled")
      .map((r) => ({ ...r, discipline_name: entry.discipline_name })),
    entry,
  ].sort(
    (a, b) => a.date.localeCompare(b.date) || a.time_slot.para_number - b.time_slot.para_number,
  );
  const { elapsed } = entry;
  const cancelled = entry.status === "cancelled";
  const selected = {
    ...entry,
    load_warning: entry.registered_count >= entry.projected_count,
  };
  const title = formatIsoDateRu(entry.date);
  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        items={[
          { title: <Link to={home}>Мои пересдачи</Link> },
          ...(!from ? [{ title: <Link to={back}>Расписание пересдач</Link> }] : []),
          {
            title: (
              <Link
                to={`/admin/retakes/schedule?discipline=${entry.discipline_id}&date=${entry.date}`}
                state={{ disciplineName: entry.discipline_name }}
              >
                {entry.discipline_name}
              </Link>
            ),
          },
          { title },
        ]}
      />
      <div className="subject-page admin-retake">
        <div className="subject-heading">
          <Link
            className="page-back"
            to={back}
            aria-label={from ? "Вернуться к моим пересдачам" : "К расписанию пересдач"}
          >
            <ArrowLeft size={20} />
          </Link>
          <h1>{title}</h1>
        </div>
        <SessionLayout
          key={entry.id}
          overview={
            <>
              {" "}
              <Card className="subject-overview teacher-overview">
                <div className="subject-identity">
                  <div className="subject-meta">
                    <Tag
                      variant="solid"
                      color={cancelled ? colors.blocked : elapsed ? colors.accent : colors.booked}
                    >
                      {cancelled ? "ОТМЕНЕНО" : elapsed ? "ЗАКРЫТО" : "ОТКРЫТО"}
                    </Tag>
                    <Tag variant="filled">{assessmentLabels[entry.assessment_type]}</Tag>
                  </div>
                  <h2>{entry.discipline_name}</h2>
                  <p>Семестры {detail?.semesters?.join(", ") || "—"}</p>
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
                </div>
              </Card>
              {detail === null && (
                <Alert type="warning" title="Не удалось загрузить данные дисциплины" />
              )}
            </>
          }
          students={
            <StudentList
              roster={roster}
              selected
              count={participants ? roster.length : entry.registered_count}
              loading={participants === undefined}
              unavailable={participants === null ? "Список записанных пока недоступен" : undefined}
            />
          }
        >
          {" "}
          <section className="teacher-dates">
            {entry.can_replace_teacher && <ReplaceTeacher entry={entry} update={update} />}
            <RetakeSession
              key={entry.id}
              role="admin"
              selected={selected}
              disciplineRetakes={sessions}
              refresh={(updated) => {
                if (updated?.status === "scheduled") return update(updated);
              }}
              back={back}
            >
              {entry.can_edit && entry.edit_deadline && (
                <p>
                  Изменение и отмена до{" "}
                  {new Date(entry.edit_deadline).toLocaleString("ru", {
                    timeZone: "Europe/Moscow",
                    dateStyle: "short",
                    timeStyle: "short",
                  })}{" "}
                  мск
                </p>
              )}
            </RetakeSession>
          </section>
        </SessionLayout>
      </div>
    </>
  );
}

function ReplaceTeacher({
  entry,
  update,
}: {
  entry: Entry;
  update: (updated: AdminRetakeResult) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [teachers, setTeachers] = useState<ReplacementTeacher[]>();
  const [teacher, setTeacher] = useState<number>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api.admin
      .disciplineTeachers(entry.discipline_id, { signal: controller.signal })
      .then((rows) => setTeachers(rows.filter((t) => t.id !== entry.responsible_teacher_id)))
      .catch(() => {
        if (!controller.signal.aborted) setError("Не удалось загрузить список преподавателей");
      });
    return () => controller.abort();
  }, [open, entry.discipline_id, entry.responsible_teacher_id]);
  async function save() {
    if (!teacher) return;
    setSaving(true);
    try {
      const result = await api.admin.updateRetake(entry.id, { responsible_teacher_id: teacher });
      setOpen(false);
      await update(result);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Не удалось заменить преподавателя");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
          setTeachers(undefined);
          setError("");
          setTeacher(undefined);
        }}
      >
        Заменить преподавателя
      </Button>
      <Modal
        title="Замена преподавателя"
        open={open}
        onCancel={() => {
          if (!saving) setOpen(false);
        }}
        onOk={save}
        okText="Заменить"
        cancelText="Отмена"
        confirmLoading={saving}
        okButtonProps={{ disabled: !teacher }}
      >
        <p>Сейчас назначен {shortName(entry.teacher_name)}</p>
        <Select
          aria-label="Новый преподаватель"
          style={{ width: "100%" }}
          loading={!teachers && !error}
          disabled={saving}
          value={teacher}
          onChange={setTeacher}
          placeholder="Выберите преподавателя"
          options={teachers?.map((t) => ({ label: t.full_name, value: t.id }))}
          notFoundContent="Нет других преподавателей"
        />
        {error && <Alert type="error" title={error} />}
      </Modal>
    </>
  );
}
