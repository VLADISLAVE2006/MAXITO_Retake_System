import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Breadcrumb, Button, Card, Empty, Modal, Tag } from "antd";
import { Archive, CalendarCheck, Library, Users } from "lucide-react";
import { formatTimeSlot } from "@/api/session";
import { colors } from "@/assets/theme";
import { StatusFilter } from "@/components/retakes/RetakeStatusFilter";
import { SummaryRow } from "@/components/retakes/RetakeSummary/RetakeSummary";
import { useTeacherContext } from "@/components/teacher/TeacherRetakesLayout";
import { formatIsoDateRu } from "@/schedule";
import "@/components/retakes/RetakeCard/RetakeCard.scss";
import "../RetakesPage/RetakesPage.scss";
import "./TeacherRetakesPage.scss";

type DisciplineFilter = "all" | "booked" | "noDates";

const groupPlural = new Intl.PluralRules("ru");

function groupSummary(groups: string[]) {
  if (groups.length < 2) return groups[0] ?? "Нет групп";
  const remaining = groups.length - 1;
  const form = groupPlural.select(remaining);
  const noun = form === "one" ? "группа" : form === "few" ? "группы" : "групп";
  return `${groups[0]} и ещё ${remaining} ${noun}`;
}

export function TeacherRetakesPage() {
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [filter, setFilter] = useState<DisciplineFilter>("all");
  const [params, setParams] = useSearchParams();
  const sessionsVisible = params.get("tab") === "sessions";
  const navigate = useNavigate();
  const { disciplines: disciplineList, retakes } = useTeacherContext();

  const disciplineById = new Map(disciplineList.map((d) => [d.id, d]));
  const scheduledRetakes = retakes.filter((r) => r.status === "scheduled");
  const elapsedRetakes = scheduledRetakes.filter((r) => r.elapsed);
  const disciplines = disciplineList.map((item) => {
    const { upcoming_retakes, registered_count, projected_count } = item;
    if (upcoming_retakes != null && registered_count != null && projected_count != null) {
      return { ...item, upcoming_retakes, registered_count, projected_count };
    }
    const upcoming = scheduledRetakes.filter((r) => !r.elapsed && r.discipline_id === item.id);
    return {
      ...item,
      upcoming_retakes: upcoming_retakes ?? upcoming.length,
      registered_count:
        registered_count ?? upcoming.reduce((total, r) => total + r.registered_count, 0),
      projected_count:
        projected_count ?? upcoming.reduce((total, r) => total + r.projected_count, 0),
    };
  });
  const withDates = disciplines.filter((item) => item.upcoming_retakes > 0);
  const visibleDisciplines =
    filter === "all"
      ? disciplines
      : filter === "booked"
        ? withDates
        : disciplines.filter((item) => item.upcoming_retakes === 0);
  const groupedByDate = new Map<string, typeof scheduledRetakes>();
  for (const retake of scheduledRetakes) {
    const list = groupedByDate.get(retake.date) ?? [];
    list.push(retake);
    groupedByDate.set(retake.date, list);
  }
  const sessionDays = [...groupedByDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([iso, entries]) => ({
      iso,
      date: formatIsoDateRu(iso),
      entries: [...entries].sort((a, b) => a.time_slot.para_number - b.time_slot.para_number),
    }));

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
            <SummaryRow
              label="Дисциплин с датами"
              count={withDates.length}
              total={disciplines.length}
              color={colors.accent}
            />
            <SummaryRow
              label="Пересдач проведено"
              count={elapsedRetakes.length}
              total={scheduledRetakes.length}
              color={colors.booked}
            />
          </ul>
          <div className="schedule-action">
            <Button
              type="primary"
              size="large"
              disabled={!disciplines.length}
              onClick={() => void navigate("new")}
            >
              + Добавить дату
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
                  { value: "booked", label: "Есть запись" },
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
                    <Link to={`/teacher/retakes/${item.discipline_id}/${item.id}`}>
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
                    const typeLabel = discipline?.assessment_type === "exam" ? "ЭКЗ" : "ЗАЧ";
                    return (
                      <Card key={item.id} className="retake-card booked">
                        <div className="retake-details">
                          <div className="retake-badges">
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
                          <Link
                            className="retake-card-link"
                            to={`/teacher/retakes/${item.discipline_id}/${item.id}`}
                          >
                            {item.discipline_name}
                          </Link>
                        </h3>
                        <div className="retake-footer">
                          <span>{item.aud_number}</span>
                          <span>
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
              const [status, color] = count
                ? ["Запись", colors.booked]
                : ["Нет дат", colors.blocked];
              const typeLabel =
                item.assessment_type === "coursework"
                  ? "КУР"
                  : item.assessment_type === "exam"
                    ? "ЭКЗ"
                    : "ЗАЧ";
              return (
                <Card key={item.id} className="retake-card booked">
                  <div className="retake-details">
                    <div className="retake-badges">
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
                    <Link className="retake-card-link" to={`/teacher/retakes/${item.id}`}>
                      {item.name}
                    </Link>
                  </h2>
                  <div className="retake-footer">
                    <span title={item.groups?.join(", ")}>
                      {item.groups ? groupSummary(item.groups) : "Группы не указаны"}
                    </span>
                    <span>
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
