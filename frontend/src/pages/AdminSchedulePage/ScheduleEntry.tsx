import { Link, useLocation } from "react-router";
import { Users } from "lucide-react";
import { formatTimeSlot } from "@/schedule";
import { shortName } from "@/utils/shortName";
import type { AdminCalendarRetake as Entry } from "@/api";
import { assessmentLabels } from "@/api/assessment";
export function ScheduleEntry({
  entry: e,
  position,
  total,
}: {
  entry: Entry;
  position: number;
  total: number;
}) {
  const { search } = useLocation();
  const groups = e.groups.map((g) => g.name);
  const extra = groups.length - 2;
  return (
    <article className="admin-entry">
      <div className="card-row">
        <span className={e.assessment_type}>{assessmentLabels[e.assessment_type]}</span>
        <span>
          Дата {position}/{total}
        </span>
        <aside className="card-row">
          <Users size={16} /> {e.registered_count}/{e.projected_count}
        </aside>
      </div>
      <h2>
        <Link
          className="card-action"
          to={"/admin/retakes/schedule/" + e.id + search}
          state={{ entry: e }}
          aria-label={e.discipline_name + ", " + formatTimeSlot(e.time_slot) + ", " + e.aud_number}
        >
          {e.discipline_name}
        </Link>
      </h2>
      {groups.length > 1 && (
        <p title={groups.join(", ")}>
          {groups.slice(0, 2).join(", ")}
          {extra > 0 &&
            " и ещё " +
              extra +
              " " +
              {
                one: "группа",
                few: "группы",
                many: "групп",
                other: "групп",
                zero: "групп",
                two: "группы",
              }[new Intl.PluralRules("ru").select(extra)]}
        </p>
      )}
      <footer className="card-row">
        <span>
          {e.aud_number}
          {groups.length === 1 && " · " + groups[0]}
        </span>
        <span title={e.teacher_name}>{shortName(e.teacher_name)}</span>
      </footer>
    </article>
  );
}
