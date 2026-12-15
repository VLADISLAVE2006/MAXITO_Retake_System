import { useTeacherRetakePaths } from "@/components/teacher/useTeacherRetakePaths";
import { useTeacherContext } from "@/components/teacher/useTeacherContext";
import { RetakesDashboard } from "@/components/retakes/RetakesDashboard";
export function TeacherRetakesPage() {
  const { disciplines, retakes } = useTeacherContext();
  const { childSearch } = useTeacherRetakePaths();
  return (
    <RetakesDashboard
      role="teacher"
      actionPath={"new" + childSearch}
      sessionPath={(item) => `/teacher/retakes/${item.discipline_id}/${item.id}${childSearch}`}
      disciplinePath={(id) => `/teacher/retakes/${id}`}
      disciplines={disciplines}
      retakes={retakes}
    />
  );
}
