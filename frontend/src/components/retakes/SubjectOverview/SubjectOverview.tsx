import { Button, Card, Tag } from "antd";
import { retakeStatuses, type Retake } from "../../../retakes";
import { dateLabel, lessonTime, periods, type Slot } from "../../../schedule";
import "./SubjectOverview.scss";

const assessmentNames: Record<Retake["type"], string> = {
  ЭКЗ: "Экзамен",
  ЗАЧ: "Зачёт",
  КУР: "Курсовая работа",
};

export function SubjectOverview({ entry, booking }: { entry: Retake; booking?: Slot }) {
  const status = retakeStatuses[entry.status];

  return (
    <Card className="subject-overview">
      <div className="subject-identity">
        <div className="subject-meta">
          {entry.details && (
            <span>
              Семестр {entry.details.semester} из {entry.details.semesters}
            </span>
          )}
          <Tag variant="filled">{assessmentNames[entry.type]}</Tag>
        </div>
        <h2>{entry.subject}</h2>
        <p>{entry.teacher}</p>
        <Button href={entry.details?.courseUrl} target="_blank" rel="noopener noreferrer">
          Курс в СДО
        </Button>
      </div>
      <div className="subject-score">
        <p>Набрано баллов</p>
        {entry.details ? (
          <p>
            <strong>{entry.details.score}</strong> / {entry.details.maxScore}
          </p>
        ) : (
          <p>Нет данных</p>
        )}
        <p>{entry.status === "blocked" ? "Порог не набран" : "Порог набран"}</p>
      </div>
      <div className="subject-booking" aria-label="Текущая запись" aria-live="polite">
        <Tag variant="solid" color={status.color}>
          {status.badge.toUpperCase()}
        </Tag>
        {booking ? (
          <>
            <time dateTime={`2026-12-${booking.day}T${periods[booking.period][0]}`}>
              {dateLabel(booking.day)} 2026, {lessonTime(booking.period)}
            </time>
            <div className="schedule-card-line subject-booking-room">
              <span>{booking.room}</span>
              <span>В-78</span>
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
