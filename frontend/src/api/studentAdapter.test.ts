import { describe, expect, it } from "vite-plus/test";
import {
  planChanges,
  registrationToArchiveRetake,
  buildStudentSummary,
  debtToRetake,
  retakeReadToSlot,
} from "./studentAdapter";
import type { DebtRead, RegistrationRead, StudentStatistics } from "./types";

describe("studentAdapter", () => {
  const debt: DebtRead = {
    id: 7,
    discipline_id: 3,
    discipline_name: "Демо математика",
    assessment_type: "exam",
    sdo_url: "https://example.org/course/42",
    semester_id: 1,
    academic_year: "2025/2026",
    course: 1,
    semester: 2,
    current_points: 20,
    deadline: "2026-12-28",
    eligible: true,
    expired: false,
    active_registration_id: 11,
  };
  const reg: RegistrationRead = {
    id: 11,
    student_debt_id: 7,
    day_retake_id: 5,
    status: "active",
    created_at: "2026-12-14T10:00:00Z",
    updated_at: "2026-12-14T10:00:00Z",
    retake: {
      id: 5,
      discipline_id: 3,
      discipline_name: "Демо математика",
      responsible_teacher_id: 2,
      teacher_name: "Демо Преподаватель",
      date: "2026-12-21",
      time_slot: { id: 2, para_number: 2, start_time: "10:40:00", end_time: "12:10:00" },
      aud_number: "DEMO-101",
      projected_count: 30,
      registered_count: 1,
      load_warning: false,
      lesson_conflict: null,
      status: "scheduled",
      elapsed: false,
    },
  };

  it("maps DebtRead and active RegistrationRead to UI Retake", () => {
    const retake = debtToRetake(debt, reg);
    expect(retake.status).toBe("booked");
    expect(retake.type).toBe("ЭКЗ");
    expect(retake.details?.courseUrl).toBe(debt.sdo_url);
    expect(debtToRetake({ ...debt, assessment_type: "coursework", sdo_url: null }).type).toBe(
      "КУР",
    );
    expect(retake.teacher).toBe("Демо Преподаватель");
    expect(retake.slot?.room).toBe("DEMO-101");
  });
  it("preserves expiration and identifies archive entries by registration", () => {
    expect(debtToRetake({ ...debt, expired: true, active_registration_id: null }).expired).toBe(
      true,
    );
    expect(registrationToArchiveRetake(reg, { ...debt, assessment_type: "credit" })).toMatchObject({
      id: 11,
      type: "ЗАЧ",
    });
  });
  it("maps distinct debts on the same discipline and skips unchanged bookings", () => {
    const slot = retakeReadToSlot(reg.retake, debt.id);
    expect(slot.debtId).toBe(7);
    expect(
      planChanges(
        [
          {
            student_debt_id: 7,
            action: "transfer",
            has_gap: false,
            conflicting_discipline_name: null,
            retake: { ...reg.retake, id: 17 },
          },
          {
            student_debt_id: 42,
            action: "create",
            has_gap: false,
            conflicting_discipline_name: null,
            retake: { ...reg.retake, id: 22 },
          },
          {
            student_debt_id: 14,
            action: "keep",
            has_gap: false,
            conflicting_discipline_name: null,
            retake: reg.retake,
          },
        ],
        [reg],
      ),
    ).toEqual([
      { student_debt_id: 7, day_retake_id: 17, expected_registration_id: 11 },
      { student_debt_id: 42, day_retake_id: 22, expected_registration_id: null },
    ]);

    expect(slot.id).toBe("5");
    expect(slot.date).toBe("2026-12-21");
    expect(slot.period).toBe(2);
  });

  it("computes summary counts from StudentStatistics without double-counting ineligible", () => {
    const stats: StudentStatistics = {
      total_debts: 4,
      eligible_debts: 3,
      ineligible_debts: 1,
      registered_debts: 1,
      unregistered_debts: 3,
      upcoming_retakes: 1,
      expired_debts: 0,
      nearest_deadline: "2026-12-28",
    };

    expect(buildStudentSummary(stats, 2)).toEqual({
      closed: 2,
      blocked: 1,
      unbooked: 2,
      booked: 1,
    });
  });
});
