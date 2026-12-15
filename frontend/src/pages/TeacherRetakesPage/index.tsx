import { useTeacherContext } from "@/components/teacher/TeacherRetakesLayout";
import { RetakesDashboard } from "@/components/retakes/RetakesDashboard";
export function TeacherRetakesPage() {
  const { disciplines, retakes } = useTeacherContext();
  return <RetakesDashboard disciplines={disciplines} retakes={retakes} />;
}
