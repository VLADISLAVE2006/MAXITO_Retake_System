import { useTeacherRetakes, disciplines, past, label, type TeacherDate } from "@/teacherRetakes";
import { TeacherSubjectView } from "@/components/teacher/TeacherSubjectView";
import { Link, useNavigate } from "react-router";
import { Users } from "lucide-react";
import { Button, Tag } from "antd";
import "./TeacherSubjectPage.scss";
function DateCard({ slot, previous = false }: { slot: TeacherDate; previous?: boolean }) {
  return (
    <section
      id={slot.date + "-" + slot.period}
      className={previous ? "date-card past" : "date-card"}
    >
      <div className="schedule-card-line">
        <h2>
          <Link className="retake-card-link" to={slot.id}>
            {label(slot.date)}
          </Link>
        </h2>
        <Tag>{slot.period} пара</Tag>
        <span>
          <Users size={16} />
          {slot.count}/{slot.capacity}
        </span>
      </div>
      <div className="schedule-card-line">
        {slot.room}
        <span>В-78</span>
      </div>
    </section>
  );
}

export function TeacherSubjectPage() {
  const { index, dates } = useTeacherRetakes();
  const navigate = useNavigate();
  const slots = dates[index];
  const closed = disciplines[index].students === 30;
  return (
    <TeacherSubjectView>
      {!closed && (
        <Button type="primary" onClick={() => void navigate("new")}>
          + Добавить дату
        </Button>
      )}
      {slots.map((slot) => (
        <DateCard key={slot.id} slot={slot} />
      ))}
      {(closed || slots.some((s) => s.count)) && (
        <>
          <p>Прошедшие</p>
          <DateCard slot={past} previous />
        </>
      )}
    </TeacherSubjectView>
  );
}
