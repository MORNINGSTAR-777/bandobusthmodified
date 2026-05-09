import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuthStore } from "@/store/auth";
import LoginPage from "@/pages/LoginPage";
import AdminDashboard from "@/pages/AdminDashboard";
import DSPDashboard from "@/pages/DSPDashboard";
import SPDashboard from "@/pages/SPDashboard";
import CIDashboard from "@/pages/CIDashboard";
import SIDashboard from "@/pages/SIDashboard";
import ConstableDashboard from "@/pages/ConstableDashboard";
import "@/i18n";

const queryClient = new QueryClient();

const isMobile = () => typeof window !== "undefined" && window.innerWidth < 1024;

function AppContent() {
  const { isAuthenticated, role, logout } = useAuthStore();

  // If stored session is ADMIN but device is mobile, clear it and show login
  if (isAuthenticated && role === "ADMIN" && isMobile()) {
    logout();
    return <LoginPage />;
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  switch (role) {
    case "ADMIN":
      return <AdminDashboard />;
    case "SP":
      return <SPDashboard />;
    case "DSP":
      return <DSPDashboard />;
    case "CI":
      return <CIDashboard />;
    case "SI":
      return <SIDashboard />;
    case "CONSTABLE":
      return <ConstableDashboard />;
    default:
      if (role === "supervisor" || role === "SUPERVISOR") return <AdminDashboard />;
      return <LoginPage />;
  }
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="*" element={<AppContent />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
