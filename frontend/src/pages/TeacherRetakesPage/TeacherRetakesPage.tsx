import { useTeacherContext } from "@/components/teacher/useTeacherContext";
import { RetakesDashboard } from "@/components/retakes/RetakesDashboard";
export function TeacherRetakesPage() {
  const { disciplines, retakes } = useTeacherContext();
  return (
    <RetakesDashboard
      role="teacher"
      actionPath="new"
      sessionPath={(item) => `/teacher/retakes/${item.discipline_id}/${item.id}`}
      disciplinePath={(id) => `/teacher/retakes/${id}`}
      disciplines={disciplines}
      retakes={retakes}
    />
  );
}
