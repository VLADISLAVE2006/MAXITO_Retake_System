import { useState } from "react";
import { Alert, Button, Empty, Spin, Tag } from "antd";
import { addDaysIso, monday, formatTimeSlot, moscowToday } from "@/schedule";
import { ScheduleCalendar } from "./AdminSchedulePage/ScheduleCalendar";
import { eventKey, eventLabel, useCalendar } from "./useCalendar";
import "./SchedulePage/SchedulePage.scss";
import "./AdminSchedulePage/AdminSchedulePage.scss";
import "./CalendarPage.scss";

const today = () => new Date(moscowToday() + "T12:00:00");
export default function CalendarPage({ role }: { role: "student" | "teacher" }) {
  const [day, select] = useState(today);
  const from = monday(new Date(day.getFullYear(), day.getMonth(), 1)).toLocaleDateString("sv-SE");
  const { events, loading, failed, retry } = useCalendar(role, from, addDaysIso(from, 41));
  const selected = events.filter((e) => e.date === day.toLocaleDateString("sv-SE"));
  return (
    <section className="schedule-page admin-schedule">
      <div className="schedule-heading">
        <h1>Мои занятия</h1>
        <Button onClick={() => select(today())}>Сегодня</Button>
      </div>
      <div className="admin-columns">
        <ScheduleCalendar day={day} select={select} entries={events} countLabel="событий" />
        <section className="day-agenda" aria-live="polite" aria-busy={loading}>
          <h2>
            {day.toLocaleDateString("ru", { weekday: "long", day: "numeric", month: "long" })}
          </h2>
          {loading ? (
            <Spin />
          ) : failed ? (
            <Alert
              type="error"
              title="Не удалось загрузить расписание"
              action={<Button onClick={retry}>Повторить</Button>}
            />
          ) : selected.length === 0 ? (
            <Empty description="Нет занятий и пересдач" />
          ) : (
            selected.map((e) => (
              <article key={eventKey(e)}>
                <div>
                  <strong>{e.time_slot.para_number} пара</strong>
                  <div>{formatTimeSlot(e.time_slot)}</div>
                </div>
                <div>
                  <Tag color={e.event_type === "retake" ? "blue" : "default"}>{eventLabel(e)}</Tag>
                  <h3>{e.discipline_name}</h3>
                  <div>
                    {[
                      e.aud_number,
                      role === "student" ? e.teacher_name : e.groups.map((g) => g.name).join(", "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                  {e.lesson_conflict && <Tag color="orange">Пересечение с занятием</Tag>}
                  {e.registration_status === "archived" && <Tag>Запись в архиве</Tag>}
                </div>
              </article>
            ))
          )}
        </section>
      </div>
    </section>
  );
}
