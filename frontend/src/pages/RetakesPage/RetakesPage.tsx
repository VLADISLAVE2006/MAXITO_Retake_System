import { Breadcrumb } from "antd";
import { useNavigate } from "react-router";
import { RetakeList } from "@/components/retakes/RetakeList";
import { RetakeSummary } from "@/components/retakes/RetakeSummary";
import type { RetakeFilter } from "@/components/retakes/RetakeStatusFilter";
import type { Retake, RetakeCounts } from "@/retakes";
import "@/components/retakes/RetakesDashboard/Dashboard.scss";

interface RetakesPageProps {
  entries: Retake[];
  counts: RetakeCounts;
  filter: RetakeFilter;
  onFilterChange: (value: RetakeFilter) => void;
}

export function RetakesPage({ entries, counts, filter, onFilterChange }: RetakesPageProps) {
  const navigate = useNavigate();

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
        <RetakeList entries={entries} filter={filter} onFilterChange={onFilterChange} />
      </div>
    </>
  );
}
