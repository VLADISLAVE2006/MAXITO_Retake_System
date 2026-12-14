from datetime import date, time
from test_teacher import client, next_db
from app.models import Student, StudentGroup, StudentDebt, Semester, DayRetake, TimeSlot


def test_availability(client):
    url = '/api/v1/teacher/recommendations?discipline_id=1&date=2026-12-17&time_slot_id=1'
    assert client.get(url).json()['availability_percentage'] == 0
    assert client.get(url.replace('discipline_id=1','discipline_id=2')).status_code == 404
    with next_db() as db:
        db.add_all([StudentGroup(id=1,name='G'), Semester(id=1,academic_year='2026/2027',course=1,semester=1),
                    Student(id=1,user_id=1,group_id=1),
                    StudentDebt(student_id=1,discipline_id=1,semester_id=1,current_points=10,deadline=date(2026,12,20)),
                    StudentDebt(student_id=1,discipline_id=2,semester_id=1,current_points=5,deadline=date(2026,12,20)),
                    TimeSlot(id=2,para_number=2,start_time=time(10,40),end_time=time(12,10)),
                    DayRetake(id=1,discipline_id=2,responsible_teacher_id=1,created_by=1,time_slot_id=2,date=date(2026,12,17),aud_number='A',projected_count=10,status='scheduled')])
        db.commit()
    result = client.get(url).json()
    assert result['total_debtors'] == 1
    assert result['unavailable_debtors'] == 1
    with next_db() as db:
        db.get(DayRetake,1).status = 'cancelled'
        db.commit()
    assert client.get(url).json()['availability_percentage'] == 100
