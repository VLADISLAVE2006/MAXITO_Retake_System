import type { DisciplineRead } from "@/api";
import { buildDashboard, type DashboardRetake } from "./dashboardUtils";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Breadcrumb, Button, Card, Empty, Modal, Tag } from "antd";
import { Archive, CalendarCheck, Library, Users } from "lucide-react";
import { colors } from "@/assets/theme";
import { StatusFilter } from "@/components/retakes/RetakeStatusFilter";
import { SummaryRow } from "@/components/retakes/RetakeSummary/RetakeSummary";

import { assessmentLabels } from "@/api/assessment";
import { formatTimeSlot, formatIsoDateRu } from "@/schedule";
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
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [filter, setFilter] = useState<DisciplineFilter>("all");
  const [params, setParams] = useSearchParams();
  const sessionsVisible = params.get("tab") === "sessions";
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
                aria-pressed={!sessionsVisible}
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
                onClick={() => setArchiveOpen(true)}
              />
            </div>{" "}
            {!sessionsVisible && (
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
          <Modal
            title="Архив пересдач"
            open={archiveOpen}
            onCancel={() => setArchiveOpen(false)}
            footer={null}
          >
            {elapsedRetakes.length ? (
              <ul className="teacher-archive">
                {elapsedRetakes.map((item) => (
                  <li key={item.id}>
                    <Link to={sessionPath(item)}>
                      {formatIsoDateRu(item.date)} · {formatTimeSlot(item.time_slot)} ·{" "}
                      {item.discipline_name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Нет прошедших пересдач" />
            )}
          </Modal>
          {sessionsVisible ? (
            sessionDays.length ? (
              sessionDays.map(({ iso, date, entries }) => (
                <section key={iso} className="teacher-day">
                  <h2>{date}</h2>
                  {entries.map((item) => {
                    const discipline = disciplineById.get(item.discipline_id);
                    const typeLabel = assessmentLabels[discipline?.assessment_type ?? "credit"];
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
          ) : visibleDisciplines.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="Нет дисциплин по выбранному статусу"
            />
          ) : (
            visibleDisciplines.map((item) => {
              const count = item.upcoming_retakes;
              const next = admin ? upcomingByDiscipline.get(item.id)?.[0] : undefined;
              const [status, color] = count
                ? ["Запись", colors.booked]
                : ["Нет дат", colors.blocked];
              const typeLabel = assessmentLabels[item.assessment_type];
              return (
                <Card key={item.id} className="retake-card booked">
                  <div className="schedule-card-line retake-details">
                    <div className="card-row retake-badges">
                      <Tag variant="solid" color={color}>
                        {status}
                      </Tag>
                      <Tag className="type-tag" variant="filled">
                        {typeLabel}
                      </Tag>
                    </div>
                    <span>Пересдач назначено: {count}</span>
                  </div>
                  <h2>
                    <Link
                      className="card-action"
                      to={disciplinePath(item.id, next)}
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
