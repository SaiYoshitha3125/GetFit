# GetFit — Mobile-First Gym & Protein Tracker (PWA)

GetFit is an installable, offline-capable Progressive Web App (PWA) built around two core habits: **hitting your daily protein goal** and **learning exercises with proper form**.

> **Disclaimer:** Nutrition targets, protein suggestions, and training guidance in GetFit are general fitness information only, not medical or clinical advice.

---

## Features

### Phase 1 — Core
- **Personalized Onboarding:** Collects weight, goal (`build`, `maintain`, `lose`), activity level, and diet preference (`non_veg`, `veg`, `vegan`), computes a starting daily protein goal in `g/kg`, shows transparent reasoning, and lets the user edit it anytime.
- **Protein-First Dashboard:** Segmented progress bar (**1 segment per 10 g**), grams remaining, macro summary, 7-day protein history chart, 1-tap hydration tracking (`+250 ml` / `+500 ml`), and daily protein streaks.
- **<= 3-Tap Food Logging:** 2-tap favorite/frequent quick-add, Open Food Facts database search, custom foods, and live camera/manual EAN/UPC barcode scanning. Works offline via IndexedDB and auto-syncs via `POST /api/v1/sync`.
- **Exercise Library (42 Seeded Movements):** Instant search and muscle/equipment filters with numbered execution steps, form tips, common mistakes, primary/secondary muscles, and demo image/video slots.
- **Workout Logger & Progressive Overload:** Offline-capable set/rep/weight logging with per-lift estimated 1RM (Epley) progressive-overload charts.

### Phase 2 — Standout Intelligence
- **Zero-Storage Photo Meal Logging:** Upload or snap a plate photo; FastAPI analyzes bytes **strictly in RAM** via Gemini Vision or OpenAI Vision (with a local `mock` fallback when no key is set) and discards the image immediately. Users confirm/edit items before saving text-only logs.
- **Diet-Aware Protein Gap Suggestions:** Suggests 3 meals or snacks that close the remaining protein gap, prioritizing the user's most-logged foods first and strictly respecting `vegan`, `veg`, or `non_veg` preferences.
- **Weekly Adaptive Protein Goal:** Compares weekly weight trends, training volume changes, and protein adherence, then proposes an adjustment with clear reasoning. Changes are never applied automatically—the user must approve them.
- **On-Device Camera Form Check (MediaPipe Pose):** Runs `@mediapipe/tasks-vision` (`PoseLandmarker`) 100% inside the browser over live camera frames to count reps and flag issues like **knee cave on squats**, **rounded back on rows**, and **sagging hips on push-ups** with live skeleton overlays and cues.
- **Plateau Detection:** Detects lifts stalled for **3+ consecutive sessions** (no estimated 1RM or working-volume progression) and recommends a deload, rep-range shift, or same-muscle variation with reasoning.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4 (Light & Dark mode), `vite-plugin-pwa`, `idb` (IndexedDB), `html5-qrcode`, `@mediapipe/tasks-vision`, Vitest + React Testing Library.
- **Backend:** FastAPI, Python 3.11+, Async SQLAlchemy 2.0, PostgreSQL 16 (`asyncpg`), Alembic, `PyJWT`, `bcrypt`, `httpx`, `pytest` + `pytest-asyncio`.

---

## Local Setup

### Option A: Docker Compose (Recommended for PostgreSQL)

```bash
docker compose up --build
```

- Frontend PWA: `http://localhost:5173`
- FastAPI Backend & Swagger Docs: `http://localhost:8000/docs`
- PostgreSQL: `localhost:5432` (`user: getfit`, `db: getfit`)

### Option B: Run Backend & Frontend Locally

#### 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -e ".[dev]"
cp .env.example .env
# Optional: run Alembic migrations against PostgreSQL
alembic upgrade head
# Start the API (auto-seeds 42 exercises & 18 protein staples on startup)
uvicorn app.main:app --reload --port 8000
```

> If `DATABASE_URL` is omitted from `.env`, the backend defaults to local async SQLite (`sqlite+aiosqlite:///./getfit_dev.db`) for zero-friction local testing.

#### 2. Frontend (React + Vite PWA)

```bash
cd frontend
npm install
npm run dev
```

Vite proxies `/api/*` directly to `http://localhost:8000`. Open `http://localhost:5173` on desktop or mobile (or install as a PWA from Chrome/Safari).

#### 3. Android Studio (Native `.apk` via Capacitor)

GetFit includes a ready-to-open Capacitor Android project in `frontend/android/`:

```bash
# 1. Start the FastAPI backend on your PC (bound to 0.0.0.0 if testing over Wi-Fi)
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 0.0.0.0 --port 8000

# 2. Rebuild web assets & sync into Android project whenever you edit frontend code
cd frontend
npm run android:sync

# 3. Open in Android Studio (or File -> Open -> getfit/frontend/android)
npm run android:open
```

- **Android Emulator:** Connects automatically to `http://10.0.2.2:8000` by default.
- **Physical Android Phone (USB):** Run `adb reverse tcp:8000 tcp:8000`, then tap **API Server** on the GetFit login screen and set `http://localhost:8000`.
- **Physical Android Phone (Same Wi-Fi):** Tap **API Server** on the login screen and set `http://<YOUR_PC_IP>:8000`.
- **Camera Features:** `CAMERA` permission is declared in `AndroidManifest.xml` for barcode scanning, meal photos, and on-device MediaPipe Pose form checks.

---

## Environment Variables

Configure these in `backend/.env` (see [backend/.env.example](backend/.env.example)):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | `sqlite+aiosqlite:///./getfit_dev.db` | Async DB URL (`postgresql+asyncpg://user:pass@host:5432/getfit` in production) |
| `JWT_SECRET_KEY` | *(dev placeholder)* | **Required in prod:** 32+ byte cryptographically random secret for signing JWTs |
| `JWT_ALGORITHM` | `HS256` | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | Short-lived access token lifetime |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `30` | Long-lived refresh token lifetime for installed PWA sessions |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins |
| `OPEN_FOOD_FACTS_BASE_URL` | `https://world.openfoodfacts.org` | Open Food Facts search & barcode API host |
| `VISION_PROVIDER` | `mock` | Meal photo vision backend: `mock`, `gemini`, or `openai` |
| `GEMINI_API_KEY` | *(empty)* | Required when `VISION_PROVIDER=gemini` |
| `OPENAI_API_KEY` | *(empty)* | Required when `VISION_PROVIDER=openai` |

Optional frontend env var (`frontend/.env`):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | *(empty / relative proxy)* | Full backend origin in production (e.g. `https://api.getfit.example.com`) |

---

## Running Tests

### Backend (`pytest`)
Covers goal calculation (`g/kg`), protein gap logic, plateau detection, weekly adaptive goal logic, and Phase 1 + Phase 2 API integration flows:

```bash
cd backend
pytest -v
```

### Frontend (`Vitest`)
Covers client goal preview parity, segmented 10 g protein bar rendering, and on-device MediaPipe squat knee-cave & row rounded-back evaluators:

```bash
cd frontend
npm test
```

---

## Deployment Guide

### 1. Database (Managed PostgreSQL)
- Provision PostgreSQL 16 (Neon, Supabase, Railway, Render, or RDS).
- Set `DATABASE_URL=postgresql+asyncpg://<user>:<password>@<host>:5432/<db>`.
- Run schema migrations once on deploy:
  ```bash
  alembic upgrade head
  ```

### 2. Backend (Render / Railway / Fly.io / Cloud Run)
- Build from [backend/Dockerfile](backend/Dockerfile).
- Set production environment variables (`DATABASE_URL`, strong `JWT_SECRET_KEY`, `CORS_ORIGINS=https://your-pwa-domain.com`, and `VISION_PROVIDER=gemini` + `GEMINI_API_KEY` or `openai` + `OPENAI_API_KEY`).
- Configure health check path: `GET /health`.
- Serve strictly over **HTTPS** (required for mobile PWA installability, Service Workers, camera barcode scanning, and MediaPipe Pose camera access).

### 3. Frontend PWA (Vercel / Netlify / Cloudflare Pages / Nginx)
- Build with `VITE_API_BASE_URL=https://api.your-domain.com npm run build` inside `frontend/` (or deploy via [frontend/Dockerfile](frontend/Dockerfile)).
- Publish `frontend/dist/`.
- Ensure your static host serves `manifest.webmanifest` and `sw.js` over HTTPS with SPA fallback to `index.html`.
