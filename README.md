# 🚓 3-Smart Bandobusth Duty Monitoring System
### Ananthapur District Police — Andhra Pradesh

A production-ready, full-stack duty monitoring system for police Bandobusth operations.
Real-time GPS tracking, geofencing (PostGIS), face verification, heatmaps, WebSockets,
bilingual Telugu + English UI, and a government-style mobile-first interface.

---

## 📁 Project Structure

```
duty-guard-main/          ← Frontend (React + Vite + TypeScript)
backend/                  ← Backend (FastAPI + PostgreSQL/PostGIS)
```

---

## 🖥️ Frontend Setup

### Prerequisites
- Node.js 18+ or Bun

### Install & Run

```bash
cd duty-guard-main
npm install          # or: bun install
npm run dev          # starts on http://localhost:5173
```

### Demo Login Credentials

| Role       | Badge ID | Password       |
|------------|----------|----------------|
| Supervisor | SUP001   | supervisor123  |
| Supervisor | SUP002   | supervisor123  |
| Officer    | OFF001   | officer123     |
| Officer    | OFF002   | officer123     |
| Officer    | OFF003   | officer123     |
| Officer    | OFF004   | officer123     |

> You can also log in with phone numbers: `9440001111` (Supervisor), `9440101010` (Officer)

### Frontend Features

| Feature | Details |
|---------|---------|
| 🗺️ Live Map | Leaflet map centred on Ananthapur (14.6819°N, 77.5937°E) |
| 🌡️ Heatmap | Crowd density — red/orange = high risk, green = safe |
| 📍 Geofence | 20–60m PostGIS circles drawn on map per duty |
| 🛤️ Trail | Full movement polyline per officer |
| ➕ Assign | Tap + on map to pre-fill duty coordinates |
| 📸 Face Verify | Simulated face check before check-in |
| ✅ Check-in/out | With GPS confirmation and star rating on checkout |
| 🔔 Alerts | In-app alert panel (geofence breach, no-movement, assignments, high-alerts) |
| 📡 No-movement | Auto-detected after 5 min → alert stored as violation |
| 📻 Broadcast | Supervisor sends high-alert to all / team / individual |
| 📊 Performance | Compliance score, rating, violations, late check-ins per officer |
| 🌐 Bilingual | Every screen has EN/TE toggle; all data in both languages |
| 🏛️ Gov UI | Dark navy, saffron-white-green stripe, large touch buttons |

---

## ⚙️ Backend Setup

### Prerequisites
- Python 3.12+
- PostgreSQL 16 with PostGIS extension (or Docker)

### Option A — Docker (Recommended)

```bash
cd backend
docker compose up -d
```

This starts:
- `bandobusth_db` — PostgreSQL 16 + PostGIS on port 5432
- `bandobusth_api` — FastAPI on port 8000

Tables are created automatically on first startup. Demo data is seeded automatically.

### Option B — Local Python

```bash
cd backend

# 1. Create and activate virtualenv
python -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Set up environment
cp .env.example .env
# Edit .env → set DATABASE_URL to your PostgreSQL instance

# 4. Start PostgreSQL with PostGIS enabled, then run migrations
alembic upgrade head

# 5. Start the API
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### Environment Variables (`.env`)

```env
DATABASE_URL=postgresql+asyncpg://bandobusth:bandobusth_secret@localhost:5432/bandobusth_db
SECRET_KEY=your-secret-key-min-32-chars
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
APP_ENV=development
CORS_ORIGINS=http://localhost:5173
NO_MOVEMENT_THRESHOLD_SECONDS=300
```

---

## 🔌 API Reference

Base URL: `http://localhost:8000`
Interactive docs: `http://localhost:8000/api/docs`

### Authentication
```
POST /api/auth/login        { identifier, password } → { access_token, role, ... }
POST /api/auth/logout
```

### Field Officer
```
GET  /api/officer/me
GET  /api/officer/my-duty
POST /api/officer/face-verify       { duty_id, image_data? }
POST /api/officer/checkin           { duty_id, latitude, longitude, face_verified }
POST /api/officer/checkout          { duty_id, latitude, longitude, rating }
POST /api/officer/location-update   { latitude, longitude, accuracy?, speed? }
GET  /api/officer/alerts
```

### Supervisor
```
GET  /api/supervisor/dashboard-overview
GET  /api/supervisor/live-map
POST /api/supervisor/assign-duty        { officer_ids[], location_name, lat, lng, geofence_radius, start_time, end_time }
POST /api/supervisor/send-high-alert    { message, target_type, officer_ids?, priority }
GET  /api/supervisor/officers-performance
GET  /api/supervisor/officer-path/{officer_id}?duty_id=
```

### Map
```
GET  /api/map/heatmap   → [{ latitude, longitude, intensity }]
```

### WebSocket
```
ws://localhost:8000/ws/supervisor?token=<jwt>
ws://localhost:8000/ws/officer/<officer_id>?token=<jwt>
```

**Events pushed to supervisor:**
- `location_update` — officer lat/lng + geofence status
- `checkin` / `checkout` — with timestamp and location
- `geofence_breach` — officer exited zone
- `high_alert_sent` — broadcast confirmation

**Events pushed to officer:**
- `duty_assigned` — new duty from supervisor
- `high_alert` — VIP / emergency broadcast
- `violation` — no-movement or geofence breach

---

## 🗄️ Database Schema

```
users            — Personnel (SUPERVISOR | FIELD_OFFICER), ratings, compliance
duties           — Duty assignments with PostGIS geography point + geofence radius
location_updates — Real-time GPS pings per officer (with inside_geofence flag)
movement_paths   — Full trail: one row per GPS point, ordered by sequence
alerts           — All alerts: geofence breach, no-movement, checkin, checkout,
                   assignment, high-alert, violation
```

### PostGIS Geofencing Query
```sql
-- Check if officer is within duty geofence (ST_DWithin with geography = metres)
SELECT ST_DWithin(
  Geography(ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)),
  location_point,
  geofence_radius
) FROM duties WHERE id = :duty_id;
```

---

## 🏗️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, TypeScript, Tailwind CSS |
| UI Components | Shadcn/ui, Radix UI |
| State | Zustand (persist) |
| Maps | React-Leaflet + Leaflet.heat |
| i18n | i18next (Telugu + English) |
| Backend | FastAPI (Python 3.12), Uvicorn |
| Database | PostgreSQL 16 + PostGIS |
| ORM | SQLAlchemy 2.0 (async) + GeoAlchemy2 |
| Migrations | Alembic |
| Auth | PyJWT + bcrypt |
| Real-time | FastAPI WebSockets |
| Logging | structlog |

---

## 🔐 Security

- JWT tokens (HS256, 24h expiry — daily login enforced)
- Bcrypt password hashing
- Role-based access: `SUPERVISOR` vs `FIELD_OFFICER`
- WebSocket token validation on connect
- CORS restricted to configured origins
- No Redis, no Twilio, no Firebase

---

## 📱 Mandatory Features Implemented

| # | Feature | Status |
|---|---------|--------|
| 1 | Visual Map for Supervisor + Officer | ✅ |
| 2 | + symbol on map for assigning duty | ✅ |
| 3 | Face Verification on check-in | ✅ |
| 6 | Heatmap (red/orange/green zones) | ✅ |
| 9 | Check-in & Check-out (in-app only) | ✅ |
| 10 | Live officer dots + 30–60m geofence circles | ✅ |
| 11 | Rating stored after checkout | ✅ |
| 13 | Full app in Telugu + English | ✅ |
| 15 | Daily login + in-app alert on assignment | ✅ |
| 16 | Supervisor dashboard: live overview, jobs, map, violations, performance | ✅ |
| 19 | No-movement detection (5 min) → alert + violation | ✅ |
| 20 | Supervisor broadcast to team/individual/all | ✅ |
| 21 | Government-style UI | ✅ |
| 22 | Full movement path / trail on map | ✅ |

---

## 📍 Ananthapur District Locations (pre-seeded)

| Location | Latitude | Longitude |
|----------|----------|-----------|
| Anantapur Railway Station | 14.6753 | 77.5993 |
| Gandhi Statue Circle | 14.6858 | 77.5924 |
| Anantapur Market Area | 14.6831 | 77.5951 |
| District Court Complex | 14.6841 | 77.5906 |
| Old Bus Stand | 14.6795 | 77.5968 |
| New Bus Stand | 14.6712 | 77.5889 |
| SP Office | 14.6880 | 77.5897 |
| RIMS Hospital Junction | 14.6763 | 77.5912 |
| Clock Tower | 14.6823 | 77.5929 |
| Subhash Road Junction | 14.6819 | 77.5937 |

---

© 2024 Andhra Pradesh Police — Ananthapur District. For official law enforcement use only.
