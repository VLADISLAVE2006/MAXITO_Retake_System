import "@/pages/SubjectPage/SubjectPage.scss";
import { Fragment } from "react";
import { Link, useParams } from "react-router";
import { StudentAvailability } from "./StudentAvailability";
import { useRetakeAssignment } from "./useRetakeAssignment";
import { Alert, Breadcrumb, Button, ConfigProvider, Input, Select, Tag } from "antd";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { searchableFilterProps } from "@/components/retakes/RetakeStatusFilter/filterSelectProps";
import { statusFilterTheme } from "@/assets/theme";
import { ScheduleBreak } from "@/components/schedule/ScheduleBreak";
import { formatTimeSlot, addDaysIso, weekDates, formatIsoDateRu } from "@/schedule";
import "@/components/schedule/LessonCard/LessonCard.scss";
import "./TeacherRetakeAssignmentPage.scss";

const home = "/teacher/retakes";
const title = "Назначение пересдачи";
const weekdays = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];

export function TeacherRetakeAssignmentPage() {
  const { subjectId } = useParams();
  const {
    disciplines,
    timeSlots,
    disciplineId,
    setDisciplineId,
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
    myRetakes,
    occupiedSlotIds,
    handleSubmit,
    canSubmit,
  } = useRetakeAssignment(subjectId);
  const week = weekDates(date);
  const currentDiscipline = disciplines.find((d) => d.id === disciplineId);
  const parent = `${home}/${disciplineId}`;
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
          { title: <Link to={home}>Мои пересдачи</Link> },
          ...(subjectId
            ? [{ title: <Link to={parent}>{currentDiscipline?.name ?? "Дисциплина"}</Link> }]
            : []),
          { title },
        ]}
      />
      <div className="subject-page">
        <div className="subject-heading">
          <Link
            to={subjectId ? parent : home}
            aria-label={subjectId ? "К дисциплине" : "К моим пересдачам"}
            className="page-back"
          >
            <ArrowLeft size={20} />
          </Link>
          <h1>{title}</h1>
        </div>
        {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />}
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
                  value={disciplineId}
                  onChange={setDisciplineId}
                  options={disciplines.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                />
              </label>
              <label>
                Аудитория
                <Input
                  size="large"
                  aria-label="Аудитория"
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
                  {selectedSlot ? (
                    <>
                      {selectedSlot.para_number} пара <small>{formatTimeSlot(selectedSlot)}</small>
                    </>
                  ) : (
                    "· Выберите пару"
                  )}
                </output>
              </label>
              {currentDiscipline &&
                selectedSlot &&
                date >= tomorrow &&
                !occupiedSlotIds.has(selectedSlot.id) && (
                  <div className="student-availability" aria-live="polite">
                    <StudentAvailability
                      key={`${disciplineId}-${date}-${selectedSlot.id}`}
                      disciplineId={disciplineId}
                      date={date}
                      slotId={selectedSlot.id}
                    />
                  </div>
                )}
              <Button type="primary" htmlType="submit" loading={submitting} disabled={!canSubmit}>
                Назначить пересдачу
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
                const hasRetakes = myRetakes.some((r) => r.date === d);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-label={formatIsoDateRu(d)}
                    disabled={d < tomorrow}
                    aria-pressed={date === d}
                    onClick={() => setDate(d)}
                  >
                    {name}
                    <strong>{Number(d.slice(-2))}</strong>
                    <span>{hasRetakes && <i className="booked-dot" />}</span>
                  </button>
                );
              })}
            </div>
            <div className="assignment-options">
              {timeSlots.map((slot, i) => {
                const busy = occupiedSlotIds.has(slot.id);
                return (
                  <Fragment key={slot.id}>
                    {i > 0 && (
                      <ScheduleBreak label={slot.para_number === 3 ? "30 мин" : "10 мин"} />
                    )}
                    <label className="assignment-option">
                      <span className="availability">
                        {busy ? (
                          <strong>Занято</strong>
                        ) : (
                          <input
                            aria-label={`${slot.para_number} пара`}
                            name="time_slot_id"
                            type="radio"
                            checked={selectedSlot?.id === slot.id}
                            onChange={() => setTimeSlotId(slot.id)}
                          />
                        )}
                      </span>
                      <span className="lesson-card">
                        <span className="schedule-card-line">
                          <Tag variant="filled">{slot.para_number} пара</Tag>
                          {formatTimeSlot(slot)}
                        </span>
                        <strong>{busy ? "Пересдача уже назначена" : "Свободная пара"}</strong>
                      </span>
                    </label>
                  </Fragment>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
