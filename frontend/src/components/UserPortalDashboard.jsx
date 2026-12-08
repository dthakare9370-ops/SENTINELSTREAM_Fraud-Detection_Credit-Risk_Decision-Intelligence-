import React, { useCallback, useEffect, useState } from "react";
import {
  Award,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  HelpCircle,
  History,
  Send,
  ShieldCheck,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { ROLE_META } from "../data/demoAuth";
import ConsumerResultPanel from "./ConsumerResultPanel";
import LoanApplicationForm from "./LoanApplicationForm";
import Navbar from "./Navbar";

const DEFAULT_USER_FORM = {
  applicant_name: "",
  person_age: 29,
  person_income: 62000,
  person_home_ownership: "RENT",
  person_emp_length: 4,
  loan_intent: "PERSONAL",
  loan_grade: "B",
  loan_amnt: 10000,
  loan_int_rate: 10.99,
  cb_person_default_on_file: "N",
  cb_person_cred_hist_length: 4,
  requested_tenure_months: 24,
};

const ADVISOR_PROMPTS = [
  "Why was my application approved or declined?",
  "How much loan amount is safest for my income?",
  "What can I improve to qualify for better terms?",
  "What if loan amount is 6000?",
];

export default function UserPortalDashboard({ onBackHome }) {
  const { currentUser } = useAuth();
  const isCustomer = currentUser?.role === "customer";

  const [activeTab, setActiveTab] = useState(isCustomer ? "overview" : "apply");
  const [formData, setFormData] = useState(() => ({
    ...DEFAULT_USER_FORM,
    ...(currentUser?.customerProfile || {}),
    applicant_name: currentUser?.name || "",
  }));
  const [prediction, setPrediction] = useState(null);
  const [lastSubmitted, setLastSubmitted] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [myHistory, setMyHistory] = useState([]);

  const [chatMessages, setChatMessages] = useState([
    {
      role: "assistant",
      text:
        "Welcome to your Loan Advisor. Submit an eligibility check and ask me why your application qualified or what changes would improve your terms.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);

  const loadMyHistory = useCallback(async () => {
    if (!currentUser?.email) return;
    try {
      const summary = await api.getAnalyticsSummary(currentUser.email);
      setMyHistory(summary?.recent_applications || []);
    } catch {
      // ignore if backend offline
    }
  }, [currentUser?.email]);

  useEffect(() => {
    loadMyHistory();
  }, [loadMyHistory]);

  const handlePredict = async (payload) => {
    setLoading(true);
    setError(null);
    try {
      const enrichedPayload = {
        ...payload,
        applicant_name: payload.applicant_name || currentUser?.name || "Applicant",
        submitted_by_email: currentUser?.email || null,
        submitted_by_role: currentUser?.role || null,
      };
      const result = await api.predictLoanRisk(enrichedPayload);
      setPrediction(result);
      setLastSubmitted(enrichedPayload);
      await loadMyHistory();
    } catch (err) {
      setError(err.message || "Unable to complete your eligibility check.");
    } finally {
      setLoading(false);
    }
  };

  const handleSendAdvisor = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || chatSending) return;

    setChatMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setChatInput("");
    setChatSending(true);
    try {
      const res = await api.sendAssistantMessage(trimmed, lastSubmitted, prediction);
      // Keep language consumer-friendly if any technical label appears
      const cleanReply = res.reply
        .replace(/calibrated XGBoost model/gi, "automated underwriting engine")
        .replace(/\(TreeSHAP\)/gi, "(key financial drivers)");
      setChatMessages((prev) => [...prev, { role: "assistant", text: cleanReply }]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", text: `Unable to reach advisor right now: ${err.message}` },
      ]);
    } finally {
      setChatSending(false);
    }
  };

  return (
    <div className="portal-shell">
      <Navbar onNavigateSection={onBackHome} inDashboard={true} />

      <div className="container portal-container">
        {/* Portal Sub-Header */}
        <div className="portal-header">
          <div>
            <div className="portal-role-tag">
              <ShieldCheck size={14} />
              {ROLE_META[currentUser?.role]?.label || "Borrower Portal"}
            </div>
            <h1 className="portal-title">
              Welcome back, {currentUser?.name}
            </h1>
            <p className="portal-sub">
              {isCustomer
                ? "Review your pre-qualification readiness, apply for a top-up or personal loan, and track your checks."
                : "Apply for a loan and receive an immediate, parameter-by-parameter eligibility decision."}
            </p>
          </div>

          <div className="portal-tabs">
            {isCustomer && (
              <button
                type="button"
                className={activeTab === "overview" ? "active" : ""}
                onClick={() => setActiveTab("overview")}
              >
                <Award size={15} />
                Credit Health &amp; Offers
              </button>
            )}
            <button
              type="button"
              className={activeTab === "apply" ? "active" : ""}
              onClick={() => setActiveTab("apply")}
            >
              <CreditCard size={15} />
              {isCustomer ? "Check New Loan" : "Apply for Loan"}
            </button>
            <button
              type="button"
              className={activeTab === "history" ? "active" : ""}
              onClick={() => setActiveTab("history")}
            >
              <History size={15} />
              My Applications ({myHistory.length})
            </button>
            <button
              type="button"
              className={activeTab === "advisor" ? "active" : ""}
              onClick={() => setActiveTab("advisor")}
            >
              <HelpCircle size={15} />
              Loan Advisor
            </button>
          </div>
        </div>

        {/* Customer Overview Tab */}
        {isCustomer && activeTab === "overview" && (
          <div className="customer-overview-grid">
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Your Pre-Qualified Member Standing</div>
                  <div className="card-subtitle">
                    Based on your existing retail banking profile on file
                  </div>
                </div>
                <span className="status-pill eligible">Active Member</span>
              </div>

              <div className="kpi-trio">
                <div className="kpi-tile">
                  <div className="kpi-tile-label">Verified Annual Income</div>
                  <div className="kpi-tile-value mono">
                    ${Number(formData.person_income).toLocaleString()}
                  </div>
                  <div className="kpi-tile-sub">{formData.person_emp_length} yrs employment</div>
                </div>
                <div className="kpi-tile">
                  <div className="kpi-tile-label">Estimated Safe Borrowing</div>
                  <div className="kpi-tile-value mono" style={{ color: "#059669" }}>
                    ${Math.round(Number(formData.person_income) * 0.25).toLocaleString()}
                  </div>
                  <div className="kpi-tile-sub">Under 25% income guideline</div>
                </div>
                <div className="kpi-tile">
                  <div className="kpi-tile-label">Credit Standing</div>
                  <div className="kpi-tile-value mono" style={{ color: "#1d4ed8" }}>
                    Grade {formData.loan_grade}
                  </div>
                  <div className="kpi-tile-sub">
                    {formData.cb_person_default_on_file === "N"
                      ? "Clean bureau record"
                      : "Prior default noted"}
                  </div>
                </div>
              </div>

              <div className="consumer-summary-box">
                <div className="consumer-summary-title">Pre-Qualification Highlights</div>
                <p>
                  As an existing customer with {formData.cb_person_cred_hist_length} years of
                  credit history and {formData.person_home_ownership.toLowerCase()} housing
                  status, you can run an instant top-up or personal loan check to see exact
                  EMI options and parameter eligibility.
                </p>
              </div>

              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setActiveTab("apply");
                  handlePredict({
                    ...formData,
                    loan_percent_income: Number(
                      (Number(formData.loan_amnt) / Number(formData.person_income)).toFixed(4)
                    ),
                  });
                }}
              >
                <CheckCircle2 size={17} />
                Run Instant Pre-Qualification Check
              </button>
            </div>

            <div className="card">
              <div className="card-title" style={{ marginBottom: 12 }}>
                <ClipboardList size={18} color="#1d4ed8" />
                Recent Loan Checks
              </div>
              {myHistory.length === 0 ? (
                <p className="card-subtitle">
                  You have not submitted a check in this session yet. Click &ldquo;Run Instant
                  Pre-Qualification Check&rdquo; to begin.
                </p>
              ) : (
                <div className="shap-list">
                  {myHistory.slice(0, 4).map((rec) => (
                    <div className="shap-row" key={rec.application_id}>
                      <div className="shap-row-top">
                        <strong>
                          ${rec.loan_amnt.toLocaleString()} ({rec.loan_intent})
                        </strong>
                        <span
                          className={`status-pill ${
                            rec.decision === "Eligible"
                              ? "eligible"
                              : rec.decision === "Manual Review"
                              ? "review"
                              : "rejected"
                          }`}
                        >
                          {rec.decision}
                        </span>
                      </div>
                      <div className="card-subtitle">
                        Score: <span className="mono">{rec.credit_score}</span> • Status:{" "}
                        {rec.officer_status}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Apply / Predict Tab */}
        {activeTab === "apply" && (
          <div className="assessment-grid">
            <LoanApplicationForm
              formData={formData}
              onChange={setFormData}
              onSubmit={handlePredict}
              onReset={() => {
                setFormData({ ...DEFAULT_USER_FORM, applicant_name: currentUser?.name || "" });
                setError(null);
              }}
              loading={loading}
              error={error}
            />
            <ConsumerResultPanel
              prediction={prediction}
              onAskAdvisor={() => setActiveTab("advisor")}
            />
          </div>
        )}

        {/* My Applications Tab (Private to current user) */}
        {activeTab === "history" && (
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">My Loan Applications</div>
                <div className="card-subtitle">
                  Private record of eligibility checks submitted by {currentUser?.email}
                </div>
              </div>
            </div>

            {myHistory.length === 0 ? (
              <div className="empty-state">
                <p>No applications submitted yet. Go to Apply for Loan to check eligibility.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Reference ID</th>
                      <th>Requested Amount</th>
                      <th>Purpose</th>
                      <th>Credit Score</th>
                      <th>Eligibility Decision</th>
                      <th>Officer Review</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myHistory.map((rec) => (
                      <tr key={rec.application_id}>
                        <td className="mono">{rec.application_id}</td>
                        <td className="mono">${rec.loan_amnt.toLocaleString()}</td>
                        <td>{rec.loan_intent}</td>
                        <td className="mono">{rec.credit_score}</td>
                        <td>
                          <span
                            className={`status-pill ${
                              rec.decision === "Eligible"
                                ? "eligible"
                                : rec.decision === "Manual Review"
                                ? "review"
                                : "rejected"
                            }`}
                          >
                            {rec.decision}
                          </span>
                        </td>
                        <td>{rec.officer_status}</td>
                        <td style={{ color: "#64748b", fontSize: "0.78rem" }}>
                          {new Date(rec.timestamp).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Consumer Loan Advisor Tab */}
        {activeTab === "advisor" && (
          <div className="chat-shell">
            <div className="card chat-window">
              <div
                className="card-header"
                style={{ padding: "16px 20px", marginBottom: 0, borderBottom: "1px solid #e2e8f0" }}
              >
                <div className="card-title">
                  <HelpCircle size={18} color="#1d4ed8" />
                  <span>Personal Loan Advisor</span>
                </div>
                {prediction && (
                  <span className="chip">
                    Active Check: ${prediction.input_summary.loan_amnt.toLocaleString()} (
                    {prediction.decision})
                  </span>
                )}
              </div>

              <div className="chat-messages">
                {chatMessages.map((msg, i) => (
                  <div key={i} className={`chat-bubble ${msg.role}`}>
                    {msg.text}
                  </div>
                ))}
              </div>

              <form
                className="chat-input-bar"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendAdvisor(chatInput);
                }}
              >
                <input
                  type="text"
                  placeholder="Ask why your loan was eligible/declined or test another amount..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  disabled={chatSending}
                />
                <button
                  type="submit"
                  className="btn-primary"
                  style={{ width: "auto", padding: "10px 18px" }}
                  disabled={chatSending || !chatInput.trim()}
                >
                  <Send size={16} />
                </button>
              </form>
            </div>

            <div className="card">
              <div className="card-title" style={{ marginBottom: 12 }}>
                Common Questions
              </div>
              {ADVISOR_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="prompt-chip"
                  onClick={() => handleSendAdvisor(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
