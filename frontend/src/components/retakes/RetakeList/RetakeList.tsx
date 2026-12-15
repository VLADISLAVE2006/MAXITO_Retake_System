import { useState } from "react";
import { Button, Empty } from "antd";
import { Archive } from "lucide-react";
import { type Retake } from "@/retakes";
import { RetakeCard } from "../RetakeCard";
import { RetakeStatusFilter, type RetakeFilter } from "../RetakeStatusFilter";
import "./RetakeList.scss";

interface RetakeListProps {
  entries: Retake[];
  filter: RetakeFilter;
  onFilterChange: (value: RetakeFilter) => void;
}

export function RetakeList({ entries, filter, onFilterChange }: RetakeListProps) {
  const [archive, setArchive] = useState(false);
  const visible = entries.filter(({ status }) =>
    archive ? status === "closed" : status !== "closed" && (filter === "all" || status === filter),
  );

  return (
    <section className="retake-list" aria-label="Список пересдач">
      <div className="retake-toolbar">
        {!archive && <RetakeStatusFilter value={filter} onChange={onFilterChange} />}
        <Button
          size="large"
          icon={<Archive size={16} aria-hidden="true" />}
          onClick={() => setArchive(!archive)}
        >
          {archive ? "Текущие пересдачи" : "Архив пересдач"}
        </Button>
      </div>
      {visible.length ? (
        <ul className="retake-grid">
          {visible.map((entry) => (
            <li key={entry.id}>
              <RetakeCard entry={entry} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={archive ? "Нет архивных записей" : "Пересдач по выбранному статусу нет"}
        />
      )}
    </section>
  );
}
