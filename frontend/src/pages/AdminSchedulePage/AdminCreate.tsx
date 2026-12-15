import { searchableFilterProps } from "@/components/retakes/RetakeStatusFilter/filterSelectProps";
import { useEffect, useState } from "react";
import { Alert, Breadcrumb, Button, Select } from "antd";
import { ArrowLeft } from "lucide-react";
import {
  api,
  type AdminCalendarRetake,
  type AdminDisciplineCard,
  type ReplacementTeacher,
} from "@/api";
import { RetakeAssignmentForm } from "../TeacherRetakeAssignmentPage/RetakeAssignmentForm";

const title = "Назначение пересдачи";
export function AdminCreate({
  retakes,
  date,
  discipline,
  close,
  saved,
}: {
  retakes: AdminCalendarRetake[];
  date: string;
  discipline?: number;
  close: () => void;
  saved: (date: string) => void;
}) {
  const [id, setId] = useState(discipline);
  const [teacherId, setTeacherId] = useState<number>();
  const [subjects, setSubjects] = useState<AdminDisciplineCard[]>([]);

  const [teachers, setTeachers] = useState<ReplacementTeacher[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api.admin
      .disciplines()
      .then((data) => setSubjects(data.disciplines))
      .catch(() => setError("Не удалось загрузить дисциплины"));
  }, []);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    api.admin
      .disciplineTeachers(id, { signal: controller.signal })
      .then(setTeachers)
      .catch(() => {
        if (!controller.signal.aborted) setError("Не удалось загрузить преподавателей");
      });
    return () => controller.abort();
  }, [id]);

  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        items={[
          {
            title: (
              <Button type="link" onClick={close}>
                Расписание пересдач
              </Button>
            ),
          },
          { title },
        ]}
      />
      <div className="subject-page">
        <div className="subject-heading">
          <Button
            type="text"
            aria-label="К расписанию пересдач"
            onClick={close}
            icon={<ArrowLeft size={20} />}
          />
          <h1>{title}</h1>
        </div>
        {error && <Alert type="error" title={error} />}
        <RetakeAssignmentForm
          admin
          initialDate={date}
          retakes={retakes}
          disciplines={subjects}
          disciplineId={id}
          setDisciplineId={(value) => {
            if (value === id) return;
            setId(value);
            setTeacherId(undefined);
            setTeachers([]);
            setError("");
          }}
          teacherId={teacherId}
          teacherField={
            <label>
              Преподаватель
              <Select
                {...searchableFilterProps}
                aria-label="Преподаватель"
                disabled={!id}
                value={teacherId}
                onChange={setTeacherId}
                options={teachers.map((t) => ({ value: t.id, label: t.full_name }))}
              />
            </label>
          }
          onSubmit={async (data) => {
            if (!teacherId) return;
            const entry = await api.admin.createRetake({
              ...data,
              responsible_teacher_id: teacherId,
            });
            saved(entry.date);
          }}
        />
      </div>
    </>
  );
}
