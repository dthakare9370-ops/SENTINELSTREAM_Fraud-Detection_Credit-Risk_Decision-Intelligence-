import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  Lightbulb,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";

function statusClass(status) {
  if (status === "Strong") return "strong";
  if (status === "Acceptable") return "acceptable";
  if (status === "Needs Attention") return "attention";
  return "risk";
}

function decisionBadge(decision) {
  if (decision === "Eligible") {
    return {
      cls: "eligible",
      icon: CheckCircle2,
      title: "Eligible for Loan Approval",
      tag: "Pre-Qualified",
    };
  }
  if (decision === "Manual Review") {
    return {
      cls: "manual-review",
      icon: AlertTriangle,
      title: "Under Specialist Review",
      tag: "Borderline",
    };
  }
  return {
    cls: "not-eligible",
    icon: XCircle,
    title: "Not Eligible on Current Terms",
    tag: "Needs Adjustment",
  };
}

export default function ConsumerResultPanel({ prediction, onAskAdvisor }) {
  const [tryAmount, setTryAmount] = useState(prediction?.input_summary?.loan_amnt || 10000);
  const [tryTenure, setTryTenure] = useState(
    prediction?.input_summary?.requested_tenure_months || 24
  );
  const [adjustedResult, setAdjustedResult] = useState(null);
  const [adjusting, setAdjusting] = useState(false);

  useEffect(() => {
    if (prediction?.input_summary) {
      setTryAmount(prediction.input_summary.loan_amnt);
      setTryTenure(prediction.input_summary.requested_tenure_months || 24);
      setAdjustedResult(null);
    }
  }, [prediction]);

  if (!prediction) {
    return (
      <div className="card">
        <div className="empty-state">
          <div className="empty-icon">
            <ClipboardCheck size={28} />
          </div>
          <h3 style={{ marginBottom: 6, color: "#0f172a" }}>
            Check Your Loan Eligibility Instantly
          </h3>
          <p style={{ fontSize: "0.88rem", maxWidth: 420, margin: "0 auto" }}>
            Complete the application details on the left. You will immediately receive a clear
            eligibility decision, a plain-English explanation of every parameter, and a
            personalized borrowing plan.
          </p>
        </div>
      </div>
    );
  }

  const badge = decisionBadge(prediction.decision);
  const DecisionIcon = badge.icon;
  const assessments = prediction.parameter_assessments || [];

  const handleRecheckAmount = async () => {
    if (!prediction?.input_summary) return;
    setAdjusting(true);
    try {
      const base = prediction.input_summary;
      const scenario = {
        ...base,
        loan_amnt: Number(tryAmount),
        requested_tenure_months: Number(tryTenure),
        loan_percent_income: Number((Number(tryAmount) / base.person_income).toFixed(4)),
      };
      const res = await api.simulateWhatIf(base, scenario);
      setAdjustedResult(res.scenario);
    } catch {
      setAdjustedResult(null);
    } finally {
      setAdjusting(false);
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <span>Your Eligibility Result</span>
            <span className="mono" style={{ fontSize: "0.78rem", color: "#64748b" }}>
              Ref: {prediction.application_id}
            </span>
          </div>
          <div className="card-subtitle">
            Prepared for <strong>{prediction.applicant_name}</strong>
          </div>
        </div>
        <button type="button" className="btn-secondary" onClick={onAskAdvisor}>
          <HelpCircle size={15} />
          Ask Loan Advisor
        </button>
      </div>

      {/* Clear Decision Banner */}
      <div className={`decision-banner ${badge.cls}`}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <DecisionIcon size={24} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <div style={{ fontWeight: 800, fontSize: "1.06rem" }}>{badge.title}</div>
            <div style={{ fontSize: "0.86rem", marginTop: 3 }}>
              {prediction.decision_headline}
            </div>
          </div>
        </div>
        <span className="decision-pill">{badge.tag}</span>
      </div>

      {/* Plain-English Reason Summary */}
      <div className="consumer-summary-box">
        <div className="consumer-summary-title">
          {prediction.decision === "Eligible"
            ? "Why You Are Eligible"
            : prediction.decision === "Manual Review"
            ? "Why Your Request Needs Specialist Review"
            : "Why This Request Was Not Approved"}
        </div>
        <p>{prediction.decision_explanation}</p>
      </div>

      {/* Key Offer Figures */}
      <div className="kpi-trio">
        <div className="kpi-tile">
          <div className="kpi-tile-label">Credit Standing</div>
          <div className="kpi-tile-value mono" style={{ color: "#1d4ed8" }}>
            {prediction.credit_score}
          </div>
          <div className="kpi-tile-sub">Tier: {prediction.customer_segment}</div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-tile-label">Recommended Loan</div>
          <div className="kpi-tile-value mono" style={{ color: "#059669" }}>
            ${prediction.recommendation.recommended_amount.toLocaleString()}
          </div>
          <div className="kpi-tile-sub">
            Max affordable: ${prediction.recommendation.max_safe_loan_amount.toLocaleString()}
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-tile-label">Estimated Monthly EMI</div>
          <div className="kpi-tile-value mono">
            ${prediction.recommendation.estimated_monthly_emi.toLocaleString()}
          </div>
          <div className="kpi-tile-sub">
            Over {prediction.recommendation.suggested_tenure_months} months
          </div>
        </div>
      </div>

      {/* Detailed Parameter-by-Parameter Breakdown */}
      <div style={{ marginBottom: 20 }}>
        <div className="card-title" style={{ fontSize: "0.95rem", marginBottom: 4 }}>
          Parameter-by-Parameter Breakdown
        </div>
        <div className="card-subtitle" style={{ marginBottom: 12 }}>
          How each detail you submitted affected your loan eligibility
        </div>

        <div className="param-grid">
          {assessments.map((item) => (
            <div className="param-card" key={item.feature}>
              <div className="param-card-top">
                <div>
                  <div className="param-label">{item.label}</div>
                  <div className="param-entered mono">{item.entered_value}</div>
                </div>
                <span className={`param-tag ${statusClass(item.status)}`}>{item.status}</span>
              </div>
              <p className="param-reason">{item.plain_reason}</p>
              <div className="param-guide">{item.benchmark_guideline}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Personalized Steps */}
      <div style={{ marginBottom: 18 }}>
        <div className="card-title" style={{ fontSize: "0.94rem", marginBottom: 10 }}>
          <Lightbulb size={16} color="#d97706" />
          Recommended Next Steps
        </div>
        <ul className="tips-list">
          {prediction.recommendation.improvement_tips.map((tip, idx) => (
            <li key={idx} className="tip-item">
              <ArrowRight size={15} color="#1d4ed8" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Simple Consumer Adjust Loan Amount Helper */}
      <div className="whatif-box">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div className="card-title" style={{ fontSize: "0.92rem" }}>
            <SlidersHorizontal size={16} color="#1d4ed8" />
            Try a Different Loan Amount
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleRecheckAmount}
            disabled={adjusting}
          >
            {adjusting ? "Checking..." : "Check New Amount"}
          </button>
        </div>

        <div className="form-grid" style={{ marginTop: 12 }}>
          <div className="field">
            <label>Adjusted Loan Amount ($)</label>
            <input
              type="number"
              min={500}
              step={500}
              value={tryAmount}
              onChange={(e) => setTryAmount(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Preferred Tenure</label>
            <select value={tryTenure} onChange={(e) => setTryTenure(e.target.value)}>
              <option value={12}>12 Months</option>
              <option value={24}>24 Months</option>
              <option value={36}>36 Months</option>
              <option value={48}>48 Months</option>
              <option value={60}>60 Months</option>
            </select>
          </div>
        </div>

        {adjustedResult && (
          <div className="whatif-result">
            <div>
              <strong>With ${Number(tryAmount).toLocaleString()}:</strong>{" "}
              {adjustedResult.decision_headline} (Est. EMI{" "}
              <span className="mono">
                ${adjustedResult.recommendation.estimated_monthly_emi.toLocaleString()}/mo
              </span>
              )
            </div>
            <span
              className={`status-pill ${
                adjustedResult.decision === "Eligible"
                  ? "eligible"
                  : adjustedResult.decision === "Manual Review"
                  ? "review"
                  : "rejected"
              }`}
            >
              {adjustedResult.decision}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
