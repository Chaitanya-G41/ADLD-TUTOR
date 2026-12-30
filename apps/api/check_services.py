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
    config = Settings(os.environ["TEST_DATABASE_URL"].replace(
        "postgresql:", "postgresql+asyncpg:"), os.environ["TEST_REDIS_URL"],
        "https://testserver", frozenset({admin}), True, admin_require_totp=True,
        owner_admin_email=admin)
    sent_otps = {}

    def otp_sender(email, code, purpose, _cfg):
        sent_otps[(email.lower(), purpose)] = code
        return {"delivered": "console"}

    def worker():
        return TestClient(create_app(settings=config, otp_sender=otp_sender),
                          base_url="https://testserver")

    def register_and_get(client, email, name, password="ProbePassword1!"):
        client.post("/api/auth/otp/request", json={"email": email, "purpose": "register"}).raise_for_status()
        res = client.post("/api/auth/register", json={
            "email": email, "name": name, "otp": sent_otps[(email.lower(), "register")],
            "password": password, "dpdp_accepted": True,
        })
        res.raise_for_status()
        return res

    first = worker()
    response = register_and_get(first, admin, "Probe")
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
    assert "U2-PROBE" in [q["id"] for q in first.get("/api/questions").json()]
    hint = "/api/practice/questions/U2-PROBE/hints/"
    first.post(hint + "1", headers=headers).raise_for_status()
    second.post(hint + "2", headers=headers).raise_for_status()
    attempt = {"question_id": "U2-PROBE", "answer": "1"}
    first.post("/api/practice/attempts", json=attempt, headers=headers).raise_for_status()
    assert second.get("/api/practice/attempts").json()["attempts"][0]["hints_used"] == 2
    exam = second.post("/api/practice/exam/start", json={"limit": 1}, headers=headers).json()
    exam_qid = exam["questions"][0]["id"]
    assert first.post("/api/practice/attempts", json={"question_id": exam_qid, "answer": "1"}, headers=headers).status_code == 403
    first.post("/api/practice/exam/" + exam["exam_id"] + "/submit",
               json={"answers": {exam_qid: "1"}}, headers=headers).raise_for_status()
    assert len(second.get("/api/practice/attempts").json()["attempts"]) == 2
    assert second.get("/api/practice/mastery").json()["mastery"]["U2-ADDERS"] > 0
    print("Cross-worker question publication, hints, attempts, exams and mastery passed")
    student = worker()
    login = register_and_get(student, "student@rvce.edu.in", "Probe Student").json()
    sh = {"X-CSRF-Token": login["csrf_token"]}
    thread = student.post("/api/doubts/threads", headers=sh, json={
        "topic": "U2-ADDERS", "title": "Test fixture", "what_i_tried": "probe",
        "where_stuck": "probe", "is_anonymous": True, "simulator_snapshot": {"step": 1}
    })
    thread.raise_for_status()
    tid = thread.json()["id"]
    assert first.get("/api/doubts/threads").json()["threads"][0]["author"] == "Anonymous junior"
    reply = first.post(f"/api/doubts/threads/{tid}/posts", headers=headers, json={"body": "fixture"})
    reply.raise_for_status()
    pid = reply.json()["id"]
    second.post(f"/api/doubts/posts/{pid}/verify", json={"pin_faq": True}, headers=headers).raise_for_status()
    record = student.get(f"/api/doubts/threads/{tid}").json()
    assert record["posts"][0]["verified"] and record["simulator_snapshot"] == {"step": 1}
    tutor = student.post("/api/tutor/ask", headers=sh, json={"topic": "U2-ADDERS", "prompt": "fixture"})
    tutor.raise_for_status()
    assert tutor.json()["mode"] == "retrieval_only" and tutor.json()["sources"][0]["source"] == "faq:" + tid
    feedback = "/api/tutor/messages/" + tutor.json()["message_id"] + "/feedback"
    assert first.post(feedback, json={"rating": "down"}, headers=headers).status_code == 404
    student.post(feedback, json={"rating": "up"}, headers=sh).raise_for_status()
    assert second.app.state.tutor_store.messages[tutor.json()["message_id"]].feedback == "up"
    notice = student.get("/api/notifications").json()["notifications"][0]
    student.post("/api/notifications/" + notice["id"] + "/read", headers=sh).raise_for_status()
    fresh = worker()
    fresh.cookies.update(student.cookies)
    assert fresh.get("/api/notifications").json()["notifications"][0]["read"]
    student.post("/api/lab/prelab/1", headers=sh, json={
        "pin_answers": {"fixture": "0"}, "truth_table": [{"test": "0"}]
    }).raise_for_status()
    assert fresh.get("/api/lab/prelab/1").json()["pin_answers"] == {"fixture": "0"}
    print("Anonymous thread, snapshot, verification, notification and prelab reconnect passed")
    second.post("/api/auth/logout", headers=headers).raise_for_status()
    assert first.get("/api/auth/me").status_code == 401
    again = first.post("/api/auth/login", json={"email": admin, "password": "ProbePassword1!"}).json()
    assert "totp_setup_key" not in again
    assert again["user"]["id"] == data["user"]["id"]
    print("Cross-worker session, TOTP enrollment and revocation passed")


if __name__ == "__main__":
    asyncio.run(check_database())
    check_limits()
    check_sessions()
    print("SQL migration/reconnect and Redis cross-client limits passed")
