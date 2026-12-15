import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { api } from "@/api";
import { useTeacherRetakePaths } from "@/components/teacher/useTeacherRetakePaths";
import { useTeacherContext } from "@/components/teacher/useTeacherContext";
import { RetakeAssignmentForm } from "./RetakeAssignmentForm";

export function TeacherRetakeAssignmentPage() {
  const { subjectId } = useParams();
  const { teacherId, disciplines, retakes, refresh } = useTeacherContext();
  const navigate = useNavigate();
  const { home, subject, childSearch } = useTeacherRetakePaths();
  const [disciplineId, setDisciplineId] = useState(Number(subjectId) || disciplines[0]?.id);
  const currentDiscipline = disciplines.find((d) => d.id === Number(subjectId));
  return (
    <RetakeAssignmentForm
      home={subjectId ? home : undefined}
      back={
        subjectId
          ? {
              to: subject,
              label: currentDiscipline?.name ?? "Дисциплина",
              ariaLabel: "К дисциплине",
            }
          : { to: home, label: "Мои пересдачи", ariaLabel: "К моим пересдачам" }
      }
      {...{ teacherId, disciplines, retakes, disciplineId, setDisciplineId }}
      onSubmit={async (data) => {
        const created = await api.teacher.createRetake(data);
        await refresh(created);
        void navigate(`/teacher/retakes/${data.discipline_id}/${created.id}${childSearch}`, {
          replace: true,
        });
      }}
    />
  );
}
