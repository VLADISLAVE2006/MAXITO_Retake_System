import { Button, Card, Tag } from "antd";
import { retakeStatuses, type Retake } from "@/retakes";
import { dateLabel, formatIsoDateRu, lessonTime, periods, type Slot } from "@/schedule";
import "./SubjectOverview.scss";

const assessmentNames: Record<Retake["type"], string> = {
  ЭКЗ: "Экзамен",
  ЗАЧ: "Зачёт",
  КУР: "Курсовая работа",
};

const pointLabels: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "балл", few: "балла" };
const pointPluralRules = new Intl.PluralRules("ru");

export function SubjectOverview({ entry, booking }: { entry: Retake; booking?: Slot }) {
  const status = retakeStatuses[entry.status];
  const { details } = entry;
  const remaining = details ? Math.max(0, details.minScore - details.score) : 0;

  return (
    <Card className="subject-overview">
      <div className="subject-identity">
        <div className="subject-meta">
          {details?.semester !== undefined && details.semesters !== undefined && (
            <span>
              Семестр {details.semester} из {details.semesters}
            </span>
          )}
          <Tag variant="filled">{assessmentNames[entry.type]}</Tag>
        </div>
        <h2>{entry.subject}</h2>
        {entry.teacher && <p>{entry.teacher}</p>}
        {details?.courseUrl && (
          <Button href={details.courseUrl} target="_blank" rel="noopener noreferrer">
            Курс в СДО
          </Button>
        )}
      </div>
      <div className="subject-score">
        <p>Набрано баллов</p>
        {details ? (
          <p>
            <strong>{details.score}</strong> / {details.maxScore}
          </p>
        ) : (
          <p>Нет данных</p>
        )}
        <p>
          {remaining > 0
            ? `До допуска — ${remaining} ${pointLabels[pointPluralRules.select(remaining)] ?? "баллов"}`
            : entry.status === "blocked"
              ? "Порог не набран"
              : "Порог набран"}
        </p>
      </div>
      <div className="subject-booking" aria-label="Текущая запись" aria-live="polite">
        <Tag variant="solid" color={status.color}>
          {status.badge.toUpperCase()}
        </Tag>
        {booking ? (
          <>
            <time
              dateTime={
                booking.date
                  ? `${booking.date}T${booking.timeLabel?.slice(0, 5) ?? "00:00"}`
                  : `2026-12-${booking.day}T${periods[booking.period][0]}`
              }
            >
              {booking.date
                ? `${formatIsoDateRu(booking.date)} ${booking.date.slice(0, 4)}, ${booking.timeLabel ?? lessonTime(booking.period)}`
                : `${dateLabel(booking.day)} 2026, ${lessonTime(booking.period)}`}
            </time>
            <div className="schedule-card-line subject-booking-room">
              <span>{booking.room}</span>
            </div>
          </>
        ) : (
          <p>
            {entry.status === "blocked"
              ? "Запись пока недоступна"
              : entry.status === "closed"
                ? "Пересдача закрыта"
                : "Выберите дату пересдачи"}
          </p>
        )}
      </div>
    </Card>
  );
}
