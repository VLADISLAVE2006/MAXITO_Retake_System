import { shortName } from "@/utils/shortName";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Input } from "antd";

import type { AdminCalendarRetake, RetakeUpdate, TeacherRetakeRead } from "@/api";
import { RetakeAssignmentForm } from "./RetakeAssignmentForm";

export function EditAssignmentPage({
  entry,
  admin = false,
  onSave,
}: {
  entry: AdminCalendarRetake | TeacherRetakeRead;
  admin?: boolean;
  onSave: (data: RetakeUpdate) => Promise<void>;
}) {
  const { search } = useLocation();
  const navigate = useNavigate();
  const back =
    (admin ? "/admin/retakes/schedule/" : "/teacher/retakes/" + entry.discipline_id + "/") +
    entry.id +
    search;
  if (!entry.can_edit) return <Navigate to={back} replace />;
  return (
    <RetakeAssignmentForm
      back={{ to: back, label: entry.discipline_name, ariaLabel: "К пересдаче" }}
      key={entry.id}
      editing={entry}
      admin={admin}
      teacherId={entry.responsible_teacher_id}
      teacherField={
        admin ? (
          <label>
            Преподаватель
            <Input value={shortName(entry.teacher_name)} title={entry.teacher_name} disabled />
          </label>
        ) : undefined
      }
      disciplines={[{ id: entry.discipline_id, name: entry.discipline_name }]}
      disciplineId={entry.discipline_id}
      retakes={[]}
      onSubmit={async ({ date, time_slot_id, aud_number, projected_count }) => {
        await onSave({ date, time_slot_id, aud_number, projected_count });
        const params = new URLSearchParams(search);
        if (admin) params.set("date", date);
        void navigate(
          { pathname: "..", search: params.toString() },
          { relative: "path", replace: true },
        );
      }}
    />
  );
}
