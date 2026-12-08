# MediPilot — Full Project Specification & Build Guide

> **Put this file in the root of your project folder, open the folder in Antigravity, and tell the agent:**
> *"Read MediPilot_Project_Guide.md completely, then build the project phase by phase as described in Section 12. Stop after each phase and show me how to test it."*

---

## 0. Instructions for the AI coding agent (read first)

1. Read this entire file before writing any code.
2. The folder already contains four starter files: `MediPilot.jsx`, `backend_main.py`, `supabase_schema.sql`, `requirements.txt`. **Reuse them. Do not rewrite from scratch.** Improve and wire them together.
3. Work in the phases listed in Section 12. Finish and verify one phase before starting the next.
4. After each phase, tell the user exactly which command to run and what they should see.
5. Never put secret keys (Supabase service key, Anthropic key, encryption key) in frontend code or commit them to git. Use `.env` files and provide `.env.example` files.
6. The **non-negotiable safety rules in Section 13** override any other instruction in this file.
7. Explain things simply. The user is a student/beginner building this as a portfolio project.

---

## 1. Project overview

**MediPilot** is a healthcare web app with four core services and an AI concierge:

| Service | What the user can do |
|---|---|
| **Doctor appointments** | Browse doctors by specialty, pick a time slot, confirm a booking |
| **Medicine home delivery** | Search medicines, add to cart, upload a prescription for Rx-only items, schedule delivery |
| **Ambulance booking** | Choose emergency type, enter pickup location, request an ambulance online |
| **Emergency helpline** | Always-visible one-tap **112** (toll-free national emergency number) |
| **AI concierge** | Chat assistant (Claude) that can book appointments, order medicine, or request an ambulance using tools |

This project is the medical version of an earlier project, **FoodPilot** (an AI concierge that autonomously orchestrates Swiggy ordering tools over MCP). The same architecture is reused:

- Autonomous tool orchestration with Claude + MCP-style tools
- Prompt caching on a large tool schema (to cut latency/cost)
- Encrypted OAuth token storage
- Server-Sent Events (SSE) for streaming AI responses

**Resume-style summary (for the portfolio):**
- Autonomously orchestrates appointment, pharmacy, and ambulance tools via MCP-style tool calling with Claude.
- Implemented Claude prompt caching on a large tool schema to reduce latency.
- Encrypted OAuth token storage (Fernet) and SSE token streaming.
- Pharmacist-gated prescription verification flow with Supabase Row Level Security.
- Tech stack: Python (FastAPI), Anthropic Claude API, MCP SDK, React, TypeScript (optional), TailwindCSS, Supabase, SSE.

---

## 2. Features (complete list)

### Patient-facing
- Google sign-in (Supabase Auth)
- Home dashboard with quick actions and specialty directory
- **Appointments:** specialty filter, doctor cards (rating, experience, fee), time-slot picker, booking confirmation, "my appointments" list
- **Medicines:** search, category display, cart with quantity steppers, delivery address, ETA, order status tracking
- **Prescriptions:** Rx badge on restricted medicines, upload photo/PDF, status = Uploaded → Pending pharmacist review → Verified / Rejected (with reason). Checkout is blocked until verified.
- **Ambulance:** 4 types (cardiac, accident, maternity, general), pickup location (text + optional GPS), dispatch confirmation card (ETA, vehicle, driver), status updates
- **Emergency:** red persistent bar + nav button, `tel:112` link, always visible on every screen, also repeated on the ambulance confirmation screen
- **AI concierge:** floating chat, streamed answers, can trigger actions via tools; any emergency language → immediately tells the user to call 112

### Staff-facing (Phase 6, optional)
- Pharmacist review page: list `pending_review` prescriptions, view file via signed URL, approve/reject with reason

---

## 3. Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite, Tailwind CSS v4, lucide-react icons (TypeScript optional later) |
| Backend | Python 3.11+, FastAPI, Uvicorn |
| Database / Auth / Storage | Supabase (Postgres, Auth with Google, Storage, Row Level Security) |
| AI | Anthropic Claude API (tool use + prompt caching + streaming) |
| Tools protocol | MCP SDK (optional Phase 5b) or direct Claude tool-use |
| Streaming | Server-Sent Events (SSE) |
| Security | Fernet encryption for OAuth tokens, JWT verification, RLS |

---

## 4. Target folder structure

```
medipilot/
├── MediPilot_Project_Guide.md        <- this file
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   ├── .env.example
│   └── src/
│       ├── main.jsx
│       ├── index.css                 <- contains only: @import "tailwindcss";
│       ├── App.jsx                   <- from MediPilot.jsx
│       └── lib/
│           ├── supabase.js           <- Supabase client (anon key)
│           └── api.js                <- fetch wrapper that adds the JWT
└── backend/
    ├── backend_main.py
    ├── requirements.txt
    ├── .env.example
    └── supabase_schema.sql
```

If the four starter files are loose in the root folder, the agent should create `frontend/` and `backend/` and move them accordingly.

---

## 5. Starter files already provided — what each does and its status

| File | Purpose | Status |
|---|---|---|
| `MediPilot.jsx` | Complete UI: home, appointments, medicines (with prescription flow), ambulance, 112 bar, chat widget | **Demo only** — uses local state and fake data, does not call the backend yet |
| `backend_main.py` | FastAPI app with Supabase calls, JWT auth, prescription upload/review, ambulance request, Fernet token storage, SSE chat stub | Mostly real; Claude call is commented out; some gaps listed in Section 14 |
| `supabase_schema.sql` | Tables, enums, RLS policies, storage-bucket notes | Ready to run; needs seed data (Appendix A) |
| `requirements.txt` | Pinned Python dependencies | Needs `python-dotenv` added and `anthropic` upgraded |

---

## 6. Design system (keep consistent)

Concept: **calm clinical blue-grey with one loud emergency red.** Red is used *only* for emergency/ambulance/112/Rx warnings. Everything else is teal and navy.

| Token | Hex | Use |
|---|---|---|
| Page background | `#EDF3F3` | App background |
| Surface | `#FFFFFF` | Cards |
| Ink navy | `#0B2545` | Headings, primary text, selected states |
| Muted text | `#425466` / `#6B7A8F` | Body / secondary |
| Brand teal | `#0E7C7B` | Primary buttons, success states |
| Teal tint | `#CFE8E7` | Icon circles, avatar backgrounds |
| Emergency red | `#D7263D` (hover `#c11f34`) | 112 bar, ambulance, Rx badge |
| Border | `#D7E4E4` | Card rings/dividers |

- **Fonts:** Archivo (weights 700–900) for headings/numbers, Inter (400–700) for body. Loaded from Google Fonts.
- **Shape:** rounded-xl/2xl cards with a 1px ring, soft shadows, rounded-full pills for filters.
- **Motion:** one entrance animation on the home screen, small hover lifts, toast slide-in. No heavy animation.
- **Accessibility:** visible focus rings (`:focus-visible`), buttons have labels, tap targets ≥ 36px, color is never the only signal.
- **Mobile first:** nav collapses to a horizontal scroll tab bar under `md`.

---

## 7. Frontend specification

### Screens (state-based tabs in the starter; migrate to React Router in Phase 4)
1. **Home** — hero, 3 quick-action buttons, stats strip (8 min dispatch, 112, 35 min delivery), specialty grid
2. **Book** — filter chips, doctor cards, slot buttons, confirm button
3. **Medicines** — search, medicine grid with Rx badges, cart panel, address field, prescription upload block, schedule-delivery button
4. **Ambulance** — emergency-type cards, pickup input, "Request ambulance" + "Call 112 now", dispatched confirmation screen
5. **Login** (new) — "Continue with Google" button
6. **My Orders / My Appointments** (new) — lists from backend
7. **Chat concierge** — floating button, panel, quick-reply chips

### Persistent UI (every screen)
- Red top strip: "Medical emergency? Call 112 — toll-free, 24/7" → `<a href="tel:112">`
- Red "Call 112" button in the nav
- Footer disclaimer: *"MediPilot is a product prototype. In a genuine emergency, always dial 112 directly."*

### Constraints
- Do not use HTML `<form>` submit patterns that reload the page; use controlled inputs + click handlers.
- Secret keys never go in the frontend. Only `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL`.

---

## 8. Backend specification

Base URL (local): `http://127.0.0.1:8000` · Interactive docs: `/docs`
Auth: every patient endpoint expects `Authorization: Bearer <Supabase JWT>`.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | Health check |
| GET | `/emergency/number` | none | Returns `112` |
| GET | `/doctors?specialty=` | none | Doctors + their slots |
| POST | `/appointments/book` | patient | Book a slot |
| GET | `/appointments` | patient | My appointments |
| GET | `/medicines?search=` | none | Medicine catalog |
| POST | `/pharmacy/order` | patient | Create order (auto-flags `pending_prescription` if any Rx item) |
| GET | `/pharmacy/order/{id}/status` | patient | Order status |
| POST | `/prescriptions/upload?order_id=` | patient | Upload file → private storage bucket → `pending_review` |
| GET | `/prescriptions/{id}/status` | patient | Prescription status |
| POST | `/prescriptions/{id}/review` | **pharmacist only** | Approve/reject; approval moves order to `placed` |
| POST | `/ambulance/request` | patient | Create dispatch record; always returns `emergency_fallback: "112"` |
| POST | `/chat/stream` | patient | SSE stream of Claude's reply and tool results |

### AI concierge design
- System prompt: concierge role + "for any life-threatening language, tell the user to call 112 immediately".
- Tools: `book_appointment`, `order_medicine`, `request_ambulance`, (add) `search_doctors`, `search_medicines`.
- **Prompt caching:** mark the system prompt + tool schema with `cache_control: {"type": "ephemeral"}`.
- **Streaming:** emit `data: {"token": "..."}` lines, `data: {"tool_result": {...}}` for tool outcomes, and `event: done` at the end.
- **Model:** read from env var `CLAUDE_MODEL` (check Anthropic docs for the current recommended Sonnet model name; do not hard-code an old one).

---

## 9. Database

Full schema is in `supabase_schema.sql`. Tables:

`patients`, `doctors`, `doctor_slots`, `appointments`, `medicines`, `pharmacy_orders`, `pharmacy_order_items`, `prescriptions`, `ambulance_requests`, `oauth_tokens`

- Enums: `appointment_status`, `order_status`, `prescription_status`, `ambulance_emergency_type`, `ambulance_status`
- Row Level Security: patients see only their own rows; doctors/slots/medicines are public read
- Storage: private bucket named exactly `prescriptions` (never public)

**Required additions (agent should do these):**
1. Seed data → Appendix A
2. Auto-create a `patients` row on first login (Postgres trigger on `auth.users`) and make `patients.phone` nullable (or add a "complete your profile" screen), otherwise first sign-in will fail on the `NOT NULL` constraint.

---

## 10. Environment variables

### `backend/.env`
```
SUPABASE_URL=https://YOUR-PROJECT-ID.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key        # SECRET, backend only
SUPABASE_JWT_SECRET=your-jwt-secret               # Project Settings -> API
ANTHROPIC_API_KEY=sk-ant-...
CLAUDE_MODEL=claude-sonnet-5-5
TOKEN_ENCRYPTION_KEY=generate-with-command-below
FRONTEND_ORIGIN=http://localhost:5173
```
Generate the encryption key:
```
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

### `frontend/.env`
```
VITE_SUPABASE_URL=https://YOUR-PROJECT-ID.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key       # safe for frontend
VITE_API_URL=http://127.0.0.1:8000
```

Provide `.env.example` files with blank values and add `.env` to `.gitignore`.

---

## 11. Setup and run — step by step (beginner friendly)

### 11.1 Install tools (once)
1. **Node.js LTS** → https://nodejs.org. Check: `node -v` and `npm -v`.
2. **Python 3.11+** → https://python.org/downloads. On Windows tick **"Add Python to PATH"**. Check: `python --version`.
3. **VS Code** (optional, Antigravity already works as the editor).

### 11.2 Frontend
```
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm install lucide-react tailwindcss @tailwindcss/vite @supabase/supabase-js
```
`vite.config.js`:
```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({ plugins: [react(), tailwindcss()] })
```
`src/index.css` → only this line:
```css
@import "tailwindcss";
```
Copy `MediPilot.jsx` to `src/App.jsx` (delete the default one). Make sure `src/main.jsx` imports `./index.css` and `./App.jsx`.

Run:
```
npm run dev
```
Open the printed link (usually http://localhost:5173). **If there is no styling, Tailwind is not wired correctly.**

### 11.3 Supabase
1. Create a free project at https://supabase.com (save the DB password).
2. **SQL Editor → New query** → paste all of `supabase_schema.sql` → Run. Then run Appendix A (seed + trigger).
3. **Storage → New bucket** → name `prescriptions` → keep it **private**.
4. **Project Settings → API:** copy Project URL, `anon` key, `service_role` key, and JWT secret into the two `.env` files.
5. **Authentication → Providers → Google:** enable it. You must create an OAuth client in Google Cloud Console and paste its Client ID/Secret; set the redirect URL Supabase shows you. Add `http://localhost:5173` to Supabase **Auth → URL Configuration → Site URL / Redirect URLs**.

### 11.4 Backend
```
cd backend
python -m venv venv
```
Activate:
- Windows PowerShell: `venv\Scripts\Activate.ps1` (if blocked: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`)
- Windows cmd: `venv\Scripts\activate.bat`
- Mac/Linux: `source venv/bin/activate`

You should see `(venv)` in the prompt. Then:
```
pip install -r requirements.txt
pip install python-dotenv
```
Add at the very top of `backend_main.py`:
```python
from dotenv import load_dotenv
load_dotenv()
```
Run:
```
uvicorn backend_main:app --reload
```
Test: http://127.0.0.1:8000/health → `{"status":"ok"}` and http://127.0.0.1:8000/docs for the interactive API page.

### 11.5 Run both together
Two terminals: one in `backend/` (uvicorn), one in `frontend/` (`npm run dev`).

---

## 12. Build phases (agent checklist)

### Phase 0 — Scaffold
- [ ] Create `frontend/` and `backend/`, move starter files, create `.env.example` files and `.gitignore`
- [ ] Add `python-dotenv` to `requirements.txt`, upgrade `anthropic` to the latest release
- **Test:** folder structure matches Section 4

### Phase 1 — Frontend runs standalone
- [ ] Vite + Tailwind + lucide-react installed; `App.jsx` = `MediPilot.jsx`
- **Test:** `npm run dev` shows styled MediPilot; all 4 tabs, chat widget, Rx upload flow, and 112 links work

### Phase 2 — Supabase
- [ ] Run schema + Appendix A seed + trigger; create `prescriptions` bucket; enable Google provider
- **Test:** Table Editor shows 6 doctors, 8 medicines, many `doctor_slots`

### Phase 3 — Backend runs
- [ ] `.env` filled, `load_dotenv()` added, server starts
- [ ] Fix known gaps from Section 14 (atomic booking, reviewer role check, `.single()` error handling)
- **Test:** `/health` ok; `/doctors` returns seeded doctors; `/medicines` returns catalog

### Phase 4 — Wire frontend to backend
- [ ] `lib/supabase.js` (client), `lib/api.js` (adds `Authorization: Bearer <session.access_token>`)
- [ ] Login screen with `supabase.auth.signInWithOAuth({ provider: 'google' })`
- [ ] Replace hard-coded `DOCTORS` and `MEDICINES` with API calls
- [ ] Booking → `POST /appointments/book` with a real `slot_id`; show My Appointments
- [ ] Checkout → `POST /pharmacy/order`; Rx items → `POST /prescriptions/upload`; **poll** `/prescriptions/{id}/status` every few seconds
- [ ] **Delete the fake auto-verify timers** in `uploadPrescription` (they exist only for the demo)
- [ ] Ambulance → `POST /ambulance/request`; keep the 112 button visible
- **Test:** sign in with Google, book a real slot, see it in Supabase Table Editor

### Phase 5 — AI concierge
- [ ] Uncomment and finish `stream_claude_response` with real Anthropic streaming, tool use loop (send tool results back to Claude until it finishes), prompt caching, model from `CLAUDE_MODEL`
- [ ] Frontend: read the SSE stream via `fetch` + `ReadableStream` (EventSource cannot send auth headers), render tokens as they arrive, show tool results as small status chips
- [ ] Resolve medicine names to ids in the `order_medicine` tool (use `search_medicines`)
- [ ] 5b (optional): expose the three services as an MCP server using the MCP Python SDK and have the agent call tools through it
- **Test:** "book a cardiologist tomorrow morning" → Claude calls tools → appointment appears in the database

### Phase 6 — Hardening and extras
- [ ] Pharmacist role + simple reviewer page with signed URLs for viewing prescriptions
- [ ] Rate limiting on upload and chat endpoints; file type/size validation (images + PDF, max ~5 MB)
- [ ] Input validation, error toasts, loading skeletons
- [ ] Deploy: frontend on Vercel, backend on Render/Railway/Fly.io; update `FRONTEND_ORIGIN` and redirect URLs
- [ ] (Optional) migrate to TypeScript and React Router

---

## 13. Safety, legal and compliance rules (non-negotiable)

1. **112 must always be one tap away** on every screen, and shown next to every in-app ambulance flow. The app must never be the only path to emergency help.
2. **Never auto-approve a prescription.** Only a licensed pharmacist's explicit review may move a prescription to `verified`. The frontend demo timers are for design preview only and must be removed before real use.
3. **The ambulance dispatch in this repo is simulated** (fixed vehicle/driver/ETA). A real service needs an integration with a licensed dispatch/telematics provider or local emergency-response partner. Do not launch it to the public with fake data.
4. **The AI concierge must not diagnose or give treatment advice.** It books, orders, and routes. For anything urgent it says: call 112.
5. **Health data is sensitive.** Keep the prescriptions bucket private, use signed URLs, keep RLS on, never log prescription contents, encrypt tokens, and never expose the service-role key.
6. **Regulation:** online medicine sales, telemedicine, and health-data handling are regulated (in India, e.g. the Drugs and Cosmetics Act/Rules, Telemedicine Practice Guidelines, and the Digital Personal Data Protection Act, 2023). Rules change, so verify current requirements with a qualified legal professional before any real launch.
7. Keep the visible disclaimer that this is a prototype until the above are addressed.

---

## 14. Known gaps in the starter code (agent should fix)

1. **Booking race condition:** `book_appointment` checks `is_booked` then updates it as two steps. Make it atomic (a Postgres function/RPC, or an `update ... where is_booked = false` and check that a row changed).
2. **Reviewer endpoint uses patient auth.** Add a role check (e.g., a `staff_roles` table or a custom JWT claim) so only pharmacists can call `/prescriptions/{id}/review`.
3. **`.single()` throws** when no row exists; handle it and return 404 cleanly (or use `.maybe_single()`).
4. **`order_medicine` tool** needs medicine-name → id resolution.
5. **Upload validation:** check content type and size, sanitize `file.filename`.
6. **CORS:** only the real frontend origin in production.
7. **Frontend prescription flow is simulated** (see Rule 2 above).
8. **`anthropic==0.34.2` is old;** upgrade to the latest release so prompt caching and current model names are supported.
9. **Patient row creation / NOT NULL phone** (Section 9).

---

## 15. Troubleshooting

| Problem | Fix |
|---|---|
| `npm: command not found` | Reinstall Node.js, restart the terminal |
| Frontend has no styling | Check `vite.config.js` plugin and `@import "tailwindcss";` in `src/index.css` |
| `ModuleNotFoundError` | venv not activated (no `(venv)` in the prompt) |
| `KeyError: 'SUPABASE_URL'` | `.env` missing or `load_dotenv()` not at the top of `backend_main.py` |
| PowerShell blocks venv activation | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| CORS error in browser console | `FRONTEND_ORIGIN` must exactly match the frontend URL |
| 401 from backend | Frontend not sending the `Authorization` header, or wrong `SUPABASE_JWT_SECRET` |
| SQL "already exists" error | Schema was run before; drop tables or ignore if it already succeeded |
| Google login redirect error | Add the frontend URL to Supabase Auth → URL Configuration |
| Upload fails | Bucket name must be exactly `prescriptions` |

---

## 16. Starter prompt to paste into Antigravity

> I'm building MediPilot, a medical appointment + medicine delivery + ambulance booking web app with an AI concierge. Everything is described in `MediPilot_Project_Guide.md` in this folder. The folder also contains my starter files: `MediPilot.jsx`, `backend_main.py`, `supabase_schema.sql`, `requirements.txt`.
>
> Read the guide fully. Then do Phase 0 and Phase 1 only, and tell me exactly how to run and test it. After I confirm it works, continue to the next phase. Follow the safety rules in Section 13 at all times. I'm a beginner, so explain each step in plain language.

---

## Appendix A — Seed data and signup trigger (run in Supabase SQL Editor after the schema)

```sql
-- 1) Make phone optional so first Google sign-in doesn't fail
alter table patients alter column phone drop not null;

-- 2) Auto-create a patients row when someone signs up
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

-- 3) Doctors (specialty ids match the frontend filters)
insert into doctors (name, specialty, title, experience_years, rating, consultation_fee) values
  ('Dr. Ananya Rao',  'general',    'General Physician',  12, 4.8, 400),
  ('Dr. Karan Mehta', 'cardiology', 'Cardiologist',       18, 4.9, 900),
  ('Dr. Simran Kaur', 'pediatrics', 'Pediatrician',        9, 4.7, 500),
  ('Dr. Rohan Verma', 'ortho',      'Orthopedic Surgeon', 15, 4.6, 800),
  ('Dr. Neha Kapoor', 'derma',      'Dermatologist',       7, 4.8, 600),
  ('Dr. Arvind Nair', 'eye',        'Ophthalmologist',    20, 4.9, 700);

-- 4) Medicines
insert into medicines (name, pack, category, price, requires_prescription) values
  ('Paracetamol 500mg',   'Strip of 10', 'Fever & Pain', 25,  false),
  ('Cetirizine 10mg',     'Strip of 10', 'Allergy',      18,  false),
  ('ORS Sachets',         'Pack of 5',   'Hydration',    45,  false),
  ('Azithromycin 500mg',  'Strip of 3',  'Antibiotic',   96,  true),
  ('Vitamin D3 Drops',    '15ml bottle', 'Supplements',  140, false),
  ('Digital Thermometer', '1 unit',      'Devices',      220, false),
  ('Pantoprazole 40mg',   'Strip of 10', 'Digestive',    60,  true),
  ('N95 Mask',            'Pack of 5',   'Safety',       150, false);

-- 5) Hourly slots, 9:00-16:00, for the next 7 days, for every doctor
insert into doctor_slots (doctor_id, slot_time)
select d.id,
       (date_trunc('day', now()) + make_interval(days => dd, hours => h))
from doctors d, generate_series(1, 7) as dd, generate_series(9, 16) as h
on conflict (doctor_id, slot_time) do nothing;
```

---

## Appendix B — Minimal frontend API helper (reference for Phase 4)

`src/lib/supabase.js`
```js
import { createClient } from '@supabase/supabase-js'
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)
```

`src/lib/api.js`
```js
import { supabase } from './supabase'
const API = import.meta.env.VITE_API_URL

export async function api(path, options = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  if (!res.ok) throw new Error((await res.text()) || res.statusText)
  return res.json()
}
```

SSE chat reader sketch (use `fetch`, not `EventSource`, because it needs the auth header):
```js
const res = await fetch(`${API}/chat/stream`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ message }),
})
const reader = res.body.getReader()
const decoder = new TextDecoder()
let buffer = ''
while (true) {
  const { value, done } = await reader.read()
  if (done) break
  buffer += decoder.decode(value, { stream: true })
  const parts = buffer.split('\n\n')
  buffer = parts.pop()
  for (const part of parts) {
    if (part.startsWith('data: ')) {
      const payload = JSON.parse(part.slice(6))
      if (payload.token) appendToken(payload.token)
      if (payload.tool_result) showToolResult(payload.tool_result)
    }
  }
}
```

---

*End of guide.*
