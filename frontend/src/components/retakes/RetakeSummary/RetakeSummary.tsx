import { Button, Progress } from "antd";
import { retakeStatuses, type RetakeStatus } from "@/retakes";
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
          return <SummaryRow key={key} {...status} count={count} total={total} />;
        })}
      </ul>
      <div className="schedule-action">
        <Button className="generate-schedule" type="primary" size="large" onClick={onSchedule}>
          Сформировать расписание
        </Button>
        <p>Подбор удобного графика пересдач</p>
      </div>
    </section>
  );
}

export function SummaryRow({
  label,
  color,
  count,
  total,
}: {
  label: string;
  color: string;
  count: number;
  total: number;
}) {
  return (
    <li>
      <div className="summary-label">
        <span>{label}</span>
        <span>
          {count} из {total}
        </span>
      </div>
      <div className="summary-progress" aria-hidden="true">
        <Progress
          percent={total ? (count / total) * 100 : 0}
          showInfo={false}
          size={["100%", 34]}
          strokeColor={color}
          railColor="transparent"
          styles={{
            rail: { borderRadius: "calc(var(--progress-radius) - var(--progress-inset))" },
          }}
        />
      </div>
    </li>
  );
}
