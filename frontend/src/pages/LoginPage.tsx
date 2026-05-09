/**
 * LoginPage — phone + 6-digit PIN authentication.
 * Language selector visible. No signup (per spec).
 * Requests notification permission on successful login.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";
import { useLangStore } from "@/store";
import { Eye, EyeOff, Globe } from "lucide-react";

export default function LoginPage() {
  const { t, i18n } = useTranslation();
  const { login } = useAuthStore();
  const { language, setLanguage } = useLangStore();

  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const toggleLang = () => {
    const next = language === "en" ? "te" : "en";
    setLanguage(next);
    i18n.changeLanguage(next);
  };

  const handleLogin = async () => {
    if (!phone.trim() || pin.length < 4) {
      setError(t("auth.invalidCredentials", "Enter a valid phone and PIN"));
      return;
    }
    setLoading(true);
    setError("");
    const result = await login(phone.trim(), pin.trim());
    if (!result.ok) {
      setError(result.error || t("auth.loginFailed", "Login failed"));
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#003087] flex flex-col items-center justify-center px-4">
      {/* Language toggle */}
      <div className="absolute top-4 right-4">
        <button
          onClick={toggleLang}
          className="flex items-center gap-1 bg-white/20 text-white px-3 py-1.5 rounded-full text-sm hover:bg-white/30"
        >
          <Globe className="w-4 h-4" />
          {language === "en" ? "తెలుగు" : "English"}
        </button>
      </div>

      {/* Logo / Header */}
      <div className="text-center mb-8">
        <img
          src="/logo.png"
          alt="Andhra Pradesh Police"
          className="w-20 h-20 mx-auto mb-3 object-contain drop-shadow-lg"
        />
        <h1 className="text-white text-2xl font-bold">Smart Bandobust</h1>
        <p className="text-blue-200 text-sm mt-1">Ananthapur District Police</p>
      </div>

      {/* Login card */}
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
        <h2 className="text-lg font-bold text-[#003087] mb-5 text-center">
          {t("auth.login", "Login")}
        </h2>

        <div className="space-y-4">
          {/* Phone */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t("auth.phone", "Phone Number")}
            </label>
            <input
              type="tel"
              inputMode="numeric"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
              className="w-full border rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#003087]"
              onKeyDown={(e) => e.key === "Enter" && handleLogin()}
            />
          </div>

          {/* PIN */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t("auth.pin", "PIN / Password")}
            </label>
            <div className="relative">
              <input
                type={showPin ? "text" : "password"}
                maxLength={20}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••••"
                className="w-full border rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#003087] pr-10"
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {error && (
          <p className="mt-3 text-sm text-red-600 text-center">{error}</p>
        )}

        <button
          onClick={handleLogin}
          disabled={loading}
          className="mt-5 w-full py-3 bg-[#003087] text-white rounded-xl font-semibold text-sm disabled:opacity-60 hover:bg-[#002066] transition-colors"
        >
          {loading ? t("auth.loggingIn", "Logging in…") : t("auth.login", "Login")}
        </button>

        {/* Demo credentials hint
        <p className="mt-4 text-xs text-gray-400 text-center">
          Admin: 9000000000 / admin123 &nbsp;|&nbsp; Officers: phone / 6-digit PIN
        </p> */}
      </div>
    </div>
  );
}
