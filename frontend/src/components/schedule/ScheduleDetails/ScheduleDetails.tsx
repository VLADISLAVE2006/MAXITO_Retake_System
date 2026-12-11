import { useState } from "react";
import { Button, Card, Progress, Tag } from "antd";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { conflict, dateLabel, hasGap, lessonTime, slots, type Slot } from "../../../schedule";
import "./ScheduleDetails.scss";

interface ScheduleDetailsProps {
  slot: Slot;
  entries: Slot[];
  bookings: Slot[];
  alternatives: boolean;
  onAlternatives: (show: boolean) => void;
  draft: boolean;
}

function detailsPath(slot: Slot) {
  return `/retakes/${slot.course}?${new URLSearchParams({ slot: slot.id })}`;
}

export function ScheduleDetails({
  slot,
  entries,
  bookings,
  alternatives,
  onAlternatives,
  draft,
}: ScheduleDetailsProps) {
  const [pending, setPending] = useState<Slot>();
  const booked = bookings.some(({ id }) => id === slot.id);
  const overlapping = conflict(slot);
  const otherRetake = entries.find(
    (other) =>
      other.course !== slot.course && other.day === slot.day && other.period === slot.period,
  );
  const percent = slot.capacity ? Math.round((slot.occupied / slot.capacity) * 100) : 0;
  const dates = slots.filter(({ course, id }) => course === slot.course && id !== slot.id);
  const info = [
    ["Дата", `${dateLabel(slot.day)} 2026`],
    ["Время", lessonTime(slot.period)],
    ["Пара", `${slot.period} пара`],
    ["Аудитория", slot.room],
    ["Корпус", "В-78"],
    ["Преподаватель", slot.teacher],
  ];
  const conditions = [
    ["Пересечение", overlapping ? `${overlapping.subject} (${overlapping.kind})` : "Нет"],
    ["Другие пересдачи", otherRetake?.subject ?? "Нет"],
    ["Окно", hasGap(slot) ? "Есть" : "Нет"],
    ["Другой корпус", "Нет"],
  ];

  function switchPanel(show: boolean) {
    setPending(undefined);
    onAlternatives(show);
  }

  return (
    <section className="schedule-details" aria-label="Детали пересдачи">
      <Card className="planner-card">
        <Tag variant="filled">{slot.course === 3 ? "Зачёт" : "Экзамен"}</Tag>
        <h2>{slot.subject}</h2>
        <div className="schedule-detail-controls" role="group" aria-label="Просмотр пересдачи">
          <Button
            color={alternatives ? "default" : "primary"}
            variant={alternatives ? "filled" : "solid"}
            onClick={() => switchPanel(false)}
            aria-pressed={!alternatives}
          >
            Информация
          </Button>
          <Button
            color={alternatives ? "primary" : "default"}
            variant={alternatives ? "solid" : "filled"}
            onClick={() => switchPanel(true)}
            aria-pressed={alternatives}
          >
            {!draft && booked && !alternatives ? "Вы записаны" : "Другие даты"}
          </Button>
        </div>

        {!alternatives ? (
          <>
            <dl>
              {info.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <div className="schedule-load">
              <div className="schedule-card-line">
                <span>Загруженность</span>
                <span>
                  {slot.capacity
                    ? `${slot.occupied} из ${slot.capacity} мест · ${percent}%`
                    : "Нет данных"}
                </span>
              </div>
              {slot.capacity !== undefined && slot.capacity > 0 && (
                <Progress
                  aria-label="Загруженность пересдачи"
                  percent={percent}
                  showInfo={false}
                  size="small"
                />
              )}
            </div>
            <dl>
              {conditions.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : draft && pending ? (
          <div className="schedule-date-confirmation">
            <h3
              tabIndex={-1}
              ref={(heading) => {
                heading?.focus();
              }}
            >
              Перейти к пересдаче?
            </h3>
            <p>
              Если перейти к карточке пересдачи и записаться из неё, текущий черновик расписания
              будет потерян.
            </p>
            <div className="schedule-date-actions">
              <Link
                className="schedule-date-link"
                to={detailsPath(pending)}
                onClick={() => switchPanel(false)}
              >
                Перейти к пересдаче
              </Link>
              <Button color="default" variant="filled" block onClick={() => setPending(undefined)}>
                Остаться в черновике
              </Button>
            </div>
          </div>
        ) : (
          <>
            {dates.length ? (
              <ul className="schedule-date-list">
                {dates.map((option) => {
                  const content = (
                    <>
                      <span className="schedule-date-title">
                        {dateLabel(option.day)} <ChevronRight size={14} aria-hidden="true" />
                      </span>
                      <span>
                        {lessonTime(option.period)} · {option.period} пара
                      </span>
                    </>
                  );
                  return (
                    <li key={option.id}>
                      {draft ? (
                        <button
                          className="schedule-date-option"
                          type="button"
                          onClick={() => setPending(option)}
                        >
                          {content}
                        </button>
                      ) : (
                        <Link className="schedule-date-option" to={detailsPath(option)}>
                          {content}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="schedule-date-note">Других дат пока нет.</p>
            )}
            {dates.length > 0 && (
              <p className="schedule-date-note">Запись доступна в карточке пересдачи.</p>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
