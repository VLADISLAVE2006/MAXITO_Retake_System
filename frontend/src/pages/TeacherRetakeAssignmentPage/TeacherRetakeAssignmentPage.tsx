import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { api } from "@/api";
import { useTeacherContext } from "@/components/teacher/useTeacherContext";
import { RetakeAssignmentForm } from "./RetakeAssignmentForm";

const home = "/teacher/retakes";
export function TeacherRetakeAssignmentPage() {
  const { subjectId } = useParams();
  const { teacherId, disciplines, retakes, refresh } = useTeacherContext();
  const navigate = useNavigate();
  const [disciplineId, setDisciplineId] = useState(Number(subjectId) || disciplines[0]?.id);
  const currentDiscipline = disciplines.find((d) => d.id === disciplineId);
  return (
    <RetakeAssignmentForm
      home={subjectId ? home : undefined}
      back={
        subjectId
          ? {
              to: `${home}/${disciplineId}`,
              label: currentDiscipline?.name ?? "Дисциплина",
              ariaLabel: "К дисциплине",
            }
          : { to: home, label: "Мои пересдачи", ariaLabel: "К моим пересдачам" }
      }
      {...{ teacherId, disciplines, retakes, disciplineId, setDisciplineId }}
      onSubmit={async (data) => {
        const created = await api.teacher.createRetake(data);
        await refresh(created);
        void navigate(`/teacher/retakes/${data.discipline_id}/${created.id}`, {
          replace: true,
        });
      }}
    />
  );
}
