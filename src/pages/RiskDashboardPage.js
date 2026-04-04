import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { doc, updateDoc, arrayUnion } from 'firebase/firestore';
import { fetchRiskData } from '../utils/weatherService';
import toast from 'react-hot-toast';
import './RiskDashboard.css';

export default function RiskDashboardPage({ onBack }) {
  const { worker, refreshWorker } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [activeAutoPayouts, setActiveAutoPayouts] = useState(0); 

  // Location Fallback Map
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

  // Zero-Touch Evaluator
  const evaluateZeroTouch = useCallback(async (riskData) => {
    if (!worker || !worker._id) return;

    const isHighHeat = riskData.temp > 40;
    const isHighRain = riskData.rainfall > 50;
    
    if (isHighHeat || isHighRain) {
      // Check 24-hr cooldown
      const now = new Date();
      const lastPayoutTime = worker.lastAutoRiskPayout ? new Date(worker.lastAutoRiskPayout) : null;
      const hoursSinceLastPayout = lastPayoutTime ? (now - lastPayoutTime) / (1000 * 60 * 60) : 24;

      if (hoursSinceLastPayout >= 24) {
        try {
          const reasonCode = isHighHeat ? "Extreme Heat (>40°C)" : "Severe Rain (>50mm)";
          
          // Zero-touch claim formulation
          const payoutClaim = {
            id: `zt-${Date.now()}`,
            amount: 50, // Standard payout 
            date: now.toISOString(),
            status: "Approved",
            reason: `Auto-Trigger: ${reasonCode}`,
            type: "risk-payout"
          };

          // Auto-notification
          const newNotif = {
            id: `notif-${Date.now()}`,
            type: "success",
            text: `Zero-Touch Approved: ₹50 for ${reasonCode}`,
            date: now.toISOString(),
            read: false
          };

          await updateDoc(doc(db, "workers", worker._id), {
            balance: (worker.balance || 0) + 50,
            claims: arrayUnion(payoutClaim),
            notifications: arrayUnion(newNotif),
            lastAutoRiskPayout: now.toISOString()
          });

          setActiveAutoPayouts(prev => prev + 1);
          toast.success(`Zero-Touch Insurance Triggered: +₹50 (${reasonCode})`);
          if (refreshWorker) refreshWorker();

        } catch (error) {
          console.error("Zero-touch execution failed", error);
        }
      }
    }
  }, [worker, refreshWorker]);

  const fetchAndEvaluate = useCallback(async () => {
    setLoading(true);
    
    // Attempt Geolocation, Fallback to Worker's Registered City
    let lat = 12.9716; // Global default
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
      // Hand over to business logic
      evaluateZeroTouch(riskData);
    }
    setLoading(false);
  }, [evaluateZeroTouch, worker]);

  useEffect(() => {
    fetchAndEvaluate();

    // 5 Minute background poller
    const interval = setInterval(() => {
      fetchAndEvaluate();
    }, 5 * 60 * 1000);

    return () => clearInterval(interval);
  }, [fetchAndEvaluate]);

  if (loading && !data) {
    return <div className="grid-bg"><div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", color: '#fff' }}>Scanning Environmental Variables...</div></div>;
  }

  // Derived Properties
  const isRainRisk = data?.rainfall > 50 || data?.status?.includes('Storm');
  const heatRiskLevel = data?.temp > 40 ? 'High' : data?.temp >= 35 ? 'Moderate' : 'Normal';
  
  const getAqiDetails = (aqi) => {
    if (aqi <= 50) return { label: 'Good', color: 'text-good', msg: 'Safe for work' };
    if (aqi <= 100) return { label: 'Moderate', color: 'text-moderate', msg: 'Safe for work' };
    if (aqi <= 200) return { label: 'Poor', color: 'text-high', msg: 'Limit outdoor exposure' };
    return { label: 'Hazardous', color: 'text-extreme', msg: 'Dangerous conditions' };
  };

  const aqiDetails = data ? getAqiDetails(data.aqiValue) : {};

  // Combined Risk calc
  let combinedScore = 0;
  if (isRainRisk) combinedScore += 35;
  if (heatRiskLevel === 'High') combinedScore += 40;
  else if (heatRiskLevel === 'Moderate') combinedScore += 15;
  if (data?.aqiValue > 150) combinedScore += (data.aqiValue > 200 ? 30 : 15);

  const overallRisk = combinedScore > 60 ? "High" : combinedScore > 25 ? "Medium" : "Low";

  return (
    <div className="grid-bg">
      <div className="risk-page-container fade-up">
        
        <button 
          onClick={() => {
            if (onBack) onBack();
            else navigate('/dashboard');
          }} 
          className="btn-action-sm glass" 
          style={{marginBottom: '24px'}}
        >
          ← Back to Dashboard
        </button>

        <header className="risk-header">
          <div>
            <h1>Live Risk Factors Dashboard</h1>
            <p>Real-time analytics feeding directly into your zero-touch insurance protocol.</p>
          </div>
          <div className="live-indicator">
            <div className="pulsing-dot"></div>
            Auto-monitored (Updates every 5m)
          </div>
        </header>

        <div className="risk-cards-grid">

          {/* 1. WEATHER CARD */}
          <div className="risk-card weather-card">
            <div className="rc-header">
              <div className="rc-icon">🌦️</div>
              <div>
                <div className="rc-title">Precipitation & Storm</div>
                <div className="rc-subtitle">{data?.city || 'Detecting Location...'}</div>
              </div>
            </div>

            <div className="rc-main-value">
              <span className="rc-value-text">{data?.rainfall || 0}</span>
              <span className="rc-value-unit">mm</span>
            </div>

            <div className="rc-details">
              <div className="rc-detail-item">
                <div className="rc-detail-label">Condition</div>
                <div className="rc-detail-val">{data?.status || 'Clear'}</div>
              </div>
              <div className="rc-detail-item">
                <div className="rc-detail-label">Humidity</div>
                <div className="rc-detail-val">{data?.humidity || 50}%</div>
              </div>
            </div>

            <div className="rc-status-bar">
              <span className={`rc-status-text ${isRainRisk ? 'text-extreme' : data?.rainfall > 10 ? 'text-moderate' : 'text-good'}`}>
                {isRainRisk ? 'High Flood/Storm Alert' : data?.rainfall > 10 ? 'Moderate Rain' : 'Safe Conditions'}
              </span>
              <span className="rc-zero-touch-tag">Automatic Payout Trigger</span>
            </div>
          </div>

          {/* 2. AQI CARD */}
          <div className="risk-card aqi-card fade-up-1">
            <div className="rc-header">
              <div className="rc-icon">🌫️</div>
              <div>
                <div className="rc-title">Air Quality Index</div>
                <div className="rc-subtitle">PM2.5 / PM10 Tracking</div>
              </div>
            </div>

            <div className="rc-main-value">
              <span className={`rc-value-text ${aqiDetails.color}`}>{data?.aqiValue || 45}</span>
              <span className="rc-value-unit">AQI</span>
            </div>

            <div className="rc-details">
              <div className="rc-detail-item" style={{ gridColumn: 'span 2' }}>
                <div className="rc-detail-label">Quality Level</div>
                <div className={`rc-detail-val ${aqiDetails.color}`}>{aqiDetails.label}</div>
              </div>
            </div>

            <div className="rc-status-bar">
              <span className={`rc-status-text ${aqiDetails.color}`}>{aqiDetails.msg}</span>
              <span className="rc-zero-touch-tag" style={{opacity: 0.5}}>Diagnostic Only</span>
            </div>
          </div>

          {/* 3. HEAT CARD */}
          <div className="risk-card heat-card fade-up-2">
            <div className="rc-header">
              <div className="rc-icon">🌡️</div>
              <div>
                <div className="rc-title">Heat Factor</div>
                <div className="rc-subtitle">Thermal stress measurement</div>
              </div>
            </div>

            <div className="rc-main-value">
              <span className="rc-value-text">{data?.temp || 32}</span>
              <span className="rc-value-unit">°C</span>
            </div>

            <div className="rc-details">
              <div className="rc-detail-item" style={{ gridColumn: 'span 2' }}>
                <div className="rc-detail-label">Feels Like (Heat Index)</div>
                <div className="rc-detail-val">{data?.feelsLike || 34}°C</div>
              </div>
            </div>

            <div className="rc-status-bar">
              <span className={`rc-status-text ${heatRiskLevel === 'High' ? 'text-extreme' : heatRiskLevel === 'Moderate' ? 'text-high' : 'text-good'}`}>
                {heatRiskLevel} Risk {heatRiskLevel === 'High' && '(Payout Eligible)'}
              </span>
              <span className="rc-zero-touch-tag">Automatic Payout Trigger</span>
            </div>
          </div>

        </div>

        {/* COMBINED SCORE */}
        <div className="combined-risk-section fade-up-3">
          <div className="cr-info">
            <h2>Overall Exposure Rating</h2>
            <p>
              Your cumulative risk profile based on active precipitation, thermal load, and atmospheric pollutants. 
              {activeAutoPayouts > 0 && <span className="text-good" style={{display: 'block', marginTop: '8px'}}>★ Zero-Touch protocol has fired {activeAutoPayouts} time(s) during this session. Check your notifications!</span>}
            </p>
          </div>
          <div className="cr-score-wrap">
            <div className="cr-score">{combinedScore}</div>
            <div className={`cr-label ${overallRisk === 'High' ? 'text-extreme' : overallRisk === 'Medium' ? 'text-high' : 'text-good'}`}>
              {overallRisk} Priority
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
