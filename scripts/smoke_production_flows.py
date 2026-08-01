"""End-to-end smoke test against production API flows."""

from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
from datetime import date, timedelta
from typing import Any

BASE = "https://disciplino.ir/api/v1"
# 1x1 PNG
PNG_DATA_URL = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)

results: list[tuple[str, bool, str]] = []


def record(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, ok, detail))
    mark = "PASS" if ok else "FAIL"
    print(f"[{mark}] {name}" + (f" — {detail}" if detail else ""))


def request(
    method: str,
    path: str,
    *,
    token: str | None = None,
    bearer: str | None = None,
    body: dict[str, Any] | None = None,
    expect: set[int] | None = None,
) -> tuple[int, Any]:
    expect = expect or {200, 201, 204}
    data = None if body is None else json.dumps(body).encode("utf-8")
    headers = {"Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["X-Disiplino-Profile-Token"] = token
    if bearer:
        headers["Authorization"] = f"Bearer {bearer}"
    req = urllib.request.Request(
        f"{BASE}{path}",
        data=data,
        headers=headers,
        method=method,
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read()
            status = resp.getcode()
            payload: Any
            if not raw:
                payload = None
            else:
                ctype = resp.headers.get("Content-Type", "")
                payload = json.loads(raw.decode("utf-8")) if "json" in ctype else raw
            return status, payload
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            payload = json.loads(raw.decode("utf-8")) if raw else None
        except Exception:
            payload = raw.decode("utf-8", errors="replace") if raw else None
        return exc.code, payload


def step(
    name: str,
    method: str,
    path: str,
    *,
    token: str | None = None,
    bearer: str | None = None,
    body: dict[str, Any] | None = None,
    expect: set[int] | None = None,
) -> Any:
    status, payload = request(
        method, path, token=token, bearer=bearer, body=body, expect=expect
    )
    ok = status in (expect or {200, 201, 204})
    detail = f"{method} {path} → {status}"
    if not ok:
        detail += f" body={payload!r}"[:240]
    record(name, ok, detail)
    if not ok:
        raise RuntimeError(detail)
    return payload


def main() -> int:
    today = date.today().isoformat()
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    target = (date.today() + timedelta(days=30)).isoformat()

    try:
        step("health", "GET", "/health/ready", expect={200})

        boot = step(
            "profile bootstrap",
            "POST",
            "/profiles/bootstrap",
            body={"display_name": "Smoke E2E"},
            expect={201},
        )
        token = boot["token"]
        step("profile me", "GET", "/profiles/me", token=token, expect={200})
        step(
            "profile rename",
            "PATCH",
            "/profiles/me",
            token=token,
            body={"display_name": "Smoke E2E Renamed"},
            expect={200},
        )

        label = step(
            "label create",
            "POST",
            "/labels",
            token=token,
            body={"title": "SmokeLabel", "color": "#112233"},
            expect={201},
        )
        label_id = label["id"]
        step(
            "label edit",
            "PATCH",
            f"/labels/{label_id}",
            token=token,
            body={"title": "SmokeLabelEdited", "color": "#445566"},
            expect={200},
        )

        inbox = step(
            "task create inbox",
            "POST",
            "/tasks",
            token=token,
            body={"title": "Inbox smoke", "placement": "inbox"},
            expect={201},
        )
        inbox_id = inbox["id"]

        today_task = step(
            "task create today",
            "POST",
            "/tasks",
            token=token,
            body={
                "title": "Today smoke",
                "placement": "today",
                "day": today,
                "label_ids": [label_id],
                "subtasks": ["Sub A", "Sub B"],
            },
            expect={201},
        )
        today_id = today_task["id"]
        subtask_id = today_task["subtasks"][0]["id"]

        step("tasks inbox list", "GET", "/tasks/inbox", token=token, expect={200})
        step(
            "tasks today list",
            "GET",
            f"/tasks/today?day={today}",
            token=token,
            expect={200},
        )
        step(
            "task edit",
            "PATCH",
            f"/tasks/{today_id}",
            token=token,
            body={"title": "Today smoke edited", "description": "desc"},
            expect={200},
        )
        step(
            "subtask toggle",
            "PATCH",
            f"/tasks/{today_id}/subtasks/{subtask_id}",
            token=token,
            body={"is_completed": True},
            expect={200},
        )
        step(
            "task image upload",
            "PUT",
            f"/tasks/{today_id}/image",
            token=token,
            body={"data_url": PNG_DATA_URL},
            expect={200},
        )
        status, raw = request("GET", f"/tasks/{today_id}/image", token=token)
        record(
            "task image download",
            status == 200 and isinstance(raw, (bytes, bytearray)) and len(raw) > 10,
            f"GET /tasks/{today_id}/image → {status} bytes={len(raw) if isinstance(raw, (bytes, bytearray)) else 'n/a'}",
        )
        if status != 200:
            raise RuntimeError("task image download failed")

        step(
            "task complete",
            "POST",
            f"/tasks/{today_id}/complete",
            token=token,
            body={"day": today},
            expect={200},
        )
        step(
            "task uncomplete",
            "POST",
            f"/tasks/{today_id}/uncomplete",
            token=token,
            body={"day": today},
            expect={200},
        )
        step(
            "task plan today from inbox",
            "POST",
            f"/tasks/{inbox_id}/plan-today",
            token=token,
            body={"day": tomorrow},
            expect={200},
        )
        step(
            "task archive",
            "POST",
            f"/tasks/{inbox_id}/archive",
            token=token,
            expect={200},
        )
        step(
            "task unarchive",
            "POST",
            f"/tasks/{inbox_id}/unarchive",
            token=token,
            expect={200},
        )
        step(
            "task soft delete",
            "DELETE",
            f"/tasks/{inbox_id}",
            token=token,
            expect={200},
        )
        step(
            "task undo delete",
            "POST",
            f"/tasks/{inbox_id}/undo-delete",
            token=token,
            expect={200},
        )

        habit = step(
            "habit create",
            "POST",
            "/habits",
            token=token,
            body={"title": "Smoke habit", "schedule": "daily"},
            expect={201},
        )
        habit_id = habit["id"]
        step(
            "habit edit",
            "PATCH",
            f"/habits/{habit_id}",
            token=token,
            body={"title": "Smoke habit edited"},
            expect={200},
        )
        step(
            "habit log complete",
            "POST",
            f"/habits/{habit_id}/log",
            token=token,
            body={"day": today, "is_completed": True},
            expect={200},
        )
        step(
            "habits today",
            "GET",
            f"/habits/today?day={today}",
            token=token,
            expect={200},
        )
        step(
            "habit heatmap",
            "GET",
            f"/habits/{habit_id}/heatmap?until={today}",
            token=token,
            expect={200},
        )

        goal = step(
            "goal create",
            "POST",
            "/goals",
            token=token,
            body={"title": "Smoke goal", "target_date": target, "show_on_today": True},
            expect={201},
        )
        goal_id = goal["id"]
        step(
            "goal edit",
            "PATCH",
            f"/goals/{goal_id}",
            token=token,
            body={
                "title": "Smoke goal edited",
                "target_date": target,
                "show_on_today": True,
                "actions": [{"item_type": "habit", "item_id": habit_id}],
            },
            expect={200},
        )
        step(
            "goal image upload",
            "PUT",
            f"/goals/{goal_id}/image",
            token=token,
            body={"data_url": PNG_DATA_URL},
            expect={200},
        )
        status, raw = request("GET", f"/goals/{goal_id}/image", token=token)
        record(
            "goal image download",
            status == 200 and isinstance(raw, (bytes, bytearray)) and len(raw) > 10,
            f"GET /goals/{goal_id}/image → {status}",
        )
        if status != 200:
            raise RuntimeError("goal image download failed")
        step(
            "goal complete",
            "POST",
            f"/goals/{goal_id}/complete",
            token=token,
            expect={200},
        )
        step(
            "goal reopen",
            "POST",
            f"/goals/{goal_id}/reopen",
            token=token,
            expect={200},
        )

        step(
            "journal upsert",
            "PATCH",
            f"/daily-entries/{today}",
            token=token,
            body={"note": "smoke note"},
            expect={200},
        )
        photo = step(
            "journal photo upload",
            "POST",
            f"/daily-entries/{today}/photos",
            token=token,
            body={"data_url": PNG_DATA_URL},
            expect={201},
        )
        photo_id = photo["id"]
        status, raw = request(
            "GET", f"/daily-entries/photos/{photo_id}/file", token=token
        )
        record(
            "journal photo download",
            status == 200 and isinstance(raw, (bytes, bytearray)) and len(raw) > 10,
            f"GET photo file → {status}",
        )
        if status != 200:
            raise RuntimeError("journal photo download failed")
        step(
            "journal get",
            "GET",
            f"/daily-entries/{today}",
            token=token,
            expect={200},
        )
        step(
            "journal photo delete",
            "DELETE",
            f"/daily-entries/photos/{photo_id}",
            token=token,
            expect={204},
        )

        month_day = f"{today[:8]}01"
        step(
            "calendar month",
            "GET",
            f"/calendar/month?month={month_day}",
            token=token,
            expect={200},
        )
        step(
            "calendar day",
            "GET",
            f"/calendar/days/{today}",
            token=token,
            expect={200},
        )
        step(
            "weekly report",
            "GET",
            f"/reports/weekly?until={today}",
            token=token,
            expect={200},
        )
        snap = step("sync snapshot", "GET", "/sync/snapshot", token=token, expect={200})
        for key in ("profile", "labels", "tasks", "habits", "goals"):
            present = key in snap
            record(f"snapshot has {key}", present, "ok" if present else "missing")

        step(
            "notif settings get",
            "GET",
            "/notifications/settings",
            token=token,
            expect={200},
        )
        step(
            "notif due",
            "GET",
            "/notifications/due",
            token=token,
            expect={200},
        )

        # Optional account auth (unique email per run)
        email = f"smoke-{today.replace('-', '')}-{token[:8]}@example.com"
        auth = step(
            "auth register",
            "POST",
            "/auth/register",
            token=token,
            body={"email": email, "password": "SmokePass123!"},
            expect={201},
        )
        access = auth.get("access_token")
        if auth.get("profile_token"):
            token = auth["profile_token"]
        login = step(
            "auth login",
            "POST",
            "/auth/login",
            body={"email": email, "password": "SmokePass123!"},
            expect={200},
        )
        access = login.get("access_token") or access
        if login.get("profile_token"):
            token = login["profile_token"]
        record(
            "auth tokens present",
            bool(access and login.get("access_token")),
            (
                f"access=yes profile_token={'yes' if login.get('profile_token') else 'no'}"
            ),
        )

        # Cleanup via Bearer — login rotates the profile device token.
        step(
            "goal image delete",
            "DELETE",
            f"/goals/{goal_id}/image",
            bearer=access,
            expect={200},
        )
        step(
            "goal delete",
            "DELETE",
            f"/goals/{goal_id}",
            bearer=access,
            expect={204},
        )
        step(
            "habit delete",
            "DELETE",
            f"/habits/{habit_id}",
            bearer=access,
            expect={204},
        )
        step(
            "label delete",
            "DELETE",
            f"/labels/{label_id}",
            bearer=access,
            expect={204},
        )
        step(
            "task image delete",
            "DELETE",
            f"/tasks/{today_id}/image",
            bearer=access,
            expect={200},
        )
        step(
            "task delete today",
            "DELETE",
            f"/tasks/{today_id}",
            bearer=access,
            expect={200},
        )
        step(
            "task delete inbox leftover",
            "DELETE",
            f"/tasks/{inbox_id}",
            bearer=access,
            expect={200},
        )

    except Exception as exc:
        record("aborted", False, str(exc))

    passed = sum(1 for _, ok, _ in results if ok)
    failed = sum(1 for _, ok, _ in results if not ok)
    print()
    print(f"Summary: {passed} passed, {failed} failed, {len(results)} total")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
