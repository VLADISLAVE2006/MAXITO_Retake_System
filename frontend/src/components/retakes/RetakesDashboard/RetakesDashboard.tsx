import { SchedulePeriodNotice } from "@/components/teacher/SchedulePeriodNotice";
import type { DisciplineRead } from "@/api";
import { buildDashboard, type DashboardRetake } from "./dashboardUtils";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Breadcrumb, Button, Card, Empty, Tag } from "antd";
import { Archive, CalendarCheck, Library, Users } from "lucide-react";
import { colors } from "@/assets/theme";
import { StatusFilter } from "@/components/retakes/RetakeStatusFilter";
import { SummaryRow } from "@/components/retakes/RetakeSummary/RetakeSummary";

import { assessmentLabels } from "@/api/assessment";
import { formatTimeSlot } from "@/schedule";
import "@/components/retakes/RetakeCard/RetakeCard.scss";
import "./Dashboard.scss";
import "./RetakesDashboard.scss";

type DisciplineFilter = "all" | "booked" | "noDates";

const groupPlural = new Intl.PluralRules("ru");

function groupSummary(groups: string[]) {
  if (groups.length < 2) return groups[0] ?? "Нет групп";
  const remaining = groups.length - 1;
  const form = groupPlural.select(remaining);
  const noun = form === "one" ? "группа" : form === "few" ? "группы" : "групп";
  return `${groups[0]} и ещё ${remaining} ${noun}`;
}

export function RetakesDashboard({
  disciplines: disciplineList,
  retakes,
  role,
  adminSummary,
  sessionPath,
  disciplinePath,
  actionPath,
}: {
  disciplines: DisciplineRead[];
  retakes: DashboardRetake[];
  role: "admin" | "teacher";
  adminSummary?: React.ReactElement;
  sessionPath: (item: DashboardRetake) => string;
  disciplinePath: (id: number, next?: DashboardRetake) => string;
  actionPath: string;
}) {
  const admin = role === "admin";
  const [filter, setFilter] = useState<DisciplineFilter>("all");
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab");
  const sessionsVisible = tab === "sessions";
  const archive = tab === "archive";
  const disciplinesVisible = !sessionsVisible && !archive;
  const navigate = useNavigate();

  const {
    disciplineById,
    scheduledRetakes,
    elapsedRetakes,
    upcomingByDiscipline,
    disciplines,
    withDates,
    sessionDays,
  } = buildDashboard(disciplineList, retakes);
  const visibleDisciplines =
    filter === "all"
      ? disciplines
      : filter === "booked"
        ? withDates
        : disciplines.filter((item) => item.upcoming_retakes === 0);
  const cards = archive
    ? elapsedRetakes.map((session) => {
        const discipline = disciplineById.get(session.discipline_id);
        return {
          id: session.id,
          name: session.discipline_name,
          groups: session.groups?.length
            ? session.groups.map((group) => group.name)
            : discipline?.groups,
          assessment_type: session.assessment_type ?? discipline?.assessment_type,
          registered_count: session.registered_count,
          projected_count: session.projected_count,
          session,
        };
      })
    : visibleDisciplines;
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
          <ul className="retake-grid">
            <SummaryRow
              label={admin ? "Даты назначены" : "Дисциплин с датами"}
              count={withDates.length}
              total={disciplines.length}
              color={colors.accent}
            />
            <SummaryRow
              label={admin ? "Пересдач прошло" : "Пересдач проведено"}
              count={elapsedRetakes.length}
              total={scheduledRetakes.length}
              color={admin ? colors.accent : colors.booked}
            />
            {adminSummary}
          </ul>
          <div className="schedule-action">
            {!admin && <SchedulePeriodNotice />}
            <Button
              type="primary"
              size="large"
              disabled={!admin && !disciplines.length}
              onClick={() => void navigate(actionPath)}
            >
              {admin ? "Расписание" : "+ Добавить дату"}
            </Button>
          </div>
        </section>
        <section className="teacher-list" aria-label="Мои пересдачи">
          <div className="teacher-toolbar">
            <div className="teacher-switch">
              <Button
                icon={<Library size={16} />}
                aria-pressed={disciplinesVisible}
                onClick={() => setParams({})}
              >
                Дисциплины
              </Button>
              <Button
                icon={<CalendarCheck size={16} />}
                aria-pressed={sessionsVisible}
                onClick={() => setParams({ tab: "sessions" })}
              >
                Пересдачи
              </Button>
              <Button
                aria-label="Архив пересдач"
                title="Архив пересдач"
                icon={<Archive size={14} />}
                aria-pressed={archive}
                onClick={() => setParams({ tab: "archive" })}
              />
            </div>{" "}
            {disciplinesVisible && (
              <StatusFilter<DisciplineFilter>
                label="Статус дисциплины"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "all", label: "Все" },
                  { value: "booked", label: admin ? "Даты назначены" : "Есть запись" },
                  { value: "noDates", label: "Нет дат" },
                ]}
              />
            )}
          </div>
          {sessionsVisible ? (
            sessionDays.length ? (
              sessionDays.map(({ iso, date, entries }) => (
                <section key={iso} className="teacher-day">
                  <h2>{date}</h2>
                  {entries.map((item) => {
                    const discipline = disciplineById.get(item.discipline_id);
                    const typeLabel =
                      assessmentLabels[
                        item.assessment_type ?? discipline?.assessment_type ?? "credit"
                      ];
                    return (
                      <Card key={item.id} className="retake-card booked">
                        <div className="schedule-card-line retake-details">
                          <div className="card-row retake-badges">
                            <Tag
                              variant="solid"
                              color={typeLabel === "ЗАЧ" ? "#cc4c90" : colors.accent}
                            >
                              {typeLabel}
                            </Tag>
                            <Tag className="type-tag" variant="filled">
                              {item.time_slot.para_number} пара
                            </Tag>
                          </div>
                          <span>{formatTimeSlot(item.time_slot)}</span>
                        </div>
                        <h3>
                          <Link className="card-action" to={sessionPath(item)}>
                            {item.discipline_name}
                          </Link>
                        </h3>
                        <div className="card-row retake-footer">
                          <span>{item.aud_number}</span>
                          <span className="card-row">
                            <Users size={16} />
                            {item.registered_count}/{item.projected_count}
                          </span>
                        </div>
                      </Card>
                    );
                  })}
                </section>
              ))
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Нет назначенных пересдач" />
            )
          ) : cards.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                archive ? "Нет прошедших пересдач" : "Нет дисциплин по выбранному статусу"
              }
            />
          ) : (
            cards.map((item) => {
              const session = "session" in item ? item.session : undefined;
              const count = "upcoming_retakes" in item ? item.upcoming_retakes : 0;
              const next = admin && !session ? upcomingByDiscipline.get(item.id)?.[0] : undefined;
              const [status, color] = session
                ? ["АРХИВ", "#707070"]
                : count
                  ? ["Запись", colors.booked]
                  : ["Нет дат", colors.blocked];
              const typeLabel = item.assessment_type ? assessmentLabels[item.assessment_type] : "—";
              return (
                <Card key={item.id} className={session ? "retake-card" : "retake-card booked"}>
                  <div className="schedule-card-line retake-details">
                    <div className="card-row retake-badges">
                      <Tag variant="solid" color={color}>
                        {status}
                      </Tag>
                      <Tag className="type-tag" variant="filled">
                        {typeLabel}
                      </Tag>
                    </div>
                    {!session && (
                      <span>
                        {admin ? "Пересдач назначено" : "Дат назначено"}: {count}
                      </span>
                    )}
                  </div>
                  <h2>
                    <Link
                      className="card-action"
                      to={session ? sessionPath(session) : disciplinePath(item.id, next)}
                      title={
                        session && [session.date, formatTimeSlot(session.time_slot)].join(" · ")
                      }
                      state={admin ? { disciplineName: item.name } : undefined}
                    >
                      {item.name}
                    </Link>
                  </h2>
                  <div className="card-row retake-footer">
                    <span title={item.groups?.join(", ")}>
                      {item.groups ? groupSummary(item.groups) : "Группы не указаны"}
                    </span>
                    <span className="card-row">
                      <Users size={16} />
                      {item.registered_count}/{item.projected_count}
                    </span>
                  </div>
                </Card>
              );
            })
          )}
        </section>
      </div>
    </>
  );
}
