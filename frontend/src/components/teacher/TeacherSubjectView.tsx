import { type ReactNode } from "react";
import { useTeacherRetakes, disciplines, past, label, type TeacherDate } from "@/teacherRetakes";
import { useState } from "react";

import { Link, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { Breadcrumb, Button, Card, ConfigProvider, Input, Select, Tag } from "antd";
import { colors, statusFilterTheme } from "@/assets/theme";
import { retakes } from "@/retakes";
import "@/pages/SubjectPage/SubjectPage.scss";
import "@/components/retakes/SubjectOverview/SubjectOverview.scss";
import "./TeacherSubjectView.scss";

const groups = ["ЭФБО-01-24", "ЭФБО-02-24", "ЭФБО-03-24", "ЭФБО-16-23"];
const names = [
  "Иванов И. И.",
  "Петрова А. С.",
  "Смирнов Д. А.",
  "Кузнецова М. В.",
  "Лебедев Н. П.",
  "Соколова А. В.",
  "Попов А. К.",
  "Васильева Е. С.",
  "Морозов А. П.",
  "Новикова К. А.",
  "Козлов М. Д.",
  "Волков И. О.",
  "Орлова В. И.",
  "Зайцев К. В.",
  "Павлов А. С.",
  "Семёнова Н. Д.",
  "Голубев В. А.",
  "Виноградова Е. М.",
  "Богданов И. С.",
  "Воробьёва К. Н.",
  "Фёдоров М. А.",
  "Михайлова В. Д.",
  "Беляев Д. С.",
  "Тарасова И. А.",
  "Белов С. П.",
  "Комарова М. Д.",
  "Киселёв О. С.",
  "Никитина А. К.",
  "Гусев Р. П.",
  "Макарова Н. А.",
];
const statuses = {
  Записан: colors.booked,
  "Нет допуска": colors.blocked,
  "Не записан": colors.unbooked,
  Закрыто: "#41d552",
};
const home = "/teacher/retakes";

export function TeacherSubjectView({
  selected,
  children,
}: {
  selected?: TeacherDate;
  children: ReactNode;
}) {
  const { index, dates } = useTeacherRetakes();
  const { subject, type, students: count } = disciplines[index];
  const closed = count === 30;
  const slots = dates[index];
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("Все");
  const [group, setGroup] = useState("Все группы");
  const course = retakes.find((entry) => entry.subject === subject)?.details?.courseUrl;
  const { subjectId } = useParams();
  const parent = home + "/" + subjectId;
  const history = closed || slots.some((s) => s.count);
  const students = names.map((name, i) => {
    const slot = slots.find(
      (s) => s.count > 0 && (s.id === "2026-12-14" ? i < 6 : i >= 6 && i < 16),
    );
    const state: keyof typeof statuses =
      closed || i >= 24 ? "Закрыто" : slot ? "Записан" : i === 16 ? "Нет допуска" : "Не записан";
    return { name, group: groups[[0, 1, 0, 2, 1][i] ?? i % groups.length], state, slot };
  });
  const done = students.filter((s) => s.state === "Закрыто").length;
  const roster = selected
    ? students.filter((s, i) => (selected === past ? i < past.count : s.slot === selected))
    : students;
  const visible = roster.filter(
    (s) =>
      (group === "Все группы" || s.group === group) &&
      (status === "Все" || s.state === status) &&
      s.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        items={[
          { title: <Link to={home}>Мои пересдачи</Link> },
          ...(selected
            ? [{ title: <Link to={parent}>{subject}</Link> }, { title: label(selected.date) }]
            : [{ title: subject }]),
        ]}
      />
      <div className="subject-page">
        <div className="subject-heading">
          <Link
            className="subject-back"
            to={selected ? parent : home}
            aria-label={selected ? "К дисциплине" : "К моим пересдачам"}
          >
            <ArrowLeft size={20} />
          </Link>
          <h1>{selected ? label(selected.date) : subject}</h1>
        </div>
        <Card className="subject-overview teacher-overview">
          <div className="subject-identity">
            <div className="subject-meta">
              <Tag variant="solid" color={closed ? colors.accent : colors.booked}>
                {closed ? "ЗАКРЫТО" : "ОТКРЫТО"}
              </Tag>
              <Tag variant="filled">{type}</Tag>
            </div>
            <h2>{subject}</h2>
            <p>Семестр 1 из 2</p>
            <Button href={course} disabled={!course} target="_blank" rel="noopener noreferrer">
              Курс в СДО
            </Button>
          </div>
          <div className="course-groups">
            Учебные группы
            <p>
              {groups.map((name, i) => (
                <span key={name}>
                  {name}
                  {i < groups.length - 1 ? "," : ""}
                </span>
              ))}
            </p>
          </div>
          <div className="course-totals">
            <p>
              Назначено пересдач <strong>{slots.length + Number(history)}</strong>
            </p>
            <p>
              Всего задолженностей <strong>{students.length}</strong>
            </p>
            <p>
              Закрыто задолженностей <strong>{done}</strong>
            </p>
          </div>
        </Card>
        <div className={selected ? "teacher-content session-content" : "teacher-content"}>
          <section className="teacher-dates" aria-label="Даты пересдач">
            {children}{" "}
          </section>
          <section className="debtors">
            <div className="schedule-card-line">
              <h2>{selected ? "Список записанных" : "Список должников"}</h2>
              <span>
                {selected ? (
                  <>
                    Записалось <b>{roster.length}</b> студентов
                  </>
                ) : (
                  <>
                    Закрыто <b>{done}</b> из {students.length}
                  </>
                )}
              </span>
            </div>
            <ConfigProvider theme={statusFilterTheme}>
              <Input
                allowClear
                aria-label="Поиск студента"
                placeholder="Поиск студента"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="student-filters">
                <Select
                  size="large"
                  aria-label="Статус"
                  value={status}
                  onChange={setStatus}
                  options={["Все", ...new Set(roster.map((s) => s.state))].map((value) => ({
                    value,
                    label: value,
                  }))}
                />
                <Select
                  size="large"
                  aria-label="Группа"
                  value={group}
                  onChange={setGroup}
                  options={["Все группы", ...groups].map((value) => ({ value, label: value }))}
                />
              </div>
            </ConfigProvider>
            <ul key={search + group + status} tabIndex={0} aria-label="Студенты">
              {visible.map((s) => (
                <li key={s.name}>
                  <div>
                    <strong>{s.name}</strong>
                    {s.group}
                  </div>
                  {!selected && (
                    <div>
                      <span>
                        <i style={{ background: statuses[s.state] }} />
                        {s.state}
                      </span>
                      {s.slot && (
                        <Link to={s.slot.id}>
                          {label(s.slot.date)} · {s.slot.period} пара ›
                        </Link>
                      )}
                      {s.state === "Нет допуска" && <small>Баллы 3/10</small>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {!visible.length && <p role="status">Студенты не найдены</p>}
          </section>
        </div>
      </div>
    </>
  );
}
