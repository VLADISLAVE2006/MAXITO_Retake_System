from enum import StrEnum


class RoleCode(StrEnum):
    student = 'student'
    teacher = 'teacher'
    admin = 'admin'


class AssessmentType(StrEnum):
    credit = 'credit'
    exam = 'exam'
    coursework = 'coursework'


class LessonType(StrEnum):
    lecture = 'lecture'
    practice = 'practice'
    laboratory = 'laboratory'


class RetakeStatus(StrEnum):
    scheduled = 'scheduled'
    cancelled = 'cancelled'


class RegistrationStatus(StrEnum):
    active = 'active'
    cancelled = 'cancelled'
    archived = 'archived'
