export type RoleCode = "student" | "teacher";
export type AssessmentType = "credit" | "exam";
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

export interface DisciplineRead {
  id: number;
  name: string;
  assessment_type: AssessmentType;
  debtors_count: number;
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
