import { Card, Tag } from "antd";
import { retakeStatuses, type Retake } from "@/retakes";
import { Link } from "react-router";
import "./RetakeCard.scss";

export function RetakeCard({ entry }: { entry: Retake }) {
  const { status, type, subject, slot, teacher } = entry;
  const appearance = retakeStatuses[status];

  return (
    <Card className={status === "booked" ? "retake-card booked" : "retake-card"}>
      <div className="retake-details">
        <div className="retake-badges">
          <Tag className="status-tag" variant="solid" color={appearance.color}>
            {appearance.badge}
          </Tag>
          <Tag className="type-tag" variant="filled">
            {type}
          </Tag>
        </div>
        {slot && <time dateTime={slot.date}>{slot.label}</time>}
      </div>
      <h2>
        <Link className="retake-card-link" to={`/retakes/${entry.id}`}>
          {subject}
        </Link>
      </h2>
      <div className="retake-footer">
        {slot && <span className="retake-room">{slot.room}</span>}
        <span className="teacher">{teacher}</span>
      </div>
    </Card>
  );
}
