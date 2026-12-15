import { formatTimeSlot } from "@/schedule";
import { ScheduleCalendar } from "./ScheduleCalendar";
import { ScheduleEntry } from "./ScheduleEntry";
import { useAdminSchedule } from "./useAdminSchedule";
import { useScheduleFilters } from "./useScheduleFilters";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import "@/components/retakes/RetakeCard/RetakeCard.scss";
import { statusFilterTheme } from "@/assets/theme";
import { searchableFilterProps } from "@/components/retakes/RetakeStatusFilter/filterSelectProps";
import { Alert, Breadcrumb, Button, ConfigProvider, Empty, Select, Spin } from "antd";
import { AdminCreate } from "./AdminCreate";
import "@/pages/SchedulePage/SchedulePage.scss";
import "./AdminSchedulePage.scss";

const title = "Расписание пересдач";
const iso = (date: Date) => date.toLocaleDateString("sv-SE");
function options(pairs: [number, string][]) {
  return Array.from(new Map(pairs), ([value, label]) => ({ value, label })).sort((a, b) =>
    a.label.localeCompare(b.label, "ru"),
  );
}
export function AdminSchedulePage() {
  const [creating, create] = useState(false);
  const { entries, rows, positions, error, reload, download, busy } = useAdminSchedule();
  const { day, subject, teacher, group, disciplineName, change, showDate, filtered } =
    useScheduleFilters(rows);
  const selectedDate = iso(day);
  const today = filtered.filter((e) => e.date === selectedDate);
  return (
    <ConfigProvider theme={statusFilterTheme}>
      <Breadcrumb
        className="breadcrumb"
        items={[{ title: <Link to="/admin/retakes">Мои пересдачи</Link> }, { title }]}
      />
      <section className="schedule-page admin-schedule">
        <div className="schedule-heading">
          <Link to="/admin/retakes" className="page-back" aria-label="Вернуться к моим пересдачам">
            <ArrowLeft size={20} />
          </Link>
          <h1>{title}</h1>
          <Button type="primary" loading={busy} onClick={download}>
            Экспортировать
          </Button>
        </div>
        {error && (
          <Alert type="error" title={error} action={<Button onClick={reload}>Обновить</Button>} />
        )}
        {!entries && !error && <Spin />}
        <div className="admin-columns">
          <div>
            <ScheduleCalendar day={day} select={(d) => change("date", iso(d))} entries={filtered} />
            <Button type="primary" onClick={() => create(true)}>
              Добавить пересдачу
            </Button>
          </div>
          <div>
            <div className="admin-filters">
              <Select
                {...searchableFilterProps}
                allowClear
                aria-label="Дисциплина"
                placeholder="Все дисциплины"
                value={subject}
                onChange={(value) => change("discipline", value)}
                options={options([
                  ...rows.map((e) => [e.discipline_id, e.discipline_name] as [number, string]),
                  ...(subject && disciplineName && !rows.some((r) => r.discipline_id === subject)
                    ? [[subject, disciplineName] as [number, string]]
                    : []),
                ])}
              />
              <Select
                {...searchableFilterProps}
                allowClear
                aria-label="Преподаватель"
                placeholder="Все преподаватели"
                value={teacher}
                onChange={(value) => change("teacher", value)}
                options={options(rows.map((e) => [e.responsible_teacher_id, e.teacher_name]))}
              />
              <Select
                {...searchableFilterProps}
                allowClear
                aria-label="Группа"
                placeholder="Все группы"
                value={group}
                onChange={(value) => change("group", value)}
                options={options(
                  rows.flatMap((e) => e.groups.map((g) => [g.id, g.name] as [number, string])),
                )}
              />
            </div>
            <div aria-live="polite">
              {entries && !today.length && (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="На выбранную дату пересдач нет"
                />
              )}
              {today.map((e, i) => (
                <div key={e.id}>
                  {today[i - 1]?.time_slot.id !== e.time_slot.id && (
                    <p className="admin-period">
                      {e.time_slot.para_number} пара, {formatTimeSlot(e.time_slot)}
                    </p>
                  )}
                  <ScheduleEntry entry={e} {...positions.get(e.id)!} />
                </div>
              ))}
            </div>
          </div>
        </div>
        {creating && (
          <AdminCreate
            date={selectedDate}
            discipline={subject}
            close={() => create(false)}
            saved={(date) => {
              create(false);
              showDate(date);
              reload();
            }}
          />
        )}
      </section>
    </ConfigProvider>
  );
}
