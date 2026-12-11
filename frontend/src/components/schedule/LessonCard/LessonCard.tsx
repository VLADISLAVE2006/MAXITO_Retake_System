import { Button, Card, Tag } from "antd";
import { lessonTime, type Lesson } from "../../../schedule";
import { colors } from "../../../assets/theme";
import "./LessonCard.scss";

const lessonColors = {
  ЛК: colors.accent,
  ПР: colors.booked,
  ЛАБ: colors.lab,
  ПЕР: colors.retake,
};

export function LessonCard({ lesson, onSelect }: { lesson: Lesson; onSelect?: () => void }) {
  return (
    <Card className="lesson-card">
      <div className="schedule-card-line">
        <span>
          <Tag variant="solid" color={lessonColors[lesson.kind]}>
            {lesson.kind}
          </Tag>
          <Tag>{lesson.period} пара</Tag>
        </span>
        <span>{lessonTime(lesson.period)}</span>
      </div>
      <h3>
        {onSelect ? (
          <Button type="link" onClick={onSelect}>
            {lesson.subject}
          </Button>
        ) : (
          lesson.subject
        )}
      </h3>
      <div className="schedule-card-line lesson-footer">
        <span>{lesson.room}</span>
        <span>{lesson.teacher}</span>
      </div>
    </Card>
  );
}
