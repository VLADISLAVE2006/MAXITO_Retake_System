import { useCallback, useEffect, useState } from "react";
import { Alert, Breadcrumb, Button, Empty, Modal, Result, Space, Spin } from "antd";
import { ArrowLeft } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router";
import { ApiError, api, type RegistrationRead, type RetakeRead } from "@/api";
import { formatTimeSlot } from "@/api/session";
import { retakeReadToSlot } from "@/api/studentAdapter";
import { SubjectOverview } from "@/components/retakes/SubjectOverview";
import { ScheduleTimeline } from "@/components/schedule/ScheduleTimeline";
import { SlotCard } from "@/components/schedule/SlotCard";
import type { Retake } from "@/retakes";
import { formatIsoDateRu, hasGap } from "@/schedule";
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
  return hasGap(retakeReadToSlot(retake)) ? "Окно между пересдачей и парами" : "Без пересечений";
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
  const [available, setAvailable] = useState<RetakeRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>();
  const [viewedDay, setViewedDay] = useState<number>();
  const [moving, setMoving] = useState(false);

  const activeReg = registrations.find(
    (reg) => reg.student_debt_id === entry.id && reg.status === "active",
  );

  const loadRetakes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.student.availableRetakes(entry.id);
      setAvailable(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось загрузить даты пересдачи");
    } finally {
      setLoading(false);
    }
  }, [entry.id]);

  useEffect(() => {
    void loadRetakes();
  }, [loadRetakes]);

  const bookingSlot = activeReg ? retakeReadToSlot(activeReg.retake) : undefined;
  const optionSlots = available.map(retakeReadToSlot);
  // Include active booking in options if it is no longer in availableRetakes (e.g. already started)
  const allOptions =
    bookingSlot && !optionSlots.some((slot) => slot.id === bookingSlot.id)
      ? [bookingSlot, ...optionSlots]
      : optionSlots;

  const focused =
    allOptions.find((slot) => slot.id === (selectedId ?? searchParams.get("slot"))) ??
    bookingSlot ??
    allOptions[0];
  const day = viewedDay ?? focused?.day;
  const slotForDay =
    bookingSlot?.day === viewedDay
      ? bookingSlot
      : allOptions.find((slot) => slot.day === viewedDay);
  const selected = viewedDay === undefined ? focused : slotForDay;
  const alreadyBooked = selected !== undefined && selected.id === bookingSlot?.id;
  const disabled = !selected || entry.status === "blocked" || submitting;

  async function handleBookOrTransfer(targetRetakeId: number) {
    setSubmitting(true);
    setError(null);
    try {
      if (activeReg) {
        await api.student.registrations.transfer(activeReg.id, { day_retake_id: targetRetakeId });
      } else {
        await api.student.registrations.create({
          student_debt_id: entry.id,
          day_retake_id: targetRetakeId,
        });
      }
      await Promise.all([onRefresh(), loadRetakes()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось выполнить запись");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    if (!activeReg) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.student.registrations.cancel(activeReg.id);
      await Promise.all([onRefresh(), loadRetakes()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось отменить запись");
    } finally {
      setSubmitting(false);
    }
  }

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
        <SubjectOverview entry={entry} booking={bookingSlot} />
        {error && <Alert type="error" message={error} showIcon />}
        {loading ? (
          <div style={{ display: "grid", placeItems: "center", padding: 32 }}>
            <Spin />
          </div>
        ) : day !== undefined ? (
          <div className="subject-schedule">
            <ScheduleTimeline day={day} entries={selected ? [selected] : []} onDay={setViewedDay} />
            <section className="subject-slots" aria-label="Варианты пересдачи">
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
          okButtonProps={{ disabled, loading: submitting }}
          onCancel={() => setMoving(false)}
          onOk={() => {
            setMoving(false);
            void handleBookOrTransfer(Number(selected.id));
          }}
        >
          <p>
            Перенести пересдачу на{" "}
            {selected.date ? formatIsoDateRu(selected.date) : `${selected.day} декабря`},{" "}
            {selected.timeLabel ?? (activeReg ? formatTimeSlot(activeReg.retake.time_slot) : "")}?
          </p>
        </Modal>
      )}
    </>
  );
}
