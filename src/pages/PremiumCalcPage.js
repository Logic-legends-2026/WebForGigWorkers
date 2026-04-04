import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './PremiumCalc.css';

export default function PremiumCalcPage({ onBack }) {
  const navigate = useNavigate();

  // ML Feature States
  const [age, setAge] = useState(28);
  const [dailyIncome, setDailyIncome] = useState(600);
  const [workingDays, setWorkingDays] = useState(5);
  const [riskLevel, setRiskLevel] = useState(2);
  const [claims, setClaims] = useState(0);

  // Derived & Target States
  const [weeklyIncome, setWeeklyIncome] = useState(0);
  const [premium, setPremium] = useState(0);

  // Instant calculation effect
  useEffect(() => {
    // Derived Feature
    const calcWeeklyIncome = dailyIncome * workingDays;
    setWeeklyIncome(calcWeeklyIncome);

    // Objective function (ML formula mock)
    // Premium = (0.05 * weekly_income) + (20 * risk_level) + (30 * claims)
    const baseAmount = 0.05 * calcWeeklyIncome;
    const riskFactor = 20 * riskLevel;
    const claimFactor = 30 * claims;
    
    const calculatedPremium = baseAmount + riskFactor + claimFactor;
    setPremium(calculatedPremium);
  }, [dailyIncome, workingDays, riskLevel, claims]);

  return (
    <div className="grid-bg">
      <div className="calc-page-container fade-up">
        
        <button 
          onClick={() => {
            if (onBack) {
              onBack();
            } else {
              navigate('/dashboard');
            }
          }} 
          className="btn-action-sm glass" 
          style={{marginBottom: '24px'}}
        >
          ← Back to Dashboard
        </button>

        <header className="calc-header">
          <h1>Dynamic Premium AI</h1>
          <p>Experiment with the machine learning parameters to see real-time pricing predictions.</p>
        </header>

        <div className="calc-grid">
          
          {/* Controls Panel */}
          <div className="calc-controls-card glass-thick">
            <h3 style={{marginBottom: '24px'}}>Input Parameters</h3>
            
            <div className="calc-row">
              <div className="calc-group">
                <label>Avg Daily Income (₹)</label>
                <div className="slider-wrapper">
                  <input 
                    type="range" 
                    min="100" max="2500" step="50" 
                    className="calc-slider"
                    value={dailyIncome} 
                    onChange={(e) => setDailyIncome(Number(e.target.value))} 
                  />
                  <div className="val-indicator">{dailyIncome}</div>
                </div>
              </div>

              <div className="calc-group">
                <label>Working Days/Week</label>
                <div className="slider-wrapper">
                  <input 
                    type="range" 
                    min="1" max="7" step="1" 
                    className="calc-slider"
                    value={workingDays} 
                    onChange={(e) => setWorkingDays(Number(e.target.value))} 
                  />
                  <div className="val-indicator">{workingDays}</div>
                </div>
              </div>
            </div>

            <div className="calc-row">
              <div className="calc-group">
                <label>Job Risk Level (1-5)</label>
                <div className="slider-wrapper">
                  <input 
                    type="range" 
                    min="1" max="5" step="1" 
                    className="calc-slider"
                    value={riskLevel} 
                    onChange={(e) => setRiskLevel(Number(e.target.value))} 
                  />
                  <div className="val-indicator">{riskLevel}</div>
                </div>
              </div>

              <div className="calc-group">
                <label>Past Claims</label>
                <div className="slider-wrapper">
                  <input 
                    type="range" 
                    min="0" max="10" step="1" 
                    className="calc-slider"
                    value={claims} 
                    onChange={(e) => setClaims(Number(e.target.value))} 
                  />
                  <div className="val-indicator">{claims}</div>
                </div>
              </div>
            </div>

            <div className="calc-group" style={{maxWidth: '48%'}}>
              <label>Applicant Age</label>
              <div className="slider-wrapper">
                <input 
                  type="range" 
                  min="18" max="70" step="1" 
                  className="calc-slider"
                  value={age} 
                  onChange={(e) => setAge(Number(e.target.value))} 
                />
                <div className="val-indicator">{age}</div>
              </div>
            </div>

          </div>

          {/* Results Panel */}
          <div className="calc-result-card glass fade-up-1">
            <div className="result-hero">
              <h4>Predicted Monthly Premium</h4>
              <div className="premium-amount">₹{premium.toFixed(2)}</div>
            </div>

            <div className="breakdown-list">
              <div className="breakdown-item">
                <span className="breakdown-label">Derived Weekly Income</span>
                <span className="breakdown-val">₹{weeklyIncome}</span>
              </div>
              <div className="breakdown-item formula-base">
                <span className="breakdown-label">Base Premium (5% stringency)</span>
                <span className="breakdown-val">+ ₹{(0.05 * weeklyIncome).toFixed(2)}</span>
              </div>
              <div className="breakdown-item formula-penalty">
                <span className="breakdown-label">Risk Multiplier Penalty</span>
                <span className="breakdown-val">+ ₹{(20 * riskLevel).toFixed(2)}</span>
              </div>
              <div className="breakdown-item formula-penalty">
                <span className="breakdown-label">Claim History Penalty</span>
                <span className="breakdown-val">+ ₹{(30 * claims).toFixed(2)}</span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
