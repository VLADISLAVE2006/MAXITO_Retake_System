import { MobileTabs } from "@/components/layout/MobileTabs";
import { useMobileLayout } from "@/components/layout/useMobileLayout";
import { useState } from "react";
import "@/pages/SubjectPage/SubjectPage.scss";
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import { lessonBadges } from "@/components/schedule/LessonCard/lessonBadges";
import { eventKey, eventLabel } from "../useCalendar";
import { SlotAvailability } from "./StudentAvailability";
import { useRetakeAssignment, type AssignmentOptions } from "./useRetakeAssignment";
import { Alert, Breadcrumb, Button, ConfigProvider, Input, Select, Tag } from "antd";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { searchableFilterProps } from "@/components/retakes/RetakeStatusFilter/filterSelectProps";
import { statusFilterTheme } from "@/assets/theme";
import { ScheduleBreak } from "@/components/schedule/ScheduleBreak";
import { formatTimeSlot, addDaysIso, formatIsoDateRu } from "@/schedule";
import { LessonBadge } from "@/components/schedule/LessonCard";
import "@/components/schedule/ScheduleActions.scss";
import "./TeacherRetakeAssignmentPage.scss";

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
    firstDate,
    canSelectDate,
    selectedSlot,
    availability,
    lateSlots,
    week,
    weekEvents,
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

  const mobile = useMobileLayout();
  const [tab, setTab] = useState("params");
  const parametersReady = !!(
    disciplineId &&
    props.teacherId &&
    audNumber.trim() &&
    Number.isInteger(projectedCount) &&
    projectedCount > 0
  );
  const submit = (
    <Button
      type="primary"
      htmlType="submit"
      form="retake-parameters"
      loading={submitting}
      disabled={!canSubmit}
    >
      {props.editing ? "Сохранить" : "Назначить пересдачу"}
    </Button>
  );
  const parameters = (
    <ConfigProvider theme={statusFilterTheme}>
      <form
        id="retake-parameters"
        onSubmit={(e) => {
          e.preventDefault();
          if (mobile && tab === "params") {
            if (parametersReady) setTab("time");
          } else void handleSubmit();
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
        {!mobile && (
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
        )}
        {!mobile && submit}
      </form>
    </ConfigProvider>
  );
  const calendarView = (
    <section aria-label="Выбор времени">
      <div className="schedule-card-line week-title">
        <Button
          type="text"
          aria-label="Предыдущая неделя"
          disabled={week[0] <= firstDate}
          icon={<ChevronLeft size={18} />}
          onClick={() => setDate(addDaysIso(date, -7))}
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
          const dots = weekEvents
            .filter((e) => e.date === d)
            .sort((a, b) => a.time_slot.para_number - b.time_slot.para_number)
            .map((e) => {
              const type = e.event_type === "lesson" ? (e.lesson_type ?? "lesson") : "retake";
              const label = e.event_type === "lesson" ? eventLabel(e) : "Пересдача";
              return {
                color: lessonBadges[type][1],
                title: `${e.time_slot.para_number} пара — ${label}`,
              };
            });
          return (
            <button
              key={name}
              type="button"
              aria-label={formatIsoDateRu(d)}
              aria-description={dots.map((dot) => dot.title).join(", ") || undefined}
              disabled={!canSelectDate(d)}
              aria-pressed={date === d}
              onClick={() => setDate(d)}
            >
              {name}
              <strong>{Number(d.slice(-2))}</strong>
              <span>
                {dots.map(({ color, title }, index) => (
                  <i key={index} title={title} style={{ backgroundColor: color }} />
                ))}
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
                {i > 0 && <ScheduleBreak label={slot.para_number === 3 ? "30 мин" : "10 мин"} />}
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
                      return (
                        <Fragment key={event ? eventKey(event) : slot.id}>
                          <span className="card-row lesson-header">
                            {event && <LessonBadge event={event} />}
                            <Tag variant="filled">{slot.para_number} пара</Tag>
                            <span className="lesson-time">{formatTimeSlot(slot)}</span>
                          </span>
                          {event ? (
                            <>
                              <strong>{event.discipline_name}</strong>
                              <span className="card-row lesson-footer">
                                <span>{event.aud_number}</span>
                                <span>{event.groups.map((group) => group.name).join(", ")}</span>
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
  );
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
          {mobile ? (
            <>
              <MobileTabs
                activeKey={tab}
                onChange={setTab}
                items={[
                  { key: "params", label: "Параметры", children: parameters, forceRender: true },
                  {
                    key: "time",
                    label: "Дата и время",
                    disabled: !parametersReady,
                    children: calendarView,
                  },
                ]}
              />
              <div className="mobile-actions schedule-summary-actions">
                {tab === "params" ? (
                  <Button type="primary" disabled={!parametersReady} onClick={() => setTab("time")}>
                    Выбрать дату и время
                  </Button>
                ) : (
                  <>
                    <span>
                      {formatIsoDateRu(date)} ·{" "}
                      {selectedSlot &&
                      !lateSlots.has(selectedSlot.id) &&
                      !occupiedSlotIds.has(selectedSlot.id)
                        ? formatTimeSlot(selectedSlot)
                        : "Выберите пару"}
                    </span>
                    {submit}
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              {parameters}
              {calendarView}
            </>
          )}
        </div>
      </div>
    </>
  );
}
