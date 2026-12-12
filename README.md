# MediPilot — Full-Stack Healthcare & AI Concierge Platform

**MediPilot** is a full-stack healthcare web application integrating **doctor appointment booking**, **pharmacist-gated medicine home delivery**, **emergency ambulance routing**, a persistent **112 emergency helpline**, and an **autonomous AI concierge** powered by Anthropic Claude tool calling, prompt caching, Server-Sent Events (SSE) streaming, and the Model Context Protocol (MCP).

![Uploading image.png…]()

---

## Key Engineering Highlights (Portfolio / CV Summary)

- **Autonomous AI Concierge (Claude + SSE + Prompt Caching):** Streams responses over `POST /chat/stream` using `fetch` + `ReadableStream` with multi-turn tool orchestration (`search_doctors`, `book_appointment`, `search_medicines`, `order_medicine`, `request_ambulance`) and `cache_control: {"type": "ephemeral"}` on the system prompt and tool schema.
- **Model Context Protocol (MCP) Server:** Exposes MediPilot's core healthcare logistics tools via `MCPServer` (`backend/mcp_server.py`) for direct integration with MCP-compatible clients.
- **Pharmacist-Gated Prescription Workflow:** Orders containing Rx-only medicines automatically enter `pending_prescription`. Uploaded prescriptions (validated by MIME type and 5 MB limit, with sanitized filenames) are stored in a private bucket (`prescriptions`) and reviewed by licensed pharmacists via short-lived signed URLs (`staff_roles` RBAC) before an order moves to `placed`.
- **Atomic Appointment Reservation:** Prevents double-booking race conditions via an atomic PostgreSQL RPC (`book_appointment_atomic`) in Supabase and compare-and-set (`UPDATE ... WHERE is_booked = 0`) in local SQLite mode.
- **Security & Compliance Controls:** Supabase JWT verification, Row Level Security (RLS) policies, Fernet symmetric encryption for stored OAuth tokens, per-user/IP sliding-window rate limiting on upload and chat endpoints, and strict non-diagnostic AI guardrails with immediate **112** emergency routing.

---

## Safety & Prototype Boundaries

1. **112 Helpline:** Always one tap away on every screen (`tel:112` top bar, navbar CTA, ambulance screens, and AI triage responses).
2. **No Auto-Approved Prescriptions:** Only an explicit pharmacist review (`POST /prescriptions/{id}/review`) moves a prescription to `verified` and unlocks checkout.
3. **Simulated Ambulance Dispatch:** In-app ambulance dispatch generates simulated vehicle/driver/ETA details and always returns `emergency_fallback: "112"`.
4. **Non-Diagnostic Concierge:** The AI concierge performs scheduling, pharmacy ordering, and dispatch logistics only—never medical diagnosis or treatment advice.

---

## Project Structure

```text
medipilot/
├── MediPilot_Project_Guide.md     # Original specification & design guide
├── README.md                      # Documentation & setup guide
├── .gitignore
├── backend/
│   ├── backend_main.py            # FastAPI application & REST/SSE routes
│   ├── claude_agent.py            # Claude streaming, prompt caching & tool loop
│   ├── mcp_server.py              # Optional MCP Python SDK server (Phase 5b)
│   ├── db.py                      # Unified Supabase & local SQLite repository
│   ├── security.py                # JWT auth, Fernet encryption, upload & rate guards
│   ├── supabase_schema.sql        # Postgres schema, RLS, atomic RPC, trigger & seed
│   ├── requirements.txt
│   ├── .env.example
│   └── tests/
│       └── test_api.py            # Pytest suite covering API, RBAC, concurrency & AI
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    ├── .env.example
    └── src/
        ├── App.jsx                # React Router layout + persistent UI
        ├── index.css              # Tailwind CSS v4 + design tokens
        ├── context/AuthContext.jsx
        ├── lib/
        │   ├── supabase.js        # Supabase browser client
        │   └── api.js             # Authenticated fetch & SSE reader
        ├── components/            # EmergencyBar, Navbar, Footer, ChatConcierge, Toast, Skeletons
        └── pages/                 # Home, Book, Medicines, Ambulance, MyActivity, Pharmacist, Login
```

---

## Quick Start

### Option A: Zero-Config Local Demo Mode (Fastest)
Runs immediately on `localhost` using a seeded local SQLite database, private local file storage with HMAC-signed URLs, and demo JWT login for both **Patient** and **Licensed Pharmacist** roles.

1. **Start Backend**
   ```powershell
   cd backend
   venv\Scripts\Activate.ps1
   copy .env.example .env
   uvicorn backend_main:app --reload
   ```
   API docs available at `http://127.0.0.1:8000/docs`.

2. **Start Frontend** (in a second terminal)
   ```powershell
   cd frontend
   copy .env.example .env
   npm run dev
   ```
   Open `http://localhost:5173`.

3. **Try the End-to-End Pharmacist Rx Flow Locally**
   - Go to **Sign in** → click **Continue as Patient (Demo)**.
   - Go to **Medicines** → add *Azithromycin 500mg* (`Rx Required`) → enter an address → **Schedule Delivery** → upload a PNG/JPG/PDF prescription.
   - Sign out → **Sign in** → click **Continue as Licensed Pharmacist (Demo)**.
   - Open **Pharmacist Review** → inspect the signed prescription image → click **Approve & Place Order**.

---

### Option B: Full Cloud Mode (Supabase + Google OAuth + Anthropic Claude)

1. **Configure Supabase**
   - Create a project at [supabase.com](https://supabase.com).
   - Run the full contents of `backend/supabase_schema.sql` in **SQL Editor → New query**.
   - Create a **private** Storage bucket named `prescriptions`.
   - Enable **Google** under **Authentication → Providers** and add `http://localhost:5173` under **URL Configuration**.
   - Add a pharmacist account UUID to `public.staff_roles` in SQL Editor:
     ```sql
     insert into public.staff_roles (user_id, role, license_number)
     values ('YOUR-USER-UUID', 'pharmacist', 'PHARM-12345');
     ```

2. **Configure Environment Files**
   - Generate a Fernet key:
     ```powershell
     python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
     ```
   - Fill `backend/.env`:
     ```env
     SUPABASE_URL=https://YOUR-PROJECT-ID.supabase.co
     SUPABASE_SERVICE_KEY=your-service-role-key
     SUPABASE_JWT_SECRET=your-jwt-secret
     ANTHROPIC_API_KEY=sk-ant-...
     CLAUDE_MODEL=claude-sonnet-5-5
     TOKEN_ENCRYPTION_KEY=your-generated-fernet-key
     FRONTEND_ORIGIN=http://localhost:5173
     DEMO_MODE=false
     ```
   - Fill `frontend/.env`:
     ```env
     VITE_SUPABASE_URL=https://YOUR-PROJECT-ID.supabase.co
     VITE_SUPABASE_ANON_KEY=your-anon-public-key
     VITE_API_URL=http://127.0.0.1:8000
     ```

3. **Run Tests**
   ```powershell
   backend\venv\Scripts\pytest.exe backend\tests -v
   ```

4. **Optional MCP Server**
   ```powershell
   backend\venv\Scripts\python.exe backend\mcp_server.py
   ```

---

## API Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | Backend health & active mode |
| `GET` | `/emergency/number` | Public | Returns national helpline `112` |
| `GET` | `/doctors?specialty=` | Public | List doctors and open time slots |
| `POST` | `/appointments/book` | Patient | Atomically book a slot |
| `GET` | `/appointments` | Patient | List patient appointments |
| `GET` | `/medicines?search=` | Public | Search pharmacy catalog |
| `POST` | `/pharmacy/order` | Patient | Place order (`pending_prescription` if Rx item) |
| `GET` | `/pharmacy/orders` | Patient | List patient orders |
| `GET` | `/pharmacy/order/{id}/status` | Patient | Check order status |
| `POST` | `/prescriptions/upload?order_id=` | Patient | Upload Rx file to private storage |
| `GET` | `/prescriptions/{id}/status` | Patient / Staff | Poll prescription review status |
| `GET` | `/prescriptions/pending` | Pharmacist | Pending Rx queue with signed URLs |
| `POST` | `/prescriptions/{id}/review` | Pharmacist | Approve or reject Rx (with reason) |
| `POST` | `/ambulance/request` | Patient | Simulated dispatch + `112` fallback |
| `GET` | `/ambulance/requests` | Patient | Dispatch history |
| `POST` | `/oauth/token` | Patient | Fernet-encrypted OAuth token storage |
| `POST` | `/chat/stream` | Patient | SSE stream for Claude AI concierge |
