import React from "react";
import {
  Award,
  BarChart3,
  CheckCircle2,
  Database,
  Layers,
  PieChart,
  ShieldCheck,
} from "lucide-react";

const TRAINING_BENCHMARKS = [
  { label: "ROC-AUC", value: "0.9501" },
  { label: "PR-AUC", value: "0.9086" },
  { label: "Accuracy", value: "93.55%" },
  { label: "Precision", value: "94.42%" },
  { label: "Recall", value: "74.53%" },
  { label: "F1 Score", value: "83.31%" },
];

export default function AnalyticsDashboard({ analytics, modelInfo, datasetInsights }) {
  const total = analytics?.total_evaluated || 0;
  const eligiblePct = total > 0 ? ((analytics.eligible_count / total) * 100).toFixed(1) : "0.0";
  const importances = modelInfo?.global_feature_importances || [];
  const maxImp = Math.max(...importances.map((i) => i.importance), 1);

  const riskDist = analytics?.risk_distribution || {
    Low: 0,
    Medium: 0,
    High: 0,
    Critical: 0,
  };

  return (
    <div>
      {/* Session Portfolio KPIs */}
      <div className="stats-grid-4">
        <div className="card">
          <div className="kpi-tile-label">Live Evaluations</div>
          <div className="kpi-tile-value mono">{total}</div>
          <div className="kpi-tile-sub">Scored in current session</div>
        </div>
        <div className="card">
          <div className="kpi-tile-label">Eligible Approval Rate</div>
          <div className="kpi-tile-value mono" style={{ color: "#059669" }}>
            {eligiblePct}%
          </div>
          <div className="kpi-tile-sub">{analytics?.eligible_count || 0} eligible</div>
        </div>
        <div className="card">
          <div className="kpi-tile-label">Avg Credit Score</div>
          <div className="kpi-tile-value mono" style={{ color: "#1d4ed8" }}>
            {analytics?.avg_credit_score || "—"}
          </div>
          <div className="kpi-tile-sub">Internal 300–850 scale</div>
        </div>
        <div className="card">
          <div className="kpi-tile-label">Avg Default Risk</div>
          <div className="kpi-tile-value mono" style={{ color: "#d97706" }}>
            {total > 0 ? `${(analytics.avg_default_probability * 100).toFixed(2)}%` : "—"}
          </div>
          <div className="kpi-tile-sub">
            Avg loan ${Number(analytics?.avg_loan_amount || 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Model Diagnostics & Confusion Matrix */}
      <div className="analytics-grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <BarChart3 size={18} color="#1d4ed8" />
                Global XGBoost Feature Importance
              </div>
              <div className="card-subtitle">
                Aggregated across {modelInfo?.calibrated_folds || 5} cross-validated folds
              </div>
            </div>
          </div>

          <div className="shap-list">
            {importances.length === 0 ? (
              <div className="card-subtitle">Connect backend to load feature importances.</div>
            ) : (
              importances.map((item) => (
                <div className="shap-row" key={item.feature}>
                  <div className="shap-row-top">
                    <span className="shap-name">{item.label}</span>
                    <span className="mono" style={{ fontWeight: 700, fontSize: "0.8rem" }}>
                      {item.importance.toFixed(1)}%
                    </span>
                  </div>
                  <div className="shap-bar-track">
                    <div
                      className="shap-bar-fill"
                      style={{
                        width: `${Math.max(4, (item.importance / maxImp) * 100)}%`,
                        background: "linear-gradient(90deg, #2563eb, #1e40af)",
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">
                  <Award size={18} color="#059669" />
                  Validated Model Benchmarks
                </div>
                <div className="card-subtitle">
                  {modelInfo?.model_name || "XGBoost"} v{modelInfo?.version || "1.0"} • Test Set (n=4,729)
                </div>
              </div>
              <span className="chip mono">
                <ShieldCheck size={14} color="#059669" />
                Threshold {modelInfo?.threshold || 0.5774}
              </span>
            </div>

            <div className="metric-chip-grid">
              {TRAINING_BENCHMARKS.map((m) => (
                <div className="metric-chip" key={m.label}>
                  <div className="kpi-tile-label">{m.label}</div>
                  <div className="metric-chip-val mono">{m.value}</div>
                </div>
              ))}
            </div>

            {/* Verified Confusion Matrix from Credit_Risk.ipynb */}
            <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid #e2e8f0" }}>
              <div className="kpi-tile-label" style={{ marginBottom: 8 }}>
                Held-Out Test Confusion Matrix (n = 4,729)
              </div>
              <div className="cm-grid">
                <div className="cm-cell good">
                  <span className="cm-num mono">3,663</span>
                  <span className="cm-lbl">True Non-Default</span>
                </div>
                <div className="cm-cell warn">
                  <span className="cm-num mono">45</span>
                  <span className="cm-lbl">False Positive</span>
                </div>
                <div className="cm-cell warn">
                  <span className="cm-num mono">260</span>
                  <span className="cm-lbl">False Negative</span>
                </div>
                <div className="cm-cell good">
                  <span className="cm-num mono">761</span>
                  <span className="cm-lbl">True Default Caught</span>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">
                  <Layers size={18} color="#1d4ed8" />
                  Session Risk Tier Distribution
                </div>
                <div className="card-subtitle">Live applications segmented by risk tier</div>
              </div>
            </div>
            <div className="shap-list">
              {[
                { key: "Low", color: "#059669", label: "Low Risk (Prime)" },
                { key: "Medium", color: "#0ea5e9", label: "Medium Risk (Near-Prime)" },
                { key: "High", color: "#d97706", label: "High Risk (Manual Review)" },
                { key: "Critical", color: "#dc2626", label: "Critical Risk (Not Eligible)" },
              ].map((tier) => {
                const count = riskDist[tier.key] || 0;
                const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                return (
                  <div className="shap-row" key={tier.key}>
                    <div className="shap-row-top">
                      <span className="shap-name">{tier.label}</span>
                      <span className="mono" style={{ fontSize: "0.8rem", fontWeight: 700 }}>
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="shap-bar-track">
                      <div
                        className="shap-bar-fill"
                        style={{ width: `${pct}%`, background: tier.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Real Dataset Insights from credit_risk_dataset (1).csv */}
      {datasetInsights && (
        <>
          <div className="card" style={{ marginBottom: 20 }}>
            <div className="card-header">
              <div>
                <div className="card-title">
                  <Database size={18} color="#1d4ed8" />
                  Training Dataset Exploration (credit_risk_dataset)
                </div>
                <div className="card-subtitle">
                  Real distributions computed from {datasetInsights.total_records.toLocaleString()} historical borrower records
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <span className="chip mono">
                  Default Rate: {datasetInsights.overall_default_rate_pct}%
                </span>
                <span className="chip mono">
                  Median Income: ${datasetInsights.median_income.toLocaleString()}
                </span>
                <span className="chip mono">
                  Median Loan: ${datasetInsights.median_loan_amount.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="analytics-grid-2" style={{ marginBottom: 0 }}>
              <div>
                <div className="kpi-tile-label" style={{ marginBottom: 10 }}>
                  Historical Default Rate by Credit Grade (A → G)
                </div>
                <div className="shap-list">
                  {datasetInsights.grade_stats.map((g) => (
                    <div className="shap-row" key={g.grade}>
                      <div className="shap-row-top">
                        <span className="shap-name">
                          Grade {g.grade}{" "}
                          <span style={{ color: "#64748b", fontWeight: 500 }}>
                            ({g.count.toLocaleString()} loans)
                          </span>
                        </span>
                        <span className="mono" style={{ fontWeight: 700 }}>
                          {g.default_rate_pct}%
                        </span>
                      </div>
                      <div className="shap-bar-track">
                        <div
                          className="shap-bar-fill"
                          style={{
                            width: `${Math.min(100, g.default_rate_pct)}%`,
                            background:
                              g.default_rate_pct > 50
                                ? "#dc2626"
                                : g.default_rate_pct > 20
                                ? "#d97706"
                                : "#059669",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="kpi-tile-label" style={{ marginBottom: 10 }}>
                  Default Rate by Loan Purpose &amp; Housing
                </div>
                <div className="shap-list">
                  {datasetInsights.intent_stats.map((item) => (
                    <div className="shap-row" key={item.intent}>
                      <div className="shap-row-top">
                        <span className="shap-name">
                          {item.intent}{" "}
                          <span style={{ color: "#64748b", fontWeight: 500 }}>
                            ({item.count.toLocaleString()})
                          </span>
                        </span>
                        <span className="mono" style={{ fontWeight: 700 }}>
                          {item.default_rate_pct}%
                        </span>
                      </div>
                      <div className="shap-bar-track">
                        <div
                          className="shap-bar-fill"
                          style={{
                            width: `${Math.min(100, item.default_rate_pct * 2.5)}%`,
                            background: "#2563eb",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: 14 }}>
                  <div className="kpi-tile-label" style={{ marginBottom: 8 }}>
                    Income Bracket Risk Curve
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {datasetInsights.income_bracket_stats.map((b) => (
                      <div className="metric-chip" key={b.bracket} style={{ flex: "1 1 110px" }}>
                        <div className="kpi-tile-label">{b.bracket}</div>
                        <div className="mono" style={{ fontWeight: 800, color: "#0f172a" }}>
                          {b.default_rate_pct}%
                        </div>
                        <div style={{ fontSize: "0.7rem", color: "#64748b" }}>
                          {b.count.toLocaleString()} apps
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="analytics-grid-2">
            <div className="card">
              <div className="card-title" style={{ marginBottom: 12 }}>
                <PieChart size={17} color="#1d4ed8" />
                Home Ownership vs Default Rate
              </div>
              <div className="shap-list">
                {datasetInsights.home_ownership_stats.map((h) => (
                  <div className="shap-row" key={h.home_ownership}>
                    <div className="shap-row-top">
                      <span className="shap-name">
                        {h.home_ownership} ({h.count.toLocaleString()} borrowers)
                      </span>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {h.default_rate_pct}% default
                      </span>
                    </div>
                    <div className="shap-bar-track">
                      <div
                        className="shap-bar-fill"
                        style={{
                          width: `${Math.min(100, h.default_rate_pct * 2.5)}%`,
                          background: "#0ea5e9",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="card-title" style={{ marginBottom: 12 }}>
                <CheckCircle2 size={17} color="#059669" />
                Model Artifact Registry
              </div>
              {modelInfo && (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <span className="chip">Algorithm: {modelInfo.model_name} (CalibratedClassifierCV)</span>
                  <span className="chip">Target: {modelInfo.target}</span>
                  <span className="chip">Trained sklearn: {modelInfo.sklearn_version}</span>
                  <span className="chip">XGBoost: {modelInfo.xgboost_version}</span>
                  <span className="chip">
                    Prior Default (Y): {datasetInsights.default_file_stats.find((d) => d.status.includes("(Y)"))?.default_rate_pct}% risk
                  </span>
                  <span className="chip">
                    Clean File (N): {datasetInsights.default_file_stats.find((d) => d.status.includes("(N)"))?.default_rate_pct}% risk
                  </span>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
