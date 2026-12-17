import { MobileTabs } from "@/components/layout/MobileTabs";
import { useMobileLayout } from "@/components/layout/useMobileLayout";
import { useState } from "react";
import { moscowToday, formatDayGap } from "@/schedule";
import { Link } from "react-router";
import { Alert, Breadcrumb, Button, ConfigProvider } from "antd";
import { ArrowLeft } from "lucide-react";
import type { RegistrationRead } from "@/api";
import { ScheduleBreak } from "@/components/schedule/ScheduleBreak";
import { SlotCard } from "@/components/schedule/SlotCard";
import { ScheduleDetails } from "@/components/schedule/ScheduleDetails";
import { ScheduleFilters, type ScheduleCourse } from "@/components/schedule/ScheduleFilters";
import { ScheduleTimeline } from "@/components/schedule/ScheduleTimeline";
import { useSchedulePlanner } from "./useSchedulePlanner";
import { ScheduleSummary } from "@/components/schedule/ScheduleSummary";
import "./SchedulePage.scss";

const title = "Индивидуальное расписание";

export function SchedulePage({
  courses,
  registrations,
  onApplied,
}: {
  courses: ScheduleCourse[];
  registrations: RegistrationRead[];
  onApplied: (rows: RegistrationRead[]) => void;
}) {
  const {
    phase,
    selected,
    setSelected,
    keep,
    setKeep,
    view,
    setView,
    alternatives,
    setAlternatives,
    busy,
    error,
    notice,
    bookings,
    entries,
    slot,
    showSlot,
    choose,
    generate,
    apply,
    canSubmit,
  } = useSchedulePlanner(courses, registrations, onApplied);
  const ready = (phase === "draft" || phase === "applied") && !!slot;
  const mobile = useMobileLayout();
  const [tab, setTab] = useState("plan");
  async function generatePlan() {
    if (await generate()) setTab("calendar");
  }
  const messages = (
    <>
      {busy && <p role="status">{phase === "draft" ? "Сохраняем записи…" : "Подбираем даты…"}</p>}
      {error && <Alert type="error" title={error} />}
      {notice && <Alert type="info" title={notice} />}
    </>
  );
  const plan = (
    <div className="schedule-stack">
      {(!mobile || phase !== "select") && (
        <ScheduleSummary
          phase={phase}
          entries={entries}
          bookings={bookings}
          canGenerate={canSubmit}
          onSelectSubjects={choose}
          onGenerate={generate}
          onApply={apply}
        />
      )}
      {!mobile && messages}
      {selected.length > 50 && <Alert type="warning" title="Выберите до 50 задолженностей" />}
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
          const gap = index
            ? (Date.parse(entry.date) - Date.parse(entries[index - 1].date)) / 86400000
            : 0;
          return (
            <div key={entry.debtId} className="schedule-stack">
              {gap > 0 && <ScheduleBreak label={formatDayGap(gap)} />}
              <SlotCard
                slot={entry}
                selected={entry.debtId === slot.debtId}
                onSelect={() => {
                  showSlot(entry);
                  setTab("calendar");
                }}
              />
            </div>
          );
        })}
    </div>
  );
  const timeline = (
    <ScheduleTimeline
      day={view?.day ?? slot?.date ?? moscowToday()}
      entries={entries}
      onDay={(day) => setView({ debtId: slot?.debtId, day })}
      onSlot={(entry) => {
        showSlot(entry);
        setTab("details");
      }}
    />
  );
  const details = slot && (
    <ScheduleDetails
      key={slot.debtId + "-" + slot.id}
      assessment={courses.find((c) => c.id === slot.debtId)?.assessment}
      slot={slot}
      entries={entries}
      bookings={bookings}
      alternatives={alternatives}
      onAlternatives={setAlternatives}
      draft={phase === "draft"}
    />
  );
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
          <Link className="page-back" to="/retakes" aria-label="Вернуться к моим пересдачам">
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <h1>{title}</h1>
        </div>
        <ConfigProvider componentDisabled={busy}>
          {mobile ? (
            <>
              {messages}
              {phase === "applied" && tab !== "plan" && (
                <Alert type="success" title="Расписание применено" showIcon />
              )}
              {ready ? (
                <MobileTabs
                  activeKey={tab}
                  onChange={setTab}
                  items={[
                    { key: "plan", label: "План", children: plan },
                    { key: "calendar", label: "Расписание", children: timeline },
                    { key: "details", label: "Детали", children: details },
                  ]}
                />
              ) : (
                plan
              )}
              {phase === "select" && (
                <div className="mobile-actions schedule-summary-actions">
                  <Button type="primary" disabled={!canSubmit} onClick={generatePlan}>
                    Сформировать расписание
                  </Button>
                </div>
              )}
              {phase === "draft" && tab !== "plan" && (
                <div className="mobile-actions schedule-summary-actions">
                  <Button type="primary" disabled={!canSubmit} onClick={apply}>
                    Применить расписание
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="schedule-grid" aria-busy={busy}>
              {plan}
              {ready && timeline}
              {ready && details}
            </div>
          )}
        </ConfigProvider>
      </div>
    </>
  );
}
