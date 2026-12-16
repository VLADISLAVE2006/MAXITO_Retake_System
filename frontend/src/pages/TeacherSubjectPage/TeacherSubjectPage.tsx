import { shortName } from "@/utils/shortName";
import "@/components/retakes/RetakeCard/RetakeCard.scss";
import { Link, useNavigate, useParams } from "react-router";
import { Users } from "lucide-react";
import { Button, Tag } from "antd";
import type { TeacherRetakeRead } from "@/api";
import { useTeacherRetakePaths } from "@/components/teacher/useTeacherRetakePaths";
import { useTeacherContext } from "@/components/teacher/useTeacherContext";
import { TeacherSubjectView } from "@/components/teacher/TeacherSubjectView";
import { formatIsoDateRu } from "@/schedule";
import "./TeacherSubjectPage.scss";

function DateCard({
  slot,
  search,
  previous = false,
}: {
  search: string;
  slot: TeacherRetakeRead;
  previous?: boolean;
}) {
  return (
    <section
      id={`${slot.date}-${slot.time_slot.para_number}`}
      className={previous ? "date-card past" : "date-card"}
    >
      <div className="schedule-card-line">
        <h2>
          <Link className="card-action" to={slot.id + search}>
            {formatIsoDateRu(slot.date)}
          </Link>
        </h2>
        <Tag>{slot.time_slot.para_number} пара</Tag>
        <span className="card-row">
          <Users size={16} />
          {slot.registered_count}/{slot.projected_count}
        </span>
      </div>
      <div className="schedule-card-line">
        <span>{slot.aud_number}</span>
        <span className="card-row" title={slot.teacher_name}>
          {shortName(slot.teacher_name)}
        </span>
      </div>
    </section>
  );
}

export function TeacherSubjectPage() {
  const { subjectId } = useParams();
  const { disciplines, retakes } = useTeacherContext();
  const navigate = useNavigate();
  const { childSearch } = useTeacherRetakePaths();

  const discipline = disciplines.find((d) => d.id === Number(subjectId));
  if (!discipline) return null;

  const disciplineRetakes = retakes.filter((r) => r.discipline_id === discipline.id);
  const upcoming = disciplineRetakes.filter((r) => r.status === "scheduled" && !r.elapsed);
  const pastOrCancelled = disciplineRetakes.filter((r) => r.status === "cancelled" || r.elapsed);

  return (
    <TeacherSubjectView discipline={discipline} retakes={disciplineRetakes}>
      <Button type="primary" onClick={() => void navigate("new" + childSearch)}>
        + Добавить дату
      </Button>
      {upcoming.map((slot) => (
        <DateCard search={childSearch} key={slot.id} slot={slot} />
      ))}
      {pastOrCancelled.length > 0 && (
        <>
          <p>Прошедшие и отменённые</p>
          {pastOrCancelled.map((slot) => (
            <DateCard search={childSearch} key={slot.id} slot={slot} previous />
          ))}
        </>
      )}
    </TeacherSubjectView>
  );
}
