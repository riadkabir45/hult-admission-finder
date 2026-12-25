"""API-level tests: form config, match, result retrieval, stories, RBAC, moderation."""
import os
import sys
import tempfile

_tmpdir = tempfile.mkdtemp()
os.environ["APP_DB_URL"] = f"sqlite:///{_tmpdir}/test_api.db"

from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, engine, SessionLocal  # noqa: E402
from app.models import User  # noqa: E402
from app.main import app  # noqa: E402
from app.seed.seed import load  # noqa: E402

Base.metadata.create_all(engine)
load()

client = TestClient(app)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_form_config_has_steps():
    r = client.get("/api/form/config")
    assert r.status_code == 200
    steps = r.json()["steps"]
    assert len(steps) >= 4
    assert all("fields" in s for s in steps)


def test_match_and_result_roundtrip():
    payload = {"ssc_gpa": 5.0, "hsc_gpa": 5.0, "attempt_status": "first",
               "track": "Engineering", "institution_type": "Public",
               "preferred_locations": ["Dhaka"], "target_unit": "A"}
    r = client.post("/api/match", json=payload)
    assert r.status_code == 200
    data = r.json()
    assert data["matched_universities"]
    rid = data["result_id"]
    r2 = client.get(f"/api/results/{rid}")
    assert r2.status_code == 200
    assert r2.json()["result_id"] == rid


def test_result_404():
    assert client.get("/api/results/does-not-exist").status_code == 404


def test_stories():
    r = client.get("/api/stories")
    assert r.status_code == 200
    data = r.json()
    items = data["stories"] if isinstance(data, dict) else data
    assert items


def _login(username: str, password: str = "demo123") -> dict:
    r = client.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return {"X-Auth-Token": r.json()["token"]}


def test_moderation_requires_auth():
    r = client.get("/api/edits")
    assert r.status_code == 401
    # Spoofing X-Role without a real token must fail
    r = client.get("/api/edits", headers={"X-Role": "admin"})
    assert r.status_code == 401
    r = client.get("/api/edits", headers=_login("student_rifat"))
    assert r.status_code == 403


def test_blind_edit_rejected():
    uni_key = _first_uni_key()
    r = client.post("/api/edits", headers=_login("reporter_tanvir"),
                    json={"uni_key": uni_key, "changes": {"min_total_gpa": 8.5}})
    assert r.status_code == 422  # no source_url -> governance gate


def test_edit_workflow_submit_approve():
    uni_key = _first_uni_key()
    r = client.post("/api/edits", headers=_login("reporter_tanvir"),
                    json={"uni_key": uni_key, "changes": {"min_total_gpa": 8.5},
                          "source_url": "https://example.edu/circular", "note": "cycle 2026"})
    assert r.status_code == 201
    edit_id = r.json()["edit_id"]
    assert r.json()["status"] == "pending"

    # customer and reporter cannot approve (separation of duties)
    r = client.post(f"/api/edits/{edit_id}/approve", headers=_login("student_rifat"))
    assert r.status_code == 403
    r = client.post(f"/api/edits/{edit_id}/approve", headers=_login("reporter_tanvir"))
    assert r.status_code == 403

    # moderator approves -> applied to university row
    r = client.post(f"/api/edits/{edit_id}/approve", headers=_login("moderator_nusrat"))
    assert r.status_code == 200 and r.json()["status"] == "approved"

    from app.models import University
    db = SessionLocal()
    uni = db.query(University).filter(University.key == uni_key).first()
    assert uni.min_total_gpa == 8.5
    db.close()

    # double-approve -> conflict
    r = client.post(f"/api/edits/{edit_id}/approve", headers=_login("admin"))
    assert r.status_code == 409


def test_edit_reject():
    uni_key = _first_uni_key()
    r = client.post("/api/edits", headers=_login("admin"),
                    json={"uni_key": uni_key, "changes": {"est_tuition_bdt": 13000},
                          "source_url": "https://example.edu/fees"})
    edit_id = r.json()["edit_id"]
    r = client.post(f"/api/edits/{edit_id}/reject", headers=_login("moderator_nusrat"))
    assert r.status_code == 200 and r.json()["status"] == "rejected"


def test_moderator_can_submit_and_review():
    uni_key = _first_uni_key()
    r = client.post("/api/edits", headers=_login("moderator_nusrat"),
                    json={"uni_key": uni_key, "changes": {"est_tuition_bdt": 999},
                          "source_url": "https://example.edu/fees"})
    assert r.status_code == 201
    # moderator sees the queue
    r = client.get("/api/edits?status=pending", headers=_login("moderator_nusrat"))
    assert r.status_code == 200
    # customer cannot even see the queue
    r = client.get("/api/edits", headers=_login("student_rifat"))
    assert r.status_code == 403


def test_user_administration():
    # spoofing X-Role must fail
    assert client.get("/api/users", headers={"X-Role": "admin"}).status_code == 401
    # non-admin cannot list users
    for uname in ("student_rifat", "reporter_tanvir", "moderator_nusrat"):
        r = client.get("/api/users", headers=_login(uname))
        assert r.status_code == 403
    adm = _login("admin")
    r = client.get("/api/users", headers=adm)
    assert r.status_code == 200
    users = r.json()
    assert len(users) >= 2
    victim = next(u for u in users if u["username"] == "spammer_khalek")
    # seeded as banned -> unban then ban
    assert victim["is_active"] is False
    r = client.post(f"/api/users/{victim['user_id']}/unban", headers=adm)
    assert r.status_code == 200 and r.json()["is_active"] is True
    r = client.post(f"/api/users/{victim['user_id']}/ban", headers=adm)
    assert r.status_code == 200 and r.json()["is_active"] is False
    # promote customer -> reporter
    r = client.post(f"/api/users/{victim['user_id']}/role", headers=adm,
                    json={"role": "reporter"})
    assert r.json()["role"] == "reporter"
    # invalid role rejected
    r = client.post(f"/api/users/{victim['user_id']}/role", headers=adm,
                    json={"role": "superadmin"})
    assert r.status_code == 422
    # primary admin cannot be banned or demoted
    boss = next(u for u in users if u["username"] == "admin")
    assert client.post(f"/api/users/{boss['user_id']}/ban", headers=adm).status_code == 400
    assert client.post(f"/api/users/{boss['user_id']}/role", headers=adm,
                       json={"role": "customer"}).status_code == 400


def test_auth_register_login_token():
    # register a reporter
    r = client.post("/api/auth/register", json={
        "username": "newrep", "email": "newrep@x.bd", "password": "secret1", "role": "reporter"})
    assert r.status_code == 201
    tok = r.json()["token"]
    # token grants reporter powers on the edits API
    r = client.post("/api/edits", headers={"X-Auth-Token": tok},
                    json={"uni_key": _first_uni_key(), "changes": {"est_tuition_bdt": 111},
                          "source_url": "https://example.edu/f"})
    assert r.status_code == 201
    # token cannot approve (reporter)
    edit_id = r.json()["edit_id"]
    r = client.post(f"/api/edits/{edit_id}/approve", headers={"X-Auth-Token": tok})
    assert r.status_code == 403
    # moderator/admin roles are NOT self-assignable
    r = client.post("/api/auth/register", json={
        "username": "evil", "email": "evil@x.bd", "password": "secret1", "role": "admin"})
    assert r.status_code == 422
    # login works, bad password doesn't
    r = client.post("/api/auth/login", json={"username": "newrep", "password": "secret1"})
    assert r.status_code == 200 and r.json()["user"]["role"] == "reporter"
    r = client.post("/api/auth/login", json={"username": "newrep", "password": "wrong"})
    assert r.status_code == 401
    # me endpoint
    r = client.get(f"/api/auth/me?token={tok}")
    assert r.json()["user"]["username"] == "newrep"
    # invalid token -> 401
    r = client.get("/api/users", headers={"X-Auth-Token": "tok-fake"})
    assert r.status_code == 401
    # banned user's token stops working
    adm = _login("admin")
    users = client.get("/api/users", headers=adm).json()
    victim = next(u for u in users if u["username"] == "newrep")
    client.post(f"/api/users/{victim['user_id']}/ban", headers=adm)
    r = client.post("/api/edits", headers={"X-Auth-Token": tok},
                    json={"uni_key": _first_uni_key(), "changes": {"est_tuition_bdt": 222},
                          "source_url": "https://example.edu/f2"})
    assert r.status_code == 403 and "banned" in r.json()["detail"].lower()


def test_unknown_uni_404():
    r = client.post("/api/edits", headers=_login("reporter_tanvir"),
                    json={"uni_key": "nope", "changes": {"min_total_gpa": 8},
                          "source_url": "https://x.edu"})
    assert r.status_code == 404


def test_universities_and_stories_track():
    r = client.get("/api/universities")
    assert r.status_code == 200 and len(r.json()) > 0
    r2 = client.get("/api/stories?track=engineering")
    assert r2.status_code == 200
    r3 = client.get("/api/stories?second_timer=true")
    assert r3.status_code == 200
    assert all(s["is_second_timer"] is True for s in r3.json())


def test_claim_result_on_register_and_logout():
    payload = {"ssc_gpa": 4.8, "hsc_gpa": 4.9, "attempt_status": "first",
               "track": "Engineering", "institution_type": "Private",
               "preferred_locations": ["Dhaka"]}
    m = client.post("/api/match", json=payload)
    assert m.status_code == 200
    rid = m.json()["result_id"]

    reg = client.post("/api/auth/register", json={
        "username": "saved_student", "email": "saved@x.bd",
        "password": "secret1", "role": "customer", "result_id": rid,
    })
    assert reg.status_code == 201
    tok = reg.json()["token"]

    mine = client.get("/api/results", headers={"X-Auth-Token": tok})
    assert mine.status_code == 200
    assert any(row["result_id"] == rid for row in mine.json())

    # explicit /claim endpoint works for an unclaimed result, and rejects unauthenticated
    m2 = client.post("/api/match", json=payload)
    rid2 = m2.json()["result_id"]
    assert client.post(f"/api/results/{rid2}/claim").status_code == 401
    assert client.post(f"/api/results/{rid2}/claim", headers={"X-Auth-Token": tok}).status_code == 200

    # another user cannot steal an already-claimed result
    other = _login("student_rifat")
    client.post(f"/api/results/{rid}/claim", headers=other)
    other_mine = client.get("/api/results", headers=other).json()
    assert not any(row["result_id"] == rid for row in other_mine)

    # logout invalidates token in SQL auth_sessions
    assert client.post("/api/auth/logout", headers={"X-Auth-Token": tok}).status_code == 200
    assert client.get("/api/results", headers={"X-Auth-Token": tok}).status_code == 401


def _first_uni_key() -> str:
    from app.models import University
    db = SessionLocal()
    key = db.query(University).first().key
    db.close()
    return key
