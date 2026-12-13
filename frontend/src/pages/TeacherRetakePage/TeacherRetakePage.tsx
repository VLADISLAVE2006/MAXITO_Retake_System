import { useTeacherRetakes, disciplines, past, label, type TeacherDate } from "@/teacherRetakes";
import { TeacherSubjectView } from "@/components/teacher/TeacherSubjectView";
import { useState } from "react";
import { useParams, Navigate } from "react-router";
import { Button, Input, Progress, Tag, Modal } from "antd";
import { colors } from "@/assets/theme";
import { periods } from "@/schedule";
import "./TeacherRetakePage.scss";
const time = (period: number) => periods[period].join(" - ");
function SessionInfo({
  slot,
  all,
  subject,
}: {
  slot: TeacherDate;
  all: TeacherDate[];
  subject: string;
}) {
  const [open, setOpen] = useState(false);
  const short = new Date(slot.date)
    .toLocaleDateString("ru", { day: "numeric", month: "short" })
    .replace(/\.$/, "");
  return (
    <section className="session-info">
      <div className="subject-meta">
        <Tag variant="solid" color={slot === past ? colors.accent : colors.booked}>
          {slot === past ? "ЗАКРЫТО" : "ОТКРЫТО"}
        </Tag>
        <Tag variant="filled">{slot.period} пара</Tag>
      </div>
      <h2>{label(slot.date)}</h2>
      <p>
        Дата пересдачи {all.indexOf(slot) + 1} из {all.length}
      </p>
      <div className="course-totals">
        <p>
          Время <strong>{time(slot.period)}</strong>
        </p>
        <p>
          Пара <strong>{slot.period} пара</strong>
        </p>
        <p>
          Аудитория <strong>{slot.room}</strong>
        </p>
        <p>
          Корпус <strong>В-78</strong>
        </p>
      </div>
      <div className="schedule-card-line">
        Загруженность
        <strong>
          {slot.count} из {slot.capacity}
        </strong>
      </div>
      <Progress
        percent={(slot.count / slot.capacity) * 100}
        showInfo={false}
        size={["100%", 8]}
        strokeColor={colors.accent}
      />
      <Button onClick={() => setOpen(true)}>Расписание на {short}</Button>
      <Modal
        title={"Расписание на " + label(slot.date)}
        open={open}
        footer={null}
        onCancel={() => setOpen(false)}
      >
        {all
          .filter((s) => s.date === slot.date)
          .map((s) => (
            <p className="schedule-card-line" key={s.id}>
              <strong>{time(s.period)}</strong>
              {subject}
              <span>{s.room}</span>
            </p>
          ))}
      </Modal>
    </section>
  );
}

export function TeacherRetakePage() {
  const { sessionId, subjectId } = useParams();
  const { dates, index, save } = useTeacherRetakes();
  const slots = dates[index];
  const { subject, students } = disciplines[index];
  const all = students === 30 || slots.some((s) => s.count) ? [past, ...slots] : slots;
  const selected = all.find((s) => s.id === sessionId);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  if (!selected) return <Navigate to={"/teacher/retakes/" + subjectId} replace />;
  return (
    <>
      <TeacherSubjectView selected={selected}>
        {selected !== past && (
          <Button
            type="primary"
            onClick={() => {
              setEditing(true);
              setError("");
            }}
          >
            Изменить пересдачу
          </Button>
        )}
        <SessionInfo slot={selected} all={all} subject={subject} />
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
            const date = data.get("date");
            const room = data.get("room");
            if (typeof date !== "string" || typeof room !== "string" || !room.trim()) return;
            const period = Number(data.get("period"));
            if (slots.some((s) => s !== selected && s.date === date && s.period === period)) {
              setError("На эту пару уже назначена пересдача");
              return;
            }
            save(index, { ...selected, date, period, room: room.trim() });
            setEditing(false);
          }}
        >
          <label>
            Дата
            <Input type="date" name="date" defaultValue={selected.date} min="2026-12-13" required />
          </label>
          <label>
            Пара
            <Input
              name="period"
              type="number"
              min={1}
              max={6}
              defaultValue={selected.period}
              required
            />
          </label>
          <label>
            Аудитория
            <Input
              name="room"
              defaultValue={selected.room}
              required
              pattern=".*\S.*"
              maxLength={24}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <Button type="primary" htmlType="submit">
            Сохранить
          </Button>
        </form>
      </Modal>
    </>
  );
}
