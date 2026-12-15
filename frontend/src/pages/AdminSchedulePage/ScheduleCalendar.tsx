import { Button } from "antd";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AdminCalendarRetake as Entry } from "@/api";
const weekdays = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
function monday(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
}
export function ScheduleCalendar({
  day,
  select,
  entries,
}: {
  day: Date;
  select: (d: Date) => void;
  entries: Entry[];
}) {
  const year = day.getFullYear(),
    month = day.getMonth();
  const start = monday(new Date(year, month, 1));
  const term = monday(new Date(month < 8 ? year - 1 : year, 8, 1));
  const week = 1 + Math.round((+monday(day) - +term) / 604800000);
  const counts = new Map<string, number>();
  for (const e of entries) counts.set(e.date, (counts.get(e.date) ?? 0) + 1);
  return (
    <div className="admin-month">
      <div className="month-bar">
        <Button
          type="text"
          aria-label="Предыдущий месяц"
          icon={<ChevronLeft size={17} />}
          onClick={() => select(new Date(year, month - 1, 1))}
        />
        <strong>
          {day.toLocaleDateString("ru", { month: "long" })} {year}
        </strong>
        <Button
          type="text"
          aria-label="Следующий месяц"
          icon={<ChevronRight size={17} />}
          onClick={() => select(new Date(year, month + 1, 1))}
        />
        <span>{week} неделя</span>
        <b>{day.toLocaleDateString("ru-RU")}</b>
      </div>
      <div className="month-grid">
        {weekdays.map((w) => (
          <span key={w}>{w}</span>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
          const key = d.toLocaleDateString("sv-SE"),
            count = counts.get(key) ?? 0;
          return (
            <button
              key={key}
              type="button"
              className={d.getMonth() !== month ? "outside" : ""}
              aria-pressed={key === day.toLocaleDateString("sv-SE")}
              aria-label={d.toLocaleDateString("ru-RU") + ", пересдач " + count}
              onClick={() => select(d)}
            >
              <span>{d.getDate()}</span>
              <small>
                {Array.from({ length: Math.min(count, 5) }, (_, n) => (
                  <i key={n} />
                ))}
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
