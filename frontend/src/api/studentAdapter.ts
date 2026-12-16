import { shortName } from "@/utils/shortName";
import type {
  RecommendationItem,
  DebtRead,
  RegistrationRead,
  RetakeRead,
  StudentStatistics,
} from "./types";
import { assessmentLabels } from "./assessment";
import type { Retake, RetakeCounts, RetakeStatus } from "@/retakes";
import { formatTimeSlot, formatShortIsoDate, type Slot } from "@/schedule";

export function retakeReadToSlot(retake: RetakeRead, debtId: number): Slot {
  return {
    id: String(retake.id),
    debtId,
    conflict: retake.lesson_conflict,
    date: retake.date,
    timeLabel: formatTimeSlot(retake.time_slot),
    subject: retake.discipline_name,

    period: retake.time_slot.para_number,
    room: retake.aud_number,
    teacher: shortName(retake.teacher_name),
    capacity: retake.projected_count,
    occupied: retake.registered_count,
  };
}

export function debtToRetake(debt: DebtRead, registration?: RegistrationRead): Retake {
  const status: RetakeStatus = !debt.eligible
    ? "blocked"
    : debt.active_registration_id !== null
      ? "booked"
      : "unbooked";

  return {
    id: debt.id,
    expired: debt.expired,
    courseId: debt.discipline_id,
    type: assessmentLabels[debt.assessment_type],
    subject: debt.discipline_name,
    status,
    teacher: registration ? shortName(registration.retake.teacher_name) : "",
    details: {
      courseUrl: debt.sdo_url ?? undefined,
      semester: debt.semester,
      semesters: 2,
      score: debt.current_points,
      maxScore: 100,
      minScore: 10,
    },
    slot: registration
      ? {
          date: `${registration.retake.date}T${registration.retake.time_slot.start_time.slice(0, 5)}`,
          label: `${formatShortIsoDate(registration.retake.date)}  ${formatTimeSlot(registration.retake.time_slot)}`,
          room: registration.retake.aud_number,
        }
      : undefined,
  };
}

export function registrationToArchiveRetake(
  registration: RegistrationRead,
  debt?: DebtRead,
): Retake {
  const { retake } = registration;
  return {
    id: registration.id,
    courseId: retake.discipline_id,
    type: debt ? assessmentLabels[debt.assessment_type] : "—",
    subject: retake.discipline_name,
    status: "closed",
    teacher: shortName(retake.teacher_name),
    slot: {
      date: `${retake.date}T${retake.time_slot.start_time.slice(0, 5)}`,
      label: `${formatShortIsoDate(retake.date)}  ${formatTimeSlot(retake.time_slot)}`,
      room: retake.aud_number,
    },
  };
}

export function buildStudentSummary(stats: StudentStatistics | null): RetakeCounts {
  if (!stats) {
    return { blocked: 0, unbooked: 0, booked: 0 };
  }
  return {
    blocked: stats.ineligible_debts,
    unbooked: Math.max(0, stats.eligible_debts - stats.registered_debts),
    booked: stats.registered_debts,
  };
}

export function planChanges(items: RecommendationItem[], registrations: RegistrationRead[]) {
  const active = new Map(
    registrations.filter((r) => r.status === "active").map((r) => [r.student_debt_id, r.id]),
  );
  return items
    .filter((i) => i.action !== "keep")
    .map((i) => ({
      student_debt_id: i.student_debt_id,
      day_retake_id: i.retake.id,
      expected_registration_id: active.get(i.student_debt_id) ?? null,
    }));
}
