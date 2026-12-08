"""Database repository supporting Supabase (production) and SQLite (local demo mode)."""

from __future__ import annotations

import json
import math
import os
import secrets
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

from fastapi import HTTPException, status

from security import (
    AuthenticatedUser,
    decrypt_token,
    encrypt_token,
    is_demo_mode,
    sanitize_filename,
    sign_local_file_token,
)

BASE_DIR = Path(__file__).resolve().parent
LOCAL_DB_PATH = Path(os.getenv("LOCAL_DB_PATH", str(BASE_DIR / "medipilot_local.db")))
LOCAL_UPLOAD_DIR = Path(os.getenv("LOCAL_UPLOAD_DIR", str(BASE_DIR / "uploads")))

SEED_DOCTORS = [
    ("Dr. Ananya Rao", "general", "General Physician", 12, 4.8, 400, "/doctors/dr-ananya.jpg"),
    ("Dr. Karan Mehta", "cardiology", "Cardiologist", 18, 4.9, 900, "/doctors/dr-karan.jpg"),
    ("Dr. Simran Kaur", "pediatrics", "Pediatrician", 9, 4.7, 500, "/doctors/dr-simran.jpg"),
    ("Dr. Rohan Verma", "ortho", "Orthopedic Surgeon", 15, 4.6, 800, "/doctors/dr-rohan.jpg"),
    ("Dr. Neha Kapoor", "derma", "Dermatologist", 7, 4.8, 600, "/doctors/dr-neha.jpg"),
    ("Dr. Arvind Nair", "eye", "Ophthalmologist", 20, 4.9, 700, "/doctors/dr-arvind.jpg"),
]

SEED_MEDICINES = [
    ("Paracetamol 500mg", "Strip of 10", "Fever & Pain", 25, False, "/medicines/pain-tablets.jpg"),
    ("Cetirizine 10mg", "Strip of 10", "Allergy", 18, False, "/medicines/allergy-tablets.svg"),
    ("ORS Sachets", "Pack of 5", "Hydration", 45, False, "/medicines/ors-lozenges.svg"),
    ("Azithromycin 500mg", "Strip of 3", "Antibiotic", 96, True, "/medicines/antibiotic-pack.jpg"),
    ("Vitamin D3 Drops", "15ml bottle", "Supplements", 140, False, "/medicines/drops-spray.svg"),
    ("Digital Thermometer", "1 unit", "Devices", 220, False, "/medicines/thermometer.svg"),
    ("Pantoprazole 40mg", "Strip of 10", "Digestive", 60, True, "/medicines/digestive-caps.svg"),
    ("N95 Mask", "Pack of 5", "Safety", 150, False, "/medicines/n95-mask.svg"),
    # 20 additional medicines for common health issues
    ("Ibuprofen 400mg", "Strip of 15", "Fever & Pain", 38, False, "/medicines/pain-tablets.jpg"),
    ("Diclofenac Pain Gel 30g", "30g tube", "Pain Relief", 95, False, "/medicines/ointment-tube.svg"),
    ("Dextromethorphan Cough Syrup", "100ml bottle", "Cold & Cough", 110, False, "/medicines/cough-syrup.svg"),
    ("Ambroxol Expectorant Syrup", "100ml bottle", "Cold & Cough", 125, False, "/medicines/cough-syrup.svg"),
    ("Oxymetazoline Nasal Spray", "10ml spray", "Cold & Cough", 85, False, "/medicines/drops-spray.svg"),
    ("Strepsils Throat Lozenges", "Pack of 24", "Cold & Cough", 65, False, "/medicines/ors-lozenges.svg"),
    ("Loratadine 10mg", "Strip of 10", "Allergy", 42, False, "/medicines/allergy-tablets.svg"),
    ("Omeprazole 20mg", "Strip of 15", "Digestive", 58, False, "/medicines/digestive-caps.svg"),
    ("Antacid Mint Gel", "200ml bottle", "Digestive", 115, False, "/medicines/cough-syrup.svg"),
    ("Loperamide 2mg", "Strip of 10", "Digestive", 32, False, "/medicines/digestive-caps.svg"),
    ("Ondansetron 4mg", "Strip of 10", "Digestive", 54, True, "/medicines/allergy-tablets.svg"),
    ("Amoxicillin 500mg", "Strip of 10", "Antibiotic", 112, True, "/medicines/antibiotic-pack.jpg"),
    ("Carboxymethylcellulose Eye Drops", "10ml vial", "Eye Care", 145, False, "/medicines/drops-spray.svg"),
    ("Calamine Soothing Lotion", "100ml bottle", "Skin Care", 90, False, "/medicines/ointment-tube.svg"),
    ("Povidone-Iodine Antiseptic 100ml", "100ml bottle", "First Aid", 78, False, "/medicines/first-aid.svg"),
    ("Adhesive Bandages Assorted", "Box of 30", "First Aid", 60, False, "/medicines/first-aid.svg"),
    ("Mupirocin Ointment 2%", "5g tube", "Skin Care", 135, True, "/medicines/ointment-tube.svg"),
    ("B-Complex + Zinc Capsules", "Strip of 15", "Supplements", 88, False, "/medicines/supplements.svg"),
    ("Calcium + Vitamin D3 Tablets", "Bottle of 30", "Supplements", 185, False, "/medicines/supplements.svg"),
    ("Salbutamol Inhaler 100mcg", "200 MDI doses", "Respiratory", 165, True, "/medicines/inhaler.svg"),
]

AMBULANCE_FLEET = {
    "cardiac": {"vehicle": "KA-01-EM-1120 (ALS Cardiac)", "driver": "Rajesh Sharma", "eta_minutes": 7},
    "accident": {"vehicle": "KA-01-EM-2045 (Trauma Unit)", "driver": "Vikram Singh", "eta_minutes": 8},
    "maternity": {"vehicle": "KA-01-EM-3312 (Maternal Care)", "driver": "Sunita Nair", "eta_minutes": 9},
    "general": {"vehicle": "KA-01-EM-4408 (BLS Unit)", "driver": "Manoj Kumar", "eta_minutes": 10},
}

HOSPITALS_DIRECTORY = [
    {
        "id": "hosp-1",
        "name": "St. Martha's Trauma & Cardiac Center",
        "address": "Nrupathunga Road, Bengaluru",
        "phone": "080-22275081",
        "capabilities": ["emergency", "icu", "trauma"],
        "latitude": 12.9735,
        "longitude": 77.5872,
        "icu_beds_note": "ICU & Level-1 Trauma open 24/7",
    },
    {
        "id": "hosp-2",
        "name": "Manipal Specialty Hospital",
        "address": "HAL Old Airport Road, Bengaluru",
        "phone": "080-25024444",
        "capabilities": ["emergency", "icu", "trauma"],
        "latitude": 12.9583,
        "longitude": 77.6488,
        "icu_beds_note": "24/7 Emergency & Cardiac Cath Lab",
    },
    {
        "id": "hosp-3",
        "name": "Indiranagar Community Emergency Clinic",
        "address": "100 Feet Road, Indiranagar, Bengaluru",
        "phone": "080-25281122",
        "capabilities": ["emergency"],
        "latitude": 12.9784,
        "longitude": 77.6408,
        "icu_beds_note": "24/7 Urgent Stabilization Bay",
    },
    {
        "id": "hosp-4",
        "name": "Fortis Heart & Critical Care Institute",
        "address": "Bannerghatta Road, Bengaluru",
        "phone": "080-66214444",
        "capabilities": ["emergency", "icu"],
        "latitude": 12.8958,
        "longitude": 77.5987,
        "icu_beds_note": "Dedicated CCU & Critical Care",
    },
]

BLOOD_BANKS_DIRECTORY = [
    {
        "id": "bb-1",
        "name": "Rashtrotthana Blood Bank & Donor Registry",
        "area": "Chamarajpet, Bengaluru",
        "phone": "080-26612730",
        "latitude": 12.9557,
        "longitude": 77.5681,
        "available_groups": ["O+", "O-", "A+", "B+", "AB+"],
        "units_note": "24/7 Component Separation & Emergency Crossmatch",
    },
    {
        "id": "bb-2",
        "name": "Lions Blood Bank & Voluntary Donors",
        "area": "Miller's Road, Vasanth Nagar",
        "phone": "080-22266807",
        "latitude": 12.9906,
        "longitude": 77.5945,
        "available_groups": ["O+", "A+", "A-", "B+", "B-", "AB+", "AB-"],
        "units_note": "Verified Volunteer Donor Helpline",
    },
    {
        "id": "bb-3",
        "name": "Red Cross Karnataka Blood Center",
        "area": "Race Course Road, Bengaluru",
        "phone": "080-22268435",
        "latitude": 12.9802,
        "longitude": 77.5819,
        "available_groups": ["O+", "O-", "A+", "B+", "AB-"],
        "units_note": "National Blood Transfusion Compliant",
    },
]

GENERIC_ALTERNATIVES = {
    "Azithromycin 500mg": {"generic": "Azithromycin IP 500mg (Jan Aushadhi)", "savings_pct": 55},
    "Pantoprazole 40mg": {"generic": "Pantoprazole Sodium 40mg Generic", "savings_pct": 48},
    "Paracetamol 500mg": {"generic": "Acetaminophen IP 500mg Generic", "savings_pct": 35},
    "Cetirizine 10mg": {"generic": "Cetirizine HCl 10mg Generic", "savings_pct": 40},
    "Amoxicillin 500mg": {"generic": "Amoxicillin Trihydrate 500mg Generic", "savings_pct": 52},
    "Omeprazole 20mg": {"generic": "Omeprazole Gastro-Resistant 20mg Generic", "savings_pct": 45},
    "Ibuprofen 400mg": {"generic": "Ibuprofen IP 400mg Generic", "savings_pct": 38},
    "Salbutamol Inhaler 100mcg": {"generic": "Salbutamol CFC-Free 100mcg Generic", "savings_pct": 32},
}


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 1)


class DatabaseClient:
    """Unified persistence layer for Supabase and SQLite local demo mode."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._supabase = None
        if not is_demo_mode():
            from supabase import create_client

            self._supabase = create_client(
                os.environ["SUPABASE_URL"],
                os.environ["SUPABASE_SERVICE_KEY"],
            )
        else:
            self._init_sqlite()

    @property
    def mode(self) -> str:
        return "supabase" if self._supabase is not None else "demo_sqlite"

    @contextmanager
    def _sqlite_conn(self):
        conn = sqlite3.connect(str(LOCAL_DB_PATH), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _init_sqlite(self) -> None:
        LOCAL_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        with self._lock, self._sqlite_conn() as conn:
            conn.executescript(
                """
                create table if not exists patients (
                  id text primary key,
                  full_name text not null,
                  phone text,
                  created_at text not null
                );
                create table if not exists staff_roles (
                  user_id text primary key,
                  role text not null,
                  license_number text,
                  created_at text not null
                );
                create table if not exists doctors (
                  id text primary key,
                  name text not null unique,
                  specialty text not null,
                  title text not null,
                  experience_years integer not null,
                  rating real not null,
                  consultation_fee integer not null,
                  avatar_url text
                );
                create table if not exists doctor_slots (
                  id text primary key,
                  doctor_id text not null references doctors(id) on delete cascade,
                  slot_time text not null,
                  is_booked integer not null default 0,
                  unique (doctor_id, slot_time)
                );
                create table if not exists appointments (
                  id text primary key,
                  patient_id text not null references patients(id) on delete cascade,
                  doctor_id text not null references doctors(id) on delete cascade,
                  slot_id text not null unique references doctor_slots(id) on delete restrict,
                  notes text not null default '',
                  status text not null default 'confirmed',
                  created_at text not null
                );
                create table if not exists medicines (
                  id text primary key,
                  name text not null unique,
                  pack text not null,
                  category text not null,
                  price integer not null,
                  requires_prescription integer not null default 0,
                  image_url text
                );
                create table if not exists pharmacy_orders (
                  id text primary key,
                  patient_id text not null references patients(id) on delete cascade,
                  delivery_address text not null,
                  total_amount integer not null,
                  status text not null,
                  eta_minutes integer not null default 35,
                  created_at text not null
                );
                create table if not exists pharmacy_order_items (
                  id text primary key,
                  order_id text not null references pharmacy_orders(id) on delete cascade,
                  medicine_id text not null references medicines(id) on delete restrict,
                  quantity integer not null,
                  unit_price integer not null
                );
                create table if not exists prescriptions (
                  id text primary key,
                  patient_id text not null references patients(id) on delete cascade,
                  order_id text not null references pharmacy_orders(id) on delete cascade,
                  storage_path text not null,
                  original_filename text not null,
                  mime_type text not null,
                  status text not null default 'pending_review',
                  rejection_reason text,
                  reviewed_by text,
                  reviewed_at text,
                  created_at text not null
                );
                create table if not exists ambulance_requests (
                  id text primary key,
                  patient_id text not null references patients(id) on delete cascade,
                  emergency_type text not null,
                  pickup_address text not null,
                  latitude real,
                  longitude real,
                  vehicle_number text not null,
                  driver_name text not null,
                  eta_minutes integer not null,
                  status text not null default 'dispatched',
                  created_at text not null
                );
                create table if not exists oauth_tokens (
                  id text primary key,
                  user_id text not null,
                  provider text not null,
                  encrypted_access_token text not null,
                  encrypted_refresh_token text,
                  expires_at text,
                  updated_at text not null,
                  unique (user_id, provider)
                );
                create table if not exists medical_ids (
                  patient_id text primary key references patients(id) on delete cascade,
                  blood_group text not null default '',
                  allergies text not null default '',
                  conditions text not null default '',
                  current_medicines text not null default '',
                  emergency_contacts text not null default '[]',
                  abha_id text not null default '',
                  share_token text not null unique,
                  updated_at text not null
                );
                create table if not exists family_profiles (
                  id text primary key,
                  patient_id text not null references patients(id) on delete cascade,
                  full_name text not null,
                  relation text not null,
                  age integer,
                  blood_group text not null default '',
                  allergies text not null default '',
                  created_at text not null
                );
                create table if not exists care_reminders (
                  id text primary key,
                  patient_id text not null references patients(id) on delete cascade,
                  medicine_name text not null,
                  condition text not null default '',
                  dosage text not null default '1 tablet daily',
                  schedule_time text not null default '09:00',
                  auto_refill integer not null default 1,
                  last_taken_at text,
                  created_at text not null
                );
                create table if not exists health_records (
                  id text primary key,
                  patient_id text not null references patients(id) on delete cascade,
                  title text not null,
                  record_type text not null default 'visit_summary',
                  summary text not null,
                  consent_given integer not null default 1,
                  created_at text not null
                );
                """
            )
            appt_cols = {
                row[1] for row in conn.execute("pragma table_info(appointments)").fetchall()
            }
            if "token_number" not in appt_cols:
                conn.execute("alter table appointments add column token_number text")
            if "delay_minutes" not in appt_cols:
                conn.execute("alter table appointments add column delay_minutes integer not null default 0")
            if "visit_summary" not in appt_cols:
                conn.execute("alter table appointments add column visit_summary text")
            if "summary_consent" not in appt_cols:
                conn.execute("alter table appointments add column summary_consent integer not null default 0")

            rx_cols = {
                row[1] for row in conn.execute("pragma table_info(prescriptions)").fetchall()
            }
            if "conflict_flags" not in rx_cols:
                conn.execute("alter table prescriptions add column conflict_flags text not null default '[]'")
            doc_cols = {
                row[1] for row in conn.execute("pragma table_info(doctors)").fetchall()
            }
            if "avatar_url" not in doc_cols:
                conn.execute("alter table doctors add column avatar_url text")

            doc_count = conn.execute("select count(*) from doctors").fetchone()[0]
            if doc_count == 0:
                now_day = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
                for name, spec, title, exp, rating, fee, avatar_url in SEED_DOCTORS:
                    doc_id = str(uuid.uuid4())
                    conn.execute(
                        "insert into doctors (id, name, specialty, title, experience_years, rating, consultation_fee, avatar_url) values (?, ?, ?, ?, ?, ?, ?, ?)",
                        (doc_id, name, spec, title, exp, rating, fee, avatar_url),
                    )
                    for day_offset in range(1, 8):
                        for hour in range(9, 17):
                            slot_dt = now_day + timedelta(days=day_offset, hours=hour)
                            conn.execute(
                                "insert into doctor_slots (id, doctor_id, slot_time, is_booked) values (?, ?, ?, 0)",
                                (str(uuid.uuid4()), doc_id, slot_dt.isoformat()),
                            )
            else:
                for name, _spec, _title, _exp, _rating, _fee, avatar_url in SEED_DOCTORS:
                    conn.execute(
                        "update doctors set avatar_url = ? where name = ? and (avatar_url is null or avatar_url = '')",
                        (avatar_url, name),
                    )

            med_cols = {
                row[1] for row in conn.execute("pragma table_info(medicines)").fetchall()
            }
            if "image_url" not in med_cols:
                conn.execute("alter table medicines add column image_url text")

            for name, pack, category, price, rx, image_url in SEED_MEDICINES:
                conn.execute(
                    "insert or ignore into medicines (id, name, pack, category, price, requires_prescription, image_url) values (?, ?, ?, ?, ?, ?, ?)",
                    (str(uuid.uuid4()), name, pack, category, price, int(rx), image_url),
                )
                conn.execute(
                    "update medicines set image_url = ? where name = ? and (image_url is null or image_url = '')",
                    (image_url, name),
                )

    def _ensure_patient(self, user: AuthenticatedUser) -> None:
        if self._supabase is not None:
            self._supabase.table("patients").upsert(
                {"id": user.user_id, "full_name": user.full_name},
                on_conflict="id",
            ).execute()
            return
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                "insert or ignore into patients (id, full_name, created_at) values (?, ?, ?)",
                (user.user_id, user.full_name, datetime.now(timezone.utc).isoformat()),
            )

    def is_pharmacist(self, user: AuthenticatedUser) -> bool:
        if self._supabase is not None:
            resp = (
                self._supabase.table("staff_roles")
                .select("role")
                .eq("user_id", user.user_id)
                .maybe_single()
                .execute()
            )
            data = getattr(resp, "data", None)
            return bool(data and data.get("role") in ("pharmacist", "admin"))
        if user.role in ("pharmacist", "admin"):
            return True
        with self._lock, self._sqlite_conn() as conn:
            row = conn.execute(
                "select role from staff_roles where user_id = ?", (user.user_id,)
            ).fetchone()
            return bool(row and row["role"] in ("pharmacist", "admin"))

    def list_doctors(self, specialty: Optional[str] = None) -> list[dict[str, Any]]:
        spec = specialty.strip().lower() if specialty else None
        if spec == "all":
            spec = None

        if self._supabase is not None:
            query = self._supabase.table("doctors").select("*, doctor_slots(id, slot_time, is_booked)")
            if spec:
                query = query.eq("specialty", spec)
            resp = query.order("name").execute()
            doctors = resp.data or []
            for doc in doctors:
                slots = sorted(
                    doc.pop("doctor_slots", []) or [],
                    key=lambda s: s["slot_time"],
                )
                doc["slots"] = slots
            return doctors

        with self._lock, self._sqlite_conn() as conn:
            if spec:
                doc_rows = conn.execute(
                    "select * from doctors where lower(specialty) = ? order by name", (spec,)
                ).fetchall()
            else:
                doc_rows = conn.execute("select * from doctors order by name").fetchall()

            results = []
            for d in doc_rows:
                slot_rows = conn.execute(
                    "select id, slot_time, is_booked from doctor_slots where doctor_id = ? order by slot_time",
                    (d["id"],),
                ).fetchall()
                results.append(
                    {
                        "id": d["id"],
                        "name": d["name"],
                        "specialty": d["specialty"],
                        "title": d["title"],
                        "experience_years": d["experience_years"],
                        "rating": float(d["rating"]),
                        "consultation_fee": d["consultation_fee"],
                        "avatar_url": d["avatar_url"],
                        "slots": [
                            {
                                "id": s["id"],
                                "slot_time": s["slot_time"],
                                "is_booked": bool(s["is_booked"]),
                            }
                            for s in slot_rows
                        ],
                    }
                )
            return results

    def book_appointment(
        self, user: AuthenticatedUser, slot_id: str, notes: str = ""
    ) -> dict[str, Any]:
        self._ensure_patient(user)
        if self._supabase is not None:
            resp = self._supabase.rpc(
                "book_appointment_atomic",
                {"p_patient_id": user.user_id, "p_slot_id": slot_id, "p_notes": notes},
            ).execute()
            result = resp.data
            if not result or result.get("error") == "slot_unavailable":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This time slot is no longer available.",
                )
            doc_resp = (
                self._supabase.table("doctors")
                .select("name, title, consultation_fee")
                .eq("id", result["doctor_id"])
                .maybe_single()
                .execute()
            )
            doc = getattr(doc_resp, "data", None) or {}
            return {
                "id": result["id"],
                "slot_id": result["slot_id"],
                "slot_time": result["slot_time"],
                "status": result["status"],
                "notes": notes,
                "doctor_id": result["doctor_id"],
                "doctor_name": doc.get("name", ""),
                "doctor_title": doc.get("title", ""),
                "consultation_fee": doc.get("consultation_fee", 0),
            }

        with self._lock, self._sqlite_conn() as conn:
            slot = conn.execute(
                "select id, doctor_id, slot_time, is_booked from doctor_slots where id = ?",
                (slot_id,),
            ).fetchone()
            if not slot:
                raise HTTPException(status_code=404, detail="Appointment slot not found.")

            # Atomic compare-and-set prevents double booking
            cur = conn.execute(
                "update doctor_slots set is_booked = 1 where id = ? and is_booked = 0",
                (slot_id,),
            )
            if cur.rowcount != 1:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This time slot is already booked.",
                )

            appt_id = str(uuid.uuid4())
            created_at = datetime.now(timezone.utc).isoformat()
            seq = conn.execute("select count(*) from appointments").fetchone()[0] + 101
            token_number = f"MP-{seq}"
            doc = conn.execute(
                "select name, title, consultation_fee from doctors where id = ?",
                (slot["doctor_id"],),
            ).fetchone()
            delay_minutes = 20 if doc and "Karan" in doc["name"] else 0
            conn.execute(
                "insert into appointments (id, patient_id, doctor_id, slot_id, notes, status, token_number, delay_minutes, created_at) values (?, ?, ?, ?, ?, 'confirmed', ?, ?, ?)",
                (appt_id, user.user_id, slot["doctor_id"], slot_id, notes, token_number, delay_minutes, created_at),
            )
            return {
                "id": appt_id,
                "slot_id": slot_id,
                "slot_time": slot["slot_time"],
                "status": "confirmed",
                "notes": notes,
                "token_number": token_number,
                "delay_minutes": delay_minutes,
                "doctor_id": slot["doctor_id"],
                "doctor_name": doc["name"] if doc else "",
                "doctor_title": doc["title"] if doc else "",
                "consultation_fee": doc["consultation_fee"] if doc else 0,
                "created_at": created_at,
            }

    def list_appointments(self, user: AuthenticatedUser) -> list[dict[str, Any]]:
        if self._supabase is not None:
            resp = (
                self._supabase.table("appointments")
                .select("id, status, notes, token_number, delay_minutes, visit_summary, summary_consent, created_at, doctor_id, slot_id, doctors(name, title, consultation_fee), doctor_slots(slot_time)")
                .eq("patient_id", user.user_id)
                .order("created_at", desc=True)
                .execute()
            )
            rows = []
            for r in resp.data or []:
                doc = r.get("doctors") or {}
                slot = r.get("doctor_slots") or {}
                rows.append(
                    {
                        "id": r["id"],
                        "status": r["status"],
                        "notes": r.get("notes", ""),
                        "token_number": r.get("token_number") or f"MP-{str(r['id'])[:4].upper()}",
                        "delay_minutes": r.get("delay_minutes") or 0,
                        "visit_summary": r.get("visit_summary"),
                        "summary_consent": bool(r.get("summary_consent")),
                        "created_at": r["created_at"],
                        "doctor_id": r["doctor_id"],
                        "doctor_name": doc.get("name", ""),
                        "doctor_title": doc.get("title", ""),
                        "consultation_fee": doc.get("consultation_fee", 0),
                        "slot_id": r["slot_id"],
                        "slot_time": slot.get("slot_time", ""),
                    }
                )
            return rows

        with self._lock, self._sqlite_conn() as conn:
            rows = conn.execute(
                """
                select a.id, a.status, a.notes, a.token_number, a.delay_minutes,
                       a.visit_summary, a.summary_consent, a.created_at, a.doctor_id, a.slot_id,
                       d.name as doctor_name, d.title as doctor_title, d.consultation_fee,
                       s.slot_time
                from appointments a
                join doctors d on d.id = a.doctor_id
                join doctor_slots s on s.id = a.slot_id
                where a.patient_id = ?
                order by a.created_at desc
                """,
                (user.user_id,),
            ).fetchall()
            out = []
            for idx, r in enumerate(rows):
                d = dict(r)
                if not d.get("token_number"):
                    d["token_number"] = f"MP-{101 + idx}"
                d["summary_consent"] = bool(d.get("summary_consent"))
                out.append(d)
            return out

    def list_medicines(self, search: Optional[str] = None) -> list[dict[str, Any]]:
        term = search.strip() if search else ""
        if self._supabase is not None:
            query = self._supabase.table("medicines").select("*")
            if term:
                query = query.or_(f"name.ilike.%{term}%,category.ilike.%{term}%")
            resp = query.order("name").execute()
            return resp.data or []

        with self._lock, self._sqlite_conn() as conn:
            if term:
                like = f"%{term.lower()}%"
                rows = conn.execute(
                    "select * from medicines where lower(name) like ? or lower(category) like ? order by name",
                    (like, like),
                ).fetchall()
            else:
                rows = conn.execute("select * from medicines order by name").fetchall()
            return [
                {
                    "id": r["id"],
                    "name": r["name"],
                    "pack": r["pack"],
                    "category": r["category"],
                    "price": r["price"],
                    "requires_prescription": bool(r["requires_prescription"]),
                    "image_url": r["image_url"],
                }
                for r in rows
            ]

    def create_pharmacy_order(
        self,
        user: AuthenticatedUser,
        items: list[dict[str, Any]],
        delivery_address: str,
    ) -> dict[str, Any]:
        if not items:
            raise HTTPException(status_code=400, detail="Cart cannot be empty.")
        if not delivery_address.strip():
            raise HTTPException(status_code=400, detail="Delivery address is required.")

        self._ensure_patient(user)
        meds_by_id = {m["id"]: m for m in self.list_medicines()}

        resolved_items = []
        total_amount = 0
        requires_rx = False
        for item in items:
            med_id = item["medicine_id"]
            qty = int(item["quantity"])
            if qty <= 0:
                raise HTTPException(status_code=400, detail="Item quantity must be at least 1.")
            med = meds_by_id.get(med_id)
            if not med:
                raise HTTPException(status_code=404, detail=f"Medicine {med_id} not found.")
            if med["requires_prescription"]:
                requires_rx = True
            total_amount += int(med["price"]) * qty
            resolved_items.append(
                {
                    "medicine_id": med_id,
                    "name": med["name"],
                    "quantity": qty,
                    "unit_price": int(med["price"]),
                    "requires_prescription": bool(med["requires_prescription"]),
                }
            )

        order_status = "pending_prescription" if requires_rx else "placed"

        if self._supabase is not None:
            order_resp = (
                self._supabase.table("pharmacy_orders")
                .insert(
                    {
                        "patient_id": user.user_id,
                        "delivery_address": delivery_address.strip(),
                        "total_amount": total_amount,
                        "status": order_status,
                        "eta_minutes": 35,
                    }
                )
                .execute()
            )
            order = order_resp.data[0]
            order_items_payload = [
                {
                    "order_id": order["id"],
                    "medicine_id": ri["medicine_id"],
                    "quantity": ri["quantity"],
                    "unit_price": ri["unit_price"],
                }
                for ri in resolved_items
            ]
            self._supabase.table("pharmacy_order_items").insert(order_items_payload).execute()
            return {
                **order,
                "requires_prescription": requires_rx,
                "items": resolved_items,
            }

        order_id = str(uuid.uuid4())
        created_at = datetime.now(timezone.utc).isoformat()
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                "insert into pharmacy_orders (id, patient_id, delivery_address, total_amount, status, eta_minutes, created_at) values (?, ?, ?, ?, ?, 35, ?)",
                (order_id, user.user_id, delivery_address.strip(), total_amount, order_status, created_at),
            )
            for ri in resolved_items:
                conn.execute(
                    "insert into pharmacy_order_items (id, order_id, medicine_id, quantity, unit_price) values (?, ?, ?, ?, ?)",
                    (str(uuid.uuid4()), order_id, ri["medicine_id"], ri["quantity"], ri["unit_price"]),
                )
        return {
            "id": order_id,
            "patient_id": user.user_id,
            "delivery_address": delivery_address.strip(),
            "total_amount": total_amount,
            "status": order_status,
            "eta_minutes": 35,
            "requires_prescription": requires_rx,
            "items": resolved_items,
            "created_at": created_at,
        }

    def _sqlite_order_detail(
        self, conn: sqlite3.Connection, user: AuthenticatedUser, order_id: str
    ) -> dict[str, Any]:
        order = conn.execute(
            "select * from pharmacy_orders where id = ? and patient_id = ?",
            (order_id, user.user_id),
        ).fetchone()
        if not order:
            raise HTTPException(status_code=404, detail="Order not found.")
        items = conn.execute(
            """
            select oi.medicine_id, oi.quantity, oi.unit_price, m.name, m.requires_prescription
            from pharmacy_order_items oi
            join medicines m on m.id = oi.medicine_id
            where oi.order_id = ?
            """,
            (order_id,),
        ).fetchall()
        rx = conn.execute(
            "select id, status, rejection_reason, original_filename, created_at from prescriptions where order_id = ? order by created_at desc limit 1",
            (order_id,),
        ).fetchone()
        return {
            **dict(order),
            "items": [
                {
                    "medicine_id": i["medicine_id"],
                    "name": i["name"],
                    "quantity": i["quantity"],
                    "unit_price": i["unit_price"],
                    "requires_prescription": bool(i["requires_prescription"]),
                }
                for i in items
            ],
            "prescription": dict(rx) if rx else None,
        }

    def get_order_status(self, user: AuthenticatedUser, order_id: str) -> dict[str, Any]:
        if self._supabase is not None:
            resp = (
                self._supabase.table("pharmacy_orders")
                .select("*, pharmacy_order_items(medicine_id, quantity, unit_price, medicines(name, requires_prescription)), prescriptions(id, status, rejection_reason, created_at)")
                .eq("id", order_id)
                .eq("patient_id", user.user_id)
                .maybe_single()
                .execute()
            )
            data = getattr(resp, "data", None)
            if not data:
                raise HTTPException(status_code=404, detail="Order not found.")
            return data

        with self._lock, self._sqlite_conn() as conn:
            return self._sqlite_order_detail(conn, user, order_id)

    def list_orders(self, user: AuthenticatedUser) -> list[dict[str, Any]]:
        if self._supabase is not None:
            resp = (
                self._supabase.table("pharmacy_orders")
                .select("*, pharmacy_order_items(medicine_id, quantity, unit_price, medicines(name, requires_prescription)), prescriptions(id, status, rejection_reason, original_filename, created_at)")
                .eq("patient_id", user.user_id)
                .order("created_at", desc=True)
                .execute()
            )
            orders = []
            for r in resp.data or []:
                items = [
                    {
                        "medicine_id": i["medicine_id"],
                        "name": (i.get("medicines") or {}).get("name", ""),
                        "quantity": i["quantity"],
                        "unit_price": i["unit_price"],
                        "requires_prescription": bool((i.get("medicines") or {}).get("requires_prescription")),
                    }
                    for i in r.pop("pharmacy_order_items", []) or []
                ]
                rxs = sorted(r.pop("prescriptions", []) or [], key=lambda x: x["created_at"], reverse=True)
                orders.append({**r, "items": items, "prescription": rxs[0] if rxs else None})
            return orders

        with self._lock, self._sqlite_conn() as conn:
            order_rows = conn.execute(
                "select id from pharmacy_orders where patient_id = ? order by created_at desc",
                (user.user_id,),
            ).fetchall()
            return [self._sqlite_order_detail(conn, user, o["id"]) for o in order_rows]

    def create_prescription_upload(
        self,
        user: AuthenticatedUser,
        order_id: str,
        original_filename: str,
        mime_type: str,
        file_bytes: bytes,
    ) -> dict[str, Any]:
        # Verify order belongs to the user and compute Medical ID safety flags
        order = self.get_order_status(user, order_id)
        med_names = [i.get("name", "") for i in order.get("items", [])]
        safety = self.check_medicine_conflicts(user, med_names)
        conflict_flags = safety.get("conflicts", [])

        safe_name = sanitize_filename(original_filename)
        rx_id = str(uuid.uuid4())
        storage_path = f"{user.user_id}/{order_id}/{rx_id}_{safe_name}"

        if self._supabase is not None:
            self._supabase.storage.from_("prescriptions").upload(
                path=storage_path,
                file=file_bytes,
                file_options={"content-type": mime_type},
            )
            resp = (
                self._supabase.table("prescriptions")
                .insert(
                    {
                        "id": rx_id,
                        "patient_id": user.user_id,
                        "order_id": order_id,
                        "storage_path": storage_path,
                        "original_filename": safe_name,
                        "mime_type": mime_type,
                        "status": "pending_review",
                        "conflict_flags": conflict_flags,
                    }
                )
                .execute()
            )
            return resp.data[0]

        dest = LOCAL_UPLOAD_DIR / storage_path
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(file_bytes)
        created_at = datetime.now(timezone.utc).isoformat()
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                """
                insert into prescriptions
                (id, patient_id, order_id, storage_path, original_filename, mime_type, status, conflict_flags, created_at)
                values (?, ?, ?, ?, ?, ?, 'pending_review', ?, ?)
                """,
                (
                    rx_id,
                    user.user_id,
                    order_id,
                    storage_path,
                    safe_name,
                    mime_type,
                    json.dumps(conflict_flags),
                    created_at,
                ),
            )
        return {
            "id": rx_id,
            "patient_id": user.user_id,
            "order_id": order_id,
            "original_filename": safe_name,
            "mime_type": mime_type,
            "status": "pending_review",
            "conflict_flags": conflict_flags,
            "rejection_reason": None,
            "created_at": created_at,
        }

    def get_prescription_status(
        self, user: AuthenticatedUser, prescription_id: str
    ) -> dict[str, Any]:
        is_staff = self.is_pharmacist(user)
        if self._supabase is not None:
            query = (
                self._supabase.table("prescriptions")
                .select("id, patient_id, order_id, original_filename, mime_type, status, rejection_reason, reviewed_at, created_at")
                .eq("id", prescription_id)
            )
            if not is_staff:
                query = query.eq("patient_id", user.user_id)
            resp = query.maybe_single().execute()
            data = getattr(resp, "data", None)
            if not data:
                raise HTTPException(status_code=404, detail="Prescription not found.")
            return data

        with self._lock, self._sqlite_conn() as conn:
            if is_staff:
                row = conn.execute(
                    "select id, patient_id, order_id, original_filename, mime_type, status, rejection_reason, reviewed_at, created_at from prescriptions where id = ?",
                    (prescription_id,),
                ).fetchone()
            else:
                row = conn.execute(
                    "select id, patient_id, order_id, original_filename, mime_type, status, rejection_reason, reviewed_at, created_at from prescriptions where id = ? and patient_id = ?",
                    (prescription_id, user.user_id),
                ).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Prescription not found.")
            return dict(row)

    def list_pending_prescriptions(self, api_base_url: str = "") -> list[dict[str, Any]]:
        if self._supabase is not None:
            resp = (
                self._supabase.table("prescriptions")
                .select("id, patient_id, order_id, storage_path, original_filename, mime_type, status, conflict_flags, created_at, patients(full_name)")
                .eq("status", "pending_review")
                .order("created_at", desc=False)
                .execute()
            )
            items = []
            for r in resp.data or []:
                signed = self._supabase.storage.from_("prescriptions").create_signed_url(
                    r["storage_path"], 300
                )
                signed_url = signed.get("signedURL") or signed.get("signedUrl") or ""
                items.append(
                    {
                        "id": r["id"],
                        "patient_id": r["patient_id"],
                        "patient_name": (r.get("patients") or {}).get("full_name", "Patient"),
                        "order_id": r["order_id"],
                        "original_filename": r["original_filename"],
                        "mime_type": r["mime_type"],
                        "status": r["status"],
                        "conflict_flags": r.get("conflict_flags") or [],
                        "created_at": r["created_at"],
                        "signed_url": signed_url,
                    }
                )
            return items

        with self._lock, self._sqlite_conn() as conn:
            rows = conn.execute(
                """
                select p.id, p.patient_id, p.order_id, p.storage_path, p.original_filename,
                       p.mime_type, p.status, p.conflict_flags, p.created_at, pt.full_name as patient_name
                from prescriptions p
                left join patients pt on pt.id = p.patient_id
                where p.status = 'pending_review'
                order by p.created_at asc
                """
            ).fetchall()
            items = []
            for r in rows:
                sig = sign_local_file_token(r["storage_path"], ttl_seconds=300)
                try:
                    flags = json.loads(r["conflict_flags"] or "[]")
                except Exception:
                    flags = []
                items.append(
                    {
                        "id": r["id"],
                        "patient_id": r["patient_id"],
                        "patient_name": r["patient_name"] or "Patient",
                        "order_id": r["order_id"],
                        "original_filename": r["original_filename"],
                        "mime_type": r["mime_type"],
                        "status": r["status"],
                        "conflict_flags": flags,
                        "created_at": r["created_at"],
                        "signed_url": f"{api_base_url}/prescriptions/file?path={r['storage_path']}&token={sig}",
                    }
                )
            return items

    def review_prescription(
        self,
        pharmacist: AuthenticatedUser,
        prescription_id: str,
        approved: bool,
        rejection_reason: Optional[str] = None,
    ) -> dict[str, Any]:
        if not approved and not (rejection_reason and rejection_reason.strip()):
            raise HTTPException(
                status_code=400,
                detail="A rejection reason is required when rejecting a prescription.",
            )

        new_rx_status = "verified" if approved else "rejected"
        new_order_status = "placed" if approved else "rejected"
        reviewed_at = datetime.now(timezone.utc).isoformat()
        clean_reason = None if approved else rejection_reason.strip()

        if self._supabase is not None:
            existing = (
                self._supabase.table("prescriptions")
                .select("id, order_id, status")
                .eq("id", prescription_id)
                .maybe_single()
                .execute()
            )
            rx = getattr(existing, "data", None)
            if not rx:
                raise HTTPException(status_code=404, detail="Prescription not found.")

            updated = (
                self._supabase.table("prescriptions")
                .update(
                    {
                        "status": new_rx_status,
                        "rejection_reason": clean_reason,
                        "reviewed_by": pharmacist.user_id,
                        "reviewed_at": reviewed_at,
                    }
                )
                .eq("id", prescription_id)
                .execute()
            )
            self._supabase.table("pharmacy_orders").update(
                {"status": new_order_status}
            ).eq("id", rx["order_id"]).execute()
            return updated.data[0]

        with self._lock, self._sqlite_conn() as conn:
            rx = conn.execute(
                "select id, order_id from prescriptions where id = ?",
                (prescription_id,),
            ).fetchone()
            if not rx:
                raise HTTPException(status_code=404, detail="Prescription not found.")
            conn.execute(
                """
                update prescriptions
                set status = ?, rejection_reason = ?, reviewed_by = ?, reviewed_at = ?
                where id = ?
                """,
                (new_rx_status, clean_reason, pharmacist.user_id, reviewed_at, prescription_id),
            )
            conn.execute(
                "update pharmacy_orders set status = ? where id = ?",
                (new_order_status, rx["order_id"]),
            )
            updated = conn.execute(
                "select id, patient_id, order_id, original_filename, mime_type, status, rejection_reason, reviewed_by, reviewed_at, created_at from prescriptions where id = ?",
                (prescription_id,),
            ).fetchone()
            return dict(updated)

    def create_ambulance_request(
        self,
        user: AuthenticatedUser,
        emergency_type: str,
        pickup_address: str,
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
    ) -> dict[str, Any]:
        etype = emergency_type.strip().lower()
        if etype not in AMBULANCE_FLEET:
            raise HTTPException(
                status_code=400,
                detail="Emergency type must be one of: cardiac, accident, maternity, general.",
            )
        if not pickup_address.strip():
            raise HTTPException(status_code=400, detail="Pickup location is required.")

        self._ensure_patient(user)
        unit = AMBULANCE_FLEET[etype]

        if self._supabase is not None:
            resp = (
                self._supabase.table("ambulance_requests")
                .insert(
                    {
                        "patient_id": user.user_id,
                        "emergency_type": etype,
                        "pickup_address": pickup_address.strip(),
                        "latitude": latitude,
                        "longitude": longitude,
                        "vehicle_number": unit["vehicle"],
                        "driver_name": unit["driver"],
                        "eta_minutes": unit["eta_minutes"],
                        "status": "dispatched",
                    }
                )
                .execute()
            )
            row = resp.data[0]
            return {
                **row,
                "emergency_fallback": "112",
                "simulated_dispatch": True,
            }

        req_id = str(uuid.uuid4())
        created_at = datetime.now(timezone.utc).isoformat()
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                """
                insert into ambulance_requests
                (id, patient_id, emergency_type, pickup_address, latitude, longitude,
                 vehicle_number, driver_name, eta_minutes, status, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, 'dispatched', ?)
                """,
                (
                    req_id,
                    user.user_id,
                    etype,
                    pickup_address.strip(),
                    latitude,
                    longitude,
                    unit["vehicle"],
                    unit["driver"],
                    unit["eta_minutes"],
                    created_at,
                ),
            )
        return {
            "id": req_id,
            "patient_id": user.user_id,
            "emergency_type": etype,
            "pickup_address": pickup_address.strip(),
            "latitude": latitude,
            "longitude": longitude,
            "vehicle_number": unit["vehicle"],
            "driver_name": unit["driver"],
            "eta_minutes": unit["eta_minutes"],
            "status": "dispatched",
            "created_at": created_at,
            "emergency_fallback": "112",
            "simulated_dispatch": True,
        }

    def list_ambulance_requests(self, user: AuthenticatedUser) -> list[dict[str, Any]]:
        if self._supabase is not None:
            resp = (
                self._supabase.table("ambulance_requests")
                .select("*")
                .eq("patient_id", user.user_id)
                .order("created_at", desc=True)
                .execute()
            )
            return [
                {**r, "emergency_fallback": "112", "simulated_dispatch": True}
                for r in (resp.data or [])
            ]

        with self._lock, self._sqlite_conn() as conn:
            rows = conn.execute(
                "select * from ambulance_requests where patient_id = ? order by created_at desc",
                (user.user_id,),
            ).fetchall()
            return [
                {**dict(r), "emergency_fallback": "112", "simulated_dispatch": True}
                for r in rows
            ]

    def save_oauth_token(
        self,
        user_id: str,
        provider: str,
        access_token: str,
        refresh_token: Optional[str] = None,
        expires_at: Optional[str] = None,
    ) -> None:
        enc_access = encrypt_token(access_token)
        enc_refresh = encrypt_token(refresh_token) if refresh_token else None
        now_iso = datetime.now(timezone.utc).isoformat()
        if self._supabase is not None:
            self._supabase.table("oauth_tokens").upsert(
                {
                    "user_id": user_id,
                    "provider": provider,
                    "encrypted_access_token": enc_access,
                    "encrypted_refresh_token": enc_refresh,
                    "expires_at": expires_at,
                    "updated_at": now_iso,
                },
                on_conflict="user_id,provider",
            ).execute()
            return

        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                """
                insert into oauth_tokens
                (id, user_id, provider, encrypted_access_token, encrypted_refresh_token, expires_at, updated_at)
                values (?, ?, ?, ?, ?, ?, ?)
                on conflict (user_id, provider) do update set
                  encrypted_access_token = excluded.encrypted_access_token,
                  encrypted_refresh_token = excluded.encrypted_refresh_token,
                  expires_at = excluded.expires_at,
                  updated_at = excluded.updated_at
                """,
                (str(uuid.uuid4()), user_id, provider, enc_access, enc_refresh, expires_at, now_iso),
            )

    def get_oauth_token(self, user_id: str, provider: str) -> Optional[dict[str, Any]]:
        if self._supabase is not None:
            resp = (
                self._supabase.table("oauth_tokens")
                .select("*")
                .eq("user_id", user_id)
                .eq("provider", provider)
                .maybe_single()
                .execute()
            )
            row = getattr(resp, "data", None)
        else:
            with self._lock, self._sqlite_conn() as conn:
                r = conn.execute(
                    "select * from oauth_tokens where user_id = ? and provider = ?",
                    (user_id, provider),
                ).fetchone()
                row = dict(r) if r else None

        if not row:
            return None
        return {
            "provider": row["provider"],
            "access_token": decrypt_token(row["encrypted_access_token"]),
            "refresh_token": decrypt_token(row["encrypted_refresh_token"])
            if row.get("encrypted_refresh_token")
            else None,
            "expires_at": row.get("expires_at"),
        }


    # -------------------------------------------------------------------------
    # Medical ID, SOS Sharing, Family Profiles, Care Reminders, Records & Finders
    # -------------------------------------------------------------------------
    def get_medical_id(self, user: AuthenticatedUser) -> dict[str, Any]:
        self._ensure_patient(user)
        if self._supabase is not None:
            resp = (
                self._supabase.table("medical_ids")
                .select("*")
                .eq("patient_id", user.user_id)
                .maybe_single()
                .execute()
            )
            data = getattr(resp, "data", None)
            if data:
                return {**data, "full_name": user.full_name}
            return {
                "patient_id": user.user_id,
                "full_name": user.full_name,
                "blood_group": "",
                "allergies": "",
                "conditions": "",
                "current_medicines": "",
                "emergency_contacts": [],
                "abha_id": "",
                "share_token": "",
                "updated_at": None,
            }

        with self._lock, self._sqlite_conn() as conn:
            row = conn.execute(
                "select * from medical_ids where patient_id = ?", (user.user_id,)
            ).fetchone()
            if not row:
                return {
                    "patient_id": user.user_id,
                    "full_name": user.full_name,
                    "blood_group": "",
                    "allergies": "",
                    "conditions": "",
                    "current_medicines": "",
                    "emergency_contacts": [],
                    "abha_id": "",
                    "share_token": "",
                    "updated_at": None,
                }
            d = dict(row)
            d["full_name"] = user.full_name
            d["emergency_contacts"] = json.loads(d.get("emergency_contacts") or "[]")
            return d

    def upsert_medical_id(self, user: AuthenticatedUser, payload: dict[str, Any]) -> dict[str, Any]:
        self._ensure_patient(user)
        existing = self.get_medical_id(user)
        share_token = existing.get("share_token") or secrets.token_urlsafe(12)
        now_iso = datetime.now(timezone.utc).isoformat()
        contacts = payload.get("emergency_contacts") or []

        if self._supabase is not None:
            resp = (
                self._supabase.table("medical_ids")
                .upsert(
                    {
                        "patient_id": user.user_id,
                        "blood_group": payload.get("blood_group", ""),
                        "allergies": payload.get("allergies", ""),
                        "conditions": payload.get("conditions", ""),
                        "current_medicines": payload.get("current_medicines", ""),
                        "emergency_contacts": contacts,
                        "abha_id": payload.get("abha_id", ""),
                        "share_token": share_token,
                        "updated_at": now_iso,
                    },
                    on_conflict="patient_id",
                )
                .execute()
            )
            return {**resp.data[0], "full_name": user.full_name}

        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                """
                insert into medical_ids
                (patient_id, blood_group, allergies, conditions, current_medicines, emergency_contacts, abha_id, share_token, updated_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (patient_id) do update set
                  blood_group = excluded.blood_group,
                  allergies = excluded.allergies,
                  conditions = excluded.conditions,
                  current_medicines = excluded.current_medicines,
                  emergency_contacts = excluded.emergency_contacts,
                  abha_id = excluded.abha_id,
                  updated_at = excluded.updated_at
                """,
                (
                    user.user_id,
                    payload.get("blood_group", ""),
                    payload.get("allergies", ""),
                    payload.get("conditions", ""),
                    payload.get("current_medicines", ""),
                    json.dumps(contacts),
                    payload.get("abha_id", ""),
                    share_token,
                    now_iso,
                ),
            )
        return self.get_medical_id(user)

    def get_public_medical_id(self, share_token: str) -> dict[str, Any]:
        if self._supabase is not None:
            resp = (
                self._supabase.table("medical_ids")
                .select("blood_group, allergies, conditions, current_medicines, emergency_contacts, abha_id, updated_at, patients(full_name)")
                .eq("share_token", share_token)
                .maybe_single()
                .execute()
            )
            data = getattr(resp, "data", None)
            if not data:
                raise HTTPException(status_code=404, detail="Medical ID card not found.")
            return {
                **data,
                "full_name": (data.pop("patients", None) or {}).get("full_name", "Patient"),
            }

        with self._lock, self._sqlite_conn() as conn:
            row = conn.execute(
                """
                select m.blood_group, m.allergies, m.conditions, m.current_medicines,
                       m.emergency_contacts, m.abha_id, m.updated_at, p.full_name
                from medical_ids m
                left join patients p on p.id = m.patient_id
                where m.share_token = ?
                """,
                (share_token,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Medical ID card not found.")
            d = dict(row)
            d["emergency_contacts"] = json.loads(d.get("emergency_contacts") or "[]")
            return d

    def check_medicine_conflicts(
        self, user: AuthenticatedUser, medicine_names: list[str]
    ) -> dict[str, Any]:
        med_id = self.get_medical_id(user)
        allergies = (med_id.get("allergies") or "").lower()
        conditions = (med_id.get("conditions") or "").lower()
        current_meds = (med_id.get("current_medicines") or "").lower()

        conflicts: list[dict[str, str]] = []
        generics: list[dict[str, Any]] = []

        for name in medicine_names:
            lname = name.lower()
            if any(k in lname for k in ("amoxicillin", "azithromycin")) and any(
                a in allergies for a in ("penicillin", "amoxicillin", "antibiotic", "macrolide", "azithromycin")
            ):
                conflicts.append(
                    {
                        "medicine": name,
                        "severity": "high",
                        "reason": f"Matches declared allergy in Medical ID ({med_id.get('allergies')}).",
                    }
                )
            if "ibuprofen" in lname or "diclofenac" in lname:
                if any(a in allergies for a in ("nsaid", "ibuprofen", "aspirin")):
                    conflicts.append(
                        {
                            "medicine": name,
                            "severity": "high",
                            "reason": "NSAID sensitivity noted in Medical ID allergies.",
                        }
                    )
                if any(c in conditions for c in ("ulcer", "gastritis", "kidney", "renal", "asthma")):
                    conflicts.append(
                        {
                            "medicine": name,
                            "severity": "medium",
                            "reason": f"Caution with declared condition ({med_id.get('conditions')}).",
                        }
                    )
            if "paracetamol" in lname and "paracetamol" in current_meds:
                conflicts.append(
                    {
                        "medicine": name,
                        "severity": "medium",
                        "reason": "Duplicate therapy: Paracetamol already listed in current medicines.",
                    }
                )
            if "salbutamol" in lname and "beta" in current_meds:
                conflicts.append(
                    {
                        "medicine": name,
                        "severity": "medium",
                        "reason": "Potential interaction with beta-blocker in current medicines.",
                    }
                )

            if name in GENERIC_ALTERNATIVES:
                alt = GENERIC_ALTERNATIVES[name]
                generics.append(
                    {
                        "brand_or_item": name,
                        "generic_alternative": alt["generic"],
                        "estimated_savings_pct": alt["savings_pct"],
                    }
                )

        return {"conflicts": conflicts, "generic_alternatives": generics}

    def list_family_profiles(self, user: AuthenticatedUser) -> list[dict[str, Any]]:
        if self._supabase is not None:
            resp = (
                self._supabase.table("family_profiles")
                .select("*")
                .eq("patient_id", user.user_id)
                .order("created_at")
                .execute()
            )
            return resp.data or []
        with self._lock, self._sqlite_conn() as conn:
            rows = conn.execute(
                "select * from family_profiles where patient_id = ? order by created_at",
                (user.user_id,),
            ).fetchall()
            return [dict(r) for r in rows]

    def create_family_profile(self, user: AuthenticatedUser, payload: dict[str, Any]) -> dict[str, Any]:
        self._ensure_patient(user)
        pid = str(uuid.uuid4())
        now_iso = datetime.now(timezone.utc).isoformat()
        if self._supabase is not None:
            resp = (
                self._supabase.table("family_profiles")
                .insert(
                    {
                        "id": pid,
                        "patient_id": user.user_id,
                        "full_name": payload["full_name"],
                        "relation": payload["relation"],
                        "age": payload.get("age"),
                        "blood_group": payload.get("blood_group", ""),
                        "allergies": payload.get("allergies", ""),
                    }
                )
                .execute()
            )
            return resp.data[0]
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                "insert into family_profiles (id, patient_id, full_name, relation, age, blood_group, allergies, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    pid,
                    user.user_id,
                    payload["full_name"],
                    payload["relation"],
                    payload.get("age"),
                    payload.get("blood_group", ""),
                    payload.get("allergies", ""),
                    now_iso,
                ),
            )
        return {**payload, "id": pid, "patient_id": user.user_id, "created_at": now_iso}

    def delete_family_profile(self, user: AuthenticatedUser, profile_id: str) -> None:
        if self._supabase is not None:
            self._supabase.table("family_profiles").delete().eq("id", profile_id).eq(
                "patient_id", user.user_id
            ).execute()
            return
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                "delete from family_profiles where id = ? and patient_id = ?",
                (profile_id, user.user_id),
            )

    def list_care_reminders(self, user: AuthenticatedUser) -> list[dict[str, Any]]:
        if self._supabase is not None:
            resp = (
                self._supabase.table("care_reminders")
                .select("*")
                .eq("patient_id", user.user_id)
                .order("schedule_time")
                .execute()
            )
            return resp.data or []
        with self._lock, self._sqlite_conn() as conn:
            rows = conn.execute(
                "select * from care_reminders where patient_id = ? order by schedule_time",
                (user.user_id,),
            ).fetchall()
            return [{**dict(r), "auto_refill": bool(r["auto_refill"])} for r in rows]

    def create_care_reminder(self, user: AuthenticatedUser, payload: dict[str, Any]) -> dict[str, Any]:
        self._ensure_patient(user)
        rid = str(uuid.uuid4())
        now_iso = datetime.now(timezone.utc).isoformat()
        auto_refill = bool(payload.get("auto_refill", True))
        if self._supabase is not None:
            resp = (
                self._supabase.table("care_reminders")
                .insert(
                    {
                        "id": rid,
                        "patient_id": user.user_id,
                        "medicine_name": payload["medicine_name"],
                        "condition": payload.get("condition", ""),
                        "dosage": payload.get("dosage", "1 tablet daily"),
                        "schedule_time": payload.get("schedule_time", "09:00"),
                        "auto_refill": auto_refill,
                    }
                )
                .execute()
            )
            return resp.data[0]
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                "insert into care_reminders (id, patient_id, medicine_name, condition, dosage, schedule_time, auto_refill, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    rid,
                    user.user_id,
                    payload["medicine_name"],
                    payload.get("condition", ""),
                    payload.get("dosage", "1 tablet daily"),
                    payload.get("schedule_time", "09:00"),
                    int(auto_refill),
                    now_iso,
                ),
            )
        return {
            **payload,
            "id": rid,
            "patient_id": user.user_id,
            "auto_refill": auto_refill,
            "last_taken_at": None,
            "created_at": now_iso,
        }

    def mark_reminder_taken(self, user: AuthenticatedUser, reminder_id: str) -> dict[str, Any]:
        now_iso = datetime.now(timezone.utc).isoformat()
        if self._supabase is not None:
            resp = (
                self._supabase.table("care_reminders")
                .update({"last_taken_at": now_iso})
                .eq("id", reminder_id)
                .eq("patient_id", user.user_id)
                .execute()
            )
            if not resp.data:
                raise HTTPException(status_code=404, detail="Reminder not found.")
            return resp.data[0]
        with self._lock, self._sqlite_conn() as conn:
            cur = conn.execute(
                "update care_reminders set last_taken_at = ? where id = ? and patient_id = ?",
                (now_iso, reminder_id, user.user_id),
            )
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail="Reminder not found.")
            row = conn.execute("select * from care_reminders where id = ?", (reminder_id,)).fetchone()
            return {**dict(row), "auto_refill": bool(row["auto_refill"])}

    def delete_care_reminder(self, user: AuthenticatedUser, reminder_id: str) -> None:
        if self._supabase is not None:
            self._supabase.table("care_reminders").delete().eq("id", reminder_id).eq(
                "patient_id", user.user_id
            ).execute()
            return
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                "delete from care_reminders where id = ? and patient_id = ?",
                (reminder_id, user.user_id),
            )

    def list_health_records(self, user: AuthenticatedUser) -> list[dict[str, Any]]:
        if self._supabase is not None:
            resp = (
                self._supabase.table("health_records")
                .select("*")
                .eq("patient_id", user.user_id)
                .order("created_at", desc=True)
                .execute()
            )
            return resp.data or []
        with self._lock, self._sqlite_conn() as conn:
            rows = conn.execute(
                "select * from health_records where patient_id = ? order by created_at desc",
                (user.user_id,),
            ).fetchall()
            return [{**dict(r), "consent_given": bool(r["consent_given"])} for r in rows]

    def create_health_record(self, user: AuthenticatedUser, payload: dict[str, Any]) -> dict[str, Any]:
        self._ensure_patient(user)
        rid = str(uuid.uuid4())
        now_iso = datetime.now(timezone.utc).isoformat()
        if self._supabase is not None:
            resp = (
                self._supabase.table("health_records")
                .insert(
                    {
                        "id": rid,
                        "patient_id": user.user_id,
                        "title": payload["title"],
                        "record_type": payload.get("record_type", "visit_summary"),
                        "summary": payload["summary"],
                        "consent_given": bool(payload.get("consent_given", True)),
                    }
                )
                .execute()
            )
            return resp.data[0]
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                "insert into health_records (id, patient_id, title, record_type, summary, consent_given, created_at) values (?, ?, ?, ?, ?, ?, ?)",
                (
                    rid,
                    user.user_id,
                    payload["title"],
                    payload.get("record_type", "visit_summary"),
                    payload["summary"],
                    int(bool(payload.get("consent_given", True))),
                    now_iso,
                ),
            )
        return {
            **payload,
            "id": rid,
            "patient_id": user.user_id,
            "consent_given": bool(payload.get("consent_given", True)),
            "created_at": now_iso,
        }

    def save_visit_summary(
        self, user: AuthenticatedUser, appointment_id: str, consent: bool
    ) -> dict[str, Any]:
        if not consent:
            raise HTTPException(
                status_code=400,
                detail="Patient consent is required to generate and store a consultation summary.",
            )
        appts = self.list_appointments(user)
        appt = next((a for a in appts if a["id"] == appointment_id), None)
        if not appt:
            raise HTTPException(status_code=404, detail="Appointment not found.")

        summary_text = (
            f"Consultation Summary ({appt['doctor_name']} — {appt['doctor_title']}, Token {appt['token_number']}): "
            f"Scheduled visit completed/logged for {appt['slot_time'][:16].replace('T', ' ')}. "
            f"Patient note: {appt.get('notes') or 'General follow-up'}. "
            "Next steps: follow doctor's written prescription, monitor symptoms, and dial 112 for any urgent warning signs."
        )
        if self._supabase is not None:
            self._supabase.table("appointments").update(
                {"visit_summary": summary_text, "summary_consent": True}
            ).eq("id", appointment_id).eq("patient_id", user.user_id).execute()
        else:
            with self._lock, self._sqlite_conn() as conn:
                conn.execute(
                    "update appointments set visit_summary = ?, summary_consent = 1 where id = ? and patient_id = ?",
                    (summary_text, appointment_id, user.user_id),
                )

        record = self.create_health_record(
            user,
            {
                "title": f"Visit Summary — {appt['doctor_name']}",
                "record_type": "visit_summary",
                "summary": summary_text,
                "consent_given": True,
            },
        )
        return {"appointment_id": appointment_id, "visit_summary": summary_text, "record": record}

    def list_hospitals(
        self, capability: Optional[str] = None, lat: Optional[float] = None, lng: Optional[float] = None
    ) -> list[dict[str, Any]]:
        ref_lat = lat if lat is not None else 12.9716
        ref_lng = lng if lng is not None else 77.5946
        cap = capability.strip().lower() if capability else ""
        items = []
        for h in HOSPITALS_DIRECTORY:
            if cap and cap != "all" and cap not in h["capabilities"]:
                continue
            items.append({**h, "distance_km": _haversine_km(ref_lat, ref_lng, h["latitude"], h["longitude"])})
        items.sort(key=lambda x: x["distance_km"])
        return items

    def list_blood_banks(
        self, blood_group: Optional[str] = None, lat: Optional[float] = None, lng: Optional[float] = None
    ) -> list[dict[str, Any]]:
        ref_lat = lat if lat is not None else 12.9716
        ref_lng = lng if lng is not None else 77.5946
        bg = (blood_group or "").strip().upper()
        # Handle unencoded '+' decoded as space in query strings (e.g. "O+")
        if bg in ("O", "A", "B", "AB") and blood_group and " " in blood_group:
            bg = f"{bg}+"
        items = []
        for b in BLOOD_BANKS_DIRECTORY:
            if bg and bg != "ALL" and bg not in b["available_groups"]:
                continue
            items.append({**b, "distance_km": _haversine_km(ref_lat, ref_lng, b["latitude"], b["longitude"])})
        items.sort(key=lambda x: x["distance_km"])
        return items
