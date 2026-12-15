import { Button } from "antd";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDaysIso, formatShortIsoDate } from "@/schedule";
import "./ScheduleDateNavigation.scss";

export function ScheduleDateNavigation({
  day,
  onDay,
}: {
  day: string;
  onDay: (day: string) => void;
}) {
  const previous = addDaysIso(day, -1),
    next = addDaysIso(day, 1);
  return (
    <div className="date-nav" role="group" aria-label="Выбор даты">
      <Button
        type="text"
        aria-label="Предыдущий день"
        icon={<ChevronLeft size={18} aria-hidden="true" />}
        onClick={() => onDay(previous)}
      />
      {[previous, day, next].map((date) => (
        <Button type="text" key={date} aria-pressed={date === day} onClick={() => onDay(date)}>
          {formatShortIsoDate(date).slice(0, 5)}
        </Button>
      ))}
      <Button
        type="text"
        aria-label="Следующий день"
        icon={<ChevronRight size={18} aria-hidden="true" />}
        onClick={() => onDay(next)}
      />
    </div>
  );
}
