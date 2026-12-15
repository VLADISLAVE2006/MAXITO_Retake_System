import { useEffect, useState } from "react";
import { Alert, Button, DatePicker, Flex, Modal, Spin } from "antd";
import dayjs from "dayjs";
import "dayjs/locale/ru";
import { CalendarRange } from "lucide-react";
import { api, type SchedulePeriodUpdate } from "@/api";

export function SchedulePeriod() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        className="period-button"
        icon={<CalendarRange size={16} />}
        onClick={() => setOpen(true)}
      >
        Период формирования
      </Button>
      {open && <PeriodDialog close={() => setOpen(false)} />}
    </>
  );
}

function PeriodDialog({ close }: { close: () => void }) {
  const [dates, setDates] = useState<SchedulePeriodUpdate>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api.admin
      .schedulePeriod({ signal: controller.signal })
      .then((period) => {
        setDates({ start_date: period.start_date ?? "", end_date: period.end_date ?? "" });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Не удалось загрузить период. Откройте окно ещё раз.");
      });
    return () => controller.abort();
  }, []);
  const invalid = !!dates?.end_date && dates.start_date > dates.end_date;
  const valid = dates?.start_date && dates.end_date && !invalid;
  async function save() {
    if (!dates || !valid || saving) return;
    setSaving(true);
    setError("");
    try {
      await api.admin.updateSchedulePeriod(dates);
      close();
    } catch {
      setError("Не удалось сохранить период. Попробуйте ещё раз.");
      setSaving(false);
    }
  }
  return (
    <Modal
      open
      title="Период формирования расписания"
      onCancel={() => {
        if (!saving) close();
      }}
      onOk={save}
      okText="Сохранить"
      cancelText="Отмена"
      okButtonProps={{ disabled: !valid }}
      cancelButtonProps={{ disabled: saving }}
      confirmLoading={saving}
    >
      <Flex vertical gap={14}>
        <p>
          В эти даты включительно преподаватели могут назначать пересдачи. Сами пересдачи могут
          пройти позже.
        </p>
        {!dates && !error && <Spin />}
        {dates &&
          (["start_date", "end_date"] as const).map((field) => (
            <Flex key={field} vertical gap={6}>
              <label htmlFor={field}>
                {field === "start_date" ? "Начало периода" : "Конец периода"}
              </label>
              <DatePicker
                id={field}
                format="DD.MM.YYYY"
                placeholder="ДД.ММ.ГГГГ"
                disabled={saving}
                value={dates[field] ? dayjs(dates[field]) : null}
                onChange={(date) =>
                  setDates({ ...dates, [field]: date?.format("YYYY-MM-DD") ?? "" })
                }
              />
            </Flex>
          ))}
        {invalid && <Alert type="warning" title="Конец периода не может быть раньше начала." />}
        {error && <Alert type="error" title={error} />}
      </Flex>
    </Modal>
  );
}
