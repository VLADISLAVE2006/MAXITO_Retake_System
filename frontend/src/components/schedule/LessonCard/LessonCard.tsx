import { Card, Tag } from "antd";
import { lessonTime, type Lesson } from "@/schedule";
import { colors } from "@/assets/theme";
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
      <div className="lesson-header">
        <Tag variant="solid" color={lessonColors[lesson.kind]}>
          {lesson.kind}
        </Tag>
        <Tag variant="filled">{lesson.period} пара</Tag>
        <span className="lesson-time">{lessonTime(lesson.period)}</span>
      </div>
      <h3>
        {onSelect ? (
          <button type="button" onClick={onSelect}>
            {lesson.subject}
          </button>
        ) : (
          lesson.subject
        )}
      </h3>
      <div className="lesson-footer">
        <span>{lesson.room}</span>
        <span>{lesson.teacher}</span>
      </div>
    </Card>
  );
}
