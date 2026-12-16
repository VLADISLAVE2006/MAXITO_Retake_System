import "@/pages/SubjectPage/SubjectPage.scss";
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import { eventKey, eventLabel } from "../useCalendar";
import { SlotAvailability } from "./StudentAvailability";
import { useRetakeAssignment, type AssignmentOptions } from "./useRetakeAssignment";
import { Alert, Breadcrumb, Button, ConfigProvider, Input, Select, Tag } from "antd";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { searchableFilterProps } from "@/components/retakes/RetakeStatusFilter/filterSelectProps";
import { colors, statusFilterTheme } from "@/assets/theme";
import { ScheduleBreak } from "@/components/schedule/ScheduleBreak";
import { formatTimeSlot, addDaysIso, formatIsoDateRu } from "@/schedule";
import "@/components/schedule/LessonCard/LessonCard.scss";
import "./TeacherRetakeAssignmentPage.scss";

const badges = {
  lecture: ["ЛК", colors.accent],
  practice: ["ПР", colors.booked],
  laboratory: ["ЛАБ", colors.lab],
  retake: ["ПЕР", colors.retake],
  lesson: ["Занятие", colors.accent],
};
const title = "Назначение пересдачи";
const weekdays = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];

interface Props extends AssignmentOptions {
  disciplines: { id: number; name: string }[];
  setDisciplineId?: (id: number) => void;
  teacherField?: ReactNode;
  loadError?: string;
  back: { to: string; label: string; ariaLabel: string; state?: unknown; replace?: boolean };
  home?: string;
}

export function RetakeAssignmentForm(props: Props) {
  const { disciplines, disciplineId, setDisciplineId, teacherField, back, home, loadError } = props;
  const {
    timeSlots,
    audNumber,
    setAudNumber,
    projectedCount,
    setProjectedCount,
    date,
    setDate,
    setTimeSlotId,
    submitting,
    error,
    tomorrow,
    selectedSlot,
    availability,
    lateSlots,
    week,
    lessonDates,
    retakeDates,
    calendar,
    occupiedSlotIds,
    handleSubmit,
    canSubmit,
  } = useRetakeAssignment(props);

  const month = new Date(`${date}T00:00:00Z`).toLocaleString("ru", {
    month: "long",
    timeZone: "UTC",
  });
  const year = date.slice(0, 4);

  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        items={[
          ...(home ? [{ title: <Link to={home}>Мои пересдачи</Link> }] : []),
          {
            title: (
              <Link to={back.to} state={back.state} replace={back.replace}>
                {back.label}
              </Link>
            ),
          },
          { title },
        ]}
      />
      <div className="subject-page">
        <div className="subject-heading">
          <Link
            to={back.to}
            state={back.state}
            replace={back.replace}
            aria-label={back.ariaLabel}
            className="page-back"
          >
            <ArrowLeft size={20} />
          </Link>
          <h1>{title}</h1>
        </div>
        {(loadError || error) && (
          <Alert type="error" title={loadError || error} showIcon style={{ marginBottom: 16 }} />
        )}
        <div className="assignment">
          <ConfigProvider theme={statusFilterTheme}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmit();
              }}
            >
              <label>
                Дисциплина
                <Select
                  {...searchableFilterProps}
                  aria-label="Дисциплина"
                  disabled={!!props.editing}
                  value={disciplineId}
                  onChange={setDisciplineId}
                  options={disciplines.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                />
              </label>
              {teacherField}
              <label>
                Аудитория
                <Input
                  size="large"
                  className="assignment-room"
                  aria-label="Аудитория"
                  name="aud_number"
                  value={audNumber}
                  onChange={(e) => setAudNumber(e.target.value)}
                  required
                  maxLength={100}
                />
              </label>
              <label>
                Рекомендованное количество студентов
                <Input
                  type="number"
                  value={projectedCount}
                  onChange={(e) => setProjectedCount(Number(e.target.value))}
                  required
                  min={1}
                  step={1}
                />
              </label>
              <label>
                Выбранное время
                <output aria-live="polite">
                  {formatIsoDateRu(date)}{" "}
                  {selectedSlot &&
                  !lateSlots.has(selectedSlot.id) &&
                  !occupiedSlotIds.has(selectedSlot.id) ? (
                    <>
                      {selectedSlot.para_number} пара <small>{formatTimeSlot(selectedSlot)}</small>
                    </>
                  ) : (
                    "· Выберите пару"
                  )}
                </output>
              </label>
              <Button type="primary" htmlType="submit" loading={submitting} disabled={!canSubmit}>
                {props.editing ? "Сохранить" : "Назначить пересдачу"}
              </Button>
            </form>
          </ConfigProvider>
          <section aria-label="Выбор времени">
            <div className="schedule-card-line week-title">
              <Button
                type="text"
                aria-label="Предыдущая неделя"
                disabled={week[0] <= tomorrow}
                icon={<ChevronLeft size={18} />}
                onClick={() =>
                  setDate(addDaysIso(date, -7) < tomorrow ? tomorrow : addDaysIso(date, -7))
                }
              />
              {month[0].toUpperCase() + month.slice(1)} {year}
              <Button
                type="text"
                aria-label="Следующая неделя"
                icon={<ChevronRight size={18} />}
                onClick={() => setDate(addDaysIso(date, 7))}
              />
            </div>
            <div className="week-days">
              {weekdays.map((name, i) => {
                const d = week[i];
                const hasLessons = lessonDates.has(d);
                const hasRetakes = retakeDates.has(d);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-label={formatIsoDateRu(d)}
                    aria-description={
                      [hasLessons && "Есть пары", hasRetakes && "Есть пересдачи"]
                        .filter(Boolean)
                        .join(", ") || undefined
                    }
                    disabled={d < tomorrow}
                    aria-pressed={date === d}
                    onClick={() => setDate(d)}
                  >
                    {name}
                    <strong>{Number(d.slice(-2))}</strong>
                    <span>
                      {hasLessons && <i title="Есть пары" />}
                      {hasRetakes && <i className="booked-dot" title="Есть пересдачи" />}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="assignment-options">
              {!props.teacherId ? (
                <Alert type="info" title="Выберите преподавателя для просмотра расписания" />
              ) : calendar.failed ? (
                <Alert
                  type="error"
                  title="Не удалось проверить занятость"
                  action={<Button onClick={calendar.retry}>Повторить</Button>}
                />
              ) : calendar.loading ? (
                <span role="status">Проверяем занятость…</span>
              ) : (
                timeSlots.map((slot, i) => {
                  const events = calendar.events.filter((e) => e.time_slot.id === slot.id);
                  const busy = occupiedSlotIds.has(slot.id);
                  const late = lateSlots.has(slot.id);
                  return (
                    <Fragment key={slot.id}>
                      {i > 0 && (
                        <ScheduleBreak label={slot.para_number === 3 ? "30 мин" : "10 мин"} />
                      )}
                      <label className="assignment-option">
                        <span className="availability">
                          {busy ? (
                            <strong>Занято</strong>
                          ) : late ? (
                            <small>До начала меньше 24 часов</small>
                          ) : (
                            <>
                              <input
                                aria-label={`${slot.para_number} пара`}
                                name="time_slot_id"
                                type="radio"
                                checked={selectedSlot?.id === slot.id}
                                onChange={() => setTimeSlotId(slot.id)}
                              />
                              {availability && <SlotAvailability percent={availability[slot.id]} />}
                            </>
                          )}
                        </span>
                        <span className="lesson-card">
                          {(events.length ? events : [null]).map((event) => {
                            const badge =
                              event &&
                              badges[
                                event.event_type === "retake"
                                  ? "retake"
                                  : (event.lesson_type ?? "lesson")
                              ];
                            return (
                              <Fragment key={event ? eventKey(event) : slot.id}>
                                <span className="card-row lesson-header">
                                  {event && badge && (
                                    <Tag variant="solid" color={badge[1]} title={eventLabel(event)}>
                                      {badge[0]}
                                    </Tag>
                                  )}
                                  <Tag variant="filled">{slot.para_number} пара</Tag>
                                  <span className="lesson-time">{formatTimeSlot(slot)}</span>
                                </span>
                                {event ? (
                                  <>
                                    <strong>{event.discipline_name}</strong>
                                    <span className="card-row lesson-footer">
                                      <span>{event.aud_number}</span>
                                      <span>
                                        {event.groups.map((group) => group.name).join(", ")}
                                      </span>
                                    </span>
                                  </>
                                ) : (
                                  <strong>
                                    {busy
                                      ? "Пересдача уже назначена"
                                      : late
                                        ? "Назначение недоступно"
                                        : "Свободная пара"}
                                  </strong>
                                )}
                              </Fragment>
                            );
                          })}
                          {events.length > 0 && !busy && !late && (
                            <small>Можно назначить пересдачу</small>
                          )}
                        </span>
                      </label>
                    </Fragment>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
