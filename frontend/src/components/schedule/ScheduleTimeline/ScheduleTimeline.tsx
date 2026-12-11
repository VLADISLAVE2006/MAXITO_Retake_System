import { Fragment } from "react";
import { Empty } from "antd";
import { lessons, periods, type Lesson, type Slot } from "../../../schedule";
import { LessonCard } from "../LessonCard";
import { ScheduleBreak } from "../ScheduleBreak";
import { ScheduleDateNavigation } from "../ScheduleDateNavigation";
import "./ScheduleTimeline.scss";

const scheduleDays = [13, 14, 15, 16, 17, 18, 19];

const minutes = (clock: string) => {
  const [hours, mins] = clock.split(":").map(Number);
  return hours * 60 + mins;
};

export function ScheduleTimeline({
  day,
  entries,
  dates = scheduleDays,
  onDay,
  onSlot,
}: {
  day: number;
  entries: Slot[];
  onDay: (day: number) => void;
  dates?: number[];
  onSlot?: (slot: Slot) => void;
}) {
  const items: (Lesson | Slot)[] = [
    ...(lessons[day] ?? []),
    ...entries.filter((slot) => slot.day === day),
  ];
  const groups = [...new Set(items.map(({ period }) => period))].sort((a, b) => a - b);

  return (
    <section className="schedule-timeline" aria-label="Занятия и пересдачи на выбранную дату">
      <ScheduleDateNavigation dates={dates} day={day} onDay={onDay} />
      {groups.length === 0 && (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="На этот день занятий нет" />
      )}
      {groups.map((period, index) => {
        const previous = groups[index - 1];
        const gap = previous ? minutes(periods[period][0]) - minutes(periods[previous][1]) : 0;
        const row = items.filter((item) => item.period === period);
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
                  key={"id" in lesson ? lesson.id : lesson.subject}
                  lesson={lesson}
                  onSelect={onSlot && "id" in lesson ? () => onSlot(lesson) : undefined}
                />
              ))}
            </div>
          </Fragment>
        );
      })}
    </section>
  );
}
