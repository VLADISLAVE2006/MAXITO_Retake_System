import { Link } from "react-router";
import { Breadcrumb, Empty } from "antd";
import { ArrowLeft } from "lucide-react";
import { buildSchedule, type Slot } from "../../schedule";
import { ScheduleBreak } from "../../components/schedule/ScheduleBreak";
import { SlotCard } from "../../components/schedule/SlotCard";
import { ScheduleDetails } from "../../components/schedule/ScheduleDetails";
import { ScheduleFilters, type ScheduleCourse } from "../../components/schedule/ScheduleFilters";
import { ScheduleTimeline } from "../../components/schedule/ScheduleTimeline";
import type { useSchedulePlanner } from "./useSchedulePlanner";
import { ScheduleSummary } from "../../components/schedule/ScheduleSummary";
import "./SchedulePage.scss";

const title = "Индивидуальное расписание";

export function SchedulePage({
  courses,
  bookings,
  onApply,
  planner,
}: {
  courses: ScheduleCourse[];
  bookings: Slot[];
  onApply: (entries: Slot[]) => void;
  planner: ReturnType<typeof useSchedulePlanner>;
}) {
  const {
    phase,
    setPhase,
    selected,
    setSelected,
    keep,
    setKeep,
    draft,
    setDraft,
    view,
    setView,
    alternatives,
    setAlternatives,
  } = planner;
  const ready = phase === "draft" || phase === "applied";
  const entries = phase === "draft" ? draft : bookings;
  const slot = view.slot;
  const unscheduled = courses.filter(
    ({ id }) => selected.includes(id) && !entries.some((entry) => entry.course === id),
  );

  function showSlot(next: Slot) {
    setView({ day: next.day, slot: next });
    setAlternatives(false);
  }

  function generate() {
    const plan = buildSchedule(selected, bookings, keep);
    const focus = plan.find((entry) => entry.id === slot.id) ?? plan[0];
    if (!focus) return;
    setDraft(plan);
    showSlot(focus);
    setPhase("draft");
  }

  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        aria-label="Хлебные крошки"
        items={[
          { title: <Link to="/retakes">Мои пересдачи</Link> },
          { title, "aria-current": "page" },
        ]}
      />
      <div className="schedule-page">
        <div className="schedule-heading">
          <Link className="schedule-back" to="/retakes" aria-label="Вернуться к моим пересдачам">
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <h1>{title}</h1>
        </div>
        <div className="schedule-grid">
          <div className="schedule-stack">
            <ScheduleSummary
              phase={phase}
              entries={entries}
              bookings={bookings}
              canGenerate={selected.length > 0}
              unscheduled={unscheduled.map(({ title }) => title)}
              onSelectSubjects={() => setPhase("select")}
              onGenerate={generate}
              onApply={() => {
                onApply(draft);
                showSlot(draft.find((entry) => entry.id === slot.id) ?? draft[0]);
                setPhase("applied");
              }}
            />
            {phase === "select" && (
              <ScheduleFilters
                courses={courses}
                selected={selected}
                keep={keep}
                onSelect={setSelected}
                onKeep={setKeep}
              />
            )}
            {ready &&
              entries.map((entry, index) => {
                const gap = index ? entry.day - entries[index - 1].day : 0;
                return (
                  <div key={entry.id} className="schedule-stack">
                    {gap > 0 && (
                      <ScheduleBreak
                        label={gap === 1 ? "1 день" : gap < 5 ? `${gap} дня` : `${gap} дней`}
                      />
                    )}
                    <SlotCard
                      slot={entry}
                      selected={entry.id === slot.id}
                      onSelect={() => showSlot(entry)}
                    />
                  </div>
                );
              })}
          </div>
          {ready ? (
            <>
              <ScheduleTimeline
                day={view.day}
                entries={[...entries.filter((entry) => entry.course !== slot.course), slot]}
                onDay={(day) => setView({ ...view, day })}
                onSlot={(entry) => showSlot(entry)}
              />
              <ScheduleDetails
                key={slot.id}
                slot={slot}
                entries={entries}
                bookings={bookings}
                alternatives={alternatives}
                onAlternatives={setAlternatives}
                draft={phase === "draft"}
              />
            </>
          ) : (
            <Empty
              className="planner-empty"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="Нет расписания"
            />
          )}
        </div>
      </div>
    </>
  );
}
