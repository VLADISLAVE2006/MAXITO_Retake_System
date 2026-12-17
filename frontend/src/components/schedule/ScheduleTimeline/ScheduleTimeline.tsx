import { Fragment } from "react";
import { useCalendar } from "@/pages/useCalendar";
import { shortName } from "@/utils/shortName";
import { Alert, Button, Empty, Spin } from "antd";
import { formatTimeSlot, type Slot } from "@/schedule";
import { LessonCard } from "../LessonCard";
import { ScheduleBreak } from "../ScheduleBreak";
import { ScheduleDateNavigation } from "../ScheduleDateNavigation";
import "./ScheduleTimeline.scss";

const minutes = (clock: string) => {
  const [hours, mins] = clock.split(":").map(Number);
  return hours * 60 + mins;
};

export function ScheduleTimeline({
  day,
  entries,
  onDay,
  onSlot,
}: {
  day: string;
  entries: Slot[];
  onDay: (day: string) => void;
  onSlot?: (slot: Slot) => void;
}) {
  const calendar = useCalendar("student", day, day);
  const lessons = calendar.events
    .filter((e) => e.event_type === "lesson" && e.date === day)
    .map((e) => ({
      id: e.id,
      event: e,
      period: e.time_slot.para_number,
      timeLabel: formatTimeSlot(e.time_slot),
      subject: e.discipline_name,
      room: e.aud_number,
      teacher: shortName(e.teacher_name),
    }));
  const items = [...entries.filter((s) => s.date === day), ...lessons];
  const groups = [...new Set(items.map(({ period }) => period))].sort((a, b) => a - b);

  return (
    <section className="schedule-timeline" aria-label="Расписание на выбранную дату">
      <ScheduleDateNavigation day={day} onDay={onDay} />
      {calendar.loading && <Spin />}
      {calendar.failed && (
        <Alert
          type="warning"
          title="Не удалось загрузить занятия группы"
          action={<Button onClick={calendar.retry}>Повторить</Button>}
        />
      )}
      {!calendar.loading && !calendar.failed && groups.length === 0 && (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="На этот день нет занятий и пересдач"
        />
      )}
      {groups.map((period, index) => {
        const previous = groups[index - 1];
        const before = items.find((i) => i.period === previous);
        const row = items.filter((item) => item.period === period);
        const gap = before
          ? minutes(row[0].timeLabel.split("–")[0]) - minutes(before.timeLabel.split("–")[1])
          : 0;
        return (
          <Fragment key={period}>
            {gap > 0 && (
              <ScheduleBreak
                long={gap >= 60}
                label={gap >= 60 ? `${Math.floor(gap / 60)} ч ${gap % 60} мин` : `${gap} мин`}
              />
            )}
            <div className={row.length > 1 ? "lesson-row overlap" : "lesson-row"}>
              {row.map((lesson) => (
                <LessonCard
                  key={"debtId" in lesson ? lesson.debtId + "-" + lesson.id : "lesson-" + lesson.id}
                  lesson={lesson}
                  onSelect={onSlot && "debtId" in lesson ? () => onSlot(lesson) : undefined}
                />
              ))}
            </div>
          </Fragment>
        );
      })}
    </section>
  );
}
