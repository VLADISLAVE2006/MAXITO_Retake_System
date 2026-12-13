import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Breadcrumb, Button, Card, Empty, Modal, Tag } from "antd";
import { Archive, Users } from "lucide-react";
import { formatTimeSlot } from "@/api/session";
import { colors } from "@/assets/theme";
import { SummaryRow } from "@/components/retakes/RetakeSummary/RetakeSummary";
import { useTeacherContext } from "@/components/teacher/TeacherRetakesLayout";
import { formatIsoDateRu } from "@/schedule";
import "@/components/retakes/RetakeCard/RetakeCard.scss";
import "../RetakesPage/RetakesPage.scss";
import "./TeacherRetakesPage.scss";

export function TeacherRetakesPage() {
  const [params, setParams] = useSearchParams();
  const sessionsVisible = params.get("tab") === "sessions";
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const { disciplines, retakes } = useTeacherContext();

  const disciplineById = new Map(disciplines.map((d) => [d.id, d]));
  const scheduledRetakes = retakes.filter((r) => r.status === "scheduled");
  const upcomingRetakes = scheduledRetakes.filter((r) => !r.elapsed);
  const elapsedRetakes = scheduledRetakes.filter((r) => r.elapsed);
  const disciplinesWithRetakes = new Set(upcomingRetakes.map((r) => r.discipline_id)).size;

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
              count={disciplinesWithRetakes}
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
          ) : (
            disciplines.map((item) => {
              const count = upcomingRetakes.filter((r) => r.discipline_id === item.id).length;
              const [status, color] = count
                ? ["Запись", colors.booked]
                : ["Нет дат", colors.blocked];
              const typeLabel = item.assessment_type === "exam" ? "ЭКЗ" : "ЗАЧ";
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
                    <span>Должников: {item.debtors_count}</span>
                    <span>
                      <Users size={16} />
                      {item.debtors_count}
                    </span>
                  </div>
                </Card>
              );
            })
          )}
        </section>
      </div>
      <Modal
        title="Расписание пересдач"
        open={scheduleOpen}
        onCancel={() => setScheduleOpen(false)}
        footer={null}
      >
        {sessionDays.length ? (
          sessionDays.map(({ iso, date, entries }) => (
            <section key={iso}>
              <strong>{date}</strong>
              {entries.map((item) => (
                <p className="schedule-card-line" key={item.id}>
                  {formatTimeSlot(item.time_slot)} <span>{item.discipline_name}</span>{" "}
                  {item.aud_number}
                </p>
              ))}
            </section>
          ))
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Нет назначенных пересдач" />
        )}
      </Modal>
    </>
  );
}
