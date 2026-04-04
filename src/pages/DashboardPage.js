import { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import { db } from "../firebase";
import { doc, updateDoc, onSnapshot } from "firebase/firestore";
import { calculateDistance } from "../utils/haversine";
import { fetchWeather } from "../utils/weatherService";
import { sendPhysicalNotification } from "../utils/notifService";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import PremiumCalcPage from "./PremiumCalcPage";
import RiskDashboardPage from "./RiskDashboardPage";
import AutoPayoutDashboardPage from "./AutoPayoutDashboardPage";
import "./Dashboard.css";

const POLICY_CATEGORIES = [
  {
    id: "ecom",
    title: "E-Commerce Protection",
    desc: "For warehouse, packing, and order processing workers.",
    plans: [
      { id: "Stability", name: "Stability Plan", price: 100, payout: 400, features: ["Stable coverage", "5% company pay"] },
      { id: "Safe", name: "Safe Plan", price: 200, payout: 600, features: ["safe plan", "10% company"] }
    ]
  },
  {
    id: "qcom",
    title: "Q-Commerce Protection",
    desc: "For delivery partners (fast delivery, high risk).",
    plans: [
      { id: "Instance", name: "Instance Plan", price: 50, payout: 400, features: ["Full coverage", "5% company allowance"] },
      { id: "Special", name: "Special Plan", price: 100, payout: 600, features: ["full coverage", "10% company allowance"] },
      { id: "Surge", name: "SurgeProtect Plan", price: 150, payout: 800, features: ["Rain,Heat,AQI", "10% company allowance"] }
    ]
  }
];

const CHENNAI_COORDS = { lat: 13.0827, lon: 80.2707 };
const WORKING_RADIUS_KM = 35; // Fraud detection radius

const MOCK_CHART_DATA = [
  { name: "Mon", earned: 0 },
  { name: "Tue", earned: 400 },
  { name: "Wed", earned: 400 },
  { name: "Thu", earned: 1200 },
  { name: "Fri", earned: 1600 },
  { name: "Sat", earned: 2400 },
  { name: "Sun", earned: 3200 }
];

export default function DashboardPage() {
  const { worker, logout, refreshWorker } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState("dashboard");
  const [loading, setLoading] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [disasterState, setDisasterState] = useState({ active: false, type: null });
  const [locationInfo, setLocationInfo] = useState({ city: null, error: false });
  const [checkResult, setCheckResult] = useState(null); // { eligible: bool, reason: str }
  const [weatherInfo, setWeatherInfo] = useState(null); // { status, temp, city }
  const notifRef = useRef(null);

  // Policy Flow State
  const [policyView, setPolicyView] = useState("categories"); // 'categories' or 'plans'
  const [selectedCategory, setSelectedCategory] = useState(null);

  // Activity Feed State
  const [activityFilter, setActivityFilter] = useState("all");

  // Transform claims into activity items with proper icons and formatting
  const getActivityItems = () => {
    const items = [];

    // Add claims as activity items
    if (worker.claims && worker.claims.length > 0) {
      worker.claims.slice().reverse().forEach((claim) => {
        const date = new Date(claim.date);
        const now = new Date();
        const diffMins = Math.floor((now - date) / (1000 * 60));
        const diffHours = Math.floor((now - date) / (1000 * 60 * 60));
        const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));

        let timeAgo = "Just now";
        if (diffMins < 60) timeAgo = `${diffMins}m ago`;
        else if (diffHours < 24) timeAgo = `${diffHours}h ago`;
        else if (diffDays < 7) timeAgo = `${diffDays}d ago`;
        else timeAgo = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

        const isApproved = claim.status === "Approved";

        items.push({
          type: isApproved ? "info" : "alert",
          icon: isApproved ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
              <line x1="12" y1="9" x2="12" y2="13"></line>
              <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>
          ),
          title: isApproved ? "Claim Approved" : "Claim Rejected",
          description: claim.reason,
          time: timeAgo,
          unread: false
        });
      });
    }

    // Add notifications as activity items
    if (worker.notifications && worker.notifications.length > 0) {
      worker.notifications.slice().reverse().forEach((notif) => {
        const date = new Date(notif.date);
        const now = new Date();
        const diffMins = Math.floor((now - date) / (1000 * 60));
        const diffHours = Math.floor((now - date) / (1000 * 60 * 60));
        const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));

        let timeAgo = "Just now";
        if (diffMins < 60) timeAgo = `${diffMins}m ago`;
        else if (diffHours < 24) timeAgo = `${diffHours}h ago`;
        else if (diffDays < 7) timeAgo = `${diffDays}d ago`;
        else timeAgo = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

        let type = "info";
        let icon, title;

        if (notif.text?.includes("Approved") || notif.text?.includes("approved")) {
          type = "info";
          icon = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"></polyline></svg>;
          title = "Approval";
        } else if (notif.text?.includes("expires") || notif.text?.includes("Renewal") || notif.text?.includes("expir")) {
          type = "alert";
          icon = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>;
          title = "Renewal Alert";
        } else if (notif.text?.includes("Rejected") || notif.text?.includes("rejected")) {
          type = "alert";
          icon = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>;
          title = "Rejection Notice";
        } else if (notif.text?.includes("₹") || notif.text?.includes("payment") || notif.text?.includes("Payment")) {
          type = "info";
          icon = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>;
          title = "Payment Update";
        } else {
          type = "info";
          icon = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>;
          title = "Notification";
        }

        items.push({
          type,
          icon,
          title,
          description: notif.text || "No description",
          time: timeAgo,
          unread: !notif.read
        });
      });
    }

    // Sort by time (most recent first) and limit to 10 items
    return items.sort((a, b) => 0).slice(0, 10);
  };

  const allActivityItems = getActivityItems();

  const filteredActivityItems = allActivityItems.filter(item => {
    if (activityFilter === "alerts") return item.type === "alert";
    if (activityFilter === "info") return item.type === "info";
    return true;
  });

  // Derive Chart Data from real payout if possible
  const earningsData = (() => {
    if (!worker.claims || worker.claims.length === 0) return MOCK_CHART_DATA;

    const data = [];
    const today = new Date();

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      d.setHours(23, 59, 59, 999);

      const earned = worker.claims
        .filter(c => new Date(c.date) <= d)
        .reduce((acc, curr) => acc + (curr.amount || 0), 0);

      data.push({
        name: d.toLocaleDateString(undefined, { weekday: 'short' }),
        earned
      });
    }
    return data;
  })();

  useEffect(() => {
    if (!worker) { navigate("/"); return; }
    // Sync activeTab with URL path
    const path = location.pathname;
    if (path === "/notifications") setActiveTab("notifications");
    refreshWorker();

    const unsub = onSnapshot(doc(db, "system", "disaster"), (doc) => {
      if (doc.exists()) setDisasterState(doc.data());
    });

    if (worker.activePlan !== "None" && worker.expiryDate) {
      const diffDays = Math.ceil((new Date(worker.expiryDate) - new Date()) / (1000 * 60 * 60 * 24));
      const milestones = [7, 3, 0];
      const milestone = milestones.find(m => diffDays <= m && !worker.notifications?.some(n => n.milestone === m));

      if (milestone !== undefined) {
        const text = milestone === 0 ? "Your policy expires TODAY. Renew now." : `Policy expires in ${milestone} days.`;
        const newNotif = { id: Date.now(), text, type: "renewal", read: false, date: new Date().toISOString(), milestone };
        updateDoc(doc(db, "workers", worker._id), { notifications: [...(worker.notifications || []), newNotif] }).then(() => {
          refreshWorker();
          sendPhysicalNotification(`${worker.countryCode}${worker.phone}`, text, 'SMS', worker.notificationSettings);
        });
      }
    }
    return () => unsub();
  }, [worker?.activePlan, worker?.expiryDate]);

  // Click outside to close notifications
  useEffect(() => {
    function handleClickOutside(event) {
      if (notifRef.current && !notifRef.current.contains(event.target) && !event.target.closest('.unread-bell')) {
        setShowNotifs(false);
      }
    }
    if (showNotifs) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showNotifs]);

  const handleSelectPlan = async (planId) => {
    setLoading(true);
    const expiry = new Date(); expiry.setDate(expiry.getDate() + 7);
    try {
      await updateDoc(doc(db, "workers", worker._id), { activePlan: planId, expiryDate: expiry.toISOString() });
      await refreshWorker();
      toast.success(`${planId} activated!`);
    } catch { toast.error("Failed to activate plan"); } finally { setLoading(false); }
  };

  const checkProtectionStatus = async () => {
    if (worker.activePlan === "None") return toast.error("Please select a policy first.");
    setLoading(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const latitude = position.coords.latitude;
          const longitude = position.coords.longitude;
          console.log("[Zyra-Location] Latitude:", latitude, "Longitude:", longitude);

          const weather = await fetchWeather(latitude, longitude);
          const distance = calculateDistance(latitude, longitude, CHENNAI_COORDS.lat, CHENNAI_COORDS.lon);
          console.log("[Zyra-Distance]", distance.toFixed(2), "km from reference zone");

          setLocationInfo({ city: weather.city || "Location Detected", error: false });
          setWeatherInfo({ status: weather.status, temp: weather.temp });

          const orders = worker.orders_completed || 0;

          let eligible = false;
          let reason = "";
          let fraudReason = null;

          // Check fraud conditions first
          if (orders > 0) {
            fraudReason = "Work activity detected";
          } else if (distance > WORKING_RADIUS_KM) {
            fraudReason = "Outside working area";
          } else if (!weather.isRain) {
            fraudReason = "No disruption detected";
          }

          // If no fraud detected, check eligibility
          if (!fraudReason) {
            if (distance <= WORKING_RADIUS_KM && weather.isRain && orders === 0) {
              eligible = true;
              reason = "Eligible due to disruption";
            }
          }

          // Report fraud if conditions violated
          if (fraudReason) {
            try {
              await axios.post('/api/fraud', {
                name: worker.name,
                reason: fraudReason,
                distance: Math.round(distance),
                weather: weather.status,
                activity: orders
              });
            } catch (fraudErr) {
              console.error("[Zyra-Fraud] Failed to log:", fraudErr.message);
            }
          }

          const claimReason = fraudReason || reason;
          const claim = { claimId: Math.random().toString(36).substr(2, 9), date: new Date().toISOString(), status: eligible ? "Approved" : "Rejected", reason: claimReason, amount: eligible ? 400 : 0 };
          const notif = { id: Date.now(), text: eligible ? "Claim Approved – ₹400 added" : claimReason, date: new Date().toISOString(), type: eligible ? "success" : "alert" };

          await updateDoc(doc(db, "workers", worker._id), {
            claims: [...(worker.claims || []), claim],
            notifications: [...(worker.notifications || []), notif],
            totalPayout: (worker.totalPayout || 0) + (eligible ? 400 : 0),
            total_earnings: (worker.total_earnings || 0) + (eligible ? 400 : 0)
          });
          await refreshWorker();

          if (eligible) {
            toast.success("Eligible! Payout added.");
            sendPhysicalNotification(`${worker.countryCode}${worker.phone}`, `Congrats! Claim of ₹400 is approved.`, 'SMS', worker.notificationSettings);
          } else {
            toast.error(claimReason);
          }

          setCheckResult({ eligible, reason: claimReason });
        } catch (err) {
          console.error("[Zyra-Error]", err);
          toast.error(err.message || "Weather service temporarily unavailable");
          setLocationInfo({ city: null, error: true });
          setCheckResult(null);
          setWeatherInfo(null);
        } finally {
          setLoading(false);
        }
      },
      (error) => {
        console.error("[Zyra-Location] Denied:", error.message);
        toast.error("Location access denied");
        setLoading(false);
        setLocationInfo({ city: null, error: true });
      }
    );
  };

  if (!worker) return null;

  // Helper for Initials
  const getInitials = (name) => {
    const names = (name || "U").split(" ");
    return names.length > 1 ? (names[0][0] + names[1][0]).toUpperCase() : name[0].toUpperCase();
  };

  return (
    <div className="dashboard-page grid-bg">
      <aside className="sidebar glass">
        <div className="sidebar-brand">
          <span className="logo-icon">🔓</span>
          <span className="logo-text">Seguroo</span>
        </div>
        <nav className="sidebar-nav">
          {[
            { id: "dashboard", icon: "🏠", label: "Dashboard" },
            { id: "profile", icon: "👤", label: "Profile" },
            { id: "policies", icon: "📋", label: "Policies" },
            { id: "premium", icon: "🧠", label: "AI Premium Calc" },
            { id: "status", icon: "📡", label: "Live Risk" },
            { id: "payout", icon: "💰", label: "Auto Payouts" },
            { id: "notifications", icon: "🔔", label: "Notifications" },
          ].map(item => (
            <button key={item.id} className={`nav-item ${activeTab === item.id ? "active" : ""}`} onClick={() => {
              if (item.id === "notifications") {
                navigate("/notifications");
                setActiveTab("notifications");
                return;
              }
              setActiveTab(item.id);
              if (item.id === "policies") setPolicyView("categories");
            }}>
              <span className="nav-icon">{item.icon}</span> {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="logout-btn" onClick={() => { logout(); navigate("/"); }}>Logout</button>
        </div>
      </aside>

      <main className="dash-main">
        <header className="main-header glass">
          <div className="header-title">Seguroo <span className="view-tag">/ {activeTab}</span></div>
          <div className="header-actions">
            <div className="unread-bell" onClick={() => setShowNotifs(!showNotifs)}>
              <span className="bell-icon">🔔</span>
              {(worker.notifications || []).filter(n => !n.read).length > 0 && (
                <div className="bell-badge">{(worker.notifications || []).filter(n => !n.read).length}</div>
              )}
            </div>
          </div>

          {showNotifs && (
            <div className="notif-dropdown dropdown-solid fade-up" ref={notifRef}>
              <div className="dropdown-header">
                <div className="dropdown-header-left">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                    <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                  </svg>
                  <h3>Notifications</h3>
                  <span className="dropdown-count">{(worker.notifications || []).filter(n => !n.read).length > 0 ? (worker.notifications || []).filter(n => !n.read).length + ' new' : 'All read'}</span>
                </div>
                <button className="mark-all-read-dropdown" onClick={async () => {
                  const updated = (worker.notifications || []).map(n => ({ ...n, read: true }));
                  await updateDoc(doc(db, "workers", worker._id), { notifications: updated });
                  refreshWorker();
                }}>Mark all read</button>
              </div>
              <div className="dropdown-items">
                {(worker.notifications || []).length === 0 ? (
                  <div className="dropdown-empty">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                      <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                    </svg>
                    <p>No notifications yet</p>
                  </div>
                ) : (
                  (worker.notifications || []).slice().reverse().map(n => {
                    const isSuccess = n.type === 'success' || n.text?.includes('Approved');
                    const isWarning = n.type === 'warning' || n.text?.includes('expires');
                    const isAlert = n.type === 'alert' || n.text?.includes('Rejected');

                    return (
                      <div key={n.id} className={`dropdown-item ${n.read ? 'read' : 'unread'} ${isSuccess ? 'success' : isAlert ? 'danger' : isWarning ? 'warning' : ''}`}>
                        <div className={`item-icon-wrapper ${isSuccess ? 'success' : isAlert ? 'danger' : isWarning ? 'warning' : 'info'}`}>
                          {isSuccess ? (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
                          ) : isAlert ? (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                          ) : isWarning ? (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
                          ) : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                          )}
                        </div>
                        <div className="item-content">
                          <div className="item-text">{n.text}</div>
                          <div className="item-time">{new Date(n.date).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
                        </div>
                        {!n.read && <div className="item-unread-dot"></div>}
                      </div>
                    );
                  })
                )}
              </div>
              <div className="dropdown-footer">
                <button className="view-all-notifications" onClick={() => {
                  setShowNotifs(false);
                  setActiveTab("notifications");
                  navigate('/notifications');
                }}>
                  View all notifications
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 18 15 12 9 6"></polyline>
                  </svg>
                </button>
              </div>
            </div>
          )}
        </header>

        <section className="main-content">
          {activeTab === "dashboard" && (
            <div className="dashboard-proper-view fade-up">
              <div className="proper-welcome-row">
                <div className="welcome-text">
                  <h1>Welcome back, {worker.name?.split(' ')[0]} 👋</h1>
                  <p>You have been protected for <strong>24 consecutive days</strong>.</p>
                </div>
                <div className="dashboard-quick-actions">
                  <button className="btn-action-sm glass" onClick={() => setActiveTab("status")}>Live Risk Dashboard</button>
                  <button className="btn-action-sm glass" onClick={() => setActiveTab("policies")}>Upgrade Plan</button>
                </div>
              </div>

              <div className="dashboard-grid-proper">
                <div className="chart-large-card glass">
                  <div className="card-header-pro">
                    <h3>Earnings Overview</h3>
                    <span className="trend-up">+12.5% this week</span>
                  </div>
                  <div className="chart-wrapper">
                    <ResponsiveContainer width="100%" height={240}>
                      <AreaChart data={earningsData}>
                        <defs>
                          <linearGradient id="colorEarned" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                        <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} />
                        <YAxis stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} />
                        <Tooltip
                          contentStyle={{ background: '#1a1a2e', border: '1px solid var(--border)', borderRadius: '12px' }}
                          itemStyle={{ color: '#fff' }}
                        />
                        <Area type="monotone" dataKey="earned" stroke="var(--accent)" fillOpacity={1} fill="url(#colorEarned)" strokeWidth={3} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="stats-proper-stack">
                  <div className="stat-pro-card glass">
                    <div className="s-pro-icon earnings-icon">₹</div>
                    <div className="s-pro-info">
                      <label>Available Balance</label>
                      <strong>₹{(worker.totalPayout || 0).toLocaleString()}</strong>
                    </div>
                  </div>
                  <div className="stat-pro-card glass">
                    <div className="s-pro-icon plan-icon">🛡️</div>
                    <div className="s-pro-info">
                      <label>Current Coverage</label>
                      <strong>{worker.activePlan || "None"}</strong>
                    </div>
                  </div>
                  <div className="stat-pro-card glass">
                    <div className="s-pro-icon activity-icon">⚡</div>
                    <div className="s-pro-info">
                      <label>Uptime Rating</label>
                      <strong>98.4%</strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="recent-activity-section glass fade-up">
                <div className="sec-header">
                  <div className="sec-header-left">
                    <div className="sec-header-icon">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      </svg>
                    </div>
                    <h3>Live Security Feed</h3>
                  </div>
                  <button className="view-all-btn" onClick={() => navigate("/notifications")}>
                    View All
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="9 18 15 12 9 6"></polyline>
                    </svg>
                  </button>
                </div>

                {/* Filter Tabs */}
                <div className="activity-filter-tabs">
                  <button
                    className={`activity-filter-tab ${activityFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setActivityFilter('all')}
                  >
                    All
                  </button>
                  <button
                    className={`activity-filter-tab ${activityFilter === 'alerts' ? 'active' : ''}`}
                    onClick={() => setActivityFilter('alerts')}
                  >
                    Alerts
                  </button>
                  <button
                    className={`activity-filter-tab ${activityFilter === 'info' ? 'active' : ''}`}
                    onClick={() => setActivityFilter('info')}
                  >
                    Updates
                  </button>
                </div>

                <div className="activity-list-pro">
                  {filteredActivityItems.length === 0 ? (
                    <div className="empty-activity-state">
                      <div className="empty-activity-icon">
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        </svg>
                      </div>
                      <h4>All Clear</h4>
                      <p>No recent activity to display. Your account is secure.</p>
                    </div>
                  ) : (
                    filteredActivityItems.map((item, index) => (
                      <div
                        key={index}
                        className={`activity-item-pro glass-thick ${item.type}`}
                        style={{ animationDelay: `${index * 0.08}s` }}
                      >
                        <div className="activity-icon-wrapper">
                          {item.icon}
                        </div>
                        <div className="act-details">
                          <div className="act-title-row">
                            <strong className="act-title">{item.title}</strong>
                            <span className="act-time">{item.time}</span>
                          </div>
                          <span className="act-reason">{item.description}</span>
                        </div>
                        {item.unread && <div className="unread-activity-dot"></div>}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "profile" && (
            <div className="profile-proper-hub fade-up">
              <div className="profile-hub-grid">
                <div className="hub-left">
                  <div className="identity-card glass">
                    <div className="identity-avatar-large">
                      <span>{getInitials(worker.name)}</span>
                      <div className="avatar-verified-badge">✓</div>
                    </div>
                    <h3>{worker.name}</h3>
                    <p>{worker.jobType}</p>
                    <div className="identity-meta">
                      <div className="meta-bit"><span>Status</span><strong className="text-success">Verified</strong></div>
                      <div className="meta-bit"><span>Plan</span><strong>{worker.activePlan || "None"}</strong></div>
                    </div>
                  </div>
                </div>

                <div className="hub-right">
                  <div className="hub-section-card glass">
                    <h4>General Settings</h4>
                    <div className="settings-grid-pro">
                      <div className="setting-item-pro">
                        <label>Registered Phone</label>
                        <div className="setting-val-box">
                          <span>{worker.countryCode} {worker.phone}</span>
                          <button className="btn-edit-sm">Edit</button>
                        </div>
                      </div>
                      <div className="setting-item-pro">
                        <label>Primary Email</label>
                        <div className="setting-val-box">
                          <span>{worker.email}</span>
                          <button className="btn-edit-sm">Edit</button>
                        </div>
                      </div>
                      <div className="setting-item-pro">
                        <label>Base Location</label>
                        <div className="setting-val-box">
                          <span>{worker.city}, India</span>
                          <button className="btn-edit-sm">Edit</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "policies" && (
            <div className="view-content fade-up pol-view">
              {policyView === "categories" ? (
                <div className="pol-centered-content">
                  <header className="view-header text-center mb-12">
                    <h2>Select Your Protection</h2>
                    <p className="subtext">Choose your industry category to view specialized plans</p>
                  </header>
                  <div className="category-selection-grid-centered">
                    {POLICY_CATEGORIES.map(cat => (
                      <div key={cat.id} className="category-card-premium glass hover-lift" onClick={() => {
                        setSelectedCategory(cat);
                        setPolicyView("plans");
                      }}>
                        <div className="cat-icon-header">
                          <div className="cat-icon-box">{cat.id === 'ecom' ? '📦' : '🛵'}</div>
                        </div>
                        <h3>{cat.title}</h3>
                        <p>{cat.desc}</p>
                        <button className="btn-explore-sm">Explore Plans →</button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="plans-view-container">
                  <button className="btn-back-pill" onClick={() => setPolicyView("categories")}>← Back</button>
                  <div className="policy-cat">
                    <header className="cat-header-minimal text-center mb-12">
                      <h3>{selectedCategory.title}</h3>
                      <p className="subtext">{selectedCategory.desc}</p>
                    </header>
                    <div className="plans-grid-premium">
                      {selectedCategory.plans.map(p => (
                        <div key={p.id} className={`plan-card-pro glass ${worker.activePlan === p.id ? "active" : ""}`}>
                          <div className="plan-badge">Most Popular</div>
                          <div className="p-title-pro">{p.name}</div>
                          <div className="p-price-pro">
                            <span className="price-val">₹{p.price}</span>
                            <span className="price-cycle">/week</span>
                          </div>
                          <div className="p-payout-line">Payout up to ₹{p.payout}/day</div>
                          <hr className="p-divider" />
                          <ul className="p-features-pro">
                            {p.features.map(f => (
                              <li key={f}>
                                <span className="feat-icon">✨</span> {f}
                              </li>
                            ))}
                          </ul>
                          <button className="btn-select-plan-pill" onClick={() => handleSelectPlan(p.id)} disabled={loading}>
                            {worker.activePlan === p.id ? "Activated" : "Activate Plan"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "status" && (
            <div className="status-proper-view fade-up" style={{ margin: "-24px" }}>
              <RiskDashboardPage onBack={() => setActiveTab('dashboard')} />
            </div>
          )}

          {activeTab === "payout" && (
            <div className="payout-proper-view fade-up" style={{ margin: "-24px" }}>
              <AutoPayoutDashboardPage onBack={() => setActiveTab('dashboard')} />
            </div>
          )}

          {activeTab === "premium" && (
            <div className="premium-proper-view fade-up" style={{ margin: "-24px" }}>
              <PremiumCalcPage onBack={() => setActiveTab('dashboard')} />
            </div>
          )}

          {activeTab === "notifications" && (
            <div className="view-content fade-up">
              <header className="view-header-minimal">
                <h2>Notification History</h2>
                <p>Track automated alerts and status updates</p>
              </header>
              <div className="notification-list-minimal">
                {(worker.notifications || []).slice().reverse().map(n => {
                  const isSuccess = n.type === 'success' || n.text.includes('Approved');
                  const isWarning = n.type === 'warning' || n.text.includes('expires');
                  const isAlert = n.type === 'alert' || n.text.includes('Rejected') || n.text.includes('Outside');

                  return (
                    <div key={n.id} className={`notif-card-mini glass-thick ${isSuccess ? 'success' : isWarning ? 'warning' : 'alert'}`}>
                      <div className="notif-mini-icon">
                        {isSuccess ? '🟢' : isWarning ? '🟡' : '🔴'}
                      </div>
                      <div className="notif-mini-body">
                        <div className="notif-mini-text">{n.text}</div>
                        <div className="notif-mini-meta">{new Date(n.date).toLocaleString()}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
