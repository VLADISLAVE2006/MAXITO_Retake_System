import { useEffect, useState } from "react";
import { api, type TeacherRecommendationRead } from "@/api";
export function StudentAvailability({
  disciplineId,
  date,
  slotId,
}: {
  disciplineId: number;
  date: string;
  slotId: number;
}) {
  const [result, setResult] = useState<TeacherRecommendationRead | null>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.teacher
      .recommendations({ discipline_id: disciplineId, date, time_slot_id: slotId }, { signal })
      .then(setResult)
      .catch(() => {
        if (!signal.aborted) setResult(null);
      });
    return () => controller.abort();
  }, [disciplineId, date, slotId]);

  if (result === undefined) return <>Оцениваем доступность студентов…</>;
  if (!result) return <>Не удалось оценить доступность. Пересдачу можно назначить.</>;
  if (!result.total_debtors) return <>На эту дату нет студентов с допуском к пересдаче.</>;

  const reasons = result.conflict_reasons;
  return (
    <>
      <strong>
        Без конфликтов по расписанию — {result.available_debtors} из {result.total_debtors} (
        {result.availability_percentage.toLocaleString("ru")}%)
      </strong>
      {result.unavailable_debtors > 0 && (
        <details>
          <summary>
            Возможные конфликты у {result.unavailable_debtors} из {result.total_debtors}
          </summary>
          Совпадение по времени — {reasons.time_slot_conflict}
          <br />
          Экзамен в тот же день — {reasons.exam_conflict}
          <br />
          Лимит пересдач в день — {reasons.daily_limit_conflict}
          <br />
          У одного студента может быть несколько причин.
        </details>
      )}
    </>
  );
}
