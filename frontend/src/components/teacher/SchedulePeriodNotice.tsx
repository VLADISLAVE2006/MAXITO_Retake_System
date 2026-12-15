import { Alert } from "antd";
import { formatShortIsoDate } from "@/schedule";
import { useTeacherSchedulePeriod } from "./useTeacherSchedulePeriod";

export function SchedulePeriodNotice() {
  const { period, periodActive } = useTeacherSchedulePeriod();
  if (period === undefined) return null;
  let title = "Администратор ещё не задал период формирования расписания.";
  if (period === null) {
    title = "Не удалось загрузить период формирования расписания. Обновите страницу.";
  } else if (period.start_date && period.end_date) {
    const dates = `с ${formatShortIsoDate(period.start_date)} по ${formatShortIsoDate(period.end_date)}`;
    title = `${periodActive ? "" : "Назначение закрыто. "}Период формирования расписания ${dates}`;
  }
  return <Alert showIcon type={periodActive ? "info" : "warning"} title={title} />;
}
