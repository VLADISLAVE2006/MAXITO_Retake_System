import { Card, Checkbox, Radio } from "antd";
import { retakeStatuses, type RetakeStatus } from "@/retakes";
import "./ScheduleFilters.scss";

export interface ScheduleCourse {
  id: number;
  title: string;
  status: RetakeStatus;
  expired?: boolean;
  assessment: string;
}

export function ScheduleFilters({
  courses,
  selected,
  keep,
  onSelect,
  onKeep,
}: {
  courses: ScheduleCourse[];
  selected: number[];
  keep: boolean;
  onSelect: (ids: number[]) => void;
  onKeep: (keep: boolean) => void;
}) {
  const available = courses
    .filter(({ status, expired }) => !expired && status !== "blocked")
    .map(({ id }) => id);
  const all = available.length > 0 && available.every((id) => selected.includes(id));
  return (
    <>
      <Card className="planner-card" title="Существующие записи">
        <Radio.Group
          name="existing-bookings"
          aria-label="Существующие записи"
          value={keep}
          onChange={(event) => onKeep(event.target.value)}
          className="schedule-options"
        >
          <Radio value={true}>Сохранить неизменными</Radio>
          <Radio value={false}>Можно переносить</Radio>
        </Radio.Group>
      </Card>
      <Card
        className="planner-card"
        title={
          <Checkbox
            checked={all}
            indeterminate={!all && selected.length > 0}
            onChange={(event) => onSelect(event.target.checked ? available : [])}
          >
            Выбрать все
          </Checkbox>
        }
      >
        <Checkbox.Group<number>
          value={selected}
          onChange={onSelect}
          className="schedule-options"
          aria-label="Дисциплины для пересдачи"
        >
          {courses.map(({ id, title, status, expired }) => (
            <Checkbox key={id} value={id} disabled={expired || status === "blocked"}>
              <span className="course-choice">
                {title}
                {expired ? " (срок истёк)" : ""}
                {(status === "blocked" || status === "booked") && (
                  <span
                    className="status-dot"
                    role="img"
                    aria-label={retakeStatuses[status].label}
                    style={{ background: retakeStatuses[status].color }}
                  />
                )}
              </span>
            </Checkbox>
          ))}
        </Checkbox.Group>
      </Card>
    </>
  );
}
