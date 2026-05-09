/**
 * ImportDuties — supports two Excel formats (auto-detected from header row).
 *
 * Format A (hierarchical, 21 cols — old template):
 *   DSP Name | DSP Badge | DSP Phone | CI Name | CI Badge | CI Phone |
 *   SI Name | SI Badge | SI Phone | SI Group ID | Constable Name | Constable Badge | Constable Phone |
 *   Event | Location | Lat | Lng | Radius | Duty Start | Duty End | Team Flag
 *
 * Format B (flat, 14 cols — new format):
 *   Name | Badge ID | Phone | Role | Parent Phone | SI Group ID |
 *   Event | Location | Lat | Lng | Radius | Duty Start | Duty End | Team Flag
 */
import { useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";

const BASE_URL = "";

interface PreviewPerson {
  rowIdx: number;
  name: string;
  phone: string;
  role: string;
  parentPhone: string;
  siGroupId: string;
  hasPhone: boolean;
  hasRole: boolean;
}

interface OfficerCredential {
  personnel_id: string;
  name: string;
  phone: string;
  role: string;
  si_group_id: string;
  pin: string | null;
  duty_lat?: number | null;
  duty_lng?: number | null;
  location_name?: string;
}

interface ImportResult {
  rows_processed: number;
  errors: string[];
  warnings: string[];
  groups_created: Array<{ si_group_id: string; si_name: string; ci_name: string; dsp_name: string; constable_count: number }>;
  generated_pins: OfficerCredential[];
  all_assigned: OfficerCredential[];
}

const VALID_ROLES = new Set(["DSP", "CI", "SI", "CONSTABLE"]);

function normalizePhone(raw: any): string {
  if (!raw) return "";
  const s = String(raw).trim().replace(/\s/g, "");
  // If numeric (possibly float like 9300000005.0), convert to integer string
  if (/^\d+(\.\d+)?$/.test(s)) return String(Math.round(Number(s)));
  return s;
}

function detectFormat(headerRow: any[]): "A" | "B" {
  const col3 = String(headerRow[3] ?? "").trim().toUpperCase();
  if (col3.includes("CI") || col3.includes("DSP")) return "A";
  return "B";
}

function parseHierarchicalRows(rows: any[][]): PreviewPerson[] {
  const persons = new Map<string, PreviewPerson>();
  let rowIdx = 2;
  for (const row of rows) {
    if (!row || row.every((v: any) => !v)) { rowIdx++; continue; }

    const dspPhone = normalizePhone(row[2]);
    const ciPhone  = normalizePhone(row[5]);
    const siPhone  = normalizePhone(row[8]);
    const siGroup  = String(row[9] || "").trim();
    const conPhone = normalizePhone(row[12]);

    if (dspPhone && !persons.has(dspPhone))
      persons.set(dspPhone, { rowIdx, name: String(row[0] || "").trim(), phone: dspPhone, role: "DSP",       parentPhone: "",       siGroupId: "",      hasPhone: true, hasRole: true });
    if (ciPhone  && !persons.has(ciPhone))
      persons.set(ciPhone,  { rowIdx, name: String(row[3] || "").trim(), phone: ciPhone,  role: "CI",        parentPhone: dspPhone, siGroupId: "",      hasPhone: true, hasRole: true });
    if (siPhone  && !persons.has(siPhone))
      persons.set(siPhone,  { rowIdx, name: String(row[6] || "").trim(), phone: siPhone,  role: "SI",        parentPhone: ciPhone || dspPhone, siGroupId: siGroup, hasPhone: true, hasRole: true });
    if (conPhone && !persons.has(conPhone))
      persons.set(conPhone, { rowIdx, name: String(row[10] || "").trim(), phone: conPhone, role: "CONSTABLE", parentPhone: siPhone || ciPhone || dspPhone, siGroupId: siGroup, hasPhone: !!conPhone, hasRole: true });

    rowIdx++;
  }
  return Array.from(persons.values());
}

const ROLE_COLORS: Record<string, string> = {
  DSP: "bg-blue-100 text-blue-800",
  CI:  "bg-teal-100 text-teal-800",
  SI:  "bg-purple-100 text-purple-800",
  CONSTABLE: "bg-gray-100 text-gray-700",
};

export default function ImportDuties() {
  const { t } = useTranslation();
  const { token } = useAuthStore();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewPerson[]>([]);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const [detectedFormat, setDetectedFormat] = useState<"A" | "B" | null>(null);

  const parseExcel = useCallback(async (f: File) => {
    try {
      const XLSX = await import("xlsx");
      const buffer = await f.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
      if (!rows.length) { setError("Empty file"); return; }

      const fmt = detectFormat(rows[0]);
      setDetectedFormat(fmt);
      const dataRows = rows.slice(1);

      let persons: PreviewPerson[];
      if (fmt === "A") {
        persons = parseHierarchicalRows(dataRows);
      } else {
        persons = [];
        for (let i = 0; i < dataRows.length; i++) {
          const row = dataRows[i];
          if (!row || row.every((v: any) => !v)) continue;
          const phone = normalizePhone(row[2]);
          const role  = String(row[3] || "").trim().toUpperCase();
          persons.push({
            rowIdx: i + 2,
            name:        String(row[0] || "").trim(),
            phone,
            role,
            parentPhone: normalizePhone(row[4]),
            siGroupId:   String(row[5] || "").trim(),
            hasPhone: !!phone,
            hasRole:  VALID_ROLES.has(role),
          });
        }
      }
      setPreview(persons);
    } catch (e) {
      setError("Failed to parse Excel file: " + String(e));
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.name.endsWith(".xlsx")) { setError("Only .xlsx files are supported"); return; }
    setFile(f);
    setResult(null);
    setError("");
    setDetectedFormat(null);
    parseExcel(f);
  };

  const handleUpload = async () => {
    if (!file || !token) return;
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${BASE_URL}/api/admin/import-duty-excel`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (res.ok) {
        const data: ImportResult = await res.json();
        setResult(data);
        setPreview([]);
        setFile(null);
      } else {
        const d = await res.json();
        setError(d.detail || "Upload failed");
      }
    } catch { setError("Network error"); }
    finally { setUploading(false); }
  };

  const downloadCredentials = async (officers: OfficerCredential[]) => {
    const XLSX = await import("xlsx");
    const rows = officers.map((o) => ({
      "Name": o.name,
      "Personnel ID (Login)": o.personnel_id,
      "Phone": o.phone,
      "Role": o.role,
      "SI Group": o.si_group_id || "",
      "PIN": o.pin ?? "(existing — use reset if forgotten)",
      "Location Name": o.location_name || "(use first-login GPS)",
      "Duty Lat": o.duty_lat ?? "(first-login GPS)",
      "Duty Lng": o.duty_lng ?? "(first-login GPS)",
      "First Login Lat": "",
      "First Login Lng": "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 22 }, { wch: 38 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 36 },
      { wch: 24 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 16 },
    ];
    const wbOut = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wbOut, ws, "Credentials");
    XLSX.writeFile(wbOut, `bandobust_credentials_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  const hasErrors = preview.some((p) => !p.hasPhone || !p.hasRole);
  const canUpload = file && !hasErrors && preview.length > 0;

  // Build tree for preview: phone → node
  const phoneMap = new Map(preview.map((p) => [p.phone, p]));
  const roots = preview.filter((p) => !p.parentPhone || !phoneMap.has(p.parentPhone));

  function renderTree(nodes: PreviewPerson[], depth = 0): React.ReactNode {
    return nodes.map((p) => {
      const children = preview.filter((c) => c.parentPhone === p.phone);
      const bad = !p.hasPhone || !p.hasRole;
      return (
        <div key={p.phone || p.rowIdx} style={{ marginLeft: depth * 16 }}>
          <div className={`flex items-center gap-2 py-1 text-sm ${bad ? "bg-red-50 rounded px-1" : ""}`}>
            {depth > 0 && <span className="text-gray-300 select-none">└─</span>}
            <span className={`px-1.5 py-0.5 rounded text-xs font-bold ${ROLE_COLORS[p.role] || "bg-red-100 text-red-700"}`}>
              {p.role || "?"}
            </span>
            <span className="font-medium">{p.name || <span className="text-gray-400 italic">unnamed</span>}</span>
            <span className="text-gray-400 text-xs">{p.phone}</span>
            {p.siGroupId && <span className="font-mono text-xs bg-blue-100 text-blue-700 px-1.5 rounded">[{p.siGroupId}]</span>}
            {bad && <span className="text-red-600 text-xs font-medium ml-auto">Row {p.rowIdx}: {!p.hasPhone ? "missing phone" : "invalid role"}</span>}
          </div>
          {children.length > 0 && renderTree(children, depth + 1)}
        </div>
      );
    });
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-[#003087]">{t("admin.importDuties", "Import Duties")}</h1>

      {/* File picker */}
      <div className="bg-white rounded-xl shadow p-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          {t("admin.selectFile", "Select Excel file (.xlsx)")}
        </label>
        <input
          type="file"
          accept=".xlsx"
          onChange={handleFileChange}
          className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-[#003087] file:text-white hover:file:bg-[#002066]"
        />
        {detectedFormat ? (
          <p className="text-xs mt-2 font-medium">
            {detectedFormat === "A"
              ? <span className="text-teal-700">✓ Format A detected — hierarchical (DSP→CI→SI→Constable per row)</span>
              : <span className="text-blue-700">✓ Format B detected — flat (one row per person with Parent Phone)</span>}
          </p>
        ) : (
          <p className="text-xs text-gray-400 mt-2">
            Supports both formats: hierarchical (old template, 21 cols) and flat (new format, 14 cols). Auto-detected from header.
          </p>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-800">{error}</div>
      )}

      {/* Preview tree */}
      {preview.length > 0 && (
        <div className="bg-white rounded-xl shadow p-6">
          <h2 className="font-semibold mb-3">{t("admin.preview", "Import Preview")}</h2>
          <div className="border rounded-lg p-3 max-h-80 overflow-y-auto bg-gray-50">
            {renderTree(roots)}
          </div>
          <div className="mt-4 flex items-center justify-between">
            <p className="text-sm text-gray-600">
              {preview.length} persons
              {hasErrors && <span className="ml-2 text-red-600 font-medium">— fix errors before uploading</span>}
            </p>
            <button
              onClick={handleUpload}
              disabled={!canUpload || uploading}
              className="px-6 py-2 bg-[#003087] text-white rounded-lg text-sm font-medium disabled:opacity-50"
            >
              {uploading ? "Uploading…" : t("admin.upload", "Upload")}
            </button>
          </div>
        </div>
      )}

      {/* Import result */}
      {result && (
        <div className="bg-white rounded-xl shadow p-6 space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="font-semibold text-green-700 text-lg">
              ✅ Import Complete — {result.rows_processed} rows processed
            </h2>
            {(result.all_assigned ?? result.generated_pins).length > 0 && (
              <button
                onClick={() => downloadCredentials(result.all_assigned ?? result.generated_pins)}
                className="flex items-center gap-2 px-4 py-2 bg-[#003087] text-white rounded-lg text-sm font-medium hover:bg-[#002066]"
              >
                ⬇ Download Credentials Excel
              </button>
            )}
          </div>

          {result.errors.length > 0 && (
            <div className="bg-red-50 rounded p-3 text-sm space-y-1">
              {result.errors.map((e, i) => <p key={i} className="text-red-700">{e}</p>)}
            </div>
          )}
          {result.warnings.length > 0 && (
            <div className="bg-yellow-50 rounded p-3 text-sm space-y-1">
              {result.warnings.map((w, i) => <p key={i} className="text-yellow-700">{w}</p>)}
            </div>
          )}

          {/* Groups summary */}
          {result.groups_created.length > 0 && (
            <div>
              <h3 className="font-semibold text-sm mb-2 text-gray-700">SI Groups</h3>
              <div className="divide-y border rounded-lg overflow-hidden">
                {result.groups_created.map((g) => (
                  <div key={g.si_group_id} className="text-sm flex gap-3 px-3 py-2 bg-gray-50 flex-wrap">
                    <span className="font-mono text-purple-700 font-medium">[{g.si_group_id}]</span>
                    <span className="font-medium">{g.si_name}</span>
                    {g.ci_name && <span className="text-teal-600">CI: {g.ci_name}</span>}
                    <span className="text-gray-500">DSP: {g.dsp_name}</span>
                    <span className="text-gray-400 ml-auto">{g.constable_count} with duties</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Credentials table */}
          {(result.all_assigned ?? result.generated_pins).length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-sm text-gray-700">
                  All Officers &amp; Credentials ({(result.all_assigned ?? result.generated_pins).length})
                </h3>
                <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                  Save these — PINs shown only once
                </span>
              </div>
              <div className="border rounded-lg overflow-hidden">
                <div className="max-h-96 overflow-y-auto">
                  <table className="text-xs w-full">
                    <thead className="bg-[#003087] text-white sticky top-0">
                      <tr>
                        <th className="text-left px-3 py-2">Name</th>
                        <th className="text-left px-3 py-2">Personnel ID</th>
                        <th className="text-left px-3 py-2">Phone</th>
                        <th className="text-left px-3 py-2">Role</th>
                        <th className="text-left px-3 py-2">Group</th>
                        <th className="text-left px-3 py-2">PIN</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(result.all_assigned ?? result.generated_pins).map((o, i) => (
                        <tr key={i} className={`border-b last:border-0 ${i % 2 === 0 ? "bg-white" : "bg-gray-50"}`}>
                          <td className="px-3 py-2 font-medium">{o.name}</td>
                          <td className="px-3 py-2 font-mono text-blue-700 select-all">{o.personnel_id}</td>
                          <td className="px-3 py-2">{o.phone}</td>
                          <td className="px-3 py-2">
                            <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${ROLE_COLORS[o.role] || "bg-gray-100 text-gray-700"}`}>
                              {o.role}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-gray-500">{o.si_group_id || "—"}</td>
                          <td className="px-3 py-2">
                            {o.pin
                              ? <span className="font-mono font-bold text-[#003087] bg-blue-50 px-2 py-0.5 rounded select-all">{o.pin}</span>
                              : <span className="text-gray-400 italic">unchanged</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
