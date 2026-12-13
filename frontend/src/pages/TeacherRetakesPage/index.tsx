import { lessonTime } from "@/schedule";
import { disciplines, useTeacherRetakes } from "@/teacherRetakes";
import { Link, useSearchParams } from "react-router";
import { useState } from "react";
import { Breadcrumb, Button, Card, Modal, Tag } from "antd";
import { Archive, Users } from "lucide-react";
import { colors } from "@/assets/theme";
import { SummaryRow } from "@/components/retakes/RetakeSummary/RetakeSummary";
import "@/components/retakes/RetakeCard/RetakeCard.scss";
import "../RetakesPage/RetakesPage.scss";
import "./TeacherRetakesPage.scss";

const debts = [
  { label: "Закрыто", color: colors.accent, count: 24 },
  { label: "Есть запись", color: colors.booked, count: 28 },
  { label: "Нет записи", color: colors.unbooked, count: 5 },
  { label: "Не набран порог", color: colors.blocked, count: 3 },
];
const total = debts.reduce((sum, item) => sum + item.count, 0);
const credit = {
  subject: disciplines[1].subject,
  type: disciplines[1].type,
  number: 1,
  period: 2,
  time: "10:40 - 12:10",
  room: "А-219",
  students: 10,
  capacity: 30,
};
const exam = { ...credit, subject: "Операционные системы", type: "ЭКЗ", number: 2 };
const demoDays = [
  { iso: "2026-12-12", date: "12 декабря, сегодня", entries: [credit] },
  { iso: "2026-12-17", date: "17 декабря, вторник", entries: [credit, exam] },
  { iso: "2026-12-18", date: "18 декабря, среда", entries: [credit] },
];

export function TeacherRetakesPage() {
  const [params, setParams] = useSearchParams();
  const sessionsVisible = params.get("tab") === "sessions";
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const { dates } = useTeacherRetakes();
  const sessionDays = demoDays.map((day) => ({ ...day, entries: [...day.entries] }));
  dates.forEach((list, i) =>
    list.forEach((slot, n) => {
      if (slot.id.startsWith("2026-")) return;
      let day = sessionDays.find((d) => d.iso === slot.date);
      if (!day) {
        day = {
          iso: slot.date,
          date: new Date(slot.date).toLocaleString("ru", {
            day: "numeric",
            month: "long",
            weekday: "long",
          }),
          entries: [],
        };
        sessionDays.push(day);
      }
      day.entries.push({
        subject: disciplines[i].subject,
        type: disciplines[i].type,
        number: n + 1,
        period: slot.period,
        time: lessonTime(slot.period),
        room: slot.room,
        students: slot.count,
        capacity: slot.capacity,
      });
      day.entries.sort((a, b) => a.period - b.period);
    }),
  );
  sessionDays.sort((a, b) => a.iso.localeCompare(b.iso));
  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        aria-label="Хлебные крошки"
        items={[{ title: "Мои пересдачи", "aria-current": "page" }]}
      />
      <div className="dashboard teacher-dashboard">
        <h1>Мои пересдачи</h1>
        <section className="summary" aria-label="Сводка по пересдачам">
          <ul className="summary-list">
            <SummaryRow label="Закрыто дисциплин" count={3} total={10} color={colors.accent} />
            <SummaryRow label="Пересдач проведено" count={2} total={10} color={colors.booked} />
          </ul>
          <h2>Задолженности</h2>
          <div className="summary-progress debt-chart" aria-hidden="true">
            {debts.map(({ label, color, count }) => (
              <span key={label} style={{ flex: count, backgroundColor: color }} />
            ))}
          </div>
          <ul className="debt-legend">
            {debts.map(({ label, color, count }) => (
              <li key={label} style={{ borderColor: color }}>
                {label}
                <div>
                  <strong>
                    {count} из {total}
                  </strong>{" "}
                  {Math.round((count / total) * 100)}%
                </div>
              </li>
            ))}
          </ul>
          <div className="schedule-action">
            <Button type="primary" size="large" onClick={() => setScheduleOpen(true)}>
              Расписание пересдач
            </Button>
          </div>
        </section>
        <section className="teacher-list" aria-label="Мои пересдачи">
          <div className="teacher-switch">
            {["Дисциплины", "Пересдачи"].map((label, index) => (
              <Button
                key={label}
                icon={<Archive size={14} />}
                aria-pressed={sessionsVisible === (index === 1)}
                onClick={() => setParams(index === 1 ? { tab: "sessions" } : {})}
              >
                {label}
              </Button>
            ))}
          </div>
          {sessionsVisible
            ? sessionDays.map(({ date, entries }) => (
                <section key={date} className="teacher-day">
                  <h2>{date}</h2>
                  {entries.map((item) => (
                    <Card key={item.subject + item.period} className="retake-card booked">
                      <div className="retake-details">
                        <div className="retake-badges">
                          <Tag
                            variant="solid"
                            color={item.type === "ЗАЧ" ? "#cc4c90" : colors.accent}
                          >
                            {item.type}
                          </Tag>
                          <Tag className="type-tag session-number" variant="filled">
                            Дата {item.number}/3
                          </Tag>
                          <Tag className="type-tag" variant="filled">
                            {item.period} пара
                          </Tag>
                        </div>
                        <span>{item.time}</span>
                      </div>
                      <h3>{item.subject}</h3>
                      <div className="retake-footer">
                        <span>{item.room}</span>
                        <span>
                          <Users size={16} />
                          {item.students}/{item.capacity}
                        </span>
                      </div>
                    </Card>
                  ))}
                </section>
              ))
            : disciplines.map((item, index) => {
                const closed = item.students === 30;
                const [status, color] = closed
                  ? ["Закрыто", colors.accent]
                  : dates[index].length
                    ? ["Запись", colors.booked]
                    : ["Нет дат", colors.blocked];
                return (
                  <Card key={index} className={closed ? "retake-card" : "retake-card booked"}>
                    <div className="retake-details">
                      <div className="retake-badges">
                        <Tag variant="solid" color={color}>
                          {status}
                        </Tag>
                        <Tag className="type-tag" variant="filled">
                          {item.type}
                        </Tag>
                      </div>
                      {!closed && <span>Пересдач назначено: {dates[index].length}</span>}
                    </div>
                    <h2>
                      <Link className="retake-card-link" to={"/teacher/retakes/" + (index + 1)}>
                        {item.subject}
                      </Link>
                    </h2>
                    <div className="retake-footer">
                      <span>{item.groups}</span>
                      <span>
                        <Users size={16} />
                        {item.students}/30
                      </span>
                    </div>
                  </Card>
                );
              })}
        </section>
      </div>
      <Modal
        title="Расписание пересдач"
        open={scheduleOpen}
        onCancel={() => setScheduleOpen(false)}
        footer={null}
      >
        {sessionDays.map(({ date, entries }) => (
          <section key={date}>
            <strong>{date}</strong>
            {entries.map((item) => (
              <p className="schedule-card-line" key={item.subject + item.period}>
                {item.time} <span>{item.subject}</span> {item.room}
              </p>
            ))}
          </section>
        ))}
      </Modal>
    </>
  );
}
