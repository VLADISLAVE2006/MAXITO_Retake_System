import { Navigate, useParams } from "react-router";
import { useTeacherContext } from "@/components/teacher/useTeacherContext";
import { TeacherSubjectView } from "@/components/teacher/TeacherSubjectView";
import { RetakeSession } from "@/components/retakes/RetakeSession";

export function TeacherRetakePage() {
  const { sessionId, subjectId } = useParams();
  const { disciplines, retakes, refresh } = useTeacherContext();
  const discipline = disciplines.find((d) => d.id === Number(subjectId));
  const disciplineRetakes = retakes.filter((r) => r.discipline_id === Number(subjectId));
  const selected = disciplineRetakes.find((s) => s.id === Number(sessionId));
  const back = `/teacher/retakes/${subjectId}`;
  if (!discipline || !selected) return <Navigate to={back} replace />;
  return (
    <TeacherSubjectView discipline={discipline} retakes={disciplineRetakes} selected={selected}>
      <RetakeSession
        key={selected.id}
        selected={selected}
        disciplineRetakes={disciplineRetakes}
        role="teacher"
        refresh={(updated) => refresh({ ...selected, ...updated })}
        back={back}
      />
    </TeacherSubjectView>
  );
}
