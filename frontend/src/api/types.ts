export type RoleCode = "student" | "teacher" | "admin";
export type AssessmentType = "credit" | "exam" | "coursework";
export type LessonType = "lecture" | "practice" | "laboratory";
export type RetakeStatus = "scheduled" | "cancelled";
export type RegistrationStatus = "active" | "cancelled" | "archived";

export interface ValidationErrorItem {
  loc: Array<string | number>;
  msg: string;
  type: string;
}

export type ApiErrorDetail = string | ValidationErrorItem[];

export interface TimeSlotRead {
  id: number;
  para_number: number;
  start_time: string;
  end_time: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface TokenRead {
  access_token: string;
  token_type: string;
}

export interface CurrentUserRead {
  id: number;
  full_name: string;
  email: string;
  role: RoleCode;
}

export interface StudentProfile {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  group_id: number;
  group_name: string;
}

export interface DebtRead {
  sdo_url: string | null;
  id: number;
  discipline_id: number;
  discipline_name: string;
  assessment_type: AssessmentType;
  semester_id: number;
  academic_year: string;
  course: number;
  semester: number;
  current_points: number;
  deadline: string;
  eligible: boolean;
  expired: boolean;
  active_registration_id: number | null;
}

export interface StudentStatistics {
  total_debts: number;
  eligible_debts: number;
  ineligible_debts: number;
  registered_debts: number;
  unregistered_debts: number;
  upcoming_retakes: number;
  expired_debts: number;
  nearest_deadline: string | null;
}

export interface RetakeRead {
  id: number;
  discipline_id: number;
  discipline_name: string;
  responsible_teacher_id: number;
  teacher_name: string;
  date: string;
  time_slot: TimeSlotRead;
  aud_number: string;
  projected_count: number;
  registered_count: number;
  load_warning: boolean;
  lesson_conflict: LessonType | null;
  status: RetakeStatus;
  elapsed: boolean;
}

export interface RegistrationCreate {
  student_debt_id: number;
  day_retake_id: number;
}

export interface RegistrationUpdate {
  day_retake_id: number;
}

export interface RegistrationRead {
  id: number;
  student_debt_id: number;
  day_retake_id: number;
  status: RegistrationStatus;
  created_at: string;
  updated_at: string;
  retake: RetakeRead;
}

export interface TeacherProfile {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
}

interface DisciplineBase {
  id: number;
  name: string;
  assessment_type: AssessmentType;
  debtors_count: number;
}

export interface DisciplineRead extends DisciplineBase {
  groups?: string[] | null;
  upcoming_retakes?: number | null;
  registered_count?: number | null;
  projected_count?: number | null;
}

export interface DebtorRead {
  debt_id: number;
  student_id: number;
  full_name: string;
  group_name: string;
  semester_id: number;
  academic_year: string;
  course: number;
  semester: number;
  current_points: number;
  deadline: string;
  eligible: boolean;
  expired: boolean;
  registered: boolean;
}

export interface DisciplineStatistics {
  total_debts: number;
  total_debtors: number;
  eligible_debts: number;
  ineligible_debts: number;
  unregistered_debts: number;
  expired_debts: number;
  registered_debts: number;
  upcoming_retakes: number;
}

export interface RetakeCreate {
  discipline_id: number;
  date: string;
  time_slot_id: number;
  aud_number: string;
  projected_count: number;
}

export interface RetakeUpdate {
  responsible_teacher_id?: number;
  date?: string;
  time_slot_id?: number;
  aud_number?: string;
  projected_count?: number;
}

export interface TeacherRetakeRead {
  id: number;
  discipline_id: number;
  discipline_name: string;
  responsible_teacher_id: number;
  teacher_name: string;
  created_by: number;
  date: string;
  time_slot: TimeSlotRead;
  aud_number: string;
  projected_count: number;
  registered_count: number;
  load_warning: boolean;
  status: RetakeStatus;
  elapsed: boolean;
  can_edit: boolean;
  can_cancel: boolean;
  can_replace_teacher: boolean;
  edit_deadline: string;
}

export interface ReplacementTeacher {
  id: number;
  full_name: string;
}

export interface ParticipantRead {
  registration_id: number;
  debt_id: number;
  student_id: number;
  full_name: string;
  group_name: string;
  status: RegistrationStatus;
}

export interface RecommendationQuery {
  debt_ids: number[];
  allow_transfer?: boolean;
}
export interface RecommendationItem {
  has_gap: boolean;
  conflicting_discipline_name: string | null;
  student_debt_id: number;
  action: "keep" | "transfer" | "create";
  retake: RetakeRead;
}
export interface RecommendationRead {
  items: RecommendationItem[];
  unassigned_debt_ids: number[];
  total_weight: number;
  timed_out: boolean;
}
export interface ApplyRecommendationItem extends RegistrationCreate {
  expected_registration_id: number | null;
}
export interface ApplyRecommendations {
  items: ApplyRecommendationItem[];
}
export interface AppliedRecommendations {
  registrations: RegistrationRead[];
}
export interface SlotAvailabilityRead {
  time_slot_id: number;
  availability_percentage: number;
}
export interface TeacherRecommendationQuery {
  discipline_id: number;
  date: string;
  time_slot_id: number;
}
export interface TeacherRecommendationRead {
  total_debtors: number;
  available_debtors: number;
  unavailable_debtors: number;
  availability_percentage: number;
  conflict_reasons: {
    exam_conflict: number;
    daily_limit_conflict: number;
    time_slot_conflict: number;
  };
}
export interface RetakeSnapshot {
  discipline_name: string;
  date: string;
  time_slot_id: number;
  para_number: number;
  start_time: string;
  end_time: string;
  aud_number: string;
  responsible_teacher_id: number;
  teacher_name: string;
}
export interface NotificationRead {
  id: number;
  retake_id: number;
  event_type: "retake_created" | "retake_changed" | "retake_cancelled";
  before: RetakeSnapshot | null;
  after: RetakeSnapshot | null;
  is_read: boolean;
  created_at: string;
}
export interface SchedulePeriodRead {
  start_date: string | null;
  end_date: string | null;
}
export interface SchedulePeriodUpdate {
  start_date: string;
  end_date: string;
}
export interface AdminDisciplineCard extends DisciplineBase {
  groups: string[];
  upcoming_retakes: number;
  status: "scheduled" | "not_scheduled";
}
export interface AdminStatistics {
  booked_debts: number;
  unbooked_debts: number;
  blocked_debts: number;
  total_disciplines: number;
  scheduled_disciplines: number;
  unscheduled_disciplines: number;
  total_students: number;
  upcoming_retakes: number;
}
export interface AdminDashboard {
  statistics: AdminStatistics;
  disciplines: AdminDisciplineCard[];
}
export interface AdminDebt {
  debt_id: number;
  student_id: number;
  full_name: string;
  group_name: string;
  semester_id: number;
  current_points: number;
  deadline: string;
}
export interface AdminRetake {
  id: number;
  responsible_teacher_id: number;
  teacher_name: string;
  date: string;
  time_slot: TimeSlotRead;
  aud_number: string;
  projected_count: number;
  registered_count: number;
  status: RetakeStatus;
}
export interface AdminRetakeCreate extends RetakeCreate {
  responsible_teacher_id: number;
}
export interface AdminRetakeResult extends AdminRetake {
  discipline_id: number;
  created_by: number;
}
export interface AdminGroup {
  id: number;
  name: string;
}
export interface AdminCalendarRetake extends AdminRetakeResult {
  elapsed: boolean;
  can_edit: boolean;
  can_cancel: boolean;
  can_replace_teacher: boolean;
  edit_deadline: string;
  discipline_name: string;
  assessment_type: AssessmentType;
  groups: AdminGroup[];
}
export interface AdminDisciplineDetail extends DisciplineBase {
  semesters: number[];
  sdo_url?: string | null;
  groups: string[];
  debts: AdminDebt[];
  retakes: AdminRetake[];
}
export interface AdminCalendarQuery {
  discipline_id?: number;
  teacher_id?: number;
  group_id?: number;
  date_from?: string;
  date_to?: string;
}

export interface CalendarEvent {
  id: number;
  event_type: "lesson" | "retake";
  lesson_type: LessonType | null;
  assessment_type: AssessmentType | null;
  discipline_id: number;
  discipline_name: string;
  date: string;
  time_slot: TimeSlotRead;
  teacher_id: number;
  teacher_name: string;
  aud_number: string;
  groups: AdminGroup[];
  status: RetakeStatus;
  blocks_retake: boolean;
  registered_count: number | null;
  projected_count: number | null;
  student_debt_id: number | null;
  registration_id: number | null;
  registration_status: RegistrationStatus | null;
  lesson_conflict: LessonType | null;
}
export interface CalendarRead {
  date_from: string;
  date_to: string;
  events: CalendarEvent[];
}
