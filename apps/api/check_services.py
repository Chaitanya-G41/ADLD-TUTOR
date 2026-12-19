"""Run only against a disposable empty PostgreSQL database and Redis instance."""
import asyncio
import os
from pathlib import Path
from uuid import uuid4

import asyncpg
from redis import Redis
from ratelimit import RateLimiter


async def check_database():
    url = os.environ["TEST_DATABASE_URL"]
    db = await asyncpg.connect(url)
    try:
        for migration in sorted(Path(__file__).with_name("migrations").glob("*.sql")):
            await db.execute(migration.read_text(encoding="utf-8"))
        await db.execute("INSERT INTO sections(code,branch) VALUES ('probe','fixture')")
    finally:
        await db.close()
    db = await asyncpg.connect(url)
    try:
        if await db.fetchval("SELECT branch FROM sections WHERE code='probe'") != "fixture":
            raise AssertionError("Section missing on reconnect")
    finally:
        await db.close()


def check_limits():
    url = os.environ["TEST_REDIS_URL"]
    key = str(uuid4())
    with Redis.from_url(url) as a, Redis.from_url(url) as b:
        first, second = RateLimiter(1, 60), RateLimiter(1, 60)
        if first.is_allowed_sync(key, a) != (True, 0):
            raise AssertionError("First request denied")
        if second.is_allowed_sync(key, b) != (False, 0):
            raise AssertionError("Second worker missed the limit")
        if second.is_allowed_sync("other:" + key, b) != (True, 0):
            raise AssertionError("Independent limit collided")


def check_sessions():
    import time
    from fastapi.testclient import TestClient
    from main import create_app
    from config import Settings
    from totp import _totp_at

    admin = "probe@rvce.edu.in"
    config = Settings("fixture", os.environ["TEST_DATABASE_URL"].replace(
        "postgresql:", "postgresql+asyncpg:"), os.environ["TEST_REDIS_URL"],
        "https://testserver", frozenset({admin}), True)

    def verifier(token, client_id):
        return {"email": admin, "name": "Probe", "email_verified": True, "hd": "rvce.edu.in"}

    def worker():
        return TestClient(create_app(settings=config, token_verifier=verifier),
                          base_url="https://testserver")

    first = worker()
    response = first.post("/api/auth/google", json={"id_token": "fixture"})
    response.raise_for_status()
    assert "secure" in response.headers["set-cookie"].lower()
    data = response.json()
    assert response.headers["cache-control"] == "no-store"
    headers = {"X-CSRF-Token": data["csrf_token"]}
    second = worker()
    second.cookies.update(first.cookies)
    assert second.get("/api/admin/allowlist").status_code == 403
    code = _totp_at(data["totp_setup_key"], int(time.time()) // 30)
    second.post("/api/auth/admin/totp", json={"code": code}, headers=headers).raise_for_status()
    first.get("/api/admin/allowlist").raise_for_status()
    for route, collection in [("assignments", "items"), ("announcements", "items"),
                              ("lab-notebook", "entries"), ("faculty/projects", "batches")]:
        saved = first.post("/api/" + route, json={"id": "fixture", "title": "Probe"}, headers=headers)
        saved.raise_for_status()
        assert second.get("/api/" + route).json()[collection][0]["id"] == "fixture"
    print("Cross-worker course records passed")
    fixture = dict(id="U2-PROBE", topic="U2-ADDERS", stem="Test fixture", difficulty=1,
                   co="CO2", kind="binary", hints=["a", "b", "c", "d"], expected="1")
    first.post("/api/faculty/questions", json=fixture, headers=headers).raise_for_status()
    second.post("/api/faculty/questions/U2-PROBE/publish", json={}, headers=headers).raise_for_status()
    assert [q["id"] for q in first.get("/api/questions").json()] == ["U2-PROBE"]
    hint = "/api/practice/questions/U2-PROBE/hints/"
    first.post(hint + "1", headers=headers).raise_for_status()
    second.post(hint + "2", headers=headers).raise_for_status()
    attempt = {"question_id": "U2-PROBE", "answer": "1"}
    first.post("/api/practice/attempts", json=attempt, headers=headers).raise_for_status()
    assert second.get("/api/practice/attempts").json()["attempts"][0]["hints_used"] == 2
    exam = second.post("/api/practice/exam/start", json={"limit": 1}, headers=headers).json()
    assert first.post("/api/practice/attempts", json=attempt, headers=headers).status_code == 403
    first.post("/api/practice/exam/" + exam["exam_id"] + "/submit",
               json={"answers": {"U2-PROBE": "1"}}, headers=headers).raise_for_status()
    assert len(second.get("/api/practice/attempts").json()["attempts"]) == 2
    assert second.get("/api/practice/mastery").json()["mastery"]["U2-ADDERS"] > 0
    print("Cross-worker question publication, hints, attempts, exams and mastery passed")
    second.post("/api/auth/logout", headers=headers).raise_for_status()
    assert first.get("/api/auth/me").status_code == 401
    again = first.post("/api/auth/google", json={"id_token": "fixture"}).json()
    assert "totp_setup_key" not in again
    assert again["user"]["id"] == data["user"]["id"]
    print("Cross-worker session, TOTP enrollment and revocation passed")


if __name__ == "__main__":
    asyncio.run(check_database())
    check_limits()
    check_sessions()
    print("SQL migration/reconnect and Redis cross-client limits passed")
