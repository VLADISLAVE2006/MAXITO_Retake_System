import { useState } from "react";
import { Breadcrumb, Button, Empty, Modal, Result } from "antd";
import { ArrowLeft } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router";
import { SubjectOverview } from "@/components/retakes/SubjectOverview";
import { ScheduleTimeline } from "@/components/schedule/ScheduleTimeline";
import { SlotCard } from "@/components/schedule/SlotCard";
import type { Retake } from "@/retakes";
import { conflict, dateLabel, hasGap, lessonTime, slots, type Slot } from "@/schedule";
import "./SubjectPage.scss";

interface SubjectPageProps {
  entries: Retake[];
  bookings: Slot[];
  onBook: (slot: Slot) => void;
}

function slotNote(slot: Slot) {
  const lesson = conflict(slot);
  if (lesson)
    return lesson.kind === "ЛК"
      ? "Пересечение пересдачи и лекции"
      : "Пересечение пересдачи и занятия";
  return hasGap(slot) ? "Окно между пересдачей и парами" : "Без пересечений";
}

export function SubjectPage({ entries, bookings, onBook }: SubjectPageProps) {
  const { retakeId } = useParams();
  const entry = entries.find(({ id }) => String(id) === retakeId);

  if (!entry) {
    return (
      <Result
        status="404"
        title="Предмет не найден"
        extra={<Link to="/retakes">Вернуться к моим пересдачам</Link>}
      />
    );
  }

  return <SubjectDetails key={entry.id} entry={entry} bookings={bookings} onBook={onBook} />;
}

function SubjectDetails({
  entry,
  bookings,
  onBook,
}: Omit<SubjectPageProps, "entries"> & { entry: Retake }) {
  const [searchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string>();
  const [viewedDay, setViewedDay] = useState<number>();
  const [moving, setMoving] = useState(false);
  const booking = bookings.find(({ course }) => course === entry.courseId);
  const options = slots.filter(({ course }) => course === entry.courseId);
  const focused =
    options.find(({ id }) => id === (selectedId ?? searchParams.get("slot"))) ??
    booking ??
    options[0];
  const day = viewedDay ?? focused?.day;
  const slotForDay =
    booking?.day === viewedDay ? booking : options.find((slot) => slot.day === viewedDay);
  const selected = viewedDay === undefined ? focused : slotForDay;
  const alreadyBooked = selected !== undefined && selected.id === booking?.id;
  const overlaps =
    selected &&
    bookings.some(
      ({ course, day, period }) =>
        course !== entry.courseId && day === selected.day && period === selected.period,
    );
  const full = selected?.capacity !== undefined && selected.occupied >= selected.capacity;
  const disabled =
    !selected || entry.status === "blocked" || entry.status === "closed" || overlaps || full;

  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        aria-label="Хлебные крошки"
        items={[
          { title: <Link to="/retakes">Мои пересдачи</Link> },
          { title: entry.subject, "aria-current": "page" },
        ]}
      />
      <div className="subject-page">
        <div className="subject-heading">
          <Link className="subject-back" to="/retakes" aria-label="Вернуться к моим пересдачам">
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <h1>{entry.subject}</h1>
        </div>
        <SubjectOverview entry={entry} booking={booking} />
        {day !== undefined ? (
          <div className="subject-schedule">
            <ScheduleTimeline day={day} entries={selected ? [selected] : []} onDay={setViewedDay} />
            <section className="subject-slots" aria-label="Варианты пересдачи">
              <div className="subject-slot-action">
                {alreadyBooked ? (
                  <p className="subject-booked" role="status">
                    Вы записаны
                  </p>
                ) : (
                  <Button
                    type="primary"
                    size="large"
                    block
                    disabled={disabled}
                    onClick={() => {
                      if (!selected) return;
                      if (booking) setMoving(true);
                      else onBook(selected);
                    }}
                  >
                    Записаться
                  </Button>
                )}
                {!alreadyBooked && overlaps && (
                  <p role="status">На это время уже есть запись на другую пересдачу.</p>
                )}
                {!alreadyBooked && full && <p role="status">Свободных мест нет.</p>}
              </div>
              {options.map((slot) => (
                <SlotCard
                  key={slot.id}
                  slot={slot}
                  selected={slot.id === selected?.id}
                  booked={slot.id === booking?.id}
                  note={slotNote(slot)}
                  onSelect={() => {
                    setSelectedId(slot.id);
                    setViewedDay(undefined);
                  }}
                />
              ))}
            </section>
          </div>
        ) : (
          <Empty
            className="subject-empty"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              entry.status === "blocked"
                ? "Даты станут доступны после набора порога"
                : "Нет доступных дат пересдачи"
            }
          />
        )}
      </div>
      {selected && (
        <Modal
          title="Перенести запись?"
          open={moving}
          cancelText="Отмена"
          okText="Перенести"
          okButtonProps={{ disabled }}
          onCancel={() => setMoving(false)}
          onOk={() => {
            onBook(selected);
            setMoving(false);
          }}
        >
          <p>
            Перенести пересдачу на {dateLabel(selected.day)}, {lessonTime(selected.period)}?
          </p>
        </Modal>
      )}
    </>
  );
}
