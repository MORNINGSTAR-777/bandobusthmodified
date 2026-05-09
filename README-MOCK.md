# Smart Bandobust — UI Testing Version (Mock Backend)

This is a **frontend-only testing version** with a mock backend.  
No Docker, PostgreSQL, Firebase, or external APIs needed.

## Quick Start

### Option A: Single Command
```bash
cd smart-bandobusth
npm install           # install concurrently
npm run install:all   # install mock-server + frontend deps
npm run dev           # starts both mock server + frontend
```

### Option B: Two Terminals
```bash
# Terminal 1 — Mock Backend (port 8000)
cd smart-bandobusth/mock-server
npm install
node server.js

# Terminal 2 — Frontend (port 5173)
cd smart-bandobusth/frontend
npm install
npm run dev
```

Then open **http://localhost:5173** in your browser.

## What's Different from Production

| Feature | Production | Mock Version |
|---------|-----------|--------------|
| Backend | FastAPI + PostgreSQL | Express.js in-memory |
| Auth | Phone + PIN + JWT | Auto-logged-in as ADMIN |
| Database | PostgreSQL | In-memory (resets on restart) |
| GPS | Real device GPS | Simulated coordinates |
| Maps | Real live tracking | Dummy officer positions |
| Excel Import | Server-side parsing + DB | Local parsing + in-memory store |

## Testing Different Roles

The app auto-opens as **ADMIN** (desktop dashboard). To test other roles:

1. Click **Logout** 
2. On the login screen, enter any of these as phone:
   - `dsp` → DSP Dashboard
   - `ci` → CI Dashboard  
   - `si` → SI Dashboard
   - `constable` → Constable Dashboard
   - Anything else → Admin Dashboard
3. PIN: any 6 digits

## Features Working

✅ Admin Dashboard with KPI cards  
✅ Live Map with officer markers & geofence circles  
✅ Excel Import (parses locally, generates credentials)  
✅ Performance Panel  
✅ Food Request Management  
✅ Broadcast System  
✅ Alerts Feed  
✅ Officer Search  
✅ Officer Detail Panel  
✅ All role dashboards (DSP/CI/SI/Constable)  
✅ Export Excel  
✅ Language selector  
✅ Database reset  

## Architecture

```
smart-bandobusth/
├── mock-server/          ← Express.js mock API (port 8000)
│   ├── server.js         ← All API endpoints with dummy data
│   └── package.json
├── frontend/             ← Original React frontend (unchanged UI)
│   ├── src/              ← Only auth.ts + BASE_URL modified
│   └── vite.config.ts    ← Proxy /api → localhost:8000
└── package.json          ← Root scripts (concurrently)
```
