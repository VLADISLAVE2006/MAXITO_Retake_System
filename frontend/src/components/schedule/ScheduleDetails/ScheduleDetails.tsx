import { useState, useEffect } from "react";
import { Button, Card, Progress, Tag } from "antd";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { formatIsoDateRu, type Slot } from "@/schedule";
import { api } from "@/api";
import { retakeReadToSlot } from "@/api/studentAdapter";
import "./ScheduleDetails.scss";

interface ScheduleDetailsProps {
  slot: Slot;
  assessment?: string;
  entries: Slot[];
  bookings: Slot[];
  alternatives: boolean;
  onAlternatives: (show: boolean) => void;
  draft: boolean;
}

function detailsPath(slot: Slot) {
  return `/retakes/${slot.debtId}?${new URLSearchParams({ slot: slot.id })}`;
}

export function ScheduleDetails({
  slot,
  assessment,
  entries,
  bookings,
  alternatives,
  onAlternatives,
  draft,
}: ScheduleDetailsProps) {
  const [pending, setPending] = useState<Slot>();
  const booked = bookings.some((b) => b.id === slot.id && b.debtId === slot.debtId);
  const overlapping = slot.conflict;
  const otherRetake = entries.find(
    (other) =>
      other.debtId !== slot.debtId && other.date === slot.date && other.period === slot.period,
  );
  const percent = slot.capacity ? Math.round((slot.occupied / slot.capacity) * 100) : 0;
  const [dates, setDates] = useState<Slot[] | null>();
  useEffect(() => {
    if (!alternatives) return;
    const controller = new AbortController();
    const { signal } = controller;
    api.student
      .availableRetakes(slot.debtId, { signal })
      .then((rows) => {
        if (!signal.aborted)
          setDates(
            rows
              .filter((r) => String(r.id) !== slot.id)
              .map((r) => retakeReadToSlot(r, slot.debtId)),
          );
      })
      .catch(() => {
        if (!signal.aborted) setDates(null);
      });
    return () => controller.abort();
  }, [alternatives, slot.debtId, slot.id]);
  const info = [
    ["Дата", formatIsoDateRu(slot.date) + " " + slot.date.slice(0, 4)],
    ["Время", slot.timeLabel],
    ["Пара", `${slot.period} пара`],
    ["Аудитория", slot.room],

    ["Преподаватель", slot.teacher],
  ];
  const conditions = [
    [
      "Пересечение",
      overlapping
        ? [
            { lecture: "Лекция", practice: "Практика", laboratory: "Лабораторная" }[overlapping],
            slot.conflictingDiscipline,
          ]
            .filter(Boolean)
            .join(" · ")
        : slot.hasGap
          ? "Нет, окно между занятиями"
          : "Нет",
    ],
    ["Другие пересдачи", otherRetake?.subject ?? "Нет"],
  ];

  function switchPanel(show: boolean) {
    setPending(undefined);
    onAlternatives(show);
  }

  return (
    <section className="schedule-details" aria-label="Детали пересдачи">
      <Card className="planner-card">
        <Tag variant="filled">{assessment ?? "Пересдача"}</Tag>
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
            {dates === undefined ? (
              <p>Загрузка…</p>
            ) : dates === null ? (
              <p role="alert">Не удалось загрузить даты</p>
            ) : dates.length ? (
              <ul className="schedule-date-list">
                {dates.map((option) => {
                  const content = (
                    <>
                      <span className="schedule-date-title">
                        {formatIsoDateRu(option.date)} <ChevronRight size={14} aria-hidden="true" />
                      </span>
                      <span>
                        {option.timeLabel} · {option.period} пара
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
            {dates && dates.length > 0 && (
              <p className="schedule-date-note">Запись доступна в карточке пересдачи.</p>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
