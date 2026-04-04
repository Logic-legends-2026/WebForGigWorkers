import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { AuthProvider, useAuth } from "./context/AuthContext";
import AuthPage from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";
import AdminPage from "./pages/AdminPage";
import NotificationsPage from "./pages/NotificationsPage";
import PremiumCalcPage from "./pages/PremiumCalcPage";
import RiskDashboardPage from "./pages/RiskDashboardPage";
import AutoPayoutDashboardPage from "./pages/AutoPayoutDashboardPage";

function ProtectedWorker({ children }) {
  const { worker, loading } = useAuth();
  if (loading) return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh" }}><div className="spinner" /></div>;
  return worker ? children : <Navigate to="/" replace />;
}

function ProtectedAdmin({ children }) {
  const { adminToken, loading } = useAuth();
  if (loading) return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh" }}><div className="spinner" /></div>;
  return adminToken ? children : <Navigate to="/" replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<AuthPage />} />
      <Route path="/dashboard" element={<ProtectedWorker><DashboardPage /></ProtectedWorker>} />
      <Route path="/notifications" element={<ProtectedWorker><NotificationsPage /></ProtectedWorker>} />
      <Route path="/premium" element={<ProtectedWorker><PremiumCalcPage /></ProtectedWorker>} />
      <Route path="/live-risk" element={<ProtectedWorker><RiskDashboardPage /></ProtectedWorker>} />
      <Route path="/payout-dashboard" element={<ProtectedWorker><AutoPayoutDashboardPage /></ProtectedWorker>} />
      <Route path="/admin" element={<ProtectedAdmin><AdminPage /></ProtectedAdmin>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: "#0d1424",
              color: "#f0f4ff",
              border: "1px solid rgba(255,255,255,0.07)",
              borderRadius: "10px",
              fontSize: "14px",
              fontFamily: "'DM Sans', sans-serif"
            },
            success: { iconTheme: { primary: "#10b981", secondary: "#0d1424" } },
            error: { iconTheme: { primary: "#ef4444", secondary: "#0d1424" } },
          }}
        />
      </BrowserRouter>
    </AuthProvider>
  );
}
