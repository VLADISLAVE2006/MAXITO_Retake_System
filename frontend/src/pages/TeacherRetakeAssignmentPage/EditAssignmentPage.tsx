import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { Breadcrumb, Input } from "antd";
import { ArrowLeft } from "lucide-react";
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
  const back = ".." + search;
  if (!entry.can_edit) return <Navigate to={back} relative="path" replace />;
  const title = "Назначение пересдачи";
  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        items={[
          {
            title: (
              <Link to={back} relative="path">
                {entry.discipline_name}
              </Link>
            ),
          },
          { title },
        ]}
      />
      <div className="subject-page">
        <div className="subject-heading">
          <Link to={back} relative="path" className="page-back" aria-label="К пересдаче">
            <ArrowLeft size={20} />
          </Link>
          <h1>{title}</h1>
        </div>
        <RetakeAssignmentForm
          key={entry.id}
          editing={entry}
          admin={admin}
          teacherId={entry.responsible_teacher_id}
          teacherField={
            admin ? (
              <label>
                Преподаватель
                <Input value={entry.teacher_name} disabled />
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
      </div>
    </>
  );
}
