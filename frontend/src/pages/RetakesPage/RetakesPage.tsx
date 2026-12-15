import { useState } from "react";
import { Breadcrumb, Button, Modal } from "antd";
import { useNavigate } from "react-router";
import { RetakeList } from "@/components/retakes/RetakeList";
import { RetakeSummary } from "@/components/retakes/RetakeSummary";
import type { RetakeFilter } from "@/components/retakes/RetakeStatusFilter";
import type { Retake, RetakeStatus } from "@/retakes";
import "@/components/retakes/RetakesDashboard/Dashboard.scss";

interface RetakesPageProps {
  entries: Retake[];
  counts: Record<RetakeStatus, number>;
  filter: RetakeFilter;
  onFilterChange: (value: RetakeFilter) => void;
}

export function RetakesPage({ entries, counts, filter, onFilterChange }: RetakesPageProps) {
  const navigate = useNavigate();
  const [archiveOpen, setArchiveOpen] = useState(false);

  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        aria-label="Хлебные крошки"
        items={[{ title: "Мои пересдачи", "aria-current": "page" }]}
      />
      <div className="dashboard">
        <h1>Мои пересдачи</h1>
        <RetakeSummary counts={counts} onSchedule={() => navigate("/retakes/schedule")} />
        <RetakeList
          entries={entries.filter(({ status }) => status !== "closed")}
          filter={filter}
          onFilterChange={onFilterChange}
          onArchive={() => setArchiveOpen(true)}
        />
      </div>
      <Modal
        title="Архив пересдач"
        open={archiveOpen}
        onCancel={() => setArchiveOpen(false)}
        footer={<Button onClick={() => setArchiveOpen(false)}>Закрыть</Button>}
      >
        <RetakeList
          entries={entries.filter(({ status }) => status === "closed")}
          emptyText="Нет архивных записей"
        />
      </Modal>
    </>
  );
}
