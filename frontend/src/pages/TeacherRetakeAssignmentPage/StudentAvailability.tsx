import { Progress } from "antd";
import type { TeacherRecommendationRead } from "@/api";

interface AvailabilityProps {
  result: TeacherRecommendationRead | null | undefined;
}

export function SlotAvailability({ result }: AvailabilityProps) {
  if (result === undefined) return <small>Загрузка…</small>;
  if (!result) return <small>Нет данных</small>;
  if (!result.total_debtors) return <small>Нет студентов с допуском</small>;
  const percent = result.availability_percentage;
  return (
    <>
      <strong>{percent.toLocaleString("ru")}%</strong>
      <Progress
        aria-label="Доступность студентов"
        percent={percent}
        showInfo={false}
        strokeColor="var(--accent-main)"
        size={["100%", 5]}
      />
      <small>Доступность студентов</small>
    </>
  );
}
