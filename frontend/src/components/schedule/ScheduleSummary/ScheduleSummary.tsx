import { Button, Card, Tag } from "antd";
import { colors } from "@/assets/theme";
import { type SchedulePhase, type Slot } from "@/schedule";
import "../ScheduleActions.scss";
import "./ScheduleSummary.scss";

interface ScheduleSummaryProps {
  phase: SchedulePhase;
  entries: Slot[];
  bookings: Slot[];
  canGenerate: boolean;
  onSelectSubjects: () => void;
  onGenerate: () => void;
  onApply: () => void;
}

const phaseLabels = {
  empty: { status: "Не сформировано", title: "Сформируйте расписание" },
  select: { status: "Не сформировано", title: "Сформируйте расписание" },
  draft: { status: "Черновик", title: "Расписание сформировано" },
  applied: { status: "Применено", title: "Расписание" },
};

export function ScheduleSummary({
  phase,
  entries,
  bookings,
  canGenerate,
  onSelectSubjects,
  onGenerate,
  onApply,
}: ScheduleSummaryProps) {
  const draft = phase === "draft";
  const applied = phase === "applied";
  const intersections = entries.map((e) => e.conflict).filter(Boolean);
  const byDebt = new Map(entries.map((e) => [e.debtId, e.id]));
  const transfers = bookings.filter(
    (b) => byDebt.has(b.debtId) && byDebt.get(b.debtId) !== b.id,
  ).length;
  const total = entries.length;
  const metrics = [
    {
      label: draft ? "Перенос" : "Пересдач",
      count: draft ? transfers : total,
      description: draft ? "Запись необходимо перенести" : "Пересдачи в расписании",
    },
    {
      label: "Пересечения",
      count: intersections.length,
      total,
      description: "Пересдачи пересекаются с занятиями",
    },
    {
      label: "Лекции",
      count: intersections.filter((lesson) => lesson === "lecture").length,
      total,
      description: "Пересдачи пересекаются с лекциями",
    },
  ];

  return (
    <Card className="schedule-summary">
      <div className="schedule-summary-status" role="status">
        <Tag variant={applied ? "solid" : "filled"} color={applied ? colors.accent : undefined}>
          {phaseLabels[phase].status}
        </Tag>
      </div>
      <h2>{phaseLabels[phase].title}</h2>
      {draft || applied ? (
        <dl className="schedule-summary-metrics">
          {metrics.map((metric) => (
            <div key={metric.label}>
              <dt>{metric.label}</dt>
              <dd>
                <span className="schedule-summary-value">
                  <strong>{metric.count}</strong>
                  {metric.total !== undefined && <> / {metric.total}</>}
                </span>
                <span className="schedule-summary-description">{metric.description}</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="schedule-summary-copy">
          <p>
            Выберите дисциплины, которые планируете пересдать. Система подберёт удобные даты с
            учётом ваших занятий и существующих записей.
          </p>
          {phase === "empty" && (
            <p>Запись на занятия из расписания происходит только после подтверждения черновика.</p>
          )}
        </div>
      )}

      <div className="schedule-summary-actions">
        {phase === "empty" && (
          <Button type="primary" block onClick={onSelectSubjects}>
            Выбрать предметы
          </Button>
        )}
        {phase === "select" && (
          <Button type="primary" block disabled={!canGenerate} onClick={onGenerate}>
            Сформировать расписание
          </Button>
        )}
        {draft && (
          <Button type="primary" block onClick={onApply} disabled={!canGenerate}>
            Применить расписание
          </Button>
        )}
        {(draft || applied) && (
          <Button
            type={applied ? "primary" : "default"}
            color={draft ? "default" : undefined}
            variant={draft ? "filled" : undefined}
            block
            onClick={onSelectSubjects}
          >
            Пересчитать расписание
          </Button>
        )}
      </div>

      {(draft || applied) && (
        <p className="schedule-summary-caption">
          {applied
            ? "При пересчёте будет сформировано новое расписание. Текущие записи сохранятся до подтверждения."
            : "При применении будут сохранены только даты из черновика."}
        </p>
      )}
    </Card>
  );
}
