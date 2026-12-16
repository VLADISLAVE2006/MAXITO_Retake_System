import type { ApiErrorDetail } from "./types";

const messages = new Map<string, string>([
  ["Invalid credentials", "Неверная почта или пароль."],
  [
    "Only responsible teacher can edit",
    "Изменить пересдачу может только ответственный преподаватель.",
  ],
  ["Student profile missing", "Профиль студента не найден."],
  ["Teacher profile missing", "Профиль преподавателя не найден."],
  ["Debt not found", "Задолженность не найдена."],
  ["Discipline not found", "Дисциплина не найдена."],
  ["Notification not found", "Уведомление не найдено."],
  ["Registration not found", "Запись не найдена."],
  ["Retake not found", "Пересдача не найдена."],
  ["Teacher not found", "Преподаватель не найден."],
  ["Time slot not found", "Выбранная пара не найдена."],
  ["At least 24 hours required", "До начала пересдачи должно оставаться не менее 24 часов."],
  [
    "Daily retake limit exceeded for a registered student",
    "У одного из записанных студентов будет превышен дневной лимит пересдач.",
  ],
  [
    "Debt already has an active registration",
    "По этой задолженности вы уже записаны на пересдачу.",
  ],
  [
    "New date exceeds a registered student deadline",
    "Новая дата позже срока сдачи у одного из записанных студентов.",
  ],
  ["Registration changed; refresh recommendations", "Записи изменились. Пересчитайте расписание."],
  ["Registration conflict", "Не удалось сохранить запись. Проверьте текущее расписание."],
  ["Registration is not active", "Эта запись больше не активна."],
  ["Registration is not available", "Запись на эту пересдачу недоступна."],
  [
    "Responsible teacher changed; retry the request",
    "Ответственный преподаватель изменился. Повторите попытку.",
  ],
  ["Retake cannot be changed", "Эту пересдачу уже нельзя изменить."],
  ["Retake must start in the future", "Выберите время пересдачи в будущем."],
  ["Retake schedule conflict", "Даты пересдач конфликтуют. Пересчитайте расписание."],
  [
    "Retake schedule conflict: maximum two credits or one exam per day; no overlapping slots",
    "Выберите другую пару или дату. В день можно сдать до двух зачётов на разных парах либо один экзамен или курсовую.",
  ],
  ["Schedule formation period is not active", "Сейчас формирование расписания закрыто."],
  [
    "Student registrations are being updated; retry",
    "Записи студентов обновляются. Повторите попытку.",
  ],
  [
    "Teacher already has a retake in this slot",
    "У преподавателя уже назначена пересдача на эту пару.",
  ],
  ["Teacher has a lecture in this slot", "У преподавателя на этой паре лекция."],
  [
    "Existing fixed registrations conflict",
    "Существующие записи конфликтуют. Разрешите перенос записей.",
  ],
  [
    "No compatible schedule preserving existing registrations",
    "Не удалось подобрать расписание с сохранением текущих записей.",
  ],
  [
    "Selected debt is not eligible",
    "По одной из выбранных задолженностей нет допуска или истёк срок записи.",
  ],
  ["Replacement teacher not found", "Преподаватель для замены не найден."],
  ["Start date must not be after end date", "Дата начала не может быть позже даты окончания."],
]);

const fallback = new Map([
  [401, "Войдите в систему ещё раз."],
  [403, "Недостаточно прав для этого действия."],
  [404, "Запрошенные данные не найдены."],
  [409, "Данные изменились. Обновите страницу и повторите попытку."],
  [422, "Проверьте правильность заполнения полей."],
]);

export function formatErrorMessage(status: number, detail?: ApiErrorDetail | null): string {
  if (typeof detail === "string") {
    const message = messages.get(detail);
    if (message) return message;
    if (/[а-яё]/i.test(detail)) return detail;
  }
  if (Array.isArray(detail)) {
    const field = detail[0]?.loc?.at(-1);
    if (field === "projected_count" && detail[0].type === "greater_than")
      return "Укажите количество студентов больше нуля.";
    if (field === "projected_count")
      return "Укажите целое количество студентов от 1 до 2 147 483 647.";
    if (field === "aud_number") return "Укажите аудиторию длиной от 1 до 100 символов.";
    if (field === "date") return "Проверьте дату пересдачи.";
    if (field === "email") return "Проверьте адрес электронной почты.";
    if (field === "password") return "Проверьте пароль.";
  }
  return (
    fallback.get(status) ?? "Не удалось выполнить запрос. Пожалуйста, повторите попытку позже."
  );
}
