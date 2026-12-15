import { Progress } from "antd";

interface AvailabilityProps {
  percent: number | null | undefined;
}

export function SlotAvailability({ percent }: AvailabilityProps) {
  if (percent === undefined) return <small>Загрузка…</small>;
  if (percent === null) return <small>Нет данных</small>;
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
