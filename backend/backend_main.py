"""MediPilot FastAPI backend — Appointments, Pharmacy + Rx Gate, Ambulance, AI Concierge."""

from __future__ import annotations

from dotenv import load_dotenv

load_dotenv()

import mimetypes
import os
from typing import Any, Optional

from fastapi import Depends, FastAPI, File, HTTPException, Query, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

from claude_agent import scan_prescription_document, stream_claude_response
from db import LOCAL_UPLOAD_DIR, DatabaseClient
from languages import INDIAN_LANGUAGES, LANGUAGE_CODES_PATTERN
from security import (
    AuthenticatedUser,
    chat_rate_limiter,
    create_demo_jwt,
    get_current_user,
    is_demo_mode,
    rate_limit_key,
    upload_rate_limiter,
    validate_prescription_upload,
    verify_local_file_token,
)

app = FastAPI(
    title="MediPilot API",
    version="1.0.0",
    description="Healthcare appointments, pharmacist-gated medicine delivery, ambulance dispatch, and AI concierge.",
)

_raw_origins = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
_allowed_origins = sorted(
    {
        *(o.strip().rstrip("/") for o in _raw_origins.split(",") if o.strip()),
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    }
)
_origin_regex = os.getenv("FRONTEND_ORIGIN_REGEX", "").strip() or None

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_origin_regex=_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

db = DatabaseClient()


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------
class BookAppointmentRequest(BaseModel):
    slot_id: str = Field(..., min_length=1)
    notes: str = Field(default="", max_length=500)


class OrderItemInput(BaseModel):
    medicine_id: str = Field(..., min_length=1)
    quantity: int = Field(..., ge=1, le=50)


class CreateOrderRequest(BaseModel):
    items: list[OrderItemInput] = Field(..., min_length=1)
    delivery_address: str = Field(..., min_length=5, max_length=300)


class ReviewPrescriptionRequest(BaseModel):
    approved: bool
    rejection_reason: Optional[str] = Field(default=None, max_length=400)


class AmbulanceRequestBody(BaseModel):
    emergency_type: str = Field(..., pattern="^(cardiac|accident|maternity|general)$")
    pickup_address: str = Field(..., min_length=3, max_length=300)
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class ChatTurn(BaseModel):
    role: str
    content: str


class ChatRequestBody(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    history: list[ChatTurn] = Field(default_factory=list)
    language: str = Field(default="en", pattern=LANGUAGE_CODES_PATTERN)


class EmergencyContactInput(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    phone: str = Field(..., min_length=5, max_length=30)
    relation: str = Field(default="Family", max_length=50)


class MedicalIdRequest(BaseModel):
    blood_group: str = Field(default="", max_length=10)
    allergies: str = Field(default="", max_length=400)
    conditions: str = Field(default="", max_length=400)
    current_medicines: str = Field(default="", max_length=400)
    emergency_contacts: list[EmergencyContactInput] = Field(default_factory=list)
    abha_id: str = Field(default="", max_length=40)


class FamilyProfileRequest(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=120)
    relation: str = Field(..., min_length=1, max_length=40)
    age: Optional[int] = Field(default=None, ge=0, le=120)
    blood_group: str = Field(default="", max_length=10)
    allergies: str = Field(default="", max_length=300)


class CareReminderRequest(BaseModel):
    medicine_name: str = Field(..., min_length=1, max_length=120)
    condition: str = Field(default="", max_length=100)
    dosage: str = Field(default="1 tablet daily", max_length=100)
    schedule_time: str = Field(default="09:00", max_length=20)
    auto_refill: bool = True


class HealthRecordRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=150)
    record_type: str = Field(default="lab_report", max_length=50)
    summary: str = Field(..., min_length=1, max_length=2000)
    consent_given: bool = True


class VisitSummaryRequest(BaseModel):
    consent: bool


class DemoLoginRequest(BaseModel):
    role: str = Field(default="patient", pattern="^(patient|pharmacist)$")
    full_name: str = Field(default="Aryan Sharma", min_length=1, max_length=120)
    email: str = Field(default="patient@medipilot.local", min_length=3, max_length=120)


class StoreOAuthTokenRequest(BaseModel):
    provider: str = Field(..., min_length=2, max_length=40)
    access_token: str = Field(..., min_length=1)
    refresh_token: Optional[str] = None
    expires_at: Optional[str] = None


def _require_pharmacist(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    if not db.is_pharmacist(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only licensed pharmacists can review prescriptions.",
        )
    return user


# ---------------------------------------------------------------------------
# System & Emergency
# ---------------------------------------------------------------------------
@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "mode": db.mode,
        "demo_mode": is_demo_mode(),
        "ai_configured": bool(os.getenv("ANTHROPIC_API_KEY", "").strip()),
        "claude_model": os.getenv("CLAUDE_MODEL", "claude-sonnet-5-5"),
    }


@app.get("/emergency/number")
def emergency_number() -> dict[str, str]:
    return {
        "number": "112",
        "label": "National Emergency Helpline (Toll-Free, 24/7)",
    }


@app.get("/languages")
def list_supported_languages() -> dict[str, Any]:
    return {
        "count": len(INDIAN_LANGUAGES),
        "languages": [
            {
                "code": item["code"],
                "name": item["name"],
                "native": item["native"],
                "region": item["region"],
            }
            for item in INDIAN_LANGUAGES.values()
        ],
    }


@app.post("/auth/demo-login")
def demo_login(body: DemoLoginRequest) -> dict[str, Any]:
    if not is_demo_mode():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo login is disabled when Supabase is configured.",
        )
    user_id = (
        "00000000-0000-0000-0000-000000000101"
        if body.role == "patient"
        else "00000000-0000-0000-0000-000000000202"
    )
    token = create_demo_jwt(
        user_id=user_id,
        email=body.email,
        full_name=body.full_name,
        role=body.role,
    )
    return {
        "access_token": token,
        "user": {
            "id": user_id,
            "email": body.email,
            "full_name": body.full_name,
            "role": body.role,
        },
    }


@app.get("/auth/me")
def auth_me(user: AuthenticatedUser = Depends(get_current_user)) -> dict[str, Any]:
    return {
        "id": user.user_id,
        "email": user.email,
        "full_name": user.full_name,
        "is_pharmacist": db.is_pharmacist(user),
        "is_demo": user.is_demo,
    }


# ---------------------------------------------------------------------------
# Doctors & Appointments
# ---------------------------------------------------------------------------
@app.get("/doctors")
def get_doctors(specialty: Optional[str] = Query(default=None)) -> dict[str, Any]:
    return {"doctors": db.list_doctors(specialty=specialty)}


@app.post("/appointments/book", status_code=status.HTTP_201_CREATED)
def book_appointment(
    body: BookAppointmentRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    booking = db.book_appointment(user=user, slot_id=body.slot_id, notes=body.notes)
    return {"appointment": booking}


@app.get("/appointments")
def get_appointments(user: AuthenticatedUser = Depends(get_current_user)) -> dict[str, Any]:
    return {"appointments": db.list_appointments(user=user)}


# ---------------------------------------------------------------------------
# Medicines & Pharmacy Orders
# ---------------------------------------------------------------------------
@app.get("/medicines")
def get_medicines(search: Optional[str] = Query(default=None)) -> dict[str, Any]:
    return {"medicines": db.list_medicines(search=search)}


@app.post("/pharmacy/order", status_code=status.HTTP_201_CREATED)
def create_order(
    body: CreateOrderRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    order = db.create_pharmacy_order(
        user=user,
        items=[item.model_dump() for item in body.items],
        delivery_address=body.delivery_address,
    )
    return {"order": order}


@app.get("/pharmacy/orders")
def get_orders(user: AuthenticatedUser = Depends(get_current_user)) -> dict[str, Any]:
    return {"orders": db.list_orders(user=user)}


@app.get("/pharmacy/order/{order_id}/status")
def get_order_status(
    order_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    return {"order": db.get_order_status(user=user, order_id=order_id)}


# ---------------------------------------------------------------------------
# Prescriptions (Private Storage + Pharmacist Review Gate)
# ---------------------------------------------------------------------------
@app.post("/prescriptions/upload", status_code=status.HTTP_201_CREATED)
async def upload_prescription(
    request: Request,
    order_id: str = Query(..., min_length=1),
    file: UploadFile = File(...),
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    upload_rate_limiter.check(rate_limit_key(request, user))
    data = await file.read()
    mime = validate_prescription_upload(file.content_type, data)
    rx = db.create_prescription_upload(
        user=user,
        order_id=order_id,
        original_filename=file.filename or "prescription",
        mime_type=mime,
        file_bytes=data,
    )
    return {"prescription": rx}


@app.get("/prescriptions/pending")
def get_pending_prescriptions(
    request: Request,
    pharmacist: AuthenticatedUser = Depends(_require_pharmacist),
) -> dict[str, Any]:
    base_url = str(request.base_url).rstrip("/")
    forwarded_proto = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
    if forwarded_proto in ("http", "https") and "://" in base_url:
        base_url = f"{forwarded_proto}://{base_url.split('://', 1)[1]}"
    return {"prescriptions": db.list_pending_prescriptions(api_base_url=base_url)}


@app.get("/prescriptions/file")
def get_signed_local_prescription_file(
    path: str = Query(...),
    token: str = Query(...),
) -> Response:
    if not is_demo_mode():
        raise HTTPException(status_code=404, detail="Not available in production mode.")
    if not verify_local_file_token(path, token):
        raise HTTPException(status_code=403, detail="Invalid or expired signed URL.")

    resolved = (LOCAL_UPLOAD_DIR / path).resolve()
    upload_root = LOCAL_UPLOAD_DIR.resolve()
    if upload_root not in resolved.parents or not resolved.is_file():
        raise HTTPException(status_code=404, detail="File not found.")

    mime, _ = mimetypes.guess_type(str(resolved))
    return Response(content=resolved.read_bytes(), media_type=mime or "application/octet-stream")


@app.get("/prescriptions/{prescription_id}/status")
def get_prescription_status(
    prescription_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    return {"prescription": db.get_prescription_status(user=user, prescription_id=prescription_id)}


@app.post("/prescriptions/{prescription_id}/review")
def review_prescription(
    prescription_id: str,
    body: ReviewPrescriptionRequest,
    pharmacist: AuthenticatedUser = Depends(_require_pharmacist),
) -> dict[str, Any]:
    updated = db.review_prescription(
        pharmacist=pharmacist,
        prescription_id=prescription_id,
        approved=body.approved,
        rejection_reason=body.rejection_reason,
    )
    return {"prescription": updated}


# ---------------------------------------------------------------------------
# Ambulance Dispatch (Simulated Prototype + Mandatory 112 Fallback)
# ---------------------------------------------------------------------------
@app.post("/ambulance/request", status_code=status.HTTP_201_CREATED)
def request_ambulance(
    body: AmbulanceRequestBody,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    dispatch = db.create_ambulance_request(
        user=user,
        emergency_type=body.emergency_type,
        pickup_address=body.pickup_address,
        latitude=body.latitude,
        longitude=body.longitude,
    )
    return {"dispatch": dispatch, "emergency_fallback": "112"}


@app.get("/ambulance/requests")
def list_ambulances(user: AuthenticatedUser = Depends(get_current_user)) -> dict[str, Any]:
    return {"dispatches": db.list_ambulance_requests(user=user)}


# ---------------------------------------------------------------------------
# Encrypted OAuth Token Vault (Fernet)
# ---------------------------------------------------------------------------
@app.post("/oauth/token")
def store_oauth_token(
    body: StoreOAuthTokenRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, str]:
    db.save_oauth_token(
        user_id=user.user_id,
        provider=body.provider,
        access_token=body.access_token,
        refresh_token=body.refresh_token,
        expires_at=body.expires_at,
    )
    return {"status": "encrypted_and_stored", "provider": body.provider}


@app.get("/oauth/token/{provider}")
def read_oauth_token_metadata(
    provider: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    token_data = db.get_oauth_token(user_id=user.user_id, provider=provider)
    if not token_data:
        raise HTTPException(status_code=404, detail="No OAuth token stored for provider.")
    return {
        "provider": token_data["provider"],
        "has_access_token": bool(token_data["access_token"]),
        "has_refresh_token": bool(token_data["refresh_token"]),
        "expires_at": token_data["expires_at"],
    }


# ---------------------------------------------------------------------------
# AI Concierge SSE Stream
# ---------------------------------------------------------------------------
@app.post("/chat/stream")
async def chat_stream(
    request: Request,
    body: ChatRequestBody,
    user: AuthenticatedUser = Depends(get_current_user),
) -> StreamingResponse:
    chat_rate_limiter.check(rate_limit_key(request, user))
    history = [turn.model_dump() for turn in body.history]
    return StreamingResponse(
        stream_claude_response(
            db=db,
            user=user,
            message=body.message,
            history=history,
            language=body.language,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------------------------
# Prescription Scan -> Cart + Medical ID Conflict Check
# ---------------------------------------------------------------------------
@app.post("/prescriptions/scan")
async def scan_prescription(
    request: Request,
    file: UploadFile = File(...),
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    upload_rate_limiter.check(rate_limit_key(request, user))
    data = await file.read()
    mime = validate_prescription_upload(file.content_type, data)
    return await scan_prescription_document(
        db=db,
        user=user,
        filename=file.filename or "prescription.jpg",
        mime_type=mime,
        file_bytes=data,
    )


# ---------------------------------------------------------------------------
# One-Tap SOS Medical ID & Public QR Share Card
# ---------------------------------------------------------------------------
@app.get("/medical-id")
def get_medical_id(user: AuthenticatedUser = Depends(get_current_user)) -> dict[str, Any]:
    return {"medical_id": db.get_medical_id(user)}


@app.put("/medical-id")
def update_medical_id(
    body: MedicalIdRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    return {"medical_id": db.upsert_medical_id(user, body.model_dump())}


@app.get("/medical-id/public/{share_token}")
def get_public_medical_id(share_token: str) -> dict[str, Any]:
    return {"medical_id": db.get_public_medical_id(share_token)}


# ---------------------------------------------------------------------------
# Visit Summary (Consent-Gated), Family Profiles, Care Reminders, Vault & Finders
# ---------------------------------------------------------------------------
@app.post("/appointments/{appointment_id}/summary")
def create_visit_summary(
    appointment_id: str,
    body: VisitSummaryRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    return db.save_visit_summary(user=user, appointment_id=appointment_id, consent=body.consent)


@app.get("/family-profiles")
def get_family_profiles(user: AuthenticatedUser = Depends(get_current_user)) -> dict[str, Any]:
    return {"profiles": db.list_family_profiles(user)}


@app.post("/family-profiles", status_code=status.HTTP_201_CREATED)
def add_family_profile(
    body: FamilyProfileRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    return {"profile": db.create_family_profile(user, body.model_dump())}


@app.delete("/family-profiles/{profile_id}")
def remove_family_profile(
    profile_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, str]:
    db.delete_family_profile(user, profile_id)
    return {"status": "deleted"}


@app.get("/care/reminders")
def get_care_reminders(user: AuthenticatedUser = Depends(get_current_user)) -> dict[str, Any]:
    return {"reminders": db.list_care_reminders(user)}


@app.post("/care/reminders", status_code=status.HTTP_201_CREATED)
def add_care_reminder(
    body: CareReminderRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    return {"reminder": db.create_care_reminder(user, body.model_dump())}


@app.post("/care/reminders/{reminder_id}/taken")
def mark_care_reminder_taken(
    reminder_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    return {"reminder": db.mark_reminder_taken(user, reminder_id)}


@app.delete("/care/reminders/{reminder_id}")
def remove_care_reminder(
    reminder_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, str]:
    db.delete_care_reminder(user, reminder_id)
    return {"status": "deleted"}


@app.get("/records")
def get_health_records(user: AuthenticatedUser = Depends(get_current_user)) -> dict[str, Any]:
    return {"records": db.list_health_records(user)}


@app.post("/records", status_code=status.HTTP_201_CREATED)
def add_health_record(
    body: HealthRecordRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    return {"record": db.create_health_record(user, body.model_dump())}


@app.get("/hospitals")
def get_hospitals(
    capability: Optional[str] = Query(default=None),
    lat: Optional[float] = Query(default=None),
    lng: Optional[float] = Query(default=None),
) -> dict[str, Any]:
    return {"hospitals": db.list_hospitals(capability=capability, lat=lat, lng=lng)}


@app.get("/blood-banks")
def get_blood_banks(
    blood_group: Optional[str] = Query(default=None),
    lat: Optional[float] = Query(default=None),
    lng: Optional[float] = Query(default=None),
) -> dict[str, Any]:
    return {"blood_banks": db.list_blood_banks(blood_group=blood_group, lat=lat, lng=lng)}
