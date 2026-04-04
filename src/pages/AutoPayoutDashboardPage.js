import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { doc, updateDoc, arrayUnion } from 'firebase/firestore';
import { fetchRiskData } from '../utils/weatherService';
import toast from 'react-hot-toast';
import './AutoPayout.css';

export default function AutoPayoutDashboardPage({ onBack }) {
  const { worker, refreshWorker } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);
  
  // Rule Definitions
  const RULES = {
    RAIN: { threshold: 50, payout: 500, maxDays: 3, label: "Rain > 50mm" },
    HEAT: { threshold: 40, payout: 300, maxDays: 5, label: "Temp > 40°C" },
    STORM: { payout: 1000, label: "Storm Alert" }
  };

  const cityCoords = {
    "Bangalore": { lat: 12.9716, lon: 77.5946 },
    "Mumbai": { lat: 19.0760, lon: 72.8777 },
    "Delhi": { lat: 28.6139, lon: 77.2090 },
    "Chennai": { lat: 13.0827, lon: 80.2707 },
    "Hyderabad": { lat: 17.3850, lon: 78.4867 },
    "Kolkata": { lat: 22.5726, lon: 88.3639 },
    "Pune": { lat: 18.5204, lon: 73.8567 },
    "Ahmedabad": { lat: 23.0225, lon: 72.5714 },
    "Jaipur": { lat: 26.9124, lon: 75.7873 },
    "Surat": { lat: 21.1702, lon: 72.8311 }
  };

  // Sample History Seeding (Mocked if no real claims exist)
  const sampleHistory = useMemo(() => [
    { id: 'sample-1', date: new Date(Date.now() - 86400000 * 2).toISOString(), condition: 'Heavy Rain', value: '52mm', type: 'Rain', amount: 500 },
    { id: 'sample-2', date: new Date(Date.now() - 86400000 * 5).toISOString(), condition: 'Extreme Heat', value: '42°C', type: 'Heat', amount: 300 },
    { id: 'sample-3', date: new Date(Date.now() - 86400000 * 10).toISOString(), condition: 'Thunderstorm', value: 'Storm Alert', type: 'Storm', amount: 1000 },
  ], []);

  // Calculate current month statistics
  const monthStats = useMemo(() => {
    if (!worker || !worker.claims) return { rainDays: 1, heatDays: 1, totalPaid: 800 };
    
    const now = new Date();
    const currentMonthClaims = worker.claims.filter(c => {
      const claimDate = new Date(c.date);
      return claimDate.getMonth() === now.getMonth() && claimDate.getFullYear() === now.getFullYear();
    });

    return {
      rainDays: currentMonthClaims.filter(c => c.reason?.includes("Rain")).length + 1, // +1 from sample
      heatDays: currentMonthClaims.filter(c => c.reason?.includes("Heat")).length + 1,
      totalPaid: currentMonthClaims.reduce((sum, c) => sum + (c.amount || 0), 0) + 1800 // + sample history sum
    };
  }, [worker]);

  // Zero-Touch Evaluator
  const evaluateZeroTouch = useCallback(async (riskData) => {
    if (!worker || !worker._id) return;

    const isHighRain = riskData.rainfall > RULES.RAIN.threshold;
    const isHighHeat = riskData.temp > RULES.HEAT.threshold;
    const isStorm = riskData.status?.toLowerCase().includes('storm') || riskData.status?.toLowerCase().includes('thunder');

    let payoutAmount = 0;
    let reason = "";
    let type = "";

    // Priority 1: Storm
    if (isStorm) {
        payoutAmount = RULES.STORM.payout;
        reason = "Severe Storm Event Captured";
        type = "Storm";
    } 
    // Priority 2: Rain (Check Limit)
    else if (isHighRain && monthStats.rainDays < RULES.RAIN.maxDays) {
        payoutAmount = RULES.RAIN.payout;
        reason = `Rainfall (${riskData.rainfall}mm) > 50mm`;
        type = "Rain";
    }
    // Priority 3: Heat (Check Limit)
    else if (isHighHeat && monthStats.heatDays < RULES.HEAT.maxDays) {
        payoutAmount = RULES.HEAT.payout;
        reason = `Temperature (${riskData.temp}°C) > 40°C`;
        type = "Heat";
    }

    if (payoutAmount > 0) {
      // Check 24-hr cooldown for the specific type to avoid spamming
      const now = new Date();
      const lastPayoutTime = worker.lastAutoRiskPayout ? new Date(worker.lastAutoRiskPayout) : null;
      const hoursSinceLastPayout = lastPayoutTime ? (now - lastPayoutTime) / (1000 * 60 * 60) : 24;

      if (hoursSinceLastPayout >= 2) { // 2 hour cooldown for demonstration
        try {
          const payoutClaim = {
            id: `auto-${Date.now()}`,
            amount: payoutAmount,
            date: now.toISOString(),
            status: "Approved",
            reason: `Auto-Trigger: ${reason}`,
            type: `auto-${type.toLowerCase()}`,
            triggerValue: type === 'Rain' ? `${riskData.rainfall}mm` : type === 'Heat' ? `${riskData.temp}°C` : 'Alert'
          };

          const newNotif = {
            id: `notif-${Date.now()}`,
            type: "success",
            text: `Zero-Touch Credited: ₹${payoutAmount} (${reason})`,
            date: now.toISOString(),
            read: false
          };

          await updateDoc(doc(db, "workers", worker._id), {
            balance: (worker.balance || 0) + payoutAmount,
            claims: arrayUnion(payoutClaim),
            notifications: arrayUnion(newNotif),
            lastAutoRiskPayout: now.toISOString()
          });

          toast.success(`Automatic Payout Triggered: ₹${payoutAmount}`);
          if (refreshWorker) refreshWorker();
        } catch (error) {
          console.error("[Zero-Touch] Payout failed", error);
        }
      }
    }
  }, [worker, monthStats, refreshWorker, RULES.RAIN.maxDays, RULES.RAIN.payout, RULES.RAIN.threshold, RULES.HEAT.maxDays, RULES.HEAT.payout, RULES.HEAT.threshold, RULES.STORM.payout]);

  const fetchAndEvaluate = useCallback(async () => {
    setLoading(true);
    let lat = 12.9716;
    let lon = 77.5946;

    const useFallback = () => {
      if (worker && worker.city && cityCoords[worker.city]) {
        lat = cityCoords[worker.city].lat;
        lon = cityCoords[worker.city].lon;
      }
    };

    if (navigator.geolocation) {
      try {
        const position = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
        });
        lat = position.coords.latitude;
        lon = position.coords.longitude;
      } catch (err) {
        useFallback();
      }
    } else {
      useFallback();
    }
    
    const riskData = await fetchRiskData(lat, lon);
    if (riskData) {
      setData(riskData);
      setLastUpdate(new Date());
      evaluateZeroTouch(riskData);
    }
    setLoading(false);
  }, [evaluateZeroTouch, worker]);

  useEffect(() => {
    fetchAndEvaluate();
    const interval = setInterval(fetchAndEvaluate, 2 * 60 * 1000); // 2 Minute Polling
    return () => clearInterval(interval);
  }, [fetchAndEvaluate]);

  if (loading && !data) {
    return <div className="grid-bg"><div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", color: '#fff' }}>Syncing with Weather Satellites...</div></div>;
  }

  const activeTrigger = data?.rainfall > 50 ? 'Rain' : data?.temp > 40 ? 'Heat' : data?.status?.includes('Storm') ? 'Storm' : null;

  return (
    <div className="grid-bg">
      <div className="payout-dashboard-container fade-up">
        
        {/* ON BACK BUTTON */}
        <button 
          onClick={() => {
            if (onBack) onBack();
            else window.history.back();
          }} 
          className="btn-action-sm glass" 
          style={{marginBottom: '24px'}}
        >
          ← Back to Dashboard
        </button>

        {/* HEADER SECTION */}
        <header className="payout-header">
          <div className="worker-info-panel">
            <div className="live-indicator mb-4" style={{display: 'inline-flex'}}>
              <div className="pulsing-dot"></div>
              Real-time Monitoring Active
            </div>
            <h1>Automatic Weather Insurance Dashboard</h1>
            <div className="worker-meta">
              <span>Worker ID: <strong>{worker?._id?.slice(-8).toUpperCase() || 'SG-8822'}</strong></span>
              <span>Name: <strong>{worker?.name || 'User'}</strong></span>
            </div>
          </div>
          <div className="policy-badge-premium">
            <span className="policy-label">Active Policy</span>
            <span className="policy-name">₹100 Weather Plan</span>
          </div>
        </header>

        <div className="payout-grid" style={{gridTemplateColumns: '1fr'}}>
          {/* removed policy rules and live weather cards */}

          {/* 3. AUTO PAYOUT STATUS */}
          <div className="payout-card">
            {/* removed icon */}
            <div className="card-title-lg">Active Payout Status</div>
            
            {activeTrigger ? (
              <div className="auto-trigger-details">
                <div className="rule-item" style={{background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.2)'}}>
                   <div className="rule-metric">{activeTrigger} Threshold Crossed</div>
                   <div className="rule-payout">₹{activeTrigger === 'Rain' ? 500 : activeTrigger === 'Heat' ? 300 : 1000}</div>
                </div>
                <div style={{fontSize: '12px', color: 'var(--accent-success)', fontWeight: 600, textAlign: 'center', marginTop: '20px'}}>
                  ✓ Auto-Credited to Wallet
                </div>
              </div>
            ) : (
              <div style={{textAlign: 'center', color: 'var(--text-muted)', padding: '40px 0'}}>
                {/* removed icon */}
                No active triggers detected at {lastUpdate?.toLocaleTimeString()}
              </div>
            )}

            <div className="rule-limit mt-auto" style={{textAlign: 'center', opacity: 0.7}}>
              Zero-Touch Protocol v2.1
            </div>
          </div>

        </div>

        {/* MONTHLY SUMMARY */}
        <div className="payout-card monthly-summary-card mb-10">
          <div className="summary-metric">
            <div className="summary-val">₹{monthStats.totalPaid}</div>
            <div className="summary-label">Total Payouts (Monthly)</div>
          </div>
          <div className="summary-metric">
            <div className="summary-val">{monthStats.rainDays}/3</div>
            <div className="summary-label">Rain Limit Used</div>
          </div>
          <div className="summary-metric">
            <div className="summary-val">{monthStats.heatDays}/5</div>
            <div className="summary-label">Heat Limit Used</div>
          </div>
        </div>

        {/* PAYOUT HISTORY TABLE */}
        <section className="history-section">
          <div className="history-header-row">
            <h2 style={{fontSize: '22px', color: '#fff'}}>Automatic Payout History</h2>
            <div className="live-indicator" style={{fontSize: '12px'}}>
               <div className="pulsing-dot"></div> Showing last 30 days
            </div>
          </div>

          <div className="payout-table-wrap">
            <table className="payout-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Condition</th>
                  <th>Trigger Value</th>
                  <th>Policy</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {/* Seeded Data + Real Data combined */}
                {[...sampleHistory, ...(worker?.claims?.filter(c => c.type?.startsWith('auto')) || [])].slice(0, 10).map(item => (
                  <tr key={item.id}>
                    <td>{new Date(item.date).toLocaleDateString()}</td>
                    <td>{item.condition || item.reason?.replace('Auto-Trigger: ', '')}</td>
                    <td>{item.value || item.triggerValue}</td>
                    <td>₹100 Weather Plan</td>
                    <td style={{fontWeight: 700, color: 'var(--accent-success)'}}>₹{item.amount}</td>
                    <td><span className="status-badge-paid">Auto Paid</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="payout-actions">
           <button className="btn-payout" onClick={fetchAndEvaluate}>Refresh Live Data</button>
           <button className="btn-payout">View Policy Details</button>
           <button className="btn-payout">Download Payout Report</button>
        </div>

      </div>
    </div>
  );
}
