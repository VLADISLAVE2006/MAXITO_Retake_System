import { Card, Tag } from "antd";
import type { CalendarEvent } from "@/api";
import { eventLabel } from "@/pages/useCalendar";
import { type Slot } from "@/schedule";
import { colors } from "@/assets/theme";
import "./LessonCard.scss";

const badges = {
  lecture: ["ЛК", colors.accent],
  practice: ["ПР", colors.booked],
  laboratory: ["ЛАБ", colors.lab],
  retake: ["ПЕР", colors.retake],
  lesson: ["Занятие", colors.accent],
};

export function LessonBadge({ event }: { event?: CalendarEvent }) {
  const [label, color] =
    badges[event?.event_type === "lesson" ? (event.lesson_type ?? "lesson") : "retake"];
  return (
    <Tag variant="solid" color={color} title={event && eventLabel(event)}>
      {label}
    </Tag>
  );
}

export function LessonCard({
  lesson,
  onSelect,
}: {
  lesson: Pick<Slot, "period" | "timeLabel" | "subject" | "room" | "teacher"> & {
    event?: CalendarEvent;
  };
  onSelect?: () => void;
}) {
  return (
    <Card className="lesson-card">
      <div className="card-row lesson-header">
        <LessonBadge event={lesson.event} />
        <Tag variant="filled">{lesson.period} пара</Tag>
        <span className="lesson-time">{lesson.timeLabel}</span>
      </div>
      <h3>
        {onSelect ? (
          <button className="card-action" type="button" onClick={onSelect}>
            {lesson.subject}
          </button>
        ) : (
          lesson.subject
        )}
      </h3>
      <div className="card-row lesson-footer">
        <span>{lesson.room}</span>
        <span>{lesson.teacher}</span>
      </div>
    </Card>
  );
}
