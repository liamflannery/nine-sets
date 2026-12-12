"""Builds runs.json for the Nine Sets week view.

Planned runs come from the Sheet's Plan tab; a run counts as done when Garmin has a run on the same day.
Runs with no plan row show as extra done runs. Only a few weeks either side of today are kept, and only
the basics (no heart rate or GPS), because the repo is public.
"""
from __future__ import annotations

import json
import re
from datetime import date, datetime, timedelta
from pathlib import Path

GONE = {"skip", "skipped", "cancel", "cancelled", "remove", "removed", "delete", "deleted"}


def _clean_name(name: str) -> str:
    return re.sub(r"^\s*\d+\s*-\s*", "", name or "").strip() or "Run"


def build(plan: list[dict], runs: list[list], today: date, now: str, days_back: int = 21) -> dict:
    """plan: Plan-tab rows (date, name, notes, status). runs: Runs-tab rows (id, date, start, name, type, km, time, moving, pace, ...)."""
    lo, hi = (today - timedelta(days=min(21, days_back))).isoformat(), (today + timedelta(days=21)).isoformat()
    by_day: dict[str, list] = {}
    for r in sorted(runs, key=lambda r: str(r[2])):
        d = str(r[1])
        if lo <= d <= hi:
            by_day.setdefault(d, []).append(r)
    out = []
    for p in sorted(plan, key=lambda p: (p["date"], p["name"])):
        d = p["date"]
        if not (lo <= d <= hi) or (p.get("status") or "").strip().lower() in GONE:
            continue
        item = {"date": d, "name": _clean_name(p["name"]), "notes": (p.get("notes") or "").strip(), "done": False}
        if by_day.get(d):
            r = by_day[d].pop(0)
            item.update(done=True, km=_num(r[5]), time=str(r[6]), pace=str(r[8]))
        out.append(item)
    for d, rest in by_day.items():
        for r in rest:
            out.append({"date": d, "name": "Run", "notes": "", "done": True,
                        "km": _num(r[5]), "time": str(r[6]), "pace": str(r[8])})
    out.sort(key=lambda x: (x["date"], x["name"]))
    return {"updated": now, "runs": out}


def _num(v):
    try:
        return round(float(v), 2)
    except (TypeError, ValueError):
        return None


def write(path: Path, feed: dict) -> bool:
    """Writes the feed if the runs changed. Returns True when the file changed."""
    try:
        old = json.loads(path.read_text())
        if old.get("runs") == feed["runs"]:
            return False
    except (OSError, ValueError):
        pass
    path.write_text(json.dumps(feed, indent=1) + "\n")
    return True
