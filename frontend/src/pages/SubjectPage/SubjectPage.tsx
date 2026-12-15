import { useState } from "react";
import { useSubjectRegistration } from "./useSubjectRegistration";
import { Alert, Breadcrumb, Button, Empty, Modal, Result, Space, Spin } from "antd";
import { ArrowLeft } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router";
import type { RegistrationRead, RetakeRead } from "@/api";
import { SubjectOverview } from "@/components/retakes/SubjectOverview";
import { ScheduleTimeline } from "@/components/schedule/ScheduleTimeline";
import { SlotCard } from "@/components/schedule/SlotCard";
import type { Retake } from "@/retakes";
import { formatIsoDateRu } from "@/schedule";
import "./SubjectPage.scss";

interface SubjectPageProps {
  entries: Retake[];
  registrations: RegistrationRead[];
  onRefresh: () => Promise<void>;
}

const conflictNames = {
  lecture: "Пересечение с лекцией",
  practice: "Пересечение с практикой",
  laboratory: "Пересечение с лабораторной",
} as const;

function retakeNote(retake: RetakeRead): string {
  if (retake.lesson_conflict) {
    return conflictNames[retake.lesson_conflict];
  }
  if (retake.load_warning) {
    return "Высокая нагрузка на слот";
  }
  return "Без пересечений";
}

export function SubjectPage({ entries, registrations, onRefresh }: SubjectPageProps) {
  const { retakeId } = useParams();
  const debtId = Number(retakeId);
  const entry = entries.find((item) => item.id === debtId && item.status !== "closed");

  if (!entry) {
    return (
      <Result
        status="404"
        title="Предмет не найден"
        extra={<Link to="/retakes">Вернуться к моим пересдачам</Link>}
      />
    );
  }

  return (
    <SubjectDetails
      key={entry.id}
      entry={entry}
      registrations={registrations}
      onRefresh={onRefresh}
    />
  );
}

function SubjectDetails({
  entry,
  registrations,
  onRefresh,
}: {
  entry: Retake;
  registrations: RegistrationRead[];
  onRefresh: () => Promise<void>;
}) {
  const [searchParams] = useSearchParams();
  const {
    available,
    loading,
    submitting,
    error,
    activeReg,
    bookingSlot,
    allOptions,
    handleBookOrTransfer,
    handleCancel,
  } = useSubjectRegistration(entry.id, registrations, onRefresh);
  const [selectedId, setSelectedId] = useState<string>();
  const [viewedDay, setViewedDay] = useState<string>();
  const [moving, setMoving] = useState(false);
  const focused =
    allOptions.find((slot) => slot.id === (selectedId ?? searchParams.get("slot"))) ??
    bookingSlot ??
    allOptions[0];
  const day = viewedDay ?? focused?.date;
  const slotForDay =
    bookingSlot?.date === viewedDay
      ? bookingSlot
      : allOptions.find((slot) => slot.date === viewedDay);
  const selected = viewedDay === undefined ? focused : slotForDay;
  const alreadyBooked = selected !== undefined && selected.id === bookingSlot?.id;
  const disabled = !selected || entry.expired || entry.status === "blocked" || submitting;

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
          <Link className="page-back" to="/retakes" aria-label="Вернуться к моим пересдачам">
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <h1>{entry.subject}</h1>
        </div>
        <SubjectOverview entry={entry} booking={bookingSlot} />
        {error && <Alert type="error" message={error} showIcon />}
        {loading ? (
          <div style={{ display: "grid", placeItems: "center", padding: 32 }}>
            <Spin />
          </div>
        ) : day !== undefined ? (
          <div className="subject-schedule">
            <ScheduleTimeline
              day={day}
              entries={allOptions}
              onSlot={(s) => {
                setViewedDay(undefined);
                setSelectedId(s.id);
              }}
              onDay={setViewedDay}
            />
            <section className="schedule-timeline" aria-label="Варианты пересдачи">
              <div className="subject-slot-action">
                {alreadyBooked ? (
                  <Space orientation="vertical" style={{ width: "100%" }} size="small">
                    <p className="subject-booked" role="status">
                      Вы записаны
                    </p>
                    <Button block danger loading={submitting} onClick={() => void handleCancel()}>
                      Отменить запись
                    </Button>
                  </Space>
                ) : (
                  <Button
                    type="primary"
                    size="large"
                    block
                    loading={submitting}
                    disabled={disabled}
                    onClick={() => {
                      if (!selected) return;
                      if (activeReg) setMoving(true);
                      else void handleBookOrTransfer(Number(selected.id));
                    }}
                  >
                    {activeReg ? "Перенести сюда" : "Записаться"}
                  </Button>
                )}
              </div>
              {allOptions.map((slot) => {
                const raw = available.find((item) => String(item.id) === slot.id);
                return (
                  <SlotCard
                    key={slot.id}
                    slot={slot}
                    selected={slot.id === selected?.id}
                    booked={slot.id === bookingSlot?.id}
                    note={raw ? retakeNote(raw) : "Текущая запись"}
                    onSelect={() => {
                      setSelectedId(slot.id);
                      setViewedDay(undefined);
                    }}
                  />
                );
              })}
            </section>
          </div>
        ) : (
          <Empty
            className="subject-empty"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              entry.expired
                ? "Срок записи истёк"
                : entry.status === "blocked"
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
          okButtonProps={{ disabled, loading: submitting }}
          onCancel={() => setMoving(false)}
          onOk={() => {
            setMoving(false);
            void handleBookOrTransfer(Number(selected.id));
          }}
        >
          <p>
            Перенести пересдачу на {formatIsoDateRu(selected.date)}, {selected.timeLabel}?
          </p>
        </Modal>
      )}
    </>
  );
}
