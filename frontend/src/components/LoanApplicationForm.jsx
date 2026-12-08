import React from "react";
import {
  Briefcase,
  Calculator,
  CreditCard,
  Loader2,
  RotateCcw,
  Send,
  User,
} from "lucide-react";

const HOME_OPTIONS = ["RENT", "MORTGAGE", "OWN", "OTHER"];
const INTENT_OPTIONS = [
  { value: "PERSONAL", label: "Personal" },
  { value: "EDUCATION", label: "Education" },
  { value: "MEDICAL", label: "Medical" },
  { value: "VENTURE", label: "Business Venture" },
  { value: "HOMEIMPROVEMENT", label: "Home Improvement" },
  { value: "DEBTCONSOLIDATION", label: "Debt Consolidation" },
];
const GRADE_OPTIONS = ["A", "B", "C", "D", "E", "F", "G"];

export default function LoanApplicationForm({
  formData,
  onChange,
  onSubmit,
  onReset,
  loading,
  error,
}) {
  const income = Number(formData.person_income) || 0;
  const loanAmt = Number(formData.loan_amnt) || 0;
  const computedLpi = income > 0 ? loanAmt / income : 0;

  const handleField = (name) => (e) => {
    const raw = e.target.value;
    onChange({
      ...formData,
      [name]: raw,
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({
      applicant_name: formData.applicant_name?.trim() || null,
      person_age: Number(formData.person_age),
      person_income: Number(formData.person_income),
      person_home_ownership: formData.person_home_ownership,
      person_emp_length: Number(formData.person_emp_length),
      loan_intent: formData.loan_intent,
      loan_grade: formData.loan_grade,
      loan_amnt: Number(formData.loan_amnt),
      loan_int_rate: Number(formData.loan_int_rate),
      loan_percent_income: Number(computedLpi.toFixed(4)),
      cb_person_default_on_file: formData.cb_person_default_on_file,
      cb_person_cred_hist_length: Number(formData.cb_person_cred_hist_length),
      requested_tenure_months: Number(formData.requested_tenure_months || 24),
    });
  };

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <CreditCard size={18} color="#2563eb" />
            <span>Loan Application Input</span>
          </div>
          <div className="card-subtitle">
            11 underwriting features mapped directly to the calibrated XGBoost pipeline
          </div>
        </div>
        <button type="button" className="btn-secondary" onClick={onReset} title="Reset to default">
          <RotateCcw size={14} />
          Reset
        </button>
      </div>

      {error && (
        <div className="alert-error" role="alert">
          <strong>Validation / API Error:</strong>
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="form-section">
          <div className="form-section-title">
            <User size={14} /> Personal Details
          </div>
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="applicant_name">
                Applicant Name <span className="field-hint">Optional</span>
              </label>
              <input
                id="applicant_name"
                type="text"
                placeholder="e.g. Priya Deshmukh"
                value={formData.applicant_name || ""}
                onChange={handleField("applicant_name")}
              />
            </div>

            <div className="field">
              <label htmlFor="person_age">
                Age <span className="field-hint">18–100 yrs</span>
              </label>
              <input
                id="person_age"
                type="number"
                min={18}
                max={100}
                required
                value={formData.person_age}
                onChange={handleField("person_age")}
              />
            </div>

            <div className="field">
              <label htmlFor="person_home_ownership">Home Ownership</label>
              <select
                id="person_home_ownership"
                value={formData.person_home_ownership}
                onChange={handleField("person_home_ownership")}
              >
                {HOME_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="form-section">
          <div className="form-section-title">
            <Briefcase size={14} /> Employment &amp; Credit Bureau
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="person_income">
                Annual Income ($) <span className="field-hint">Gross</span>
              </label>
              <input
                id="person_income"
                type="number"
                min={1000}
                step="500"
                required
                value={formData.person_income}
                onChange={handleField("person_income")}
              />
            </div>

            <div className="field">
              <label htmlFor="person_emp_length">
                Employment Length <span className="field-hint">Years</span>
              </label>
              <input
                id="person_emp_length"
                type="number"
                min={0}
                max={70}
                step="0.5"
                required
                value={formData.person_emp_length}
                onChange={handleField("person_emp_length")}
              />
            </div>

            <div className="field">
              <label htmlFor="cb_person_cred_hist_length">
                Credit History <span className="field-hint">Years</span>
              </label>
              <input
                id="cb_person_cred_hist_length"
                type="number"
                min={0}
                max={70}
                required
                value={formData.cb_person_cred_hist_length}
                onChange={handleField("cb_person_cred_hist_length")}
              />
            </div>

            <div className="field">
              <label htmlFor="cb_person_default_on_file">Prior Default on File</label>
              <select
                id="cb_person_default_on_file"
                value={formData.cb_person_default_on_file}
                onChange={handleField("cb_person_default_on_file")}
              >
                <option value="N">N — No Prior Default</option>
                <option value="Y">Y — Historical Default</option>
              </select>
            </div>
          </div>
        </div>

        <div className="form-section">
          <div className="form-section-title">
            <Calculator size={14} /> Loan Request Parameters
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="loan_amnt">Loan Amount ($)</label>
              <input
                id="loan_amnt"
                type="number"
                min={500}
                max={10000000}
                step="250"
                required
                value={formData.loan_amnt}
                onChange={handleField("loan_amnt")}
              />
            </div>

            <div className="field">
              <label htmlFor="loan_int_rate">
                Interest Rate (%) <span className="field-hint">APR</span>
              </label>
              <input
                id="loan_int_rate"
                type="number"
                min={1}
                max={45}
                step="0.05"
                required
                value={formData.loan_int_rate}
                onChange={handleField("loan_int_rate")}
              />
            </div>

            <div className="field">
              <label htmlFor="loan_intent">Loan Purpose</label>
              <select
                id="loan_intent"
                value={formData.loan_intent}
                onChange={handleField("loan_intent")}
              >
                {INTENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="loan_grade">Assigned Credit Grade</label>
              <select
                id="loan_grade"
                value={formData.loan_grade}
                onChange={handleField("loan_grade")}
              >
                {GRADE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    Grade {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="field full">
              <label htmlFor="requested_tenure_months">
                Preferred Repayment Tenure <span className="field-hint">Months</span>
              </label>
              <select
                id="requested_tenure_months"
                value={formData.requested_tenure_months || 24}
                onChange={handleField("requested_tenure_months")}
              >
                <option value={12}>12 Months (1 Year)</option>
                <option value={24}>24 Months (2 Years)</option>
                <option value={36}>36 Months (3 Years)</option>
                <option value={48}>48 Months (4 Years)</option>
                <option value={60}>60 Months (5 Years)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="lpi-banner">
          <span>Auto-Computed Loan-to-Income Ratio (`loan_percent_income`)</span>
          <strong className="mono">{(computedLpi * 100).toFixed(1)}%</strong>
        </div>

        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? (
            <>
              <Loader2 size={18} className="spin" />
              Running Calibrated XGBoost + TreeSHAP...
            </>
          ) : (
            <>
              <Send size={17} />
              Evaluate Credit Risk
            </>
          )}
        </button>
      </form>
    </div>
  );
}
