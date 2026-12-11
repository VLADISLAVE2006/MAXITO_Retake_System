import { Button, Empty } from "antd";
import { Archive } from "lucide-react";
import { type Retake } from "../../../retakes";
import { RetakeCard } from "../RetakeCard";
import { RetakeStatusFilter, type RetakeFilter } from "../RetakeStatusFilter";
import "./RetakeList.scss";

interface RetakeListProps {
  entries: Retake[];
  emptyText?: string;
  onArchive?: () => void;
  filter?: RetakeFilter;
  onFilterChange?: (value: RetakeFilter) => void;
}

export function RetakeList({
  entries,
  onArchive,
  filter = "all",
  onFilterChange,
  emptyText = "Пересдач по выбранному статусу нет",
}: RetakeListProps) {
  const visible = filter === "all" ? entries : entries.filter(({ status }) => status === filter);

  return (
    <section className="retake-list" aria-label="Список пересдач">
      {onArchive && onFilterChange && (
        <div className="retake-toolbar">
          <RetakeStatusFilter value={filter} onChange={onFilterChange} />
          <Button size="large" icon={<Archive size={16} aria-hidden="true" />} onClick={onArchive}>
            Архив пересдач
          </Button>
        </div>
      )}
      {visible.length ? (
        <ul className="retake-items">
          {visible.map((entry) => (
            <li key={entry.id}>
              <RetakeCard entry={entry} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />
      )}
    </section>
  );
}
