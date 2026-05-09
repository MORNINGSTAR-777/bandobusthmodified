/**
 * Mock auth store — auto-logged-in as ADMIN for UI testing.
 * Phone + 6-digit PIN login still works (any credentials accepted).
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";

const BASE_URL = "";

interface AuthState {
  isAuthenticated: boolean;
  token: string | null;
  role: string | null;
  personnelId: string | null;
  name: string | null;
  login: (phone: string, pin: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  updateFcmToken: (fcmToken: string) => Promise<void>;
}

const MOCK_TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJBRE1JTi0wMDEiLCJyb2xlIjoiQURNSU4iLCJuYW1lIjoiQWRtaW4gVXNlciJ9.mock";

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      isAuthenticated: true,
      token: MOCK_TOKEN,
      role: "ADMIN",
      personnelId: "ADMIN-001",
      name: "SP Rajesh Kumar",

      login: async (phone, pin) => {
        let role = "ADMIN";
        let name = "SP Rajesh Kumar";
        let personnelId = "ADMIN-001";

        if (phone.startsWith("DSP") || phone === "dsp") {
          role = "DSP"; name = "DSP Lakshmi Devi"; personnelId = "DSP-001";
        } else if (phone.startsWith("CI") || phone === "ci") {
          role = "CI"; name = "CI Ramesh Babu"; personnelId = "CI-001";
        } else if (phone.startsWith("SI") || phone === "si") {
          role = "SI"; name = "SI Nagarjuna Reddy"; personnelId = "SI-001";
        } else if (phone.startsWith("CON") || phone === "constable") {
          role = "CONSTABLE"; name = "Constable Venkata Rao"; personnelId = "CON-001";
        }

        set({ isAuthenticated: true, token: MOCK_TOKEN, role, name, personnelId });
        return { ok: true };
      },

      logout: () => {
        set({ isAuthenticated: false, token: null, role: null, personnelId: null, name: null });
        setTimeout(() => {
          set({ isAuthenticated: true, token: MOCK_TOKEN, role: "ADMIN", personnelId: "ADMIN-001", name: "SP Rajesh Kumar" });
        }, 500);
      },

      updateFcmToken: async (_fcmToken) => {},
    }),
    { name: "bandobust-auth-v2" }
  )
);
