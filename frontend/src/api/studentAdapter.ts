import { formatTimeSlot } from "./session";
import type { DebtRead, RegistrationRead, RetakeRead, StudentStatistics } from "./types";
import type { Retake, RetakeStatus } from "@/retakes";
import { formatShortIsoDate, type Slot } from "@/schedule";

export function retakeReadToSlot(retake: RetakeRead): Slot {
  return {
    id: String(retake.id),
    day: Number(retake.date.slice(8, 10)),
    date: retake.date,
    timeLabel: formatTimeSlot(retake.time_slot),
    course: retake.discipline_id,
    subject: retake.discipline_name,
    kind: "ПЕР",
    period: retake.time_slot.para_number,
    room: retake.aud_number,
    teacher: retake.teacher_name,
    capacity: retake.projected_count,
    occupied: retake.registered_count,
  };
}

const assessmentLabels = { exam: "ЭКЗ", credit: "ЗАЧ", coursework: "КУР" } as const;

export function debtToRetake(debt: DebtRead, registration?: RegistrationRead): Retake {
  const status: RetakeStatus = !debt.eligible
    ? "blocked"
    : debt.active_registration_id !== null
      ? "booked"
      : "unbooked";

  return {
    id: debt.id,
    courseId: debt.discipline_id,
    type: assessmentLabels[debt.assessment_type],
    subject: debt.discipline_name,
    status,
    teacher: registration?.retake.teacher_name ?? "",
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

export function registrationToArchiveRetake(registration: RegistrationRead): Retake {
  const { retake } = registration;
  return {
    id: registration.student_debt_id,
    courseId: retake.discipline_id,
    type: "ЭКЗ",
    subject: retake.discipline_name,
    status: "closed",
    teacher: retake.teacher_name,
    slot: {
      date: `${retake.date}T${retake.time_slot.start_time.slice(0, 5)}`,
      label: `${formatShortIsoDate(retake.date)}  ${formatTimeSlot(retake.time_slot)}`,
      room: retake.aud_number,
    },
  };
}

export function buildStudentSummary(
  stats: StudentStatistics | null,
  archivedCount: number,
): Record<RetakeStatus, number> {
  if (!stats) {
    return { closed: 0, blocked: 0, unbooked: 0, booked: 0 };
  }
  return {
    closed: archivedCount,
    blocked: stats.ineligible_debts,
    unbooked: Math.max(0, stats.eligible_debts - stats.registered_debts),
    booked: stats.registered_debts,
  };
}
