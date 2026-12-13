import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { Alert, Button, Input, Modal, Progress, Select, Space, Tag } from "antd";
import { ApiError, api, type ReplacementTeacher, type TeacherRetakeRead } from "@/api";
import { formatTimeSlot, useSession } from "@/api/session";
import { colors } from "@/assets/theme";
import { useTeacherContext } from "@/components/teacher/TeacherRetakesLayout";
import { TeacherSubjectView } from "@/components/teacher/TeacherSubjectView";
import { formatIsoDateRu } from "@/schedule";
import "./TeacherRetakePage.scss";

function SessionInfo({ slot, all }: { slot: TeacherRetakeRead; all: TeacherRetakeRead[] }) {
  const [open, setOpen] = useState(false);
  const short = new Date(`${slot.date}T00:00:00Z`)
    .toLocaleDateString("ru", { day: "numeric", month: "short", timeZone: "UTC" })
    .replace(/\.$/, "");
  const isClosed = slot.status === "cancelled" || slot.elapsed;

  return (
    <section className="session-info">
      <div className="subject-meta">
        <Tag variant="solid" color={isClosed ? colors.accent : colors.booked}>
          {slot.status === "cancelled" ? "ОТМЕНЕНО" : slot.elapsed ? "ЗАКРЫТО" : "ОТКРЫТО"}
        </Tag>
        <Tag variant="filled">{slot.time_slot.para_number} пара</Tag>
      </div>
      <h2>{formatIsoDateRu(slot.date)}</h2>
      <p>
        Дата пересдачи {all.findIndex((item) => item.id === slot.id) + 1} из {all.length}
      </p>
      <div className="course-totals">
        <p>
          Время <strong>{formatTimeSlot(slot.time_slot)}</strong>
        </p>
        <p>
          Пара <strong>{slot.time_slot.para_number} пара</strong>
        </p>
        <p>
          Аудитория <strong>{slot.aud_number}</strong>
        </p>
        <p>
          Преподаватель <strong>{slot.teacher_name}</strong>
        </p>
      </div>
      <div className="schedule-card-line">
        Загруженность
        <strong>
          {slot.registered_count} из {slot.projected_count}
        </strong>
      </div>
      <Progress
        percent={Math.min(100, (slot.registered_count / slot.projected_count) * 100)}
        showInfo={false}
        size={["100%", 8]}
        strokeColor={slot.load_warning ? colors.blocked : colors.accent}
      />
      <Button onClick={() => setOpen(true)}>Расписание на {short}</Button>
      <Modal
        title={`Расписание на ${formatIsoDateRu(slot.date)}`}
        open={open}
        footer={null}
        onCancel={() => setOpen(false)}
      >
        {all
          .filter((s) => s.date === slot.date && s.status === "scheduled")
          .map((s) => (
            <p className="schedule-card-line" key={s.id}>
              <strong>{formatTimeSlot(s.time_slot)}</strong>
              {s.discipline_name}
              <span>{s.aud_number}</span>
            </p>
          ))}
      </Modal>
    </section>
  );
}

export function TeacherRetakePage() {
  const { sessionId, subjectId } = useParams();
  const navigate = useNavigate();
  const { timeSlots } = useSession();
  const { disciplines, retakes, refresh } = useTeacherContext();

  const discipline = disciplines.find((d) => d.id === Number(subjectId));
  const disciplineRetakes = retakes.filter((r) => r.discipline_id === Number(subjectId));
  const selected = disciplineRetakes.find((s) => s.id === Number(sessionId));

  const [editing, setEditing] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editSlotId, setEditSlotId] = useState<number>();
  const [teachers, setTeachers] = useState<ReplacementTeacher[]>([]);
  const [replacementId, setReplacementId] = useState<number>();

  if (!discipline || !selected) {
    return <Navigate to={`/teacher/retakes/${subjectId}`} replace />;
  }

  async function openReplaceModal() {
    setError(null);
    setReplacing(true);
    try {
      const list = await api.teacher.replacementTeachers(discipline!.id);
      setTeachers(list.filter((t) => t.id !== selected!.responsible_teacher_id));
      setReplacementId(undefined);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось загрузить преподавателей");
    }
  }

  async function handleReplace() {
    if (!replacementId) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.teacher.updateRetake(selected!.id, { responsible_teacher_id: replacementId });
      await refresh();
      setReplacing(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось заменить преподавателя");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelRetake() {
    setSubmitting(true);
    setError(null);
    try {
      await api.teacher.cancelRetake(selected!.id);
      await refresh();
      setCancelling(false);
      void navigate(`/teacher/retakes/${discipline!.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось отменить пересдачу");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <TeacherSubjectView discipline={discipline} retakes={disciplineRetakes} selected={selected}>
        <Space orientation="vertical" style={{ width: "100%" }} size="small">
          {selected.can_edit && (
            <Button
              type="primary"
              block
              onClick={() => {
                setEditSlotId(selected.time_slot.id);
                setError(null);
                setEditing(true);
              }}
            >
              Изменить пересдачу
            </Button>
          )}
          {selected.can_replace_teacher && (
            <Button block onClick={() => void openReplaceModal()}>
              Заменить преподавателя
            </Button>
          )}
          {selected.can_cancel && (
            <Button danger block onClick={() => setCancelling(true)}>
              Отменить пересдачу
            </Button>
          )}
        </Space>
        <SessionInfo slot={selected} all={disciplineRetakes} />
      </TeacherSubjectView>

      <Modal
        title="Изменить пересдачу"
        open={editing}
        destroyOnHidden
        onCancel={() => setEditing(false)}
        footer={null}
      >
        <form
          className="add-date"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const date = String(data.get("date") ?? "");
            const audNumber = String(data.get("aud_number") ?? "").trim();
            const projectedCount = Number(data.get("projected_count"));
            const timeSlotId = editSlotId ?? selected.time_slot.id;
            if (!date || !audNumber || !projectedCount) return;

            setSubmitting(true);
            setError(null);
            api.teacher
              .updateRetake(selected.id, {
                date,
                time_slot_id: timeSlotId,
                aud_number: audNumber,
                projected_count: projectedCount,
              })
              .then(async () => {
                await refresh();
                setEditing(false);
              })
              .catch((err) => {
                setError(err instanceof ApiError ? err.message : "Не удалось обновить пересдачу");
              })
              .finally(() => setSubmitting(false));
          }}
        >
          <label>
            Дата
            <Input type="date" name="date" defaultValue={selected.date} required />
          </label>
          <label>
            Пара
            <Select
              value={editSlotId ?? selected.time_slot.id}
              onChange={setEditSlotId}
              options={timeSlots.map((slot) => ({
                value: slot.id,
                label: `${slot.para_number} пара (${formatTimeSlot(slot)})`,
              }))}
            />
          </label>
          <label>
            Аудитория
            <Input name="aud_number" defaultValue={selected.aud_number} required maxLength={100} />
          </label>
          <label>
            Вместимость
            <Input
              type="number"
              name="projected_count"
              defaultValue={selected.projected_count}
              min={1}
              required
            />
          </label>
          {error && <Alert type="error" message={error} showIcon />}
          <Button type="primary" htmlType="submit" loading={submitting}>
            Сохранить
          </Button>
        </form>
      </Modal>

      <Modal
        title="Заменить преподавателя"
        open={replacing}
        onCancel={() => setReplacing(false)}
        okText="Заменить"
        cancelText="Отмена"
        okButtonProps={{ disabled: !replacementId, loading: submitting }}
        onOk={() => void handleReplace()}
      >
        {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 12 }} />}
        <Select
          style={{ width: "100%" }}
          placeholder="Выберите преподавателя"
          value={replacementId}
          onChange={setReplacementId}
          options={teachers.map((t) => ({ value: t.id, label: t.full_name }))}
        />
      </Modal>

      <Modal
        title="Отменить пересдачу?"
        open={cancelling}
        onCancel={() => setCancelling(false)}
        okText="Отменить пересдачу"
        cancelText="Назад"
        okButtonProps={{ danger: true, loading: submitting }}
        onOk={() => void handleCancelRetake()}
      >
        {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 12 }} />}
        <p>Все активные записи студентов на эту дату будут отменены.</p>
      </Modal>
    </>
  );
}
