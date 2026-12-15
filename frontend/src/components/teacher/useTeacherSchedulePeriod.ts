import { useEffect, useState } from "react";
import { api, type SchedulePeriodRead } from "@/api";
import { moscowToday } from "@/schedule";

export function useTeacherSchedulePeriod(checkPeriod = true) {
  const todayIso = moscowToday();
  const [period, setPeriod] = useState<SchedulePeriodRead | null>();
  useEffect(() => {
    if (!checkPeriod) return;
    const controller = new AbortController();
    api.teacher
      .schedulePeriod({ signal: controller.signal })
      .then(setPeriod)
      .catch(() => {
        if (!controller.signal.aborted) setPeriod(null);
      });
    return () => controller.abort();
  }, [checkPeriod]);
  const periodActive =
    !checkPeriod ||
    !!(
      period?.start_date &&
      period.end_date &&
      period.start_date <= todayIso &&
      todayIso <= period.end_date
    );

  return { period, periodActive };
}
