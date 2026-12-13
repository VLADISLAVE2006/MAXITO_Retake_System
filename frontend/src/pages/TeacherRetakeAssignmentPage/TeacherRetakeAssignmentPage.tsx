import { Fragment, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Breadcrumb, Button, ConfigProvider, Input, Progress, Select, Tag } from "antd";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { ScheduleBreak } from "@/components/schedule/ScheduleBreak";
import "@/components/schedule/LessonCard/LessonCard.scss";
import { lessonTime } from "@/schedule";
import { colors, statusFilterTheme } from "@/assets/theme";
import { disciplines as courses, useTeacherRetakes } from "@/teacherRetakes";
import "./TeacherRetakeAssignmentPage.scss";

const home = "/teacher/retakes";
const title = "Назначение пересдачи";
const weekdays = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
const iso = (offset: number) =>
  new Date(Date.UTC(2026, 11, 14 + offset)).toISOString().slice(0, 10);
const dayName = (date: string) =>
  new Date(date).toLocaleDateString("ru", { day: "numeric", month: "long", timeZone: "UTC" });
const lessons = [
  {
    subject: "Операционные системы",
    room: "А-412",
    group: "ЭФБО-03-24",
    kind: "ПР",
    color: colors.accent,
  },
  null,
  null,
  {
    subject: "Веб-разработка",
    room: "А-310",
    group: "ЭФБО-02-24",
    kind: "ПР",
    color: colors.booked,
  },
  {
    subject: "Операционные системы",
    room: "А-412",
    group: "ЭФБО-03-24",
    kind: "ЛАБ",
    color: colors.lab,
  },
  {
    subject: "Системный анализ",
    room: "А-306",
    group: "ЭФБО-01-24, ЭФБО-03-24",
    kind: "ПР",
    color: colors.booked,
  },
];
export function TeacherRetakeAssignmentPage() {
  const { index: initial, dates, save: onSave } = useTeacherRetakes();
  const navigate = useNavigate();
  const [course, setCourse] = useState(initial);
  const [room, setRoom] = useState("А-219");
  const [offset, setOffset] = useState(3);
  const [period, setPeriod] = useState(4);
  const week = Math.floor(offset / 7);
  const date = iso(offset);
  const parent = home + "/" + (course + 1);
  const month = new Date(date).toLocaleString("ru", { month: "long", timeZone: "UTC" });
  const year = date.slice(0, 4);
  const occupied = (p: number) =>
    dates.some((list) => list.some((s) => s.date === date && s.period === p)) ||
    (offset === 3 && p === 2);
  const hasClasses = offset % 7 === 3 || offset % 7 === 5;
  const busy = (p: number) =>
    occupied(p) || (hasClasses && (p === 5 || lessons[p - 1]?.room === room));
  const chosen = period && !busy(period) ? period : 0;
  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        items={[
          { title: <Link to={home}>Мои пересдачи</Link> },
          { title: <Link to={parent}>{courses[course].subject}</Link> },
          { title },
        ]}
      />
      <div className="subject-page">
        <div className="subject-heading">
          <Link to={parent} aria-label="К дисциплине" className="subject-back">
            <ArrowLeft size={20} />
          </Link>
          <h1>{title}</h1>
        </div>
        <div className="assignment">
          <ConfigProvider theme={statusFilterTheme}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chosen) return;
                const capacity = Number(new FormData(e.currentTarget).get("capacity"));
                const id = crypto.randomUUID();
                onSave(course, { id, date, room, period: chosen, count: 0, capacity });
                void navigate(parent + "/" + id, { replace: true });
              }}
            >
              <label>
                Дисциплина
                <Select
                  size="large"
                  aria-label="Дисциплина"
                  value={course}
                  onChange={setCourse}
                  options={courses.flatMap((c, i) =>
                    c.students === 30
                      ? []
                      : [
                          {
                            value: i,
                            label: (
                              <>
                                {c.subject} <small>(Сем {i === 2 ? 2 : 1} из 2)</small>
                              </>
                            ),
                          },
                        ],
                  )}
                />
              </label>
              <label>
                Аудитория
                <Select
                  size="large"
                  aria-label="Аудитория"
                  value={room}
                  onChange={setRoom}
                  options={["А-219", "А-310", "А-412", "А-306"].map((value) => ({
                    value,
                    label: (
                      <>
                        {value} <small>В-78</small>
                      </>
                    ),
                  }))}
                />
              </label>
              <label>
                Рекомендованное количество студентов
                <Input type="number" defaultValue={30} name="capacity" required min={1} step={1} />
              </label>
              <label>
                Выбранное время
                <output aria-live="polite">
                  {dayName(date)}{" "}
                  {chosen ? (
                    <>
                      {chosen} пара <small>{lessonTime(chosen)}</small>
                    </>
                  ) : (
                    "· Выберите пару"
                  )}
                </output>
              </label>
              <Button type="primary" htmlType="submit" disabled={!chosen}>
                Назначить пересдачу
              </Button>
            </form>
          </ConfigProvider>
          <section aria-label="Выбор времени">
            <div className="schedule-card-line week-title">
              <Button
                type="text"
                aria-label="Предыдущая неделя"
                disabled={!week}
                icon={<ChevronLeft size={18} />}
                onClick={() => setOffset(offset - 7)}
              />
              {month[0].toUpperCase() + month.slice(1)} {year}  -  {16 + week} неделя
              <Button
                type="text"
                aria-label="Следующая неделя"
                icon={<ChevronRight size={18} />}
                onClick={() => setOffset(offset + 7)}
              />
            </div>
            <div className="week-days">
              {weekdays.map((name, i) => {
                const n = week * 7 + i;
                const d = iso(n);
                return (
                  <button
                    key={name}
                    aria-label={dayName(d)}
                    aria-pressed={n === offset}
                    onClick={() => setOffset(n)}
                  >
                    {name}
                    <strong>{Number(d.slice(-2))}</strong>
                    <span>
                      {(i === 3 || i === 5) && <i />}
                      {(dates.some((list) => list.some((s) => s.date === d)) || n === 3) && (
                        <i className="booked-dot" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="assignment-options">
              {lessons.map((entry, i) => {
                const p = i + 1;
                const lesson = hasClasses ? entry : null;
                const disabled = busy(p);
                const percent = hasClasses ? [67, 15, 15, 15, 0, 90][i] : 100;
                return (
                  <Fragment key={p}>
                    {i > 0 && <ScheduleBreak label={p === 3 ? "30 мин" : "10 мин"} />}
                    <label className="assignment-option">
                      <span className="availability">
                        {disabled ? (
                          <strong>Занято</strong>
                        ) : (
                          <>
                            <input
                              aria-label={p + " пара"}
                              name="period"
                              type="radio"
                              checked={chosen === p}
                              onChange={() => setPeriod(p)}
                            />
                            <strong>{percent}%</strong>
                            <Progress size={["100%", 5]} showInfo={false} percent={percent} />
                            <small>Доступность студентов</small>
                          </>
                        )}
                      </span>
                      <span className="lesson-card">
                        <span className="schedule-card-line">
                          <span>
                            {lesson && (
                              <Tag variant="solid" color={lesson.color}>
                                {lesson.kind}
                              </Tag>
                            )}
                            <Tag variant="filled">{p} пара</Tag>
                          </span>
                          {lessonTime(p)}
                        </span>
                        <strong>
                          {lesson?.subject ?? (occupied(p) ? "Пересдача" : "Свободная пара")}
                        </strong>
                        {lesson && (
                          <span className="schedule-card-line lesson-footer">
                            <span>{lesson.room}</span>
                            <span>{lesson.group}</span>
                          </span>
                        )}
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
