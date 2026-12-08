"""Automated API and security test suite for MediPilot backend."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("DEMO_MODE", "true")
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_KEY", raising=False)
    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setenv("LOCAL_DB_PATH", str(tmp_path / "test_medipilot.db"))
    monkeypatch.setenv("LOCAL_UPLOAD_DIR", str(tmp_path / "uploads"))

    # Reload modules so db uses temporary test database
    for mod in list(sys.modules.keys()):
        if mod in ("backend_main", "db", "security", "claude_agent"):
            del sys.modules[mod]

    import backend_main  # noqa: E402

    backend_main.chat_rate_limiter.reset()
    backend_main.upload_rate_limiter.reset()
    return TestClient(backend_main.app)


def _login(client: TestClient, role: str = "patient") -> dict[str, str]:
    resp = client.post(
        "/auth/demo-login",
        json={
            "role": role,
            "full_name": f"Test {role.title()}",
            "email": f"{role}@medipilot.test",
        },
    )
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_emergency_112(client: TestClient):
    h = client.get("/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    em = client.get("/emergency/number")
    assert em.status_code == 200
    assert em.json()["number"] == "112"


def test_doctors_and_atomic_booking(client: TestClient):
    resp = client.get("/doctors?specialty=cardiology")
    assert resp.status_code == 200
    doctors = resp.json()["doctors"]
    assert len(doctors) == 1
    assert doctors[0]["name"] == "Dr. Karan Mehta"
    slot_id = doctors[0]["slots"][0]["id"]

    # Unauthenticated booking fails with 401
    unauth = client.post("/appointments/book", json={"slot_id": slot_id})
    assert unauth.status_code == 401

    headers = _login(client, "patient")
    first = client.post(
        "/appointments/book",
        json={"slot_id": slot_id, "notes": "Routine checkup"},
        headers=headers,
    )
    assert first.status_code == 201
    assert first.json()["appointment"]["status"] == "confirmed"

    # Second booking on same slot must fail atomically with 409 Conflict
    second = client.post(
        "/appointments/book",
        json={"slot_id": slot_id},
        headers=headers,
    )
    assert second.status_code == 409

    mine = client.get("/appointments", headers=headers)
    assert mine.status_code == 200
    assert len(mine.json()["appointments"]) == 1


def test_pharmacy_rx_gate_upload_and_pharmacist_review(client: TestClient):
    patient_headers = _login(client, "patient")
    pharm_headers = _login(client, "pharmacist")

    meds = client.get("/medicines?search=Azithromycin").json()["medicines"]
    assert len(meds) == 1
    rx_med = meds[0]
    assert rx_med["requires_prescription"] is True

    order_resp = client.post(
        "/pharmacy/order",
        json={
            "items": [{"medicine_id": rx_med["id"], "quantity": 2}],
            "delivery_address": "221B Residency Road, Bengaluru",
        },
        headers=patient_headers,
    )
    assert order_resp.status_code == 201
    order = order_resp.json()["order"]
    assert order["status"] == "pending_prescription"
    assert order["total_amount"] == rx_med["price"] * 2

    # Invalid MIME type blocked
    bad_upload = client.post(
        f"/prescriptions/upload?order_id={order['id']}",
        files={"file": ("script.exe", b"MZ...", "application/octet-stream")},
        headers=patient_headers,
    )
    assert bad_upload.status_code == 400

    # Valid PNG upload succeeds and stays pending_review (never auto-approved)
    good_upload = client.post(
        f"/prescriptions/upload?order_id={order['id']}",
        files={"file": ("../../rx_photo.png", b"\x89PNG\r\n\x1a\nfakepng", "image/png")},
        headers=patient_headers,
    )
    assert good_upload.status_code == 201
    rx = good_upload.json()["prescription"]
    assert rx["status"] == "pending_review"
    assert ".." not in rx["original_filename"]

    # Patient CANNOT review their own prescription (403 Forbidden)
    forbidden = client.post(
        f"/prescriptions/{rx['id']}/review",
        json={"approved": True},
        headers=patient_headers,
    )
    assert forbidden.status_code == 403

    # Pharmacist sees pending queue with signed URL
    pending = client.get("/prescriptions/pending", headers=pharm_headers)
    assert pending.status_code == 200
    pending_list = pending.json()["prescriptions"]
    assert len(pending_list) == 1
    signed_url = pending_list[0]["signed_url"]
    assert "token=" in signed_url

    # Signed URL serves the file, tampered token is rejected
    file_resp = client.get(signed_url.replace("http://testserver", ""))
    assert file_resp.status_code == 200
    bad_sig = client.get(signed_url.replace("http://testserver", "") + "tamper")
    assert bad_sig.status_code == 403

    # Pharmacist approves -> order moves from pending_prescription to placed
    approve = client.post(
        f"/prescriptions/{rx['id']}/review",
        json={"approved": True},
        headers=pharm_headers,
    )
    assert approve.status_code == 200
    assert approve.json()["prescription"]["status"] == "verified"

    order_after = client.get(
        f"/pharmacy/order/{order['id']}/status", headers=patient_headers
    ).json()["order"]
    assert order_after["status"] == "placed"

    # Also verify /pharmacy/orders list endpoint returns orders without lock deadlock
    all_orders = client.get("/pharmacy/orders", headers=patient_headers)
    assert all_orders.status_code == 200
    assert len(all_orders.json()["orders"]) == 1
    assert all_orders.json()["orders"][0]["status"] == "placed"


def test_ambulance_dispatch_and_112_fallback(client: TestClient):
    headers = _login(client, "patient")
    resp = client.post(
        "/ambulance/request",
        json={"emergency_type": "cardiac", "pickup_address": "Indiranagar 100ft Road"},
        headers=headers,
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["emergency_fallback"] == "112"
    assert body["dispatch"]["simulated_dispatch"] is True
    assert body["dispatch"]["eta_minutes"] > 0


def test_fernet_oauth_encryption_roundtrip(client: TestClient):
    import backend_main

    headers = _login(client, "patient")
    secret_tok = "ya29.super-secret-google-access-token"
    store = client.post(
        "/oauth/token",
        json={"provider": "google", "access_token": secret_tok},
        headers=headers,
    )
    assert store.status_code == 200

    # Verify stored value in DB is encrypted (not plaintext)
    with backend_main.db._sqlite_conn() as conn:
        row = conn.execute("select encrypted_access_token from oauth_tokens").fetchone()
        assert row is not None
        assert row["encrypted_access_token"] != secret_tok

    meta = client.get("/oauth/token/google", headers=headers)
    assert meta.status_code == 200
    assert meta.json()["has_access_token"] is True


def test_ai_concierge_emergency_and_booking_sse(client: TestClient):
    headers = _login(client, "patient")

    # 1) Emergency phrase immediately triggers 112 instruction
    em_resp = client.post(
        "/chat/stream",
        json={"message": "I have severe chest pain and can't breathe"},
        headers=headers,
    )
    assert em_resp.status_code == 200
    assert "112" in em_resp.text

    # 2) Booking request via concierge books a real slot in DB
    book_resp = client.post(
        "/chat/stream",
        json={"message": "Please book a cardiologist tomorrow morning"},
        headers=headers,
    )
    assert book_resp.status_code == 200
    assert "tool_result" in book_resp.text
    assert "Dr. Karan Mehta" in book_resp.text

    appts = client.get("/appointments", headers=headers).json()["appointments"]
    assert len(appts) == 1


def test_mcp_server_and_medicine_name_resolution(client: TestClient):
    import asyncio
    import mcp_server
    from claude_agent import execute_concierge_tool
    from security import AuthenticatedUser

    tools = asyncio.run(mcp_server.mcp.list_tools())
    tool_names = {t.name for t in tools}
    assert {
        "search_doctors",
        "book_appointment",
        "search_medicines",
        "order_medicine",
        "request_ambulance",
    }.issubset(tool_names)

    import backend_main

    user = AuthenticatedUser(
        user_id="00000000-0000-0000-0000-000000000999",
        email="mcp@test.local",
        full_name="MCP Tester",
    )
    res = execute_concierge_tool(
        backend_main.db,
        user,
        "order_medicine",
        {
            "items": [{"medicine": "Paracetamol", "quantity": 2}],
            "delivery_address": "42 Church Street",
        },
    )
    assert res["ordered"] is True
    assert res["order"]["status"] == "placed"
    assert res["order"]["total_amount"] == 50


def test_medical_id_qr_and_rx_scan_conflicts(client: TestClient):
    patient_headers = _login(client, "patient")
    pharm_headers = _login(client, "pharmacist")

    # Save Medical ID with Penicillin allergy
    mid_resp = client.put(
        "/medical-id",
        json={
            "blood_group": "O+",
            "allergies": "Penicillin, Amoxicillin",
            "conditions": "Hypertension",
            "current_medicines": "Paracetamol 500mg",
            "emergency_contacts": [{"name": "Mom", "phone": "+919876543210", "relation": "Mother"}],
            "abha_id": "12-3456-7890-1234",
        },
        headers=patient_headers,
    )
    assert mid_resp.status_code == 200
    med_id = mid_resp.json()["medical_id"]
    assert med_id["share_token"]

    # Public QR share endpoint works without auth
    pub = client.get(f"/medical-id/public/{med_id['share_token']}")
    assert pub.status_code == 200
    assert pub.json()["medical_id"]["blood_group"] == "O+"

    # Scan prescription -> extracts medicines, flags allergy conflict & suggests generics
    scan = client.post(
        "/prescriptions/scan",
        files={"file": ("amoxicillin_rx.png", b"\x89PNG\r\n\x1a\nfakeimg", "image/png")},
        headers=patient_headers,
    )
    assert scan.status_code == 200
    scan_data = scan.json()
    assert scan_data["pharmacist_review_required"] is True
    assert len(scan_data["extracted_medicines"]) >= 1
    assert len(scan_data["generic_alternatives"]) >= 1

    # Place order with Amoxicillin and upload Rx -> pharmacist queue shows conflict_flags
    amox = client.get("/medicines?search=Amoxicillin").json()["medicines"][0]
    order = client.post(
        "/pharmacy/order",
        json={"items": [{"medicine_id": amox["id"], "quantity": 1}], "delivery_address": "10 MG Road"},
        headers=patient_headers,
    ).json()["order"]

    up = client.post(
        f"/prescriptions/upload?order_id={order['id']}",
        files={"file": ("rx.png", b"\x89PNG\r\n\x1a\nfakerx", "image/png")},
        headers=patient_headers,
    )
    assert up.status_code == 201
    assert len(up.json()["prescription"]["conflict_flags"]) >= 1

    pending = client.get("/prescriptions/pending", headers=pharm_headers).json()["prescriptions"]
    assert len(pending[0]["conflict_flags"]) >= 1


def test_multilingual_triage_and_care_hub_endpoints(client: TestClient):
    headers = _login(client, "patient")

    # Hindi red-flag triage pushes to CALL_112_NOW
    hi = client.post(
        "/chat/stream",
        json={"message": "मेरे पिताजी को सीने में दर्द और पसीना आ रहा है", "language": "hi"},
        headers=headers,
    )
    assert hi.status_code == 200
    assert "CALL_112_NOW" in hi.text
    assert "112" in hi.text

    # Punjabi red-flag triage pushes to CALL_112_NOW
    pa = client.post(
        "/chat/stream",
        json={"message": "ਮੇਰੇ ਪਿਤਾ ਜੀ ਨੂੰ ਛਾਤੀ ਵਿੱਚ ਦਰਦ ਹੈ", "language": "pa"},
        headers=headers,
    )
    assert pa.status_code == 200
    assert "CALL_112_NOW" in pa.text

    # Pan-Indian languages endpoint + regional Kashmir-to-Kanyakumari triage checks
    langs_resp = client.get("/languages")
    assert langs_resp.status_code == 200
    assert langs_resp.json()["count"] == 23

    for code, msg in (
        ("ks", "میٲنِس مٲلِس چھُ سِینَس مَنٛز دَگ"),
        ("bn", "আমার বাবার বুকে ব্যথা ও ঘাম হচ্ছে"),
        ("ta", "என் தந்தைக்கு நெஞ்சு வலி மற்றும் வியர்வை உள்ளது"),
        ("ml", "എന്റെ അച്ഛന് നെഞ്ചുവേദനയും വിയർപ്പുമുണ്ട്"),
        ("te", "మా నాన్నకు ఛాతీ నొప్పి మరియు చెమటలు పడుతున్నాయి"),
    ):
        reg = client.post("/chat/stream", json={"message": msg, "language": code}, headers=headers)
        assert reg.status_code == 200
        assert "CALL_112_NOW" in reg.text
        assert "112" in reg.text

    # Non-diagnostic & non-treatment rule in English & Hindi -> routes instead of advising treatment
    non_tx_en = client.post(
        "/chat/stream",
        json={"message": "What treatment or medicine should I take for my mild tired feeling?", "language": "en"},
        headers=headers,
    )
    assert non_tx_en.status_code == 200
    assert "SELF_CARE_INFO" in non_tx_en.text
    en_tokens = "".join(
        json.loads(line.removeprefix("data: ")).get("token", "")
        for line in non_tx_en.text.splitlines()
        if line.startswith("data: {")
    )
    assert "never diagnose" in en_tokens.lower()
    assert "treatment advice" in en_tokens.lower()

    non_tx_hi = client.post(
        "/chat/stream",
        json={"message": "मुझे थकान है कौन सी दवा लूं इलाज बताओ", "language": "hi"},
        headers=headers,
    )
    assert non_tx_hi.status_code == 200
    assert "SELF_CARE_INFO" in non_tx_hi.text
    assert "112" in non_tx_hi.text

    # Family profiles & Care reminders & Hospitals & Blood banks
    fp = client.post(
        "/family-profiles",
        json={"full_name": "Sunita Sharma", "relation": "Mother", "age": 64, "blood_group": "B+"},
        headers=headers,
    )
    assert fp.status_code == 201
    assert len(client.get("/family-profiles", headers=headers).json()["profiles"]) == 1

    rem = client.post(
        "/care/reminders",
        json={"medicine_name": "Pantoprazole 40mg", "condition": "Acidity", "schedule_time": "08:00"},
        headers=headers,
    )
    assert rem.status_code == 201
    rem_id = rem.json()["reminder"]["id"]
    assert client.post(f"/care/reminders/{rem_id}/taken", headers=headers).status_code == 200

    assert len(client.get("/hospitals?capability=icu").json()["hospitals"]) >= 1
    assert len(client.get("/blood-banks?blood_group=O+").json()["blood_banks"]) >= 1

    # Consent-gated visit summary
    doc = client.get("/doctors?specialty=cardiology").json()["doctors"][0]
    appt = client.post(
        "/appointments/book",
        json={"slot_id": doc["slots"][0]["id"], "notes": "BP follow-up"},
        headers=headers,
    ).json()["appointment"]
    assert appt["token_number"].startswith("MP-")

    denied = client.post(
        f"/appointments/{appt['id']}/summary",
        json={"consent": False},
        headers=headers,
    )
    assert denied.status_code == 400

    ok_sum = client.post(
        f"/appointments/{appt['id']}/summary",
        json={"consent": True},
        headers=headers,
    )
    assert ok_sum.status_code == 200
    assert len(client.get("/records", headers=headers).json()["records"]) == 1
