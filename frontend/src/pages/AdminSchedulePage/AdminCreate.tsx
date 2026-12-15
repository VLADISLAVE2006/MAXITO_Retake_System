import { searchableFilterProps } from "@/components/retakes/RetakeStatusFilter/filterSelectProps";
import { useEffect, useState } from "react";
import { Alert, Form, Input, InputNumber, Modal, Select } from "antd";
import {
  api,
  type AdminRetakeCreate,
  type AdminDisciplineCard,
  type ReplacementTeacher,
} from "@/api";
import { useSession } from "@/api/sessionContext";
import { formatTimeSlot } from "@/schedule";

export function AdminCreate({
  date,
  discipline,
  close,
  saved,
}: {
  date: string;
  discipline?: number;
  close: () => void;
  saved: (date: string) => void;
}) {
  const [form] = Form.useForm<AdminRetakeCreate>();
  const id = Form.useWatch("discipline_id", form);
  const [subjects, setSubjects] = useState<AdminDisciplineCard[]>([]);
  const { timeSlots: slots } = useSession();
  const [teachers, setTeachers] = useState<ReplacementTeacher[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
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
  async function submit(data: AdminRetakeCreate) {
    setBusy(true);
    try {
      const entry = await api.admin.createRetake(data);
      saved(entry.date);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось добавить пересдачу");
      setBusy(false);
    }
  }
  const required = [{ required: true, message: "Заполните поле" }];
  return (
    <Modal
      open
      title="Добавить пересдачу"
      okText="Добавить"
      cancelText="Отмена"
      onCancel={() => {
        if (!busy) close();
      }}
      confirmLoading={busy}
      onOk={() => form.submit()}
    >
      <Form
        layout="vertical"
        form={form}
        initialValues={{ date, discipline_id: discipline }}
        onFinish={submit}
      >
        <Form.Item name="discipline_id" label="Дисциплина" rules={required}>
          <Select
            {...searchableFilterProps}
            onChange={() => {
              setTeachers([]);
              form.resetFields(["responsible_teacher_id"]);
              setError("");
            }}
            options={subjects.map((s) => ({ value: s.id, label: s.name }))}
          />
        </Form.Item>
        <Form.Item name="responsible_teacher_id" label="Преподаватель" rules={required}>
          <Select
            {...searchableFilterProps}
            disabled={!id}
            options={teachers.map((t) => ({ value: t.id, label: t.full_name }))}
          />
        </Form.Item>
        <Form.Item name="date" label="Дата" rules={required}>
          <Input type="date" />
        </Form.Item>
        <Form.Item name="time_slot_id" label="Пара" rules={required}>
          <Select
            {...searchableFilterProps}
            options={slots.map((s) => ({
              value: s.id,
              label: s.para_number + " пара, " + formatTimeSlot(s),
            }))}
          />
        </Form.Item>
        <Form.Item name="aud_number" label="Аудитория" rules={required}>
          <Input />
        </Form.Item>
        <Form.Item name="projected_count" label="Количество мест" rules={required}>
          <InputNumber min={1} precision={0} />
        </Form.Item>
        {error && <Alert type="error" title={error} />}
      </Form>
    </Modal>
  );
}
