/**
 * Mock Backend Server for Smart Bandobust — UI Testing
 * Handles ALL API endpoints with realistic dummy data.
 * Data stored in-memory. Excel import parses locally.
 */
import express from "express";
import cors from "cors";
import multer from "multer";
import { readFile } from "fs/promises";
import * as XLSX from "xlsx";

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage() });

// ═══════════════════════════════════════════════════════════════════════════════
// IN-MEMORY DATABASE
// ═══════════════════════════════════════════════════════════════════════════════

const ANANTHAPUR_CENTER = { lat: 14.6819, lng: 77.5937 };

const LOCATIONS = [
  { name: "Anantapur Railway Station", lat: 14.6753, lng: 77.5993, radius: 200 },
  { name: "SP Office Complex", lat: 14.6880, lng: 77.5897, radius: 300 },
  { name: "Collectorate Gate", lat: 14.6912, lng: 77.5878, radius: 250 },
  { name: "Gandhi Statue Circle", lat: 14.6858, lng: 77.5924, radius: 150 },
  { name: "Clock Tower Junction", lat: 14.6790, lng: 77.5950, radius: 180 },
  { name: "JNTU Anantapur Gate", lat: 14.6946, lng: 77.6034, radius: 300 },
  { name: "RTC Bus Stand", lat: 14.6770, lng: 77.5885, radius: 200 },
  { name: "Dharmavaram Road Checkpost", lat: 14.7100, lng: 77.5800, radius: 250 },
  { name: "Gooty Fort Area", lat: 15.1200, lng: 77.6300, radius: 350 },
  { name: "Hindupur Town Center", lat: 13.8300, lng: 77.5000, radius: 200 },
];

const ZONE_COLORS = ["#003087", "#C0392B", "#27AE60", "#8E44AD", "#E67E22", "#1ABC9C", "#D35400", "#2980B9"];

function uuid() { return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16); }); }
function randomPhone() { return "94" + String(Math.floor(10000000 + Math.random() * 90000000)); }
function randomBadge(prefix) { return `AP-${prefix}-${String(Math.floor(100 + Math.random() * 900))}`; }
function jitter(base, range = 0.01) { return base + (Math.random() - 0.5) * range; }
function randomPin() { return String(Math.floor(100000 + Math.random() * 900000)); }

// ── Generate initial mock data ──────────────────────────────────────────────

let db = { groups: [], officers: [], alerts: [], foodRequests: [], broadcasts: [], sosAlerts: [] };

function generateDefaultData() {
  const groups = [];
  const officers = [];

  // Create 3 DSPs
  const dsps = [];
  for (let d = 0; d < 3; d++) {
    const dsp = {
      personnel_id: `DSP-${String(d + 1).padStart(3, "0")}`,
      name: ["DSP Lakshmi Devi", "DSP Ravi Shankar", "DSP Priya Kumari"][d],
      badge_id: randomBadge("DSP"),
      phone: randomPhone(),
      role: "DSP",
      si_group_id: null,
      parent_id: null,
      battery_level: 50 + Math.floor(Math.random() * 50),
      gps_enabled: true,
      network_connected: true,
      is_inside: true,
      last_status_at: new Date().toISOString(),
      last_seen_seconds: Math.floor(Math.random() * 60),
      duty_status: "ACTIVE",
      location_name: LOCATIONS[d]?.name || "HQ",
      latitude: jitter(LOCATIONS[d]?.lat || ANANTHAPUR_CENTER.lat),
      longitude: jitter(LOCATIONS[d]?.lng || ANANTHAPUR_CENTER.lng),
    };
    dsps.push(dsp);
    officers.push(dsp);
  }

  // Create 2 CIs per DSP
  const cis = [];
  dsps.forEach((dsp, di) => {
    for (let c = 0; c < 2; c++) {
      const ci = {
        personnel_id: `CI-${String(di * 2 + c + 1).padStart(3, "0")}`,
        name: ["CI Ramesh Babu", "CI Suresh Reddy", "CI Anand Kumar", "CI Kavitha Devi", "CI Mohan Rao", "CI Srinivas"][di * 2 + c],
        badge_id: randomBadge("CI"),
        phone: randomPhone(),
        role: "CI",
        si_group_id: null,
        parent_id: dsp.personnel_id,
        battery_level: 40 + Math.floor(Math.random() * 60),
        gps_enabled: true,
        network_connected: true,
        is_inside: true,
        last_status_at: new Date().toISOString(),
        last_seen_seconds: Math.floor(Math.random() * 90),
        duty_status: "ACTIVE",
        location_name: LOCATIONS[di * 2 + c + 3]?.name || "Checkpoint",
        latitude: jitter(LOCATIONS[di * 2 + c + 3]?.lat || ANANTHAPUR_CENTER.lat),
        longitude: jitter(LOCATIONS[di * 2 + c + 3]?.lng || ANANTHAPUR_CENTER.lng),
      };
      cis.push(ci);
      officers.push(ci);
    }
  });

  // Create 2 SI groups per CI (12 total)
  let locIdx = 0;
  cis.forEach((ci, ciIdx) => {
    for (let s = 0; s < 2; s++) {
      const siGroupId = `SI-GRP-${String(ciIdx * 2 + s + 1).padStart(2, "0")}`;
      const loc = LOCATIONS[locIdx % LOCATIONS.length];
      locIdx++;

      const si = {
        personnel_id: `SI-${String(ciIdx * 2 + s + 1).padStart(3, "0")}`,
        name: [
          "SI Nagarjuna Reddy", "SI Kiran Kumar", "SI Padma Rani", "SI Srikanth",
          "SI Venkatesh", "SI Bharathi", "SI Raju", "SI Swathi",
          "SI Mahesh", "SI Lakshmi", "SI Anil", "SI Sunitha"
        ][ciIdx * 2 + s],
        badge_id: randomBadge("SI"),
        phone: randomPhone(),
        role: "SI",
        si_group_id: siGroupId,
        parent_id: ci.personnel_id,
        battery_level: 30 + Math.floor(Math.random() * 70),
        gps_enabled: Math.random() > 0.1,
        network_connected: Math.random() > 0.05,
        is_inside: Math.random() > 0.2,
        last_status_at: new Date().toISOString(),
        last_seen_seconds: Math.floor(Math.random() * 120),
        duty_status: "ACTIVE",
        location_name: loc.name,
        latitude: jitter(loc.lat),
        longitude: jitter(loc.lng),
      };
      officers.push(si);

      // Create 5 constables per SI group
      const constables = [];
      for (let k = 0; k < 5; k++) {
        const con = {
          personnel_id: `CON-${String((ciIdx * 2 + s) * 5 + k + 1).padStart(3, "0")}`,
          name: `Constable ${["Venkata", "Sridhar", "Anitha", "Rambabu", "Padmavathi", "Krishna", "Durga", "Lakshman", "Sarojini", "Gopal"][Math.floor(Math.random() * 10)]} ${["Rao", "Reddy", "Kumar", "Devi", "Babu", "Naidu"][Math.floor(Math.random() * 6)]}`,
          badge_id: randomBadge("CON"),
          phone: randomPhone(),
          role: "CONSTABLE",
          si_group_id: siGroupId,
          parent_id: si.personnel_id,
          battery_level: Math.floor(Math.random() * 100),
          gps_enabled: Math.random() > 0.15,
          network_connected: Math.random() > 0.1,
          is_inside: Math.random() > 0.25,
          last_status_at: new Date(Date.now() - Math.random() * 300000).toISOString(),
          last_seen_seconds: Math.floor(Math.random() * 300),
          duty_status: Math.random() > 0.1 ? "ACTIVE" : "ASSIGNED",
          location_name: loc.name,
          latitude: jitter(loc.lat, 0.005),
          longitude: jitter(loc.lng, 0.005),
        };
        constables.push(con);
        officers.push(con);
      }

      // Find the DSP for this CI
      const dspForGroup = dsps.find(d => d.personnel_id === ci.parent_id);

      groups.push({
        si_group_id: siGroupId,
        si_name: si.name,
        si_badge: si.badge_id,
        si_personnel_id: si.personnel_id,
        ci_name: ci.name,
        ci_personnel_id: ci.personnel_id,
        dsp_name: dspForGroup?.name || "Unknown DSP",
        dsp_personnel_id: dspForGroup?.personnel_id,
        location_name: loc.name,
        duty_lat: loc.lat,
        duty_lng: loc.lng,
        geofence_radius_m: loc.radius,
        zone_color_hex: ZONE_COLORS[(ciIdx * 2 + s) % ZONE_COLORS.length],
        constable_count: constables.length,
        total_count: constables.length + 1,
        inside_count: constables.filter(c => c.is_inside).length,
        low_battery_count: constables.filter(c => c.battery_level < 20).length,
        gps_off_count: constables.filter(c => !c.gps_enabled).length,
      });
    }
  });

  // Generate some alerts
  const alertTypes = ["ZONE_EXIT", "GEOFENCE_BREACH", "NO_MOVEMENT", "GPS_OFF", "LATE_CHECKIN", "BATTERY_LOW", "CHECKIN", "CHECKOUT"];
  const alerts = [];
  for (let i = 0; i < 15; i++) {
    const officer = officers[Math.floor(Math.random() * officers.length)];
    const aType = alertTypes[Math.floor(Math.random() * alertTypes.length)];
    alerts.push({
      alert_id: uuid(),
      alert_type: aType,
      type: aType.toLowerCase(),
      status: Math.random() > 0.4 ? "ACTIVE" : "ACKNOWLEDGED",
      alert_status: Math.random() > 0.4 ? "ACTIVE" : "ACKNOWLEDGED",
      message: `${aType.replace(/_/g, " ")} detected for ${officer.name}`,
      created_at: new Date(Date.now() - Math.random() * 3600000).toISOString(),
      timestamp: new Date(Date.now() - Math.random() * 3600000).toISOString(),
      personnel_id: officer.personnel_id,
      personnel_name: officer.name,
      name: officer.name,
      badge_id: officer.badge_id,
      phone: officer.phone,
      role: officer.role,
      si_group_id: officer.si_group_id,
      acknowledged: Math.random() > 0.5,
      is_offline_sync: false,
    });
  }

  // Food requests
  const foodRequests = [];
  for (let i = 0; i < 5; i++) {
    const officer = officers.filter(o => o.role === "CONSTABLE")[i];
    if (!officer) continue;
    foodRequests.push({
      id: uuid(),
      officer_id: officer.personnel_id,
      officer_name: officer.name,
      duty_id: uuid(),
      location_name: officer.location_name,
      latitude: officer.latitude,
      longitude: officer.longitude,
      num_people: 2 + Math.floor(Math.random() * 8),
      food_type: ["lunch", "dinner", "breakfast", "snacks"][Math.floor(Math.random() * 4)],
      notes: "Standard meal request",
      status: ["PENDING", "PREPARING", "DELIVERED"][Math.floor(Math.random() * 3)],
      created_at: new Date(Date.now() - Math.random() * 7200000).toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  db = { groups, officers, alerts, foodRequests, broadcasts: [], sosAlerts: [] };
}

generateDefaultData();

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER: Simulate live GPS movement (jitter around base position)
// ═══════════════════════════════════════════════════════════════════════════════

function getLiveOfficers(roles = null) {
  let filtered = db.officers;
  if (roles) {
    const roleSet = new Set(roles.split(",").map(r => r.trim().toUpperCase()));
    filtered = filtered.filter(o => roleSet.has(o.role));
  }
  return filtered.map(o => {
    // Simulate slight movement
    const group = db.groups.find(g => g.si_group_id === o.si_group_id);
    return {
      personnel_id: o.personnel_id,
      name: o.name,
      phone: o.phone,
      role: o.role,
      badge_id: o.badge_id,
      battery_level: Math.max(5, o.battery_level + Math.floor(Math.random() * 3 - 1)),
      gps_enabled: o.gps_enabled,
      network_connected: o.network_connected,
      duty_id: uuid(),
      si_group_id: o.si_group_id,
      location_name: o.location_name || group?.location_name || "Unknown",
      duty_lat: group?.duty_lat || o.latitude,
      duty_lng: group?.duty_lng || o.longitude,
      geofence_radius_m: group?.geofence_radius_m || 200,
      zone_color_hex: group?.zone_color_hex || "#003087",
      current_lat: o.latitude ? jitter(o.latitude, 0.001) : null,
      current_lng: o.longitude ? jitter(o.longitude, 0.001) : null,
      is_inside: o.is_inside,
      status: o.duty_status,
      last_seen: new Date(Date.now() - (o.last_seen_seconds || 0) * 1000).toISOString(),
      si_name: group?.si_name || "",
      violation_count: Math.floor(Math.random() * 3),
    };
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// API ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// ── Health ─────────────────────────────────────────────────────────────────────
app.get("/api/health", (req, res) => res.json({ status: "ok", mode: "mock" }));

// ── Auth ──────────────────────────────────────────────────────────────────────
app.post("/api/auth/login", (req, res) => {
  res.json({ access_token: "mock-token", role: "ADMIN", personnel_id: "ADMIN-001", name: "SP Rajesh Kumar" });
});
app.post("/api/auth/logout", (req, res) => res.json({ message: "Logged out" }));
app.get("/api/auth/me", (req, res) => res.json({ id: "ADMIN-001", name: "SP Rajesh Kumar", role: "ADMIN", badge_id: "AP-SP-001", phone: "9440001111" }));
app.patch("/api/auth/update-fcm-token", (req, res) => res.json({ status: "ok" }));

// ── Admin Dashboard ───────────────────────────────────────────────────────────
app.get("/api/admin/dashboard-overview", (req, res) => {
  const total = db.officers.length;
  const active = db.officers.filter(o => o.duty_status === "ACTIVE").length;
  const violations = db.alerts.filter(a => ["ZONE_EXIT", "GEOFENCE_BREACH", "NO_MOVEMENT"].includes(a.alert_type)).length;
  res.json({
    total_personnel: total,
    active_duties: active,
    violations_today: violations,
    recent_alerts: db.alerts.slice(0, 10),
  });
});

app.get("/api/admin/groups", (req, res) => res.json(db.groups));

app.get("/api/admin/groups/:siGroupId", (req, res) => {
  const group = db.groups.find(g => g.si_group_id === req.params.siGroupId);
  if (!group) return res.status(404).json({ detail: "Group not found" });
  const si = db.officers.find(o => o.personnel_id === group.si_personnel_id);
  const constables = db.officers.filter(o => o.si_group_id === req.params.siGroupId && o.role === "CONSTABLE").map(c => ({
    ...c,
    badge_number: c.badge_id,
    is_inside_geofence: c.is_inside,
    last_location_time: c.last_status_at,
  }));
  const groupAlerts = db.alerts.filter(a => {
    const off = db.officers.find(o => o.personnel_id === a.personnel_id);
    return off?.si_group_id === req.params.siGroupId;
  }).slice(0, 5);
  res.json({ ...group, si, constables, recent_alerts: groupAlerts });
});

app.get("/api/admin/live-map", (req, res) => {
  const roles = req.query.roles || "CONSTABLE,SI,CI,DSP";
  res.json(getLiveOfficers(roles));
});

app.get("/api/admin/performance-panel", (req, res) => {
  res.json(db.officers.map(o => ({
    personnel_id: o.personnel_id,
    name: o.name,
    badge_id: o.badge_id,
    role: o.role,
    si_group_id: o.si_group_id,
    auto_rating: 2 + Math.random() * 3,
    supervisor_rating: Math.random() > 0.5 ? (3 + Math.random() * 2).toFixed(1) : null,
    avg_compliance_score: 50 + Math.floor(Math.random() * 50),
    total_violations: Math.floor(Math.random() * 5),
    bad_alert_count: Math.floor(Math.random() * 3),
    late_checkin_count: Math.floor(Math.random() * 4),
    duty_count: 5 + Math.floor(Math.random() * 20),
  })));
});

app.get("/api/admin/search-officers", (req, res) => {
  const q = (req.query.q || "").toLowerCase();
  const results = db.officers.filter(o =>
    !q || o.name.toLowerCase().includes(q) || o.badge_id.toLowerCase().includes(q) || o.personnel_id.toLowerCase().includes(q)
  ).map(o => ({
    personnel_id: o.personnel_id,
    name: o.name,
    badge_id: o.badge_id,
    phone: o.phone,
    role: o.role,
    si_group_id: o.si_group_id,
    is_inside_geofence: o.is_inside,
  }));
  res.json(results);
});

app.get("/api/admin/person-detail/:pid", (req, res) => {
  const officer = db.officers.find(o => o.personnel_id === req.params.pid);
  if (!officer) return res.status(404).json({ detail: "Not found" });
  const group = db.groups.find(g => g.si_group_id === officer.si_group_id);
  res.json({
    ...officer,
    badge_id: officer.badge_id,
    duty: officer.duty_status ? {
      location_name: officer.location_name,
      status: officer.duty_status,
      duty_start: new Date(Date.now() - 3600000).toISOString(),
      duty_end: new Date(Date.now() + 14400000).toISOString(),
    } : null,
    last_checkin: new Date(Date.now() - 1800000).toISOString(),
    last_checkout: null,
    last_location: {
      latitude: officer.latitude,
      longitude: officer.longitude,
      is_inside: officer.is_inside,
      timestamp: officer.last_status_at,
    },
    performance: {
      auto_rating: 2.5 + Math.random() * 2.5,
      total_duties: 5 + Math.floor(Math.random() * 20),
      total_violations: Math.floor(Math.random() * 5),
      bad_alerts: Math.floor(Math.random() * 3),
      late_checkins: Math.floor(Math.random() * 4),
      avg_compliance_score: 60 + Math.floor(Math.random() * 40),
      supervisor_rating: Math.random() > 0.5 ? (3 + Math.random() * 2).toFixed(1) : null,
    },
    recent_violations: Array.from({ length: Math.floor(Math.random() * 3) }, () => ({
      violation_id: uuid(),
      violation_type: ["ZONE_EXIT", "GPS_OFF", "LATE_CHECKIN"][Math.floor(Math.random() * 3)],
      created_at: new Date(Date.now() - Math.random() * 86400000).toISOString(),
      violation_count: 1,
    })),
    recent_alerts: db.alerts.filter(a => a.personnel_id === officer.personnel_id).slice(0, 5),
  });
});

app.get("/api/admin/sos-alerts", (req, res) => res.json(db.sosAlerts));

app.post("/api/admin/resolve-alert/:alertId", (req, res) => {
  db.sosAlerts = db.sosAlerts.filter(a => a.alert_id !== req.params.alertId);
  db.alerts = db.alerts.filter(a => a.alert_id !== req.params.alertId);
  res.json({ message: "Resolved" });
});

app.get("/api/admin/broadcast-history", (req, res) => res.json(db.broadcasts));

app.post("/api/admin/broadcast", (req, res) => {
  const b = {
    msg_id: uuid(),
    alert_type: req.body.alert_type || "HIGH_ALERT",
    message: req.body.message,
    target_type: req.body.target_type || "ALL",
    target_id: req.body.target_id || null,
    sender_name: "SP Rajesh Kumar",
    created_at: new Date().toISOString(),
  };
  db.broadcasts.unshift(b);
  res.json({ message: "Broadcast sent", sent_to: db.officers.length });
});

app.get("/api/admin/export-excel", (req, res) => {
  const data = db.officers.map(o => ({
    Name: o.name, Badge: o.badge_id, Phone: o.phone, Role: o.role, Group: o.si_group_id || "", Location: o.location_name || "",
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, "Officers");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", "attachment; filename=bandobust_report.xlsx");
  res.send(Buffer.from(buf));
});

app.post("/api/admin/reset-data", (req, res) => {
  db.groups = []; db.officers = []; db.alerts = []; db.foodRequests = []; db.broadcasts = []; db.sosAlerts = [];
  res.json({ message: "All data cleared" });
});

// ── Excel Import (the key feature!) ───────────────────────────────────────────
app.post("/api/admin/import-duty-excel", upload.single("file"), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ detail: "No file uploaded" });
    const wb = XLSX.read(req.file.buffer, { type: "buffer" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    if (rows.length < 2) return res.status(400).json({ detail: "Empty file" });

    const header = rows[0];
    const dataRows = rows.slice(1);
    const errors = [];
    const warnings = [];
    const groupsCreated = [];
    const allAssigned = [];

    // Detect format
    const col3 = String(header[3] || "").trim().toUpperCase();
    const isFormatA = col3.includes("CI") || col3.includes("DSP");

    function normalizePhone(raw) {
      if (!raw) return "";
      const s = String(raw).trim().replace(/\s/g, "");
      if (/^\d+(\.\d+)?$/.test(s)) return String(Math.round(Number(s)));
      return s;
    }

    // Clear existing data before import
    db.officers = [];
    db.groups = [];
    db.alerts = [];

    const seenPhones = new Map();
    let rowCount = 0;

    if (isFormatA) {
      // Format A: hierarchical - DSP | CI | SI per row with constables
      for (let i = 0; i < dataRows.length; i++) {
        const row = dataRows[i];
        if (!row || row.every(v => !v)) continue;
        rowCount++;

        const dspName = String(row[0] || "").trim();
        const dspBadge = String(row[1] || "").trim();
        const dspPhone = normalizePhone(row[2]);
        const ciName = String(row[3] || "").trim();
        const ciBadge = String(row[4] || "").trim();
        const ciPhone = normalizePhone(row[5]);
        const siName = String(row[6] || "").trim();
        const siBadge = String(row[7] || "").trim();
        const siPhone = normalizePhone(row[8]);
        const siGroupId = String(row[9] || "").trim();
        const conName = String(row[10] || "").trim();
        const conBadge = String(row[11] || "").trim();
        const conPhone = normalizePhone(row[12]);
        const event = String(row[13] || "").trim();
        const location = String(row[14] || "").trim();
        const lat = parseFloat(row[15]) || jitter(ANANTHAPUR_CENTER.lat);
        const lng = parseFloat(row[16]) || jitter(ANANTHAPUR_CENTER.lng);
        const radius = parseFloat(row[17]) || 200;

        // Create DSP
        if (dspPhone && !seenPhones.has(dspPhone)) {
          const pid = `DSP-${uuid().slice(0,8)}`;
          seenPhones.set(dspPhone, pid);
          const pin = randomPin();
          db.officers.push({
            personnel_id: pid, name: dspName || "DSP", badge_id: dspBadge || randomBadge("DSP"),
            phone: dspPhone, role: "DSP", si_group_id: null, parent_id: null,
            battery_level: 80, gps_enabled: true, network_connected: true, is_inside: true,
            last_status_at: new Date().toISOString(), last_seen_seconds: 0, duty_status: "ACTIVE",
            location_name: location || "HQ", latitude: lat, longitude: lng,
          });
          allAssigned.push({ personnel_id: pid, name: dspName, phone: dspPhone, role: "DSP", si_group_id: "", pin, location_name: location });
        }

        // Create CI
        if (ciPhone && !seenPhones.has(ciPhone)) {
          const pid = `CI-${uuid().slice(0,8)}`;
          seenPhones.set(ciPhone, pid);
          const pin = randomPin();
          db.officers.push({
            personnel_id: pid, name: ciName || "CI", badge_id: ciBadge || randomBadge("CI"),
            phone: ciPhone, role: "CI", si_group_id: null, parent_id: seenPhones.get(dspPhone),
            battery_level: 75, gps_enabled: true, network_connected: true, is_inside: true,
            last_status_at: new Date().toISOString(), last_seen_seconds: 0, duty_status: "ACTIVE",
            location_name: location || "Checkpoint", latitude: lat, longitude: lng,
          });
          allAssigned.push({ personnel_id: pid, name: ciName, phone: ciPhone, role: "CI", si_group_id: "", pin, location_name: location });
        }

        // Create SI
        if (siPhone && !seenPhones.has(siPhone)) {
          const pid = `SI-${uuid().slice(0,8)}`;
          seenPhones.set(siPhone, pid);
          const pin = randomPin();
          db.officers.push({
            personnel_id: pid, name: siName || "SI", badge_id: siBadge || randomBadge("SI"),
            phone: siPhone, role: "SI", si_group_id: siGroupId, parent_id: seenPhones.get(ciPhone) || seenPhones.get(dspPhone),
            battery_level: 70, gps_enabled: true, network_connected: true, is_inside: true,
            last_status_at: new Date().toISOString(), last_seen_seconds: 0, duty_status: "ACTIVE",
            location_name: location, latitude: lat, longitude: lng,
          });
          allAssigned.push({ personnel_id: pid, name: siName, phone: siPhone, role: "SI", si_group_id: siGroupId, pin, location_name: location });
        }

        // Create Constable
        if (conPhone && !seenPhones.has(conPhone)) {
          const pid = `CON-${uuid().slice(0,8)}`;
          seenPhones.set(conPhone, pid);
          const pin = randomPin();
          db.officers.push({
            personnel_id: pid, name: conName || "Constable", badge_id: conBadge || randomBadge("CON"),
            phone: conPhone, role: "CONSTABLE", si_group_id: siGroupId,
            parent_id: seenPhones.get(siPhone) || seenPhones.get(ciPhone),
            battery_level: 50 + Math.floor(Math.random() * 50), gps_enabled: Math.random() > 0.1,
            network_connected: Math.random() > 0.05, is_inside: Math.random() > 0.2,
            last_status_at: new Date().toISOString(), last_seen_seconds: Math.floor(Math.random() * 120),
            duty_status: "ACTIVE", location_name: location, latitude: jitter(lat, 0.003), longitude: jitter(lng, 0.003),
          });
          allAssigned.push({ personnel_id: pid, name: conName, phone: conPhone, role: "CONSTABLE", si_group_id: siGroupId, pin, location_name: location, duty_lat: lat, duty_lng: lng });
        }

        // Create/update group
        if (siGroupId && !db.groups.find(g => g.si_group_id === siGroupId)) {
          const siPid = seenPhones.get(siPhone);
          const ciPid = seenPhones.get(ciPhone);
          const dspPid = seenPhones.get(dspPhone);
          db.groups.push({
            si_group_id: siGroupId, si_name: siName || "SI", si_badge: siBadge, si_personnel_id: siPid,
            ci_name: ciName, ci_personnel_id: ciPid, dsp_name: dspName, dsp_personnel_id: dspPid,
            location_name: location, duty_lat: lat, duty_lng: lng, geofence_radius_m: radius,
            zone_color_hex: ZONE_COLORS[db.groups.length % ZONE_COLORS.length],
            constable_count: 0, total_count: 1, inside_count: 0, low_battery_count: 0, gps_off_count: 0,
          });
          groupsCreated.push({ si_group_id: siGroupId, si_name: siName, ci_name: ciName, dsp_name: dspName, constable_count: 0 });
        }
      }
    } else {
      // Format B: flat — one row per person
      for (let i = 0; i < dataRows.length; i++) {
        const row = dataRows[i];
        if (!row || row.every(v => !v)) continue;
        rowCount++;

        const name = String(row[0] || "").trim();
        const badge = String(row[1] || "").trim();
        const phone = normalizePhone(row[2]);
        const role = String(row[3] || "").trim().toUpperCase();
        const parentPhone = normalizePhone(row[4]);
        const siGroupId = String(row[5] || "").trim();
        const event = String(row[6] || "").trim();
        const location = String(row[7] || "").trim();
        const lat = parseFloat(row[8]) || jitter(ANANTHAPUR_CENTER.lat);
        const lng = parseFloat(row[9]) || jitter(ANANTHAPUR_CENTER.lng);
        const radius = parseFloat(row[10]) || 200;

        if (!phone) { errors.push(`Row ${i + 2}: missing phone`); continue; }
        if (!["DSP", "CI", "SI", "CONSTABLE"].includes(role)) { errors.push(`Row ${i + 2}: invalid role '${role}'`); continue; }
        if (seenPhones.has(phone)) { warnings.push(`Row ${i + 2}: duplicate phone ${phone}`); continue; }

        const pid = `${role.slice(0,3)}-${uuid().slice(0,8)}`;
        const pin = randomPin();
        seenPhones.set(phone, pid);

        db.officers.push({
          personnel_id: pid, name: name || role, badge_id: badge || randomBadge(role.slice(0,3)),
          phone, role, si_group_id: siGroupId || null, parent_id: seenPhones.get(parentPhone) || null,
          battery_level: 30 + Math.floor(Math.random() * 70), gps_enabled: Math.random() > 0.1,
          network_connected: Math.random() > 0.05, is_inside: Math.random() > 0.2,
          last_status_at: new Date().toISOString(), last_seen_seconds: Math.floor(Math.random() * 120),
          duty_status: "ACTIVE", location_name: location || "Duty Point",
          latitude: jitter(lat, 0.003), longitude: jitter(lng, 0.003),
        });
        allAssigned.push({ personnel_id: pid, name, phone, role, si_group_id: siGroupId, pin, location_name: location, duty_lat: lat, duty_lng: lng });

        if (role === "SI" && siGroupId && !db.groups.find(g => g.si_group_id === siGroupId)) {
          db.groups.push({
            si_group_id: siGroupId, si_name: name, si_badge: badge, si_personnel_id: pid,
            ci_name: "", ci_personnel_id: null, dsp_name: "", dsp_personnel_id: null,
            location_name: location, duty_lat: lat, duty_lng: lng, geofence_radius_m: radius,
            zone_color_hex: ZONE_COLORS[db.groups.length % ZONE_COLORS.length],
            constable_count: 0, total_count: 1, inside_count: 0, low_battery_count: 0, gps_off_count: 0,
          });
          groupsCreated.push({ si_group_id: siGroupId, si_name: name, ci_name: "", dsp_name: "", constable_count: 0 });
        }
      }
    }

    // Update group constable counts
    for (const g of db.groups) {
      const constables = db.officers.filter(o => o.si_group_id === g.si_group_id && o.role === "CONSTABLE");
      g.constable_count = constables.length;
      g.total_count = db.officers.filter(o => o.si_group_id === g.si_group_id).length;
      g.inside_count = constables.filter(c => c.is_inside).length;
      g.low_battery_count = constables.filter(c => c.battery_level < 20).length;
      g.gps_off_count = constables.filter(c => !c.gps_enabled).length;
      const gc = groupsCreated.find(gc => gc.si_group_id === g.si_group_id);
      if (gc) gc.constable_count = constables.length;
    }

    // Generate some alerts for imported officers
    const alertTypes = ["CHECKIN", "ZONE_EXIT", "GPS_OFF"];
    db.alerts = db.officers.slice(0, 8).map(o => ({
      alert_id: uuid(), alert_type: alertTypes[Math.floor(Math.random() * alertTypes.length)],
      type: "checkin", status: "ACTIVE", alert_status: "ACTIVE",
      message: `Alert for ${o.name}`, created_at: new Date().toISOString(), timestamp: new Date().toISOString(),
      personnel_id: o.personnel_id, personnel_name: o.name, name: o.name,
      badge_id: o.badge_id, phone: o.phone, role: o.role, si_group_id: o.si_group_id,
      acknowledged: false, is_offline_sync: false,
    }));

    res.json({
      rows_processed: rowCount,
      errors,
      warnings,
      groups_created: groupsCreated,
      generated_pins: allAssigned,
      all_assigned: allAssigned,
    });
  } catch (e) {
    console.error("Import error:", e);
    res.status(500).json({ detail: "Failed to parse Excel: " + e.message });
  }
});

// ── Map ───────────────────────────────────────────────────────────────────────
app.get("/api/map/officer-trails", (req, res) => {
  const ids = (req.query.personnel_ids || "").split(",").filter(Boolean);
  const trails = {};
  ids.forEach(id => {
    const officer = db.officers.find(o => o.personnel_id === id);
    if (!officer) return;
    const baseLat = officer.latitude || ANANTHAPUR_CENTER.lat;
    const baseLng = officer.longitude || ANANTHAPUR_CENTER.lng;
    trails[id] = Array.from({ length: 20 }, (_, i) => ({
      latitude: baseLat + (Math.random() - 0.5) * 0.005,
      longitude: baseLng + (Math.random() - 0.5) * 0.005,
      is_offline_sync: Math.random() > 0.8,
    }));
  });
  res.json(trails);
});

app.get("/api/map/movement-trail/:personnelId", (req, res) => {
  const officer = db.officers.find(o => o.personnel_id === req.params.personnelId);
  const baseLat = officer?.latitude || ANANTHAPUR_CENTER.lat;
  const baseLng = officer?.longitude || ANANTHAPUR_CENTER.lng;
  res.json(Array.from({ length: 30 }, (_, i) => ({
    track_id: uuid(), latitude: baseLat + (Math.random() - 0.5) * 0.005,
    longitude: baseLng + (Math.random() - 0.5) * 0.005, is_inside_geofence: Math.random() > 0.2,
    is_offline_sync: Math.random() > 0.8, timestamp: new Date(Date.now() - i * 300000).toISOString(), accuracy_m: 5 + Math.random() * 20,
  })));
});

app.get("/api/map/heatmap", (req, res) => {
  res.json(db.officers.filter(o => o.latitude).map(o => ({
    latitude: o.latitude, longitude: o.longitude, weight: 0.5 + Math.random() * 0.5,
  })));
});

// ── Food ──────────────────────────────────────────────────────────────────────
app.get("/api/food/requests", (req, res) => res.json(db.foodRequests));
app.get("/api/food/my-requests", (req, res) => res.json(db.foodRequests.slice(0, 2)));
app.get("/api/food/map-pins", (req, res) => {
  res.json(db.foodRequests.map(f => ({
    alert_id: f.id, latitude: f.latitude, longitude: f.longitude,
    officer_name: f.officer_name, food_type: f.food_type,
    num_people: f.num_people, location_name: f.location_name, created_at: f.created_at,
  })));
});
app.post("/api/food/request", (req, res) => {
  const fr = { id: uuid(), officer_id: "ADMIN-001", officer_name: "Officer", status: "PENDING", created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...req.body };
  db.foodRequests.unshift(fr);
  res.json(fr);
});
app.patch("/api/food/requests/:id/status", (req, res) => {
  const fr = db.foodRequests.find(f => f.id === req.params.id);
  if (fr) { fr.status = req.body.status; fr.updated_at = new Date().toISOString(); }
  res.json(fr || { detail: "Not found" });
});

// ── Officer ───────────────────────────────────────────────────────────────────
app.get("/api/officer/me", (req, res) => {
  res.json({
    personnel_id: "SI-001", name: "SI Nagarjuna Reddy", role: "SI", badge_id: "AP-SI-102",
    phone: "9440202020", si_group_id: "SI-GRP-01",
    duty: { status: "ACTIVE", location_name: "Anantapur Railway Station", duty_start: new Date(Date.now() - 3600000).toISOString(), duty_end: new Date(Date.now() + 14400000).toISOString() },
    checked_in: true, checked_in_at: new Date(Date.now() - 1800000).toISOString(),
  });
});
app.get("/api/officer/my-duty", (req, res) => {
  res.json({
    id: uuid(), officer_id: "CON-001", supervisor_id: "SI-001", location_name: "Gandhi Statue Circle",
    latitude: 14.6858, longitude: 77.5924, geofence_radius: 200, status: "ACTIVE",
    start_time: new Date(Date.now() - 3600000).toISOString(), end_time: new Date(Date.now() + 14400000).toISOString(),
    check_in_time: new Date(Date.now() - 1800000).toISOString(), check_out_time: null, check_in_face_verified: true, created_at: new Date().toISOString(),
  });
});
app.post("/api/officer/checkin", (req, res) => res.json({ message: "Checked in", attendance_id: uuid() }));
app.post("/api/officer/checkout", (req, res) => res.json({ message: "Checked out", compliance_score: 85 + Math.random() * 15 }));
app.post("/api/officer/device-status", (req, res) => res.json({ status: "ok" }));
app.post("/api/officer/location-update", (req, res) => res.json({ status: "ok", inside_geofence: Math.random() > 0.2, duty_id: uuid() }));
app.post("/api/officer/free-time-request", (req, res) => res.json({ message: "Request submitted", request_id: uuid() }));
app.get("/api/officer/free-time-status", (req, res) => res.json({ has_active: false }));
app.post("/api/officer/offline-violations", (req, res) => res.json({ accepted: req.body?.length || 0 }));
app.post("/api/officer/sos", (req, res) => {
  const a = { alert_id: uuid(), alert_type: "SOS", name: "Officer SOS", badge_id: "AP-001", phone: "9440101010", message: req.body?.message || "SOS Alert!", created_at: new Date().toISOString() };
  db.sosAlerts.push(a);
  res.json(a);
});
app.get("/api/officer/alerts", (req, res) => res.json(db.alerts.slice(0, 5)));

// ── SI ────────────────────────────────────────────────────────────────────────
app.get("/api/si/dashboard", (req, res) => {
  const siGroup = db.groups[0] || { si_group_id: "SI-GRP-01", si_name: "SI Nagarjuna Reddy" };
  const constables = db.officers.filter(o => o.si_group_id === siGroup.si_group_id && o.role === "CONSTABLE");
  res.json({
    ...siGroup,
    constables: constables.map(c => ({
      ...c, badge_number: c.badge_id, is_inside_geofence: c.is_inside, last_location_time: c.last_status_at,
    })),
    active_alerts: db.alerts.filter(a => a.status === "ACTIVE").length,
    free_time_requests: [],
  });
});
app.post("/api/si/checkin", (req, res) => res.json({ message: "SI checked in" }));
app.post("/api/si/checkout", (req, res) => res.json({ message: "SI checked out" }));
app.post("/api/si/location-update", (req, res) => res.json({ status: "ok" }));
app.get("/api/si/live-map", (req, res) => res.json(getLiveOfficers("CONSTABLE,SI")));
app.get("/api/si/alerts", (req, res) => res.json(db.alerts.slice(0, 10)));
app.post("/api/si/acknowledge-alert/:alertId", (req, res) => {
  const a = db.alerts.find(a => a.alert_id === req.params.alertId);
  if (a) { a.status = "ACKNOWLEDGED"; a.alert_status = "ACKNOWLEDGED"; a.acknowledged = true; }
  res.json({ message: "Acknowledged" });
});
app.post("/api/si/approve-free-time/:requestId", (req, res) => res.json({ message: "Approved", coverage_pct: 80 }));
app.post("/api/si/rate-constable/:constableId", (req, res) => res.json({ message: "Rated" }));

// ── DSP ───────────────────────────────────────────────────────────────────────
app.get("/api/dsp/dashboard", (req, res) => {
  res.json({
    dsp_name: "DSP Lakshmi Devi",
    total_officers: db.officers.length,
    groups: db.groups.map(g => ({
      ...g,
      constable_count: db.officers.filter(o => o.si_group_id === g.si_group_id && o.role === "CONSTABLE").length,
    })),
    active_alerts: db.alerts.filter(a => a.status === "ACTIVE").length,
  });
});
app.get("/api/dsp/officers", (req, res) => {
  const sis = db.officers.filter(o => o.role === "SI");
  const constables = db.officers.filter(o => o.role === "CONSTABLE");
  res.json({ sis, constables });
});
app.get("/api/dsp/alerts", (req, res) => res.json(db.alerts));
app.get("/api/dsp/live-map", (req, res) => {
  const roles = req.query.roles || "CONSTABLE,SI";
  res.json(getLiveOfficers(roles));
});
app.get("/api/dsp/performance", (req, res) => {
  res.json(db.officers.filter(o => ["SI", "CONSTABLE"].includes(o.role)).map(o => ({
    personnel_id: o.personnel_id, duty_id: uuid(), compliance_score: 50 + Math.random() * 50,
    violation_count: Math.floor(Math.random() * 5), rating: (3 + Math.random() * 2).toFixed(1),
    notes: "",
  })));
});
app.get("/api/dsp/person-detail/:pid", (req, res) => {
  const officer = db.officers.find(o => o.personnel_id === req.params.pid);
  if (!officer) return res.status(404).json({ detail: "Not found" });
  res.json({
    ...officer,
    recent_violations: Array.from({ length: Math.floor(Math.random() * 3) }, () => ({
      violation_id: uuid(), violation_type: "ZONE_EXIT", created_at: new Date(Date.now() - Math.random() * 86400000).toISOString(),
    })),
    recent_alerts: db.alerts.filter(a => a.personnel_id === officer.personnel_id).slice(0, 5),
  });
});
app.post("/api/dsp/send-high-alert", (req, res) => {
  const b = { msg_id: uuid(), alert_type: "HIGH_ALERT", message: req.body.message, target_type: req.body.target_type || "ALL", sender_name: "DSP", created_at: new Date().toISOString() };
  db.broadcasts.unshift(b);
  res.json({ message: "Alert sent" });
});
app.post("/api/dsp/acknowledge-alert/:alertId", (req, res) => {
  const a = db.alerts.find(a => a.alert_id === req.params.alertId);
  if (a) { a.status = "ACKNOWLEDGED"; a.alert_status = "ACKNOWLEDGED"; }
  res.json({ message: "Acknowledged" });
});
app.post("/api/dsp/rate-si/:siId", (req, res) => res.json({ message: "Rated" }));

// ── CI ────────────────────────────────────────────────────────────────────────
app.get("/api/ci/dashboard", (req, res) => {
  res.json({
    ci_name: "CI Ramesh Babu",
    total_officers: db.officers.length,
    groups: db.groups.slice(0, 4).map(g => ({
      ...g,
      constable_count: db.officers.filter(o => o.si_group_id === g.si_group_id && o.role === "CONSTABLE").length,
    })),
    active_alerts: db.alerts.filter(a => a.status === "ACTIVE").length,
  });
});
app.get("/api/ci/officers", (req, res) => {
  const sis = db.officers.filter(o => o.role === "SI");
  const constables = db.officers.filter(o => o.role === "CONSTABLE");
  res.json({ sis, constables });
});
app.get("/api/ci/alerts", (req, res) => res.json(db.alerts));
app.get("/api/ci/live-map", (req, res) => {
  const roles = req.query.roles || "CONSTABLE,SI";
  res.json(getLiveOfficers(roles));
});
app.get("/api/ci/performance", (req, res) => {
  res.json(db.officers.filter(o => ["SI", "CONSTABLE"].includes(o.role)).map(o => ({
    personnel_id: o.personnel_id, duty_id: uuid(), compliance_score: 50 + Math.random() * 50,
    violation_count: Math.floor(Math.random() * 5), rating: (3 + Math.random() * 2).toFixed(1),
  })));
});
app.get("/api/ci/person-detail/:pid", (req, res) => {
  const officer = db.officers.find(o => o.personnel_id === req.params.pid);
  if (!officer) return res.status(404).json({ detail: "Not found" });
  res.json({ ...officer, recent_violations: [], recent_alerts: [] });
});
app.post("/api/ci/send-high-alert", (req, res) => res.json({ message: "Alert sent" }));
app.post("/api/ci/acknowledge-alert/:alertId", (req, res) => {
  const a = db.alerts.find(a => a.alert_id === req.params.alertId);
  if (a) { a.status = "ACKNOWLEDGED"; a.alert_status = "ACKNOWLEDGED"; }
  res.json({ message: "Acknowledged" });
});

// ── SP ────────────────────────────────────────────────────────────────────────
app.get("/api/sp/dashboard", (req, res) => {
  res.json({
    sp_name: "SP Rajesh Kumar",
    total_officers: db.officers.length,
    groups: db.groups,
    active_alerts: db.alerts.filter(a => a.status === "ACTIVE").length,
  });
});
app.get("/api/sp/officers", (req, res) => {
  const sis = db.officers.filter(o => o.role === "SI");
  const constables = db.officers.filter(o => o.role === "CONSTABLE");
  res.json({ sis, constables });
});
app.get("/api/sp/alerts", (req, res) => res.json(db.alerts));
app.get("/api/sp/live-map", (req, res) => {
  const roles = req.query.roles || "CONSTABLE,SI,CI,DSP";
  res.json(getLiveOfficers(roles));
});
app.get("/api/sp/performance", (req, res) => {
  res.json(db.officers.map(o => ({
    personnel_id: o.personnel_id, duty_id: uuid(), compliance_score: 50 + Math.random() * 50,
    violation_count: Math.floor(Math.random() * 5), rating: (3 + Math.random() * 2).toFixed(1),
  })));
});

// ── Supervisor ────────────────────────────────────────────────────────────────
app.get("/api/supervisor/dashboard-overview", (req, res) => {
  res.json({
    total_officers: db.officers.length, on_duty: db.officers.filter(o => o.duty_status === "ACTIVE").length,
    checked_in: db.officers.length - 3, violations_today: 5, avg_compliance: 82,
    active_duties: [], recent_alerts: db.alerts.slice(0, 5),
  });
});
app.get("/api/supervisor/live-map", (req, res) => res.json(getLiveOfficers()));
app.get("/api/supervisor/officers-performance", (req, res) => res.json([]));
app.get("/api/supervisor/all-officers", (req, res) => res.json(db.officers));
app.post("/api/supervisor/assign-duty", (req, res) => res.json([{ id: uuid(), ...req.body, status: "ACTIVE", created_at: new Date().toISOString() }]));
app.post("/api/supervisor/send-high-alert", (req, res) => res.json([]));
app.post("/api/supervisor/rate-duty", (req, res) => res.json({ id: uuid(), ...req.body }));

// ── Routes ────────────────────────────────────────────────────────────────────
app.get("/api/routes/my-route", (req, res) => res.json(null));
app.get("/api/routes/officer/:officerId", (req, res) => res.json(null));
app.post("/api/routes/assign", (req, res) => res.json({ id: uuid(), ...req.body }));
app.get("/api/routes/zones", (req, res) => res.json([]));
app.post("/api/routes/zones", (req, res) => res.json({ id: uuid(), ...req.body }));
app.post("/api/routes/sync", (req, res) => res.json({ status: "ok", records_accepted: req.body?.locations?.length || 0 }));

// ── Reports ───────────────────────────────────────────────────────────────────
app.get("/api/reports/download", (req, res) => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(db.officers.map(o => ({ Name: o.name, Badge: o.badge_id, Role: o.role, Group: o.si_group_id || "" })));
  XLSX.utils.book_append_sheet(wb, ws, "Report");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.send(Buffer.from(buf));
});

// ── Catch-all for any missed endpoints ────────────────────────────────────────
app.all("/api/*", (req, res) => {
  console.log(`[MOCK] Unhandled: ${req.method} ${req.path}`);
  res.json({ status: "ok", mock: true, path: req.path });
});

// ═══════════════════════════════════════════════════════════════════════════════
// START
// ═══════════════════════════════════════════════════════════════════════════════
const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`\n🚔 Mock Backend running on http://localhost:${PORT}`);
  console.log(`   ${db.officers.length} officers | ${db.groups.length} groups | ${db.alerts.length} alerts`);
  console.log(`   Excel import: POST /api/admin/import-duty-excel\n`);
});
