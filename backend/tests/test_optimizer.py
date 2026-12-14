from app.services.optimizer import Option, optimize

def o(d,r,day,slot,cost=3,exam=False):
    return Option(d,r,day,slot,exam,cost)

def test_backtracking():
    opts={1:[o(1,1,1,1),o(1,2,2,1,10)],2:[o(2,3,1,1)],3:[o(3,4,1,2)]}
    result,key,timeout=optimize(opts,[],set(),{}, {})
    assert {x.retake for x in result}=={2,3,4}
    assert not timeout

def test_exam_and_partial():
    opts={1:[o(1,1,1,1,5,True)],2:[o(2,2,1,2,5,True)],3:[o(3,3,1,3)]}
    result,key,_=optimize(opts,[],set(),{}, {})
    assert len(result)==1

def test_day_weight_and_transfer_tie():
    opts={1:[o(1,1,1,1),o(1,2,2,1)],2:[o(2,3,1,2)]}
    result,key,_=optimize(opts,[],{1},{1:5,2:5},{1:2})
    assert key==(-2,11,1)

def test_timeout_preserves_existing():
    opts={1:[o(1,1,1,1)]}
    result,key,timeout=optimize(opts,[],{1},{},{1:1},seconds=0)
    assert result[0].retake==1 and timeout

def test_absolute_day_weight_search_order(monkeypatch):
    # Monday already has a retake: marginal cost 3, absolute weight 18.
    # Tuesday is lighter: marginal cost 5, absolute weight 5.
    # Stop immediately after the first complete branch to observe search order.
    import app.services.optimizer as module
    ticks = iter([0, 0, 0, 4])
    monkeypatch.setattr(module, 'monotonic', lambda: next(ticks))
    fixed = [o(99, 99, 1, 1, 3)]
    opts = {1: [o(1, 1, 1, 2), o(1, 2, 2, 2)]}
    result, key, timeout = optimize(opts, fixed, set(), {1:12, 2:2}, {})
    assert timeout and result[0].retake == 2
    assert key == (-1, 20, 0)

def test_regret_uses_absolute_day_weight(monkeypatch):
    import app.services.optimizer as module
    ticks = iter([0, 0, 0, 0, 4])
    monkeypatch.setattr(module, 'monotonic', lambda: next(ticks))
    fixed = [o(99, 99, 1, 1, 3)]
    opts = {1: [o(1, 1, 2, 2), o(1, 2, 1, 2)],
            2: [o(2, 3, 2, 2), o(2, 4, 3, 2)]}
    result, _, timeout = optimize(opts, fixed, set(), {1:12, 2:2, 3:6}, {})
    assert timeout and {x.retake for x in result} == {1, 4}


def test_two_credits_allowed_but_not_three():
    opts = {d: [o(d,d,1,d)] for d in (1,2,3)}
    result, _, _ = optimize(opts, [], set(), {}, {})
    assert len(result) == 2


def test_fixed_exam_blocks_credit_and_reverse():
    for exam in (True, False):
        fixed = [o(99,99,1,1,exam=exam)]
        opts = {1:[o(1,1,1,2,exam=not exam),o(1,2,2,2,exam=not exam)]}
        result, _, _ = optimize(opts,fixed,set(),{}, {})
        assert result[0].retake == 2


def test_fixed_two_credits_block_third():
    fixed = [o(98,98,1,1),o(99,99,1,2)]
    result, _, _ = optimize({1:[o(1,1,1,3)]},fixed,set(),{}, {})
    assert result == ()


def test_invalid_fixed_plan():
    for fixed in ([o(98,98,1,1,exam=True),o(99,99,1,2)],
                  [o(d,d,1,d) for d in (1,2,3)]):
        assert optimize({},fixed,set(),{}, {}) == (None,None,False)


def test_movable_exam_can_free_day():
    opts = {1:[o(1,1,1,1,exam=True),o(1,2,2,1,exam=True)],
            2:[o(2,3,1,2)],3:[o(3,4,1,3)]}
    result, _, _ = optimize(opts,[],{1},{},{1:1})
    assert {x.retake for x in result} == {2,3,4}
