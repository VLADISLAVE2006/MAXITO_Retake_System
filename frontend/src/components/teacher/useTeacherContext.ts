import { useOutletContext } from "react-router";
import type { DisciplineRead, TeacherRetakeRead } from "@/api";
export interface TeacherOutletContext {
  teacherId: number | undefined;
  disciplines: DisciplineRead[];
  retakes: TeacherRetakeRead[];
  refresh: (updated?: TeacherRetakeRead) => Promise<void>;
}

export function useTeacherContext(): TeacherOutletContext {
  return useOutletContext<TeacherOutletContext>();
}
