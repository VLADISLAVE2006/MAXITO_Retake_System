import { Tag } from "antd";
import { UsersRound } from "lucide-react";
import { dateLabel, formatIsoDateRu, type Slot } from "@/schedule";
import { colors } from "@/assets/theme";
import "./SlotCard.scss";

export function SlotCard({
  slot,
  selected,
  booked,
  note,
  onSelect,
}: {
  slot: Slot;
  selected: boolean;
  booked?: boolean;
  note?: string;
  onSelect: () => void;
}) {
  return (
    <button className="slot-card" type="button" aria-pressed={selected} onClick={onSelect}>
      <span className="schedule-card-line">
        <span className="slot-date">
          <strong>{slot.date ? formatIsoDateRu(slot.date) : dateLabel(slot.day)}</strong>
          <span>{slot.period} пара</span>
        </span>
        <span
          className="slot-capacity"
          aria-label={
            slot.capacity
              ? `Занято ${slot.occupied} из ${slot.capacity} мест`
              : "Загруженность неизвестна"
          }
        >
          <UsersRound size={16} aria-hidden="true" />
          {slot.capacity ? `${slot.occupied}/${slot.capacity}` : "–/–"}
        </span>
      </span>
      <span className="slot-note">
        {booked ? (
          <Tag variant="solid" color={colors.accent}>
            Вы записаны
          </Tag>
        ) : (
          (note ?? slot.subject)
        )}
      </span>
      {note && (
        <span className="schedule-card-line slot-room">
          <span>{slot.room}</span>
        </span>
      )}
    </button>
  );
}
