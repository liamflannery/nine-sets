from datetime import date

from runs_feed import build


def run(d, km="5.0"):
    return ["1", d, d + " 17:00", "Sydney - x", "running", km, "40:00", "39:00", "8:00"]


def test_ticks_planned_run_and_keeps_unplanned():
    plan = [{"date": "2026-12-08", "name": "1 - Easy 5km", "notes": "n", "status": "on watch"},
            {"date": "2026-12-13", "name": "3 - Easy 40 min", "notes": "", "status": "on watch"},
            {"date": "2026-12-11", "name": "2 - Easy 40 min", "notes": "", "status": "removed"}]
    f = build(plan, [run("2026-12-08", "5.11"), run("2026-12-10")], date(2026, 12, 12), "now")
    rs = f["runs"]
    assert [(r["date"], r["name"], r["done"]) for r in rs] == [
        ("2026-12-08", "Easy 5km", True), ("2026-12-10", "Run", True), ("2026-12-13", "Easy 40 min", False)]
    assert rs[0]["km"] == 5.11


def test_drops_old_rows():
    plan = [{"date": "2026-10-01", "name": "x", "notes": "", "status": ""}]
    assert build(plan, [run("2026-10-01")], date(2026, 12, 12), "now")["runs"] == []
