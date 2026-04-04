import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import toast from "react-hot-toast";
import axios from "axios";
import "./Auth.css";

const JOB_TYPES = [
  "Delivery Partner", "Cab Driver", "Construction Worker",
  "Street Vendor", "Electrician", "Plumber",
  "Security Guard", "Domestic Worker", "Factory Worker"
];

const CITIES = [
  "Mumbai", "Delhi", "Bangalore", "Chennai", "Hyderabad",
  "Kolkata", "Pune", "Ahmedabad", "Jaipur", "Surat"
];

export default function AuthPage() {
  const [mode, setMode] = useState("login"); // login | register | admin
  const [loading, setLoading] = useState(false);
  const [showJobDropdown, setShowJobDropdown] = useState(false);
  const [showCityDropdown, setShowCityDropdown] = useState(false);
  
  const jobRef = useRef(null);
  const cityRef = useRef(null);

  const { login, register, adminLogin, adminRegister, resetPassword } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "", age: "", email: "", phone: "",
    countryCode: "+91",
    password: "", jobType: "", city: "", zone: ""
  });

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (jobRef.current && !jobRef.current.contains(event.target)) setShowJobDropdown(false);
      if (cityRef.current && !cityRef.current.contains(event.target)) setShowCityDropdown(false);
    };
    const handleEsc = (event) => {
      if (event.key === "Escape") {
        setShowJobDropdown(false);
        setShowCityDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const handleLogin = async e => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(form.email, form.password);
      toast.success("Welcome back!");
      navigate("/dashboard");
    } catch (err) {
      toast.error(err.message);
      axios.post('/api/fraud', { name: form.email, reason: "Invalid login" });
    } finally { setLoading(false); }
  };

  const handleResetPassword = async e => {
    e.preventDefault();
    setLoading(true);
    try {
      await resetPassword(form.email, form.password);
      toast.success("Password changed! Please log in with your new password.");
      setMode("login");
      setForm(f => ({ ...f, password: "" }));
    } catch (err) {
      toast.error(err.message);
      axios.post('/api/fraud', { name: form.email, reason: "Invalid login" });
    } finally { setLoading(false); }
  };

  const handleRegister = async e => {
    e.preventDefault();
    setLoading(true);
    try {
      // Validate phone number
      if (!/^\d{10}$/.test(form.phone)) {
        throw new Error("Please enter a valid 10-digit mobile number");
      }
      await register(form);
      toast.success("Account created!");
      navigate("/dashboard");
    } catch (err) {
      toast.error(err.message);
      axios.post('/api/fraud', { name: form.email, reason: "Invalid login" });
    } finally { setLoading(false); }
  };

  const handleAdmin = async e => {
    e.preventDefault();
    setLoading(true);
    try {
      await adminLogin(form.email, form.password);
      toast.success("Admin logged in");
      navigate("/admin");
    } catch (err) {
      toast.error(err.message);
      axios.post('/api/fraud', { name: form.email, reason: "Invalid login" });
    } finally { setLoading(false); }
  };


  return (
    <div className="auth-page grid-bg">
      <div className="auth-glow auth-glow-1" />
      <div className="auth-glow auth-glow-2" />

      {/* Brand */}
      <div className="auth-hero-branding fade-up">
        <div className="shield-orbit-container">
          <div className="shield-orbit-ring" />
          <div className="shield-glow-pulse" />
          <div className="shield-hero-icon">🔓</div>
        </div>
        <h1 className="brand-title">Seguroo</h1>
        <p className="brand-tagline">Autonomous Worker Protection Protocol</p>
      </div>
      {/* Card */}
      <div className="auth-card fade-up-1">
        {/* Tabs */}
        <div className="auth-tabs">
          <button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Login</button>
          <button className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Register</button>
          <button className={`admin-tab ${mode === "admin" ? "active" : ""}`} onClick={() => setMode("admin")}>Admin</button>
        </div>

        {/* LOGIN */}
        {mode === "login" && (
          <form onSubmit={handleLogin} className="auth-form">
            <h2>Welcome back</h2>
            <p className="form-sub">Sign in to your Seguroo account</p>
            <div className="form-group">
              <label>Email Address</label>
              <input type="email" placeholder="you@example.com" value={form.email}
                onChange={e => set("email", e.target.value)} required />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input type="password" placeholder="••••••••" value={form.password}
                onChange={e => set("password", e.target.value)} required />
            </div>
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? "Signing in..." : "Sign In →"}
            </button>
            <p className="auth-switch" style={{marginTop: "8px", marginBottom: "4px"}}>
              <span onClick={() => setMode("forgot")} style={{color: "var(--muted)", fontWeight: "normal"}}>Forgot your password?</span>
            </p>
            <p className="auth-switch">Don't have an account? <span onClick={() => setMode("register")}>Register</span></p>
          </form>
        )}

        {/* FORGOT PASSWORD */}
        {mode === "forgot" && (
          <form onSubmit={handleResetPassword} className="auth-form">
            <h2>Reset Password</h2>
            <p className="form-sub">Enter your email and a new password</p>
            <div className="form-group">
              <label>Registered Email</label>
              <input type="email" placeholder="you@example.com" value={form.email}
                onChange={e => set("email", e.target.value)} required />
            </div>
            <div className="form-group">
              <label>New Password</label>
              <input type="password" placeholder="••••••••" value={form.password}
                onChange={e => set("password", e.target.value)} required />
            </div>
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? "Resetting..." : "Change Password →"}
            </button>
            <p className="auth-switch">Remembered it? <span onClick={() => setMode("login")}>Back to Login</span></p>
          </form>
        )}

        {/* REGISTER */}
        {mode === "register" && (
          <form onSubmit={handleRegister} className="auth-form fade-up">
            <header className="form-header">
               <h2>Create Account</h2>
               <p className="form-sub">Join thousands of protected gig workers</p>
            </header>
            
            <div className="form-row">
              <div className="form-group flex-2">
                <label>Full Name</label>
                <input placeholder="Rajan Kumar" value={form.name}
                  onChange={e => set("name", e.target.value)} required />
              </div>
              <div className="form-group flex-1">
                <label>Age</label>
                <input type="number" placeholder="28" min="18" max="70" value={form.age}
                  onChange={e => set("age", e.target.value)} required />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group flex-2">
                <label>Email Address</label>
                <input type="email" placeholder="you@example.com" value={form.email}
                  onChange={e => set("email", e.target.value)} required />
              </div>
              <div className="form-group flex-1">
                <label>Code</label>
                <select value={form.countryCode} onChange={e => set("countryCode", e.target.value)}>
                   <option value="+91">+91 (IN)</option>
                   <option value="+1">+1 (US)</option>
                   <option value="+44">+44 (UK)</option>
                   <option value="+971">+971 (UAE)</option>
                </select>
              </div>
            </div>

            <div className="form-group mb-4">
              <label>Mobile Number</label>
              <input placeholder="9876543210" value={form.phone}
                onChange={e => set("phone", e.target.value)} required />
            </div>

            <div className="form-group mb-4">
              <label>Password</label>
              <input type="password" placeholder="••••••••" value={form.password}
                onChange={e => set("password", e.target.value)} required />
            </div>

            <div className="form-row">
              <div className="form-group dropdown-container" ref={jobRef}>
                <label>Job Type</label>
                <div 
                  className={`custom-select ${showJobDropdown ? "open" : ""}`} 
                  onClick={() => { setShowJobDropdown(!showJobDropdown); setShowCityDropdown(false); }}
                >
                  <span className={form.jobType ? "selected-text" : "placeholder-text"}>
                    {form.jobType || "Select Job"}
                  </span>
                  <span className="dropdown-arrow">▾</span>
                </div>
                {showJobDropdown && (
                  <div className="custom-dropdown-list glass fade-up-sm">
                    {JOB_TYPES.map(j => (
                      <div 
                        key={j} 
                        className={`dropdown-option ${form.jobType === j ? "active" : ""}`}
                        onClick={() => { set("jobType", j); setShowJobDropdown(false); }}
                      >
                        {j}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-group dropdown-container" ref={cityRef}>
                <label>City</label>
                <div 
                  className={`custom-select ${showCityDropdown ? "open" : ""}`} 
                  onClick={() => { setShowCityDropdown(!showCityDropdown); setShowJobDropdown(false); }}
                >
                  <span className={form.city ? "selected-text" : "placeholder-text"}>
                    {form.city || "Select City"}
                  </span>
                  <span className="dropdown-arrow">▾</span>
                </div>
                {showCityDropdown && (
                  <div className="custom-dropdown-list glass fade-up-sm">
                    {CITIES.map(c => (
                      <div 
                        key={c} 
                        className={`dropdown-option ${form.city === c ? "active" : ""}`}
                        onClick={() => { set("city", c); setShowCityDropdown(false); }}
                      >
                        {c}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="form-group zone-selection-group">
              <label className="section-label">Select Your Area Type</label>
              <div className="auth-zone-grid">
                <div 
                  className={`auth-zone-card glass ${form.zone === "Urban" ? "active" : ""}`}
                  onClick={() => set("zone", "Urban")}
                >
                  <div className="zone-icon-box urban-glow">🏙️</div>
                  <div className="zone-info">
                     <div className="zone-name">Urban</div>
                     <div className="zone-desc">Cities & Metros</div>
                  </div>
                </div>
                <div 
                  className={`auth-zone-card glass ${form.zone === "Rural" ? "active" : ""}`}
                  onClick={() => set("zone", "Rural")}
                >
                  <div className="zone-icon-box rural-glow">🏡</div>
                  <div className="zone-info">
                     <div className="zone-name">Rural</div>
                     <div className="zone-desc">Countryside & Small Towns</div>
                  </div>
                </div>
              </div>
            </div>

            <button type="submit" className="btn-primary auth-submit" disabled={loading || (mode === "register" && !form.zone)}>
              {loading ? <div className="spinner-sm" /> : "Create Account →"}
            </button>
            <p className="auth-switch">Already have an account? <span onClick={() => setMode("login")}>Login</span></p>
          </form>
        )}

        {/* ADMIN */}
        {mode === "admin" && (
          <form onSubmit={handleAdmin} className="auth-form">
            <div className="admin-badge-header">
              <span>🛠</span> Admin Portal
            </div>
            <h2>Admin Login</h2>
            <p className="form-sub">Restricted access — authorized personnel only</p>
            <div className="form-group">
              <label>Admin Email</label>
              <input type="email" placeholder="logiclegends@gmail.com" value={form.email}
                onChange={e => set("email", e.target.value)} required />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input type="password" placeholder="••••••••" value={form.password}
                onChange={e => set("password", e.target.value)} required />
            </div>
            <button type="submit" className="btn-primary admin-btn" disabled={loading}>
              {loading ? "Authenticating..." : "Access Admin Panel →"}
            </button>
            <p className="admin-hint">Default: logiclegends@gmail.com / logiclegends123</p>
          </form>
        )}
      </div>
    </div>
  );
}
