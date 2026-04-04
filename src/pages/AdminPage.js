import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import { db } from "../firebase";
import { collection, getDocs, updateDoc, doc, onSnapshot, setDoc } from "firebase/firestore";
import { sendPhysicalNotification } from "../utils/notifService";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import "./Admin.css";

const MOCK_ADMIN_CHART = [
  { name: "Mon", users: 10, claims: 2 },
  { name: "Tue", users: 15, claims: 5 },
  { name: "Wed", users: 22, claims: 8 },
  { name: "Thu", users: 30, claims: 15 },
  { name: "Fri", users: 45, claims: 22 },
  { name: "Sat", users: 58, claims: 30 },
  { name: "Sun", users: 70, claims: 42 }
];

export default function AdminPage() {
  const { adminToken, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("dashboard");
  const [stats, setStats] = useState(null);
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [claimSearchTerm, setClaimSearchTerm] = useState("");
  const [fraudLogs, setFraudLogs] = useState([]);

  useEffect(() => {
    if (!adminToken) { navigate("/"); return; }
    loadData();
  }, [adminToken]);

  const loadData = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, "workers"));
      const workersData = snap.docs.map(d => ({ _id: d.id, ...d.data() }));
      setWorkers(workersData);

      const totalUsers = workersData.length;
      let totalClaims = 0;
      let fraudAlerts = 0;
      workersData.forEach(w => {
        totalClaims += (w.claims || []).length;
        if ((w.claims || []).some(c => c.status === "Rejected" && c.reason === "Work activity detected")) fraudAlerts++;
      });
      const fSnap = await fetch('/fraud');
      const fData = await fSnap.json();
      setFraudLogs(fData);
      setStats({ totalUsers, totalClaims, fraudAlerts: fData.length });
    } catch { toast.error("Failed to load admin data"); } finally { setLoading(false); }
  };

  if (!adminToken) return null;

  return (
    <div className="admin-page grid-bg">
      <aside className="sidebar glass">
        <div className="sidebar-brand">
          <span className="logo-icon">🔓</span>
          <span className="logo-text">Seguroo Admin</span>
        </div>
        <nav className="sidebar-nav">
          {[
            { id: "dashboard", icon: "📊", label: "Dashboard" },
            { id: "users", icon: "👥", label: "Users" },
            { id: "claims", icon: "📋", label: "Claims" },
            { id: "fraud", icon: "🚨", label: "Fraud" },
          ].map(item => (
            <button key={item.id} className={`nav-item ${activeTab === item.id ? "active" : ""}`} onClick={() => setActiveTab(item.id)}>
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
          <div className="header-title">Seguroo <span className="view-tag">/ Admin Panel</span></div>
          <div className="header-actions">
            <div className="admin-status-indicator glass-thick">
              <span>System: NOMINAL</span>
            </div>
          </div>
        </header>

        <section className="main-content">
          {activeTab === "dashboard" && stats && (
            <div className="admin-proper-view fade-up">
              <header className="view-header-pro">
                <h1>Platform Analytics</h1>
                <p>Monitoring total protection metrics and system health</p>
              </header>

              <div className="card-stats-grid">
                <div className="stat-premium-card glass">
                  <div className="stat-icon-wrap users-glow">👥</div>
                  <div className="stat-info">
                    <label>Total Protected Users</label>
                    <strong>{stats.totalUsers.toLocaleString()}</strong>
                  </div>
                </div>
                <div className="stat-premium-card glass">
                  <div className="stat-icon-wrap claims-glow">📋</div>
                  <div className="stat-info">
                    <label>Active Claims</label>
                    <strong>{stats.totalClaims.toLocaleString()}</strong>
                  </div>
                </div>
                <div className="stat-premium-card glass">
                  <div className="stat-icon-wrap fraud-glow">🚨</div>
                  <div className="stat-info">
                    <label>Fraud Suspicion</label>
                    <strong className={stats.fraudAlerts > 0 ? "text-danger" : ""}>{stats.fraudAlerts}</strong>
                  </div>
                </div>
              </div>

              <div className="admin-chart-row">
                <div className="chart-large-card glass flex-1">
                  <h3>Growth & Disruption Activity</h3>
                  <div className="chart-wrapper">
                    <ResponsiveContainer width="100%" height={280}>
                      <AreaChart data={MOCK_ADMIN_CHART}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                        <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} />
                        <YAxis stroke="var(--text-muted)" fontSize={12} />
                        <Tooltip contentStyle={{ background: '#1a1a2e', border: '1px solid var(--border)', borderRadius: '12px' }} />
                        <Area type="monotone" dataKey="users" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.1} strokeWidth={3} />
                        <Area type="monotone" dataKey="claims" stroke="var(--accent-danger)" fill="var(--accent-danger)" fillOpacity={0.1} strokeWidth={3} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "users" && (
            <div className="view-content fade-up">
              <header className="view-header-pro">
                <div className="header-info">
                  <h2>User Infrastructure</h2>
                  <p>Managing {workers.length} active registered gig workers</p>
                </div>
                <div className="header-search glass">
                  <span className="search-icon">🔍</span>
                  <input
                    type="text"
                    placeholder="Search name, email, or city..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                  />
                </div>
              </header>
              <div className="table-container-pro glass">
                <table className="admin-table-pro">
                  <thead><tr><th>Worker Name</th><th>Base City</th><th>Active Plan</th><th>Total Claims</th><th>Action</th></tr></thead>
                  <tbody>{workers.filter(w =>
                    w.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    w.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    w.city?.toLowerCase().includes(searchTerm.toLowerCase())
                  ).map(w => (
                    <tr key={w._id}>
                      <td><div className="table-user-cell"><strong>{w.name}</strong><span>{w.email}</span></div></td>
                      <td>{w.city}</td>
                      <td><span className="table-badge-plan">{w.activePlan || "None"}</span></td>
                      <td>{(w.claims || []).length}</td>
                      <td><button className="btn-table-action">Audit</button></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "claims" && (
            <div className="view-content fade-up">
              <header className="view-header-pro">
                <div className="header-info">
                  <h2>Claims Ledger</h2>
                  <p>Verification logs for disruption payouts</p>
                </div>
                <div className="header-search glass">
                  <span className="search-icon">🔍</span>
                  <input
                    type="text"
                    placeholder="Search claimant, status, or reason..."
                    value={claimSearchTerm}
                    onChange={e => setClaimSearchTerm(e.target.value)}
                  />
                </div>
              </header>
              <div className="table-container-pro glass">
                <table className="admin-table-pro">
                  <thead><tr><th>Claimant</th><th>Status</th><th>Reason</th><th>Disbursement</th><th>Date</th></tr></thead>
                  <tbody>{workers.flatMap(w => (w.claims || []).map(c => ({ ...c, wName: w.name })))
                    .filter(c =>
                      c.wName?.toLowerCase().includes(claimSearchTerm.toLowerCase()) ||
                      c.status?.toLowerCase().includes(claimSearchTerm.toLowerCase()) ||
                      c.reason?.toLowerCase().includes(claimSearchTerm.toLowerCase())
                    )
                    .slice().reverse().map((c, i) => (
                      <tr key={i}>
                        <td><strong>{c.wName}</strong></td>
                        <td><span className={`badge-pro ${c.status === "Approved" ? "success" : "danger"}`}>{c.status}</span></td>
                        <td>{c.reason}</td>
                        <td>₹{c.amount}</td>
                        <td>{new Date(c.date).toLocaleDateString()}</td>
                      </tr>
                    ))}</tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "fraud" && (
            <div className="view-content fade-up">
              <header className="view-header-pro">
                <h2>Fraud Intelligence</h2>
                <p>Real-time surveillance of flagged worker activity</p>
              </header>
              <div className="table-container-pro glass">
                {fraudLogs.length === 0 ? (
                  <div className="empty-state-card">
                    <div className="empty-icon-pulse">✅</div>
                    <p>No fraud activity detected</p>
                    <p style={{ color: "var(--text-muted)", fontSize: "14px", marginTop: "4px" }}>All users are operating within valid conditions</p>
                  </div>
                ) : (
                  <table className="admin-table-pro">
                    <thead><tr><th>User</th><th>Fraud Reason</th><th>Status</th><th>Time</th></tr></thead>
                    <tbody>{fraudLogs.slice().reverse().map((log, i) => (
                      <tr key={i}>
                        <td><strong>{log.name}</strong></td>
                        <td>{log.reason}</td>
                        <td><span className="badge-pro danger">{log.status}</span></td>
                        <td>{new Date(log.time).toLocaleString()}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

