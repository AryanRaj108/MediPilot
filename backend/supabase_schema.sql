-- =============================================================================
-- MediPilot Database Schema, RLS Policies, Atomic Booking RPC, Trigger & Seed
-- Run this complete script in Supabase SQL Editor -> New query.
-- Also create a PRIVATE storage bucket named exactly: prescriptions
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Enums
-- -----------------------------------------------------------------------------
do $$ begin
  create type appointment_status as enum ('confirmed', 'cancelled', 'completed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type order_status as enum (
    'placed',
    'pending_prescription',
    'rejected',
    'out_for_delivery',
    'delivered',
    'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type prescription_status as enum ('pending_review', 'verified', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type ambulance_emergency_type as enum ('cardiac', 'accident', 'maternity', 'general');
exception when duplicate_object then null; end $$;

do $$ begin
  create type ambulance_status as enum ('dispatched', 'en_route', 'arrived', 'completed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type staff_role_type as enum ('pharmacist', 'admin');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 2. Tables
-- -----------------------------------------------------------------------------
create table if not exists public.patients (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  created_at timestamptz not null default now()
);

-- Ensure phone stays nullable for first Google OAuth sign-in
alter table public.patients alter column phone drop not null;

create table if not exists public.staff_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role staff_role_type not null default 'pharmacist',
  license_number text,
  created_at timestamptz not null default now()
);

create table if not exists public.doctors (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  specialty text not null,
  title text not null,
  experience_years integer not null check (experience_years >= 0),
  rating numeric(2,1) not null check (rating >= 0 and rating <= 5),
  consultation_fee integer not null check (consultation_fee >= 0),
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.doctors add column if not exists avatar_url text;

create table if not exists public.doctor_slots (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  slot_time timestamptz not null,
  is_booked boolean not null default false,
  unique (doctor_id, slot_time)
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  slot_id uuid not null unique references public.doctor_slots(id) on delete restrict,
  notes text not null default '',
  status appointment_status not null default 'confirmed',
  created_at timestamptz not null default now()
);

create table if not exists public.medicines (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  pack text not null,
  category text not null,
  price integer not null check (price >= 0),
  requires_prescription boolean not null default false,
  image_url text,
  created_at timestamptz not null default now()
);

alter table public.medicines add column if not exists image_url text;

create table if not exists public.pharmacy_orders (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  delivery_address text not null,
  total_amount integer not null check (total_amount >= 0),
  status order_status not null default 'placed',
  eta_minutes integer not null default 35,
  created_at timestamptz not null default now()
);

create table if not exists public.pharmacy_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.pharmacy_orders(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price integer not null check (unit_price >= 0)
);

create table if not exists public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  order_id uuid not null references public.pharmacy_orders(id) on delete cascade,
  storage_path text not null,
  original_filename text not null,
  mime_type text not null,
  status prescription_status not null default 'pending_review',
  rejection_reason text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ambulance_requests (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  emergency_type ambulance_emergency_type not null,
  pickup_address text not null,
  latitude double precision,
  longitude double precision,
  vehicle_number text not null,
  driver_name text not null,
  eta_minutes integer not null default 8,
  status ambulance_status not null default 'dispatched',
  created_at timestamptz not null default now()
);

create table if not exists public.oauth_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  encrypted_access_token text not null,
  encrypted_refresh_token text,
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

-- -----------------------------------------------------------------------------
-- 3. Row Level Security (RLS)
-- -----------------------------------------------------------------------------
alter table public.patients enable row level security;
alter table public.staff_roles enable row level security;
alter table public.doctors enable row level security;
alter table public.doctor_slots enable row level security;
alter table public.appointments enable row level security;
alter table public.medicines enable row level security;
alter table public.pharmacy_orders enable row level security;
alter table public.pharmacy_order_items enable row level security;
alter table public.prescriptions enable row level security;
alter table public.ambulance_requests enable row level security;
alter table public.oauth_tokens enable row level security;

-- Public read catalogs
drop policy if exists "doctors_public_read" on public.doctors;
create policy "doctors_public_read" on public.doctors for select using (true);

drop policy if exists "slots_public_read" on public.doctor_slots;
create policy "slots_public_read" on public.doctor_slots for select using (true);

drop policy if exists "medicines_public_read" on public.medicines;
create policy "medicines_public_read" on public.medicines for select using (true);

-- Patient-scoped policies
drop policy if exists "patients_own_select" on public.patients;
create policy "patients_own_select" on public.patients for select using (auth.uid() = id);

drop policy if exists "patients_own_update" on public.patients;
create policy "patients_own_update" on public.patients for update using (auth.uid() = id);

drop policy if exists "appointments_own_all" on public.appointments;
create policy "appointments_own_all" on public.appointments
  for all using (auth.uid() = patient_id) with check (auth.uid() = patient_id);

drop policy if exists "orders_own_all" on public.pharmacy_orders;
create policy "orders_own_all" on public.pharmacy_orders
  for all using (auth.uid() = patient_id) with check (auth.uid() = patient_id);

drop policy if exists "order_items_own_select" on public.pharmacy_order_items;
create policy "order_items_own_select" on public.pharmacy_order_items
  for select using (
    exists (
      select 1 from public.pharmacy_orders o
      where o.id = order_id and o.patient_id = auth.uid()
    )
  );

drop policy if exists "prescriptions_own_select" on public.prescriptions;
create policy "prescriptions_own_select" on public.prescriptions
  for select using (
    auth.uid() = patient_id
    or exists (
      select 1 from public.staff_roles sr
      where sr.user_id = auth.uid() and sr.role in ('pharmacist', 'admin')
    )
  );

drop policy if exists "prescriptions_own_insert" on public.prescriptions;
create policy "prescriptions_own_insert" on public.prescriptions
  for insert with check (auth.uid() = patient_id);

drop policy if exists "ambulance_own_all" on public.ambulance_requests;
create policy "ambulance_own_all" on public.ambulance_requests
  for all using (auth.uid() = patient_id) with check (auth.uid() = patient_id);

drop policy if exists "staff_roles_own_select" on public.staff_roles;
create policy "staff_roles_own_select" on public.staff_roles
  for select using (auth.uid() = user_id);

drop policy if exists "oauth_tokens_own_all" on public.oauth_tokens;
create policy "oauth_tokens_own_all" on public.oauth_tokens
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 4. Atomic Appointment Booking RPC (prevents double-booking race conditions)
-- -----------------------------------------------------------------------------
create or replace function public.book_appointment_atomic(
  p_patient_id uuid,
  p_slot_id uuid,
  p_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid;
  v_slot_time timestamptz;
  v_appointment_id uuid;
begin
  update public.doctor_slots
  set is_booked = true
  where id = p_slot_id and is_booked = false
  returning doctor_id, slot_time into v_doctor_id, v_slot_time;

  if not found then
    return jsonb_build_object('error', 'slot_unavailable');
  end if;

  insert into public.appointments (patient_id, doctor_id, slot_id, notes, status)
  values (p_patient_id, v_doctor_id, p_slot_id, coalesce(p_notes, ''), 'confirmed')
  returning id into v_appointment_id;

  return jsonb_build_object(
    'id', v_appointment_id,
    'doctor_id', v_doctor_id,
    'slot_id', p_slot_id,
    'slot_time', v_slot_time,
    'status', 'confirmed'
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Signup Trigger (auto-create patients row on first login)
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.patients (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email, 'Patient'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 6. Seed Data (Appendix A)
-- -----------------------------------------------------------------------------
insert into public.doctors (name, specialty, title, experience_years, rating, consultation_fee, avatar_url) values
  ('Dr. Ananya Rao',  'general',    'General Physician',  12, 4.8, 400, '/doctors/dr-ananya.jpg'),
  ('Dr. Karan Mehta', 'cardiology', 'Cardiologist',       18, 4.9, 900, '/doctors/dr-karan.jpg'),
  ('Dr. Simran Kaur', 'pediatrics', 'Pediatrician',        9, 4.7, 500, '/doctors/dr-simran.jpg'),
  ('Dr. Rohan Verma', 'ortho',      'Orthopedic Surgeon', 15, 4.6, 800, '/doctors/dr-rohan.jpg'),
  ('Dr. Neha Kapoor', 'derma',      'Dermatologist',       7, 4.8, 600, '/doctors/dr-neha.jpg'),
  ('Dr. Arvind Nair', 'eye',        'Ophthalmologist',    20, 4.9, 700, '/doctors/dr-arvind.jpg')
on conflict (name) do update set avatar_url = excluded.avatar_url;

insert into public.medicines (name, pack, category, price, requires_prescription, image_url) values
  ('Paracetamol 500mg',                 'Strip of 10',   'Fever & Pain', 25,  false, '/medicines/pain-tablets.jpg'),
  ('Cetirizine 10mg',                   'Strip of 10',   'Allergy',      18,  false, '/medicines/allergy-tablets.svg'),
  ('ORS Sachets',                       'Pack of 5',     'Hydration',    45,  false, '/medicines/ors-lozenges.svg'),
  ('Azithromycin 500mg',                'Strip of 3',    'Antibiotic',   96,  true,  '/medicines/antibiotic-pack.jpg'),
  ('Vitamin D3 Drops',                  '15ml bottle',   'Supplements',  140, false, '/medicines/drops-spray.svg'),
  ('Digital Thermometer',               '1 unit',        'Devices',      220, false, '/medicines/thermometer.svg'),
  ('Pantoprazole 40mg',                 'Strip of 10',   'Digestive',    60,  true,  '/medicines/digestive-caps.svg'),
  ('N95 Mask',                          'Pack of 5',     'Safety',       150, false, '/medicines/n95-mask.svg'),
  ('Ibuprofen 400mg',                   'Strip of 15',   'Fever & Pain', 38,  false, '/medicines/pain-tablets.jpg'),
  ('Diclofenac Pain Gel 30g',           '30g tube',      'Pain Relief',  95,  false, '/medicines/ointment-tube.svg'),
  ('Dextromethorphan Cough Syrup',      '100ml bottle',  'Cold & Cough', 110, false, '/medicines/cough-syrup.svg'),
  ('Ambroxol Expectorant Syrup',        '100ml bottle',  'Cold & Cough', 125, false, '/medicines/cough-syrup.svg'),
  ('Oxymetazoline Nasal Spray',         '10ml spray',    'Cold & Cough', 85,  false, '/medicines/drops-spray.svg'),
  ('Strepsils Throat Lozenges',         'Pack of 24',    'Cold & Cough', 65,  false, '/medicines/ors-lozenges.svg'),
  ('Loratadine 10mg',                   'Strip of 10',   'Allergy',      42,  false, '/medicines/allergy-tablets.svg'),
  ('Omeprazole 20mg',                   'Strip of 15',   'Digestive',    58,  false, '/medicines/digestive-caps.svg'),
  ('Antacid Mint Gel',                  '200ml bottle',  'Digestive',    115, false, '/medicines/cough-syrup.svg'),
  ('Loperamide 2mg',                    'Strip of 10',   'Digestive',    32,  false, '/medicines/digestive-caps.svg'),
  ('Ondansetron 4mg',                   'Strip of 10',   'Digestive',    54,  true,  '/medicines/allergy-tablets.svg'),
  ('Amoxicillin 500mg',                 'Strip of 10',   'Antibiotic',   112, true,  '/medicines/antibiotic-pack.jpg'),
  ('Carboxymethylcellulose Eye Drops',  '10ml vial',     'Eye Care',     145, false, '/medicines/drops-spray.svg'),
  ('Calamine Soothing Lotion',          '100ml bottle',  'Skin Care',    90,  false, '/medicines/ointment-tube.svg'),
  ('Povidone-Iodine Antiseptic 100ml',  '100ml bottle',  'First Aid',    78,  false, '/medicines/first-aid.svg'),
  ('Adhesive Bandages Assorted',        'Box of 30',     'First Aid',    60,  false, '/medicines/first-aid.svg'),
  ('Mupirocin Ointment 2%',             '5g tube',       'Skin Care',    135, true,  '/medicines/ointment-tube.svg'),
  ('B-Complex + Zinc Capsules',         'Strip of 15',   'Supplements',  88,  false, '/medicines/supplements.svg'),
  ('Calcium + Vitamin D3 Tablets',      'Bottle of 30',  'Supplements',  185, false, '/medicines/supplements.svg'),
  ('Salbutamol Inhaler 100mcg',         '200 MDI doses', 'Respiratory',  165, true,  '/medicines/inhaler.svg')
on conflict (name) do update set image_url = excluded.image_url;

-- Hourly slots, 9:00-16:00, for the next 7 days, for every doctor
insert into public.doctor_slots (doctor_id, slot_time)
select d.id,
       (date_trunc('day', now()) + make_interval(days => dd, hours => h))
from public.doctors d, generate_series(1, 7) as dd, generate_series(9, 16) as h
on conflict (doctor_id, slot_time) do nothing;


-- -----------------------------------------------------------------------------
-- 7. Extended Care Features (Medical ID, Family Profiles, Reminders, Records)
-- -----------------------------------------------------------------------------
alter table public.appointments add column if not exists token_number text;
alter table public.appointments add column if not exists delay_minutes integer not null default 0;
alter table public.appointments add column if not exists visit_summary text;
alter table public.appointments add column if not exists summary_consent boolean not null default false;
alter table public.prescriptions add column if not exists conflict_flags jsonb not null default '[]'::jsonb;

create table if not exists public.medical_ids (
  patient_id uuid primary key references public.patients(id) on delete cascade,
  blood_group text not null default '',
  allergies text not null default '',
  conditions text not null default '',
  current_medicines text not null default '',
  emergency_contacts jsonb not null default '[]'::jsonb,
  abha_id text not null default '',
  share_token text not null unique,
  updated_at timestamptz not null default now()
);

create table if not exists public.family_profiles (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  full_name text not null,
  relation text not null,
  age integer,
  blood_group text not null default '',
  allergies text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.care_reminders (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  medicine_name text not null,
  condition text not null default '',
  dosage text not null default '1 tablet daily',
  schedule_time text not null default '09:00',
  auto_refill boolean not null default true,
  last_taken_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.health_records (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  title text not null,
  record_type text not null default 'visit_summary',
  summary text not null,
  consent_given boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.medical_ids enable row level security;
alter table public.family_profiles enable row level security;
alter table public.care_reminders enable row level security;
alter table public.health_records enable row level security;

drop policy if exists "medical_ids_own_all" on public.medical_ids;
create policy "medical_ids_own_all" on public.medical_ids
  for all using (auth.uid() = patient_id) with check (auth.uid() = patient_id);

drop policy if exists "family_profiles_own_all" on public.family_profiles;
create policy "family_profiles_own_all" on public.family_profiles
  for all using (auth.uid() = patient_id) with check (auth.uid() = patient_id);

drop policy if exists "care_reminders_own_all" on public.care_reminders;
create policy "care_reminders_own_all" on public.care_reminders
  for all using (auth.uid() = patient_id) with check (auth.uid() = patient_id);

drop policy if exists "health_records_own_all" on public.health_records;
create policy "health_records_own_all" on public.health_records
  for all using (auth.uid() = patient_id) with check (auth.uid() = patient_id);
