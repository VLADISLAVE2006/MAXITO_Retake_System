import { searchableFilterProps } from "@/components/retakes/RetakeStatusFilter/filterSelectProps";
import { useEffect, useState } from "react";
import { Select } from "antd";
import { useLocation } from "react-router";
import {
  api,
  type AdminCalendarRetake,
  type AdminDisciplineCard,
  type ReplacementTeacher,
} from "@/api";
import { RetakeAssignmentForm } from "../TeacherRetakeAssignmentPage/RetakeAssignmentForm";

export function AdminCreate({
  home,
  retakes,
  date,
  discipline,
  saved,
}: {
  home: string;
  retakes: AdminCalendarRetake[];
  date: string;
  discipline?: number;
  saved: (date: string) => void;
}) {
  const { pathname, search, state } = useLocation();
  const params = new URLSearchParams(search);
  params.delete("create");
  const [id, setId] = useState(discipline);
  const [teacherId, setTeacherId] = useState<number>();
  const [subjects, setSubjects] = useState<AdminDisciplineCard[]>([]);

  const [teachers, setTeachers] = useState<ReplacementTeacher[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    window.scrollTo(0, 0);
    api.admin
      .disciplines()
      .then(({ disciplines }) => {
        setSubjects(disciplines);
        setId((current) => current ?? disciplines[0]?.id);
      })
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
    <RetakeAssignmentForm
      admin
      home={home}
      back={{
        to: pathname + (params.size ? "?" + params : ""),
        label: "Расписание пересдач",
        ariaLabel: "К расписанию пересдач",
        state,
        replace: true,
      }}
      loadError={error}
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
  );
}
