import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Lightbulb,
  ShieldAlert,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { api } from "../api/client";

function getDecisionClass(decision) {
  if (decision === "Eligible") return "eligible";
  if (decision === "Manual Review") return "manual-review";
  return "not-eligible";
}

function getScoreColor(score) {
  if (score >= 700) return "#059669";
  if (score >= 580) return "#d97706";
  return "#dc2626";
}

export default function PredictionResultPanel({
  prediction,
  currentInput,
  onAskAssistant,
}) {
  const [simAmt, setSimAmt] = useState(currentInput?.loan_amnt || 10000);
  const [simRate, setSimRate] = useState(currentInput?.loan_int_rate || 11);
  const [simGrade, setSimGrade] = useState(currentInput?.loan_grade || "B");
  const [whatIf, setWhatIf] = useState(null);
  const [simLoading, setSimLoading] = useState(false);

  useEffect(() => {
    if (prediction?.input_summary) {
      setSimAmt(prediction.input_summary.loan_amnt);
      setSimRate(prediction.input_summary.loan_int_rate);
      setSimGrade(prediction.input_summary.loan_grade);
      setWhatIf(null);
    }
  }, [prediction]);

  if (!prediction) {
    return (
      <div className="card">
        <div className="empty-state">
          <div className="empty-icon">
            <ShieldAlert size={28} />
          </div>
          <h3 style={{ marginBottom: 6, color: "#0f172a" }}>
            Ready for Real-Time Credit Assessment
          </h3>
          <p style={{ fontSize: "0.88rem", maxWidth: 420, margin: "0 auto" }}>
            Fill out the loan application or pick a sample profile from the sidebar to view
            calibrated default probability, internal credit score, TreeSHAP feature drivers,
            and personalized loan sizing.
          </p>
        </div>
      </div>
    );
  }

  const maxMagnitude = Math.max(
    ...prediction.shap_factors.map((f) => f.magnitude),
    0.01
  );

  const runSimulation = async () => {
    if (!prediction?.input_summary) return;
    setSimLoading(true);
    try {
      const base = prediction.input_summary;
      const scenario = {
        ...base,
        loan_amnt: Number(simAmt),
        loan_int_rate: Number(simRate),
        loan_grade: simGrade,
        loan_percent_income: Number((Number(simAmt) / base.person_income).toFixed(4)),
      };
      const res = await api.simulateWhatIf(base, scenario);
      setWhatIf(res);
    } catch {
      setWhatIf(null);
    } finally {
      setSimLoading(false);
    }
  };

  const decisionClass = getDecisionClass(prediction.decision);

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <span>Underwriting Decision</span>
            <span className="mono" style={{ fontSize: "0.8rem", color: "#64748b" }}>
              {prediction.application_id}
            </span>
          </div>
          <div className="card-subtitle">
            {prediction.applicant_name} • Segment: <strong>{prediction.customer_segment}</strong>
          </div>
        </div>
        <button type="button" className="btn-secondary" onClick={onAskAssistant}>
          <Bot size={15} />
          Ask AI Assistant
        </button>
      </div>

      <div className={`decision-banner ${decisionClass}`}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {prediction.decision === "Eligible" ? (
            <CheckCircle2 size={24} />
          ) : (
            <AlertTriangle size={24} />
          )}
          <div>
            <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>
              {prediction.decision}
            </div>
            <div style={{ fontSize: "0.8rem", opacity: 0.9 }}>
              Risk Tier: {prediction.risk_level} • Decision Threshold:{" "}
              <span className="mono">{(prediction.model_info.threshold * 100).toFixed(2)}%</span>
            </div>
          </div>
        </div>
        <span className="decision-pill">
          {prediction.predicted_label === 1 ? "Flagged Default" : "Pass Threshold"}
        </span>
      </div>

      <div className="kpi-trio">
        <div className="kpi-tile">
          <div className="kpi-tile-label">Internal Credit Score</div>
          <div
            className="kpi-tile-value mono"
            style={{ color: getScoreColor(prediction.credit_score) }}
          >
            {prediction.credit_score}
          </div>
          <div className="kpi-tile-sub">Scale 300 – 850 ({prediction.customer_segment})</div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-tile-label">Default Risk Probability</div>
          <div className="kpi-tile-value mono">{prediction.risk_percentage.toFixed(2)}%</div>
          <div className="kpi-tile-sub">
            Approval confidence: {(prediction.approval_probability * 100).toFixed(1)}%
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-tile-label">Recommended Amount</div>
          <div className="kpi-tile-value mono" style={{ color: "#2563eb" }}>
            ${prediction.recommendation.recommended_amount.toLocaleString()}
          </div>
          <div className="kpi-tile-sub">
            {prediction.recommendation.suggested_tenure_months} mo • EMI $
            {prediction.recommendation.estimated_monthly_emi.toLocaleString()}/mo
          </div>
        </div>
      </div>

      <div style={{ marginBottom: 18 }}>
        <div className="card-header" style={{ marginBottom: 10 }}>
          <div>
            <div className="card-title" style={{ fontSize: "0.94rem" }}>
              Why This Decision? (TreeSHAP Explainability)
            </div>
            <div className="card-subtitle">
              Exact log-odds feature contributions averaged across {prediction.model_info.calibrated_folds} XGBoost folds
            </div>
          </div>
        </div>

        <div className="shap-list">
          {prediction.shap_factors.slice(0, 7).map((factor) => {
            const isRiskUp = factor.impact === "increases_risk";
            const pct = Math.min(100, Math.round((factor.magnitude / maxMagnitude) * 100));
            return (
              <div className="shap-row" key={factor.feature}>
                <div className="shap-row-top">
                  <span className="shap-name">
                    {factor.label}{" "}
                    <span style={{ color: "#64748b", fontWeight: 500 }}>({factor.value})</span>
                  </span>
                  <span className={`shap-val-badge mono ${isRiskUp ? "up" : "down"}`}>
                    {isRiskUp ? (
                      <TrendingUp size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                    ) : (
                      <TrendingDown size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                    )}
                    {factor.shap_value > 0 ? `+${factor.shap_value.toFixed(3)}` : factor.shap_value.toFixed(3)}
                  </span>
                </div>
                <div className="shap-bar-track">
                  <div
                    className={`shap-bar-fill ${isRiskUp ? "up" : "down"}`}
                    style={{ width: `${Math.max(8, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <div className="card-title" style={{ fontSize: "0.94rem", marginBottom: 10 }}>
          <Lightbulb size={16} color="#d97706" />
          Personalized Recommendations &amp; Affordability
        </div>
        <ul className="tips-list">
          {prediction.recommendation.improvement_tips.map((tip, idx) => (
            <li key={idx} className="tip-item">
              <ArrowRight size={15} color="#2563eb" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="whatif-box">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div className="card-title" style={{ fontSize: "0.92rem" }}>
            <SlidersHorizontal size={16} color="#2563eb" />
            Live What-If Simulator
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={runSimulation}
            disabled={simLoading}
          >
            {simLoading ? "Simulating..." : "Simulate Scenario"}
          </button>
        </div>

        <div className="whatif-controls">
          <div className="field">
            <label>Loan Amount ($)</label>
            <input
              type="number"
              min={500}
              step={500}
              value={simAmt}
              onChange={(e) => setSimAmt(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Interest Rate (%)</label>
            <input
              type="number"
              min={1}
              max={45}
              step={0.5}
              value={simRate}
              onChange={(e) => setSimRate(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Credit Grade</label>
            <select value={simGrade} onChange={(e) => setSimGrade(e.target.value)}>
              {["A", "B", "C", "D", "E", "F", "G"].map((g) => (
                <option key={g} value={g}>
                  Grade {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        {whatIf && (
          <div className="whatif-result">
            <div>
              <strong>Simulated Outcome:</strong> {whatIf.summary}
            </div>
            <span
              className={`status-pill ${
                whatIf.scenario.decision === "Eligible"
                  ? "eligible"
                  : whatIf.scenario.decision === "Manual Review"
                  ? "review"
                  : "rejected"
              }`}
            >
              {whatIf.scenario.decision} ({whatIf.scenario.risk_percentage.toFixed(2)}%)
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
