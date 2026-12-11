import { CircleAlert } from "lucide-react";
import "./ScheduleBreak.scss";

export function ScheduleBreak({ label, long = false }: { label: string; long?: boolean }) {
  return (
    <div className="schedule-card-line schedule-break">
      <span>Перерыв</span>
      <span>
        {long && <CircleAlert size={14} aria-hidden="true" />}
        {label}
      </span>
    </div>
  );
}
