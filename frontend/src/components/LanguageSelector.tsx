import { useTranslation } from "react-i18next";
import { Globe } from "lucide-react";

export function LanguageSelector() {
  const { i18n } = useTranslation();
  const toggle = () => {
    const next = i18n.language === "en" ? "te" : "en";
    i18n.changeLanguage(next);
    localStorage.setItem("lang", next);
  };
  return (
    <button onClick={toggle} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-colors text-sm font-medium touch-btn">
      <Globe className="w-4 h-4" />
      {i18n.language === "en" ? "తెలుగు" : "English"}
    </button>
  );
}
