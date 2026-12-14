from datetime import date
import pytest
from app.services.retake_rules import RetakeSlot
from app.services.teacher_optimizer import evaluate


def slot(n, exam=False):
    return RetakeSlot(date(2026,12,20), n, exam)


@pytest.mark.parametrize('exam,groups,available', [
    (True, {}, 1), (True, {1:[slot(2)]}, 0),
    (False, {1:[slot(2, True)]}, 0),
    (False, {1:[slot(1)]}, 0), (False, {1:[slot(2)]}, 1),
    (False, {1:[slot(1),slot(2),slot(3)]}, 1),
    (False, {1:[slot(2)],2:[slot(3)]}, 0),
])
def test_rules(exam, groups, available):
    assert evaluate(slot(1,exam), [1], {1:groups})['available_debtors'] == available


def test_unique_and_empty():
    result = evaluate(slot(1), [1,1,2], {1:{1:[slot(1,True)],2:[slot(1)]}})
    assert result['unavailable_debtors'] == 1
    assert result['availability_percentage'] == 50
    assert result['conflict_reasons']['exam_conflict'] == 1
    assert result['conflict_reasons']['time_slot_conflict'] == 1
    assert evaluate(slot(1), [], {})['availability_percentage'] == 0
