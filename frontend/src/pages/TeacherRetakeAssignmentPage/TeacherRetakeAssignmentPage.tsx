import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Breadcrumb } from "antd";
import { ArrowLeft } from "lucide-react";
import { api } from "@/api";
import { useTeacherContext } from "@/components/teacher/useTeacherContext";
import { RetakeAssignmentForm } from "./RetakeAssignmentForm";

const home = "/teacher/retakes";
const title = "Назначение пересдачи";
export function TeacherRetakeAssignmentPage() {
  const { subjectId } = useParams();
  const { teacherId, disciplines, retakes, refresh } = useTeacherContext();
  const navigate = useNavigate();
  const [disciplineId, setDisciplineId] = useState(Number(subjectId) || disciplines[0]?.id);
  const currentDiscipline = disciplines.find((d) => d.id === disciplineId);
  const parent = `${home}/${disciplineId}`;
  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        items={[
          { title: <Link to={home}>Мои пересдачи</Link> },
          ...(subjectId
            ? [{ title: <Link to={parent}>{currentDiscipline?.name ?? "Дисциплина"}</Link> }]
            : []),
          { title },
        ]}
      />
      <div className="subject-page">
        <div className="subject-heading">
          <Link
            to={subjectId ? parent : home}
            aria-label={subjectId ? "К дисциплине" : "К моим пересдачам"}
            className="page-back"
          >
            <ArrowLeft size={20} />
          </Link>
          <h1>{title}</h1>
        </div>
        <RetakeAssignmentForm
          {...{ teacherId, disciplines, retakes, disciplineId, setDisciplineId }}
          onSubmit={async (data) => {
            const created = await api.teacher.createRetake(data);
            await refresh(created);
            void navigate(`/teacher/retakes/${data.discipline_id}/${created.id}`, {
              replace: true,
            });
          }}
        />
      </div>
    </>
  );
}
