import { shortName } from "@/utils/shortName";
import type { NotificationRead, RetakeSnapshot } from "@/api/types";
import { formatShortIsoDate } from "@/schedule";
const titles = {
  retake_created: "Назначена пересдача",
  retake_changed: "Изменения в расписании пересдач",
  retake_cancelled: "Пересдача отменена",
};
const clock = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  hour: "2-digit",
  minute: "2-digit",
});

function details(slot: RetakeSnapshot) {
  return `${formatShortIsoDate(slot.date)}, ${slot.start_time.slice(0, 5)}–${slot.end_time.slice(0, 5)}, ауд. ${slot.aud_number} · ${shortName(slot.teacher_name)}`;
}

export function NotificationContent({ item }: { item: NotificationRead }) {
  const { before, after, event_type, created_at } = item;
  const slot = after ?? before;
  return (
    <>
      <time dateTime={created_at}>{clock.format(new Date(created_at))}</time>
      <strong>{titles[event_type]}</strong>
      {slot && <span>{slot.discipline_name}</span>}
      {event_type === "retake_changed" && before && after ? (
        <>
          <span>Было: {details(before)}</span>
          <span>Стало: {details(after)}</span>
        </>
      ) : (
        slot && <span>{details(slot)}</span>
      )}
    </>
  );
}
