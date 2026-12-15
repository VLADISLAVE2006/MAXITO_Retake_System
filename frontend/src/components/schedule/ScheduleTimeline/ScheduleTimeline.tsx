import { Fragment } from "react";
import { Empty } from "antd";
import { type Slot } from "@/schedule";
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
  const items = entries.filter((s) => s.date === day);
  const groups = [...new Set(items.map(({ period }) => period))].sort((a, b) => a - b);

  return (
    <section className="schedule-timeline" aria-label="Пересдачи на выбранную дату">
      <ScheduleDateNavigation day={day} onDay={onDay} />
      {groups.length === 0 && (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="На этот день пересдач нет" />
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
                  key={lesson.debtId + "-" + lesson.id}
                  lesson={lesson}
                  onSelect={onSlot ? () => onSlot(lesson) : undefined}
                />
              ))}
            </div>
          </Fragment>
        );
      })}
    </section>
  );
}
