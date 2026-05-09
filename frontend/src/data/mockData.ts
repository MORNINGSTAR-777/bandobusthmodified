// ─── Andhra Pradesh Police – Bandobusth Mock Data ───────────────────────────
export const ANANTHAPUR_CENTER: [number, number] = [14.6819, 77.5937]; // kept for backward compat
export const AP_CENTER: [number, number] = [15.9129, 79.7400];

export interface Personnel {
  id: string;
  name: string;
  nameTE: string;
  rank: string;
  rankTE: string;
  badge: string;
  role: "supervisor" | "officer";
  phone: string;
  photo: string;
  password: string;
  rating: number;
  totalDuties: number;
  complianceScore: number;
}

export const mockPersonnel: Personnel[] = [
  { id: "SUP001", name: "Inspector Ravi Kumar", nameTE: "ఇన్స్పెక్టర్ రవి కుమార్", rank: "Inspector", rankTE: "ఇన్స్పెక్టర్", badge: "AP-INS-001", role: "supervisor", phone: "9440001111", photo: "https://i.pravatar.cc/150?img=33", password: "supervisor123", rating: 4.8, totalDuties: 142, complianceScore: 96 },
  { id: "SUP002", name: "DSP Lakshmi Devi", nameTE: "డిఎస్పి లక్ష్మి దేవి", rank: "DSP", rankTE: "డిఎస్పి", badge: "AP-DSP-002", role: "supervisor", phone: "9440002222", photo: "https://i.pravatar.cc/150?img=47", password: "supervisor123", rating: 4.9, totalDuties: 98, complianceScore: 98 },
  { id: "OFF001", name: "Constable Venkata Rao", nameTE: "కానిస్టేబుల్ వెంకట రావు", rank: "Constable", rankTE: "కానిస్టేబుల్", badge: "AP-CON-101", role: "officer", phone: "9440101010", photo: "https://i.pravatar.cc/150?img=12", password: "officer123", rating: 4.2, totalDuties: 67, complianceScore: 88 },
  { id: "OFF002", name: "SI Nagarjuna Reddy", nameTE: "ఎస్ఐ నాగార్జున రెడ్డి", rank: "Sub Inspector", rankTE: "సబ్ ఇన్స్పెక్టర్", badge: "AP-SI-102", role: "officer", phone: "9440202020", photo: "https://i.pravatar.cc/150?img=15", password: "officer123", rating: 4.5, totalDuties: 89, complianceScore: 92 },
  { id: "OFF003", name: "Constable Sridhar Babu", nameTE: "కానిస్టేబుల్ శ్రీధర్ బాబు", rank: "Constable", rankTE: "కానిస్టేబుల్", badge: "AP-CON-103", role: "officer", phone: "9440303030", photo: "https://i.pravatar.cc/150?img=20", password: "officer123", rating: 3.9, totalDuties: 45, complianceScore: 79 },
  { id: "OFF004", name: "HC Padmavathi", nameTE: "హెచ్‌సి పద్మావతి", rank: "Head Constable", rankTE: "హెడ్ కానిస్టేబుల్", badge: "AP-HC-104", role: "officer", phone: "9440404040", photo: "https://i.pravatar.cc/150?img=44", password: "officer123", rating: 4.7, totalDuties: 112, complianceScore: 95 },
  { id: "OFF005", name: "SI Kiran Kumar", nameTE: "ఎస్ఐ కిరణ్ కుమార్", rank: "Sub Inspector", rankTE: "సబ్ ఇన్స్పెక్టర్", badge: "AP-SI-105", role: "officer", phone: "9440505050", photo: "https://i.pravatar.cc/150?img=18", password: "officer123", rating: 4.3, totalDuties: 73, complianceScore: 87 },
  { id: "OFF006", name: "Constable Anitha Rani", nameTE: "కానిస్టేబుల్ అనిత రాణి", rank: "Constable", rankTE: "కానిస్టేబుల్", badge: "AP-CON-106", role: "officer", phone: "9440606060", photo: "https://i.pravatar.cc/150?img=48", password: "officer123", rating: 4.1, totalDuties: 54, complianceScore: 83 },
];

// All 26 AP districts — key locations for duty assignment
export const anantapurLocations = [
  // ── Anantapur District ────────────────────────────────────────────────────
  { name: "Anantapur Railway Station", nameTE: "అనంతపురం రైల్వే స్టేషన్", lat: 14.6753, lng: 77.5993, district: "Anantapur" },
  { name: "Anantapur SP Office", nameTE: "అనంతపురం ఎస్పి కార్యాలయం", lat: 14.6880, lng: 77.5897, district: "Anantapur" },
  { name: "Anantapur Collectorate", nameTE: "అనంతపురం కలెక్టరేట్", lat: 14.6912, lng: 77.5878, district: "Anantapur" },
  { name: "Gandhi Statue Circle", nameTE: "గాంధీ విగ్రహం సర్కిల్", lat: 14.6858, lng: 77.5924, district: "Anantapur" },
  // ── Visakhapatnam District ────────────────────────────────────────────────
  { name: "Visakhapatnam Railway Station", nameTE: "విశాఖపట్నం రైల్వే స్టేషన్", lat: 17.6868, lng: 83.2185, district: "Visakhapatnam" },
  { name: "Vizag SP Office", nameTE: "విజయ్ ఎస్పి కార్యాలయం", lat: 17.7231, lng: 83.3012, district: "Visakhapatnam" },
  { name: "Vizag Port Gate", nameTE: "విజాగ్ పోర్ట్ గేట్", lat: 17.6933, lng: 83.2847, district: "Visakhapatnam" },
  { name: "RK Beach Police Station", nameTE: "ఆర్కే బీచ్ పోలీస్ స్టేషన్", lat: 17.7172, lng: 83.3182, district: "Visakhapatnam" },
  { name: "MVP Colony Junction", nameTE: "ఎంవీపీ కాలనీ జంక్షన్", lat: 17.7485, lng: 83.3350, district: "Visakhapatnam" },
  // ── Vijayawada / Krishna District ─────────────────────────────────────────
  { name: "Vijayawada Railway Station", nameTE: "విజయవాడ రైల్వే స్టేషన్", lat: 16.5167, lng: 80.6167, district: "Krishna" },
  { name: "Vijayawada SP Office", nameTE: "విజయవాడ ఎస్పి కార్యాలయం", lat: 16.5062, lng: 80.6480, district: "Krishna" },
  { name: "Benz Circle", nameTE: "బెంజ్ సర్కిల్", lat: 16.5193, lng: 80.6305, district: "Krishna" },
  { name: "Kanaka Durga Temple Road", nameTE: "కనక దుర్గమ్మ దేవాలయ మార్గం", lat: 16.5162, lng: 80.6079, district: "Krishna" },
  { name: "Vijayawada Bus Stand", nameTE: "విజయవాడ బస్ స్టాండ్", lat: 16.5150, lng: 80.6273, district: "Krishna" },
  // ── Guntur District ───────────────────────────────────────────────────────
  { name: "Guntur Railway Station", nameTE: "గుంటూరు రైల్వే స్టేషన్", lat: 16.3067, lng: 80.4365, district: "Guntur" },
  { name: "Guntur SP Office", nameTE: "గుంటూరు ఎస్పి కార్యాలయం", lat: 16.3100, lng: 80.4354, district: "Guntur" },
  { name: "Guntur Collectorate", nameTE: "గుంటూరు కలెక్టరేట్", lat: 16.3044, lng: 80.4354, district: "Guntur" },
  { name: "Brodipet Bus Stand", nameTE: "బ్రాడీపేట బస్ స్టాండ్", lat: 16.3020, lng: 80.4400, district: "Guntur" },
  // ── Tirupati / Chittoor District ──────────────────────────────────────────
  { name: "Tirupati Railway Station", nameTE: "తిరుపతి రైల్వే స్టేషన్", lat: 13.6454, lng: 79.4182, district: "Chittoor" },
  { name: "Tirupati SP Office", nameTE: "తిరుపతి ఎస్పి కార్యాలయం", lat: 13.6288, lng: 79.4192, district: "Chittoor" },
  { name: "Tirumala Hill Road", nameTE: "తిరుమల కొండ మార్గం", lat: 13.6833, lng: 79.3505, district: "Chittoor" },
  { name: "Chittoor SP Office", nameTE: "చిత్తూరు ఎస్పి కార్యాలయం", lat: 13.2172, lng: 79.1003, district: "Chittoor" },
  // ── Kurnool District ──────────────────────────────────────────────────────
  { name: "Kurnool Railway Station", nameTE: "కర్నూలు రైల్వే స్టేషన్", lat: 15.8350, lng: 78.0400, district: "Kurnool" },
  { name: "Kurnool SP Office", nameTE: "కర్నూలు ఎస్పి కార్యాలయం", lat: 15.8281, lng: 78.0373, district: "Kurnool" },
  { name: "Kurnool Bus Stand", nameTE: "కర్నూలు బస్ స్టాండ్", lat: 15.8283, lng: 78.0424, district: "Kurnool" },
  // ── Nellore District ──────────────────────────────────────────────────────
  { name: "Nellore Railway Station", nameTE: "నెల్లూరు రైల్వే స్టేషన్", lat: 14.4401, lng: 79.9800, district: "Nellore" },
  { name: "Nellore SP Office", nameTE: "నెల్లూరు ఎస్పి కార్యాలయం", lat: 14.4426, lng: 79.9865, district: "Nellore" },
  { name: "Nellore Bus Stand", nameTE: "నెల్లూరు బస్ స్టాండ్", lat: 14.4348, lng: 79.9861, district: "Nellore" },
  // ── Kadapa District ───────────────────────────────────────────────────────
  { name: "Kadapa Railway Station", nameTE: "కడప రైల్వే స్టేషన్", lat: 14.4673, lng: 78.8242, district: "Kadapa" },
  { name: "Kadapa SP Office", nameTE: "కడప ఎస్పి కార్యాలయం", lat: 14.4680, lng: 78.8220, district: "Kadapa" },
  // ── East Godavari District ────────────────────────────────────────────────
  { name: "Rajahmundry Railway Station", nameTE: "రాజమండ్రి రైల్వే స్టేషన్", lat: 17.0005, lng: 81.8040, district: "East Godavari" },
  { name: "Rajahmundry SP Office", nameTE: "రాజమండ్రి ఎస్పి కార్యాలయం", lat: 17.0074, lng: 81.7840, district: "East Godavari" },
  { name: "Godavari Barrage", nameTE: "గోదావరి బ్యారేజ్", lat: 17.0062, lng: 81.7800, district: "East Godavari" },
  { name: "Kakinada Port Road", nameTE: "కాకినాడ పోర్ట్ రోడ్", lat: 16.9891, lng: 82.2475, district: "East Godavari" },
  // ── West Godavari District ────────────────────────────────────────────────
  { name: "Eluru Railway Station", nameTE: "ఏలూరు రైల్వే స్టేషన్", lat: 16.7107, lng: 81.0952, district: "West Godavari" },
  { name: "Eluru SP Office", nameTE: "ఏలూరు ఎస్పి కార్యాలయం", lat: 16.7100, lng: 81.0950, district: "West Godavari" },
  { name: "Bhimavaram Town Centre", nameTE: "భీమవరం పట్టణ కేంద్రం", lat: 16.5449, lng: 81.5212, district: "West Godavari" },
  // ── Prakasam District ─────────────────────────────────────────────────────
  { name: "Ongole Railway Station", nameTE: "ఒంగోలు రైల్వే స్టేషన్", lat: 15.5057, lng: 80.0499, district: "Prakasam" },
  { name: "Ongole SP Office", nameTE: "ఒంగోలు ఎస్పి కార్యాలయం", lat: 15.5050, lng: 80.0500, district: "Prakasam" },
  // ── Srikakulam District ───────────────────────────────────────────────────
  { name: "Srikakulam SP Office", nameTE: "శ్రీకాకుళం ఎస్పి కార్యాలయం", lat: 18.2949, lng: 83.8938, district: "Srikakulam" },
  { name: "Srikakulam Bus Stand", nameTE: "శ్రీకాకుళం బస్ స్టాండ్", lat: 18.2963, lng: 83.8990, district: "Srikakulam" },
  // ── Vizianagaram District ─────────────────────────────────────────────────
  { name: "Vizianagaram SP Office", nameTE: "విజయనగరం ఎస్పి కార్యాలయం", lat: 18.1066, lng: 83.3956, district: "Vizianagaram" },
  { name: "Vizianagaram Railway Station", nameTE: "విజయనగరం రైల్వే స్టేషన్", lat: 18.1127, lng: 83.3979, district: "Vizianagaram" },
  // ── Bapatla District ──────────────────────────────────────────────────────
  { name: "Bapatla Town Centre", nameTE: "బాపట్ల పట్టణ కేంద్రం", lat: 15.9031, lng: 80.4670, district: "Bapatla" },
  // ── Palnadu District ──────────────────────────────────────────────────────
  { name: "Narasaraopet SP Office", nameTE: "నరసారావుపేట ఎస్పి కార్యాలయం", lat: 16.2343, lng: 79.9900, district: "Palnadu" },
  // ── Sri Sathya Sai District ───────────────────────────────────────────────
  { name: "Puttaparthi", nameTE: "పుట్టపర్తి", lat: 14.1650, lng: 77.8142, district: "Sri Sathya Sai" },
  // ── Alluri Sitharama Raju District ───────────────────────────────────────
  { name: "Paderu Town", nameTE: "పాడేరు పట్టణం", lat: 18.0707, lng: 82.6728, district: "Alluri Sitharama Raju" },
  // ── Anakapalli District ───────────────────────────────────────────────────
  { name: "Anakapalli Town Centre", nameTE: "అనకాపల్లి పట్టణ కేంద్రం", lat: 17.6910, lng: 82.9990, district: "Anakapalli" },
];

export const heatmapData: [number, number, number][] = [
  [14.6753, 77.5993, 1.0], [14.6757, 77.5989, 0.9], [14.6749, 77.5997, 0.8],
  [14.6831, 77.5951, 0.95], [14.6835, 77.5947, 0.85], [14.6828, 77.5955, 0.9],
  [14.6795, 77.5968, 0.8], [14.6799, 77.5964, 0.7],
  [14.6858, 77.5924, 0.6], [14.6861, 77.5921, 0.55],
  [14.6841, 77.5906, 0.65], [14.6845, 77.5903, 0.6],
  [14.6819, 77.5937, 0.5], [14.6822, 77.5934, 0.45],
  [14.6880, 77.5897, 0.3], [14.6883, 77.5894, 0.25],
  [14.6763, 77.5912, 0.45], [14.6767, 77.5909, 0.4],
  [14.6823, 77.5929, 0.55], [14.6826, 77.5926, 0.5],
  [14.6712, 77.5889, 0.75], [14.6716, 77.5886, 0.7],
];

export interface DutyRecord {
  dutyId: string;
  personnelId: string;
  locationName: string;
  locationNameTE: string;
  lat: number;
  lng: number;
  geofenceRadius: number;
  startTime: string;
  endTime: string;
  status: "active" | "completed" | "pending";
  checkInTime?: string;
  checkOutTime?: string;
  rating?: number;
  eventName?: string;
  eventNameTE?: string;
}

export const initialDuties: DutyRecord[] = [
  {
    dutyId: "DUTY-001", personnelId: "OFF001",
    locationName: "Anantapur Railway Station", locationNameTE: "అనంతపురం రైల్వే స్టేషన్",
    lat: 14.6753, lng: 77.5993, geofenceRadius: 500,
    startTime: new Date(Date.now() - 3600000).toISOString(),
    endTime: new Date(Date.now() + 14400000).toISOString(),
    status: "active", checkInTime: new Date(Date.now() - 3500000).toISOString(),
    eventName: "Railway Station Surveillance", eventNameTE: "రైల్వే స్టేషన్ నిఘా",
  },
  {
    dutyId: "DUTY-002", personnelId: "OFF002",
    locationName: "Gandhi Statue Circle", locationNameTE: "గాంధీ విగ్రహం సర్కిల్",
    lat: 14.6858, lng: 77.5924, geofenceRadius: 500,
    startTime: new Date(Date.now() - 7200000).toISOString(),
    endTime: new Date(Date.now() + 7200000).toISOString(),
    status: "active", checkInTime: new Date(Date.now() - 7100000).toISOString(),
    eventName: "VIP Route Security", eventNameTE: "వీఐపీ రూట్ సెక్యూరిటీ",
  },
  {
    dutyId: "DUTY-003", personnelId: "OFF004",
    locationName: "Anantapur Market Area", locationNameTE: "అనంతపురం మార్కెట్ ఏరియా",
    lat: 14.6831, lng: 77.5951, geofenceRadius: 500,
    startTime: new Date(Date.now() - 1800000).toISOString(),
    endTime: new Date(Date.now() + 18000000).toISOString(),
    status: "active", checkInTime: new Date(Date.now() - 1700000).toISOString(),
    eventName: "Market Crowd Management", eventNameTE: "మార్కెట్ జనసమూహ నిర్వహణ",
  },
];

export interface LiveLocation {
  personnelId: string;
  lat: number;
  lng: number;
  accuracy: number;
  insideGeofence: boolean;
  lastUpdate: string;
  speed?: number;
  heading?: number;
  outsideGeofenceSince?: string;   // ISO timestamp when officer went outside (undefined = inside)
  fiveMinAlertSent?: boolean;       // whether the 5-min gray alert has fired this breach
}

export const initialLiveLocations: LiveLocation[] = [
  { personnelId: "OFF001", lat: 14.6756, lng: 77.5990, accuracy: 8, insideGeofence: true, lastUpdate: new Date().toISOString(), speed: 0.5 },
  { personnelId: "OFF002", lat: 14.6862, lng: 77.5920, accuracy: 10, insideGeofence: true, lastUpdate: new Date().toISOString(), speed: 0 },
  { personnelId: "OFF004", lat: 14.6845, lng: 77.5962, accuracy: 12, insideGeofence: false, lastUpdate: new Date().toISOString(), speed: 1.2, outsideGeofenceSince: new Date(Date.now() - 300000).toISOString() },
];

export interface Alert {
  alertId: string;
  type: "violation" | "high_alert" | "checkin" | "checkout" | "no_movement" | "geofence_breach" | "assignment";
  personnelId: string;
  message: string;
  messageTE: string;
  timestamp: string;
  status: "pending" | "acknowledged";
  priority: "low" | "medium" | "high" | "critical";
}

export const initialAlerts: Alert[] = [
  { alertId: "ALT-001", type: "geofence_breach", personnelId: "OFF004", message: "HC Padmavathi has exited geofence at Market Area", messageTE: "హెచ్‌సి పద్మావతి మార్కెట్ ఏరియా జియో-ఫెన్స్ వెలుపల ఉంది", timestamp: new Date(Date.now() - 300000).toISOString(), status: "pending", priority: "high" },
  { alertId: "ALT-002", type: "no_movement", personnelId: "OFF002", message: "SI Nagarjuna Reddy – No movement for 5+ minutes", messageTE: "ఎస్ఐ నాగార్జున రెడ్డి – 5 నిమిషాల పైగా కదలిక లేదు", timestamp: new Date(Date.now() - 600000).toISOString(), status: "pending", priority: "medium" },
  { alertId: "ALT-003", type: "checkin", personnelId: "OFF001", message: "Constable Venkata Rao checked in at Railway Station", messageTE: "కానిస్టేబుల్ వెంకట రావు రైల్వే స్టేషన్‌లో చెక్-ఇన్ చేశాడు", timestamp: new Date(Date.now() - 3500000).toISOString(), status: "acknowledged", priority: "low" },
];
