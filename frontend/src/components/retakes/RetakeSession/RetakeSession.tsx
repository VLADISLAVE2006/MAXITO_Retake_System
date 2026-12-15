import { useState } from "react";
import { Alert, Button, Modal, Progress, Tag } from "antd";
import type { AdminRetakeResult, TeacherRetakeRead } from "@/api";
import { colors } from "@/assets/theme";
import { EditRetakeModal } from "./EditRetakeModal";
import { useRetakeActions } from "./useRetakeActions";
import { formatTimeSlot, formatIsoDateRu } from "@/schedule";
import { shortName } from "@/utils/shortName";
import "./RetakeSession.scss";

type Session = Pick<AdminRetakeResult, "id" | "date" | "time_slot" | "aud_number" | "status"> & {
  discipline_name: string;
};
type Selected = AdminRetakeResult &
  Session & { building?: string | null } & Pick<
    TeacherRetakeRead,
    "elapsed" | "can_cancel" | "can_edit" | "load_warning"
  >;
function SessionInfo({ slot, all }: { slot: Selected; all: Session[] }) {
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
          Преподаватель <strong title={slot.teacher_name}>{shortName(slot.teacher_name)}</strong>
        </p>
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
          Корпус <strong>{slot.building || "—"}</strong>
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

export function RetakeSession({
  selected,
  disciplineRetakes,
  refresh,
  back,
  role,
}: {
  selected: Selected;
  disciplineRetakes: Session[];
  refresh: (updated: AdminRetakeResult) => Promise<void> | void;
  back: string;
  role: "admin" | "teacher";
}) {
  const {
    editing,
    setEditing,
    cancelling,
    setCancelling,
    submitting,
    error,
    setError,
    handleCancelRetake,
    updateRetake,
  } = useRetakeActions(selected, role, refresh, back);
  return (
    <>
      {(selected.can_edit || selected.can_cancel) && (
        <div className="session-actions">
          {selected.can_edit && (
            <Button
              type="primary"
              block
              onClick={() => {
                setError(null);
                setEditing(true);
              }}
            >
              Изменить пересдачу
            </Button>
          )}
          {selected.can_cancel && (
            <Button
              className="session-cancel"
              onClick={() => {
                setError(null);
                setCancelling(true);
              }}
            >
              Отменить
            </Button>
          )}
        </div>
      )}
      <SessionInfo slot={selected} all={disciplineRetakes} />

      {editing && (
        <EditRetakeModal
          selected={selected}
          close={() => setEditing(false)}
          submitting={submitting}
          error={error}
          updateRetake={updateRetake}
        />
      )}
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
