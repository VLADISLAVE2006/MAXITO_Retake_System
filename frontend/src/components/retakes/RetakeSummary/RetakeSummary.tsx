import { Button, Progress } from "antd";
import { retakeStatuses, type RetakeStatus } from "../../../retakes";
import "./RetakeSummary.scss";

interface RetakeSummaryProps {
  counts: Record<RetakeStatus, number>;
  onSchedule: () => void;
}

export function RetakeSummary({ counts, onSchedule }: RetakeSummaryProps) {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);

  return (
    <section className="summary" aria-label="Сводка по пересдачам">
      <ul className="summary-list">
        {Object.entries(counts).map(([key, count]) => {
          const status = retakeStatuses[key as RetakeStatus];
          return (
            <li key={key}>
              <div className="summary-label">
                <span>{status.label}</span>
                <span>
                  {count} из {total}
                </span>
              </div>
              <div className="summary-progress" aria-hidden="true">
                <Progress
                  percent={total ? (count / total) * 100 : 0}
                  showInfo={false}
                  size={["100%", 34]}
                  strokeColor={status.color}
                  railColor="transparent"
                  styles={{
                    rail: { borderRadius: "calc(var(--progress-radius) - var(--progress-inset))" },
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <div className="schedule-action">
        <Button type="primary" size="large" onClick={onSchedule}>
          Сформировать расписание
        </Button>
        <p>Подбор удобного графика пересдач</p>
      </div>
    </section>
  );
}
