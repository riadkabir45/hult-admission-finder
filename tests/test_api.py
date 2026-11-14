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


def test_moderation_requires_auth():
    r = client.get("/api/edits")
    assert r.status_code == 401
    r = client.get("/api/edits", headers={"X-Role": "customer"})
    assert r.status_code == 403


def test_blind_edit_rejected():
    uni_key = _first_uni_key()
    r = client.post("/api/edits", headers={"X-Role": "reporter"},
                    json={"uni_key": uni_key, "changes": {"min_total_gpa": 8.5}})
    assert r.status_code == 422  # no source_url -> governance gate


def test_edit_workflow_submit_approve():
    uni_key = _first_uni_key()
    r = client.post("/api/edits", headers={"X-Role": "reporter"},
                    json={"uni_key": uni_key, "changes": {"min_total_gpa": 8.5},
                          "source_url": "https://example.edu/circular", "note": "cycle 2026"})
    assert r.status_code == 201
    edit_id = r.json()["edit_id"]
    assert r.json()["status"] == "pending"

    # customer and reporter cannot approve (separation of duties)
    r = client.post(f"/api/edits/{edit_id}/approve", headers={"X-Role": "customer"})
    assert r.status_code == 403
    r = client.post(f"/api/edits/{edit_id}/approve", headers={"X-Role": "reporter"})
    assert r.status_code == 403

    # moderator approves -> applied to university row
    r = client.post(f"/api/edits/{edit_id}/approve", headers={"X-Role": "moderator"})
    assert r.status_code == 200 and r.json()["status"] == "approved"

    from app.models import University
    db = SessionLocal()
    uni = db.query(University).filter(University.key == uni_key).first()
    assert uni.min_total_gpa == 8.5
    db.close()

    # double-approve -> conflict
    r = client.post(f"/api/edits/{edit_id}/approve", headers={"X-Role": "admin"})
    assert r.status_code == 409


def test_edit_reject():
    uni_key = _first_uni_key()
    r = client.post("/api/edits", headers={"X-Role": "admin"},
                    json={"uni_key": uni_key, "changes": {"est_tuition_bdt": 13000},
                          "source_url": "https://example.edu/fees"})
    edit_id = r.json()["edit_id"]
    r = client.post(f"/api/edits/{edit_id}/reject", headers={"X-Role": "moderator"})
    assert r.status_code == 200 and r.json()["status"] == "rejected"


def test_moderator_can_submit_and_review():
    uni_key = _first_uni_key()
    r = client.post("/api/edits", headers={"X-Role": "moderator"},
                    json={"uni_key": uni_key, "changes": {"est_tuition_bdt": 999},
                          "source_url": "https://example.edu/fees"})
    assert r.status_code == 201
    # moderator sees the queue
    r = client.get("/api/edits?status=pending", headers={"X-Role": "moderator"})
    assert r.status_code == 200
    # customer cannot even see the queue
    r = client.get("/api/edits", headers={"X-Role": "customer"})
    assert r.status_code == 403


def test_user_administration():
    # non-admin cannot list users
    for role in ("customer", "reporter", "moderator"):
        r = client.get("/api/users", headers={"X-Role": role})
        assert r.status_code == 403
    r = client.get("/api/users", headers={"X-Role": "admin"})
    assert r.status_code == 200
    users = r.json()
    assert len(users) >= 2
    victim = next(u for u in users if u["username"] == "spammer_khalek")
    # ban + verify
    r = client.post(f"/api/users/{victim['user_id']}/ban", headers={"X-Role": "admin"})
    assert r.status_code == 200 and r.json()["is_active"] is False
    # unban
    r = client.post(f"/api/users/{victim['user_id']}/unban", headers={"X-Role": "admin"})
    assert r.json()["is_active"] is True
    # promote customer -> reporter
    r = client.post(f"/api/users/{victim['user_id']}/role", headers={"X-Role": "admin"},
                    json={"role": "reporter"})
    assert r.json()["role"] == "reporter"
    # invalid role rejected
    r = client.post(f"/api/users/{victim['user_id']}/role", headers={"X-Role": "admin"},
                    json={"role": "superadmin"})
    assert r.status_code == 422
    # primary admin cannot be banned or demoted
    boss = next(u for u in users if u["username"] == "admin")
    assert client.post(f"/api/users/{boss['user_id']}/ban", headers={"X-Role": "admin"}).status_code == 400
    assert client.post(f"/api/users/{boss['user_id']}/role", headers={"X-Role": "admin"},
                       json={"role": "customer"}).status_code == 400


def test_auth_register_login_token():
    # register a reporter
    r = client.post("/api/auth/register", json={
        "username": "newrep", "email": "newrep@x.bd", "password": "secret1", "role": "reporter"})
    assert r.status_code == 201
    tok = r.json()["token"]
    # token grants reporter powers on the edits API (no X-Role header needed)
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
    users = client.get("/api/users", headers={"X-Role": "admin"}).json()
    victim = next(u for u in users if u["username"] == "newrep")
    client.post(f"/api/users/{victim['user_id']}/ban", headers={"X-Role": "admin"})
    r = client.post("/api/edits", headers={"X-Auth-Token": tok},
                    json={"uni_key": _first_uni_key(), "changes": {"est_tuition_bdt": 222},
                          "source_url": "https://example.edu/f2"})
    assert r.status_code == 403 and "banned" in r.json()["detail"].lower()


def test_unknown_uni_404():
    r = client.post("/api/edits", headers={"X-Role": "reporter"},
                    json={"uni_key": "nope", "changes": {"min_total_gpa": 8},
                          "source_url": "https://x.edu"})
    assert r.status_code == 404


def _first_uni_key() -> str:
    from app.models import University
    db = SessionLocal()
    key = db.query(University).first().key
    db.close()
    return key
