import { Fragment, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Alert, Breadcrumb, Button, ConfigProvider, Input, Select, Tag } from "antd";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { ApiError, api } from "@/api";
import { formatTimeSlot, useSession } from "@/api/session";
import { statusFilterTheme } from "@/assets/theme";
import { ScheduleBreak } from "@/components/schedule/ScheduleBreak";
import { useTeacherContext } from "@/components/teacher/TeacherRetakesLayout";
import { formatIsoDateRu } from "@/schedule";
import "@/components/schedule/LessonCard/LessonCard.scss";
import "./TeacherRetakeAssignmentPage.scss";

const home = "/teacher/retakes";
const title = "Назначение пересдачи";
const weekdays = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];

function addDaysIso(baseIso: string, offset: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
}

export function TeacherRetakeAssignmentPage() {
  const { subjectId } = useParams();
  const { teacherId, disciplines, retakes, refresh } = useTeacherContext();
  const { timeSlots } = useSession();
  const navigate = useNavigate();

  const todayIso = new Date().toISOString().slice(0, 10);
  const [disciplineId, setDisciplineId] = useState<number>(
    Number(subjectId) || disciplines[0]?.id || 0,
  );
  const [audNumber, setAudNumber] = useState("А-219");
  const [projectedCount, setProjectedCount] = useState(30);
  const [offset, setOffset] = useState(2);
  const [timeSlotId, setTimeSlotId] = useState<number>(() => timeSlots[0]?.id ?? 1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const week = Math.floor(offset / 7);
  const date = addDaysIso(todayIso, offset);
  const selectedSlot = timeSlots.find((s) => s.id === timeSlotId) ?? timeSlots[0];
  const currentDiscipline = disciplines.find((d) => d.id === disciplineId);
  const parent = `${home}/${disciplineId}`;
  const month = new Date(`${date}T00:00:00Z`).toLocaleString("ru", {
    month: "long",
    timeZone: "UTC",
  });
  const year = date.slice(0, 4);

  const myRetakes = retakes.filter(
    (r) => r.responsible_teacher_id === teacherId && r.status === "scheduled",
  );
  const occupiedSlotIds = new Set(
    myRetakes.filter((r) => r.date === date).map((r) => r.time_slot.id),
  );

  async function handleSubmit() {
    if (!selectedSlot || !disciplineId || !audNumber.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.teacher.createRetake({
        discipline_id: disciplineId,
        date,
        time_slot_id: selectedSlot.id,
        aud_number: audNumber.trim(),
        projected_count: projectedCount,
      });
      await refresh();
      void navigate(`${parent}/${created.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось назначить пересдачу");
    } finally {
      setSubmitting(false);
    }
  }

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
            className="subject-back"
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
                  size="large"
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
              <Button
                type="primary"
                htmlType="submit"
                loading={submitting}
                disabled={
                  !disciplineId ||
                  !selectedSlot ||
                  !audNumber.trim() ||
                  occupiedSlotIds.has(selectedSlot.id)
                }
              >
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
                onClick={() => setOffset(Math.max(1, offset - 7))}
              />
              {month[0].toUpperCase() + month.slice(1)} {year}
              <Button
                type="text"
                aria-label="Следующая неделя"
                icon={<ChevronRight size={18} />}
                onClick={() => setOffset(offset + 7)}
              />
            </div>
            <div className="week-days">
              {weekdays.map((name, i) => {
                const n = week * 7 + i + 1;
                const d = addDaysIso(todayIso, n);
                const hasRetakes = myRetakes.some((r) => r.date === d);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-label={formatIsoDateRu(d)}
                    aria-pressed={n === offset}
                    onClick={() => setOffset(n)}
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
