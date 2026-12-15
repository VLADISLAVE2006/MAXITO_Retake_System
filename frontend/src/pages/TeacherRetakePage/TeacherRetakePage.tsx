import { EditAssignmentPage } from "../TeacherRetakeAssignmentPage/EditAssignmentPage";
import { useTeacherRetakePaths } from "@/components/teacher/useTeacherRetakePaths";
import { api } from "@/api";
import { Navigate, useParams } from "react-router";
import { useTeacherContext } from "@/components/teacher/useTeacherContext";
import { TeacherSubjectView } from "@/components/teacher/TeacherSubjectView";
import { RetakeSession } from "@/components/retakes/RetakeSession";

export function TeacherRetakePage({ editing = false }: { editing?: boolean }) {
  const { sessionId, subjectId } = useParams();
  const { disciplines, retakes, refresh } = useTeacherContext();
  const discipline = disciplines.find((d) => d.id === Number(subjectId));
  const disciplineRetakes = retakes.filter((r) => r.discipline_id === Number(subjectId));
  const selected = disciplineRetakes.find((s) => s.id === Number(sessionId));
  const { back } = useTeacherRetakePaths();
  if (!discipline || !selected) return <Navigate to={back} replace />;
  if (editing)
    return (
      <EditAssignmentPage
        entry={selected}
        onSave={async (data) => {
          await refresh(await api.teacher.updateRetake(selected.id, data));
        }}
      />
    );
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
