import { Card, Tag } from "antd";
import { type Slot } from "@/schedule";
import { colors } from "@/assets/theme";
import "./LessonCard.scss";

export function LessonCard({ lesson, onSelect }: { lesson: Slot; onSelect?: () => void }) {
  return (
    <Card className="lesson-card">
      <div className="card-row lesson-header">
        <Tag variant="solid" color={colors.retake}>
          ПЕР
        </Tag>
        <Tag variant="filled">{lesson.period} пара</Tag>
        <span className="lesson-time">{lesson.timeLabel}</span>
      </div>
      <h3>
        {onSelect ? (
          <button className="card-action" type="button" onClick={onSelect}>
            {lesson.subject}
          </button>
        ) : (
          lesson.subject
        )}
      </h3>
      <div className="card-row lesson-footer">
        <span>{lesson.room}</span>
        <span>{lesson.teacher}</span>
      </div>
    </Card>
  );
}
