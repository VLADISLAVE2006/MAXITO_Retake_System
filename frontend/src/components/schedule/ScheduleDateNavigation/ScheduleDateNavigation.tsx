import { Button } from "antd";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { shortDate } from "@/schedule";
import "./ScheduleDateNavigation.scss";

const dates = Array.from({ length: 31 }, (_, index) => index + 1);

export function ScheduleDateNavigation({
  day,
  onDay,
}: {
  day: number;
  onDay: (day: number) => void;
}) {
  const index = dates.indexOf(day);
  const previous = dates[index - 1];
  const next = dates[index + 1];
  const start = Math.max(0, Math.min(index - 1, dates.length - 3));

  return (
    <div className="date-nav" role="group" aria-label="Выбор даты">
      <Button
        type="text"
        disabled={previous === undefined}
        aria-label="Предыдущий день"
        icon={<ChevronLeft size={18} aria-hidden="true" />}
        onClick={() => onDay(previous)}
      />
      {dates.slice(start, start + 3).map((date) => (
        <Button type="text" key={date} aria-pressed={date === day} onClick={() => onDay(date)}>
          {shortDate(date)}
        </Button>
      ))}
      <Button
        type="text"
        disabled={next === undefined}
        aria-label="Следующий день"
        icon={<ChevronRight size={18} aria-hidden="true" />}
        onClick={() => onDay(next)}
      />
    </div>
  );
}
