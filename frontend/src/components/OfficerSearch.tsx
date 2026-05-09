/**
 * OfficerSearch — global search bar for Admin dashboard.
 * Always visible at top. Click result → highlights officer on map + opens detail panel.
 */
import { useState, useCallback, useRef, useEffect } from "react";
import { useAuthStore } from "@/store/auth";
import { useTranslation } from "react-i18next";

const BASE_URL = "";

interface SearchResult {
  personnel_id: string;
  name: string;
  badge_id: string;
  role: string;
  rank: string | null;
  si_group_id: string | null;
  current_status: string;
  zone_name: string | null;
  duty_id: string | null;
  is_inside: boolean | null;
  battery_level: number;
  gps_enabled: boolean;
}

interface OfficerSearchProps {
  onSelect: (result: SearchResult) => void;
}

export function OfficerSearch({ onSelect }: OfficerSearchProps) {
  const { t } = useTranslation();
  const token = useAuthStore((s) => s.token);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const search = useCallback(
    async (q: string) => {
      if (!q.trim() || !token) {
        setResults([]);
        return;
      }
      setLoading(true);
      try {
        const res = await fetch(
          `${BASE_URL}/api/admin/search-officers?q=${encodeURIComponent(q)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (res.ok) {
          const data = await res.json();
          setResults(data);
          setOpen(true);
        }
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value;
    setQuery(q);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(q), 300);
  };

  // Close on click outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={wrapperRef} className="relative w-full max-w-lg">
      <input
        type="text"
        value={query}
        onChange={handleChange}
        placeholder={t("search.placeholder", "Search by name, badge, phone, zone, rank…")}
        className="w-full px-4 py-2 border rounded-lg text-sm text-gray-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {loading && (
        <div className="absolute right-3 top-2.5 text-xs text-gray-400">searching…</div>
      )}
      {open && results.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-white border rounded-lg shadow-xl z-50 max-h-80 overflow-y-auto">
          {results.map((r) => (
            <button
              key={r.personnel_id}
              className="w-full text-left px-4 py-3 hover:bg-gray-50 border-b last:border-0"
              onClick={() => {
                onSelect(r);
                setOpen(false);
                setQuery(r.name);
              }}
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-medium text-sm">{r.name}</span>
                  <span className="text-xs text-gray-500 ml-2">#{r.badge_id}</span>
                  {r.si_group_id && (
                    <span className="ml-2 text-xs bg-blue-100 text-blue-700 px-1.5 rounded font-mono">
                      {r.si_group_id}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`px-2 py-0.5 rounded-full ${r.is_inside ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                      }`}
                  >
                    {r.is_inside ? "INSIDE" : "OUTSIDE"}
                  </span>
                  <span className="text-gray-400">{r.zone_name || "No zone"}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
      {open && results.length === 0 && query.trim() && !loading && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-white border rounded-lg shadow-xl z-50 p-3 text-sm text-gray-500">
          No results found
        </div>
      )}
    </div>
  );
}
