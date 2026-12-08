import React from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileCheck2,
  Landmark,
  Lock,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import Navbar from "./Navbar";

const ROLE_CARDS = [
  {
    id: "applicant",
    icon: UserCheck,
    title: "Loan Applicant",
    subtitle: "Instant eligibility & plain-English feedback",
    points: [
      "Guided loan application with auto-calculated debt ratio",
      "Clear Approved, Review, or Not Eligible explanation",
      "Parameter-by-parameter breakdown without technical jargon",
      "Personalized safe loan amount and EMI options",
    ],
  },
  {
    id: "customer",
    icon: Users,
    title: "Existing Customer",
    subtitle: "Credit health tracking & top-up readiness",
    points: [
      "Personal credit health snapshot and borrowing capacity",
      "Pre-qualification checks for top-up or refinancing loans",
      "Actionable improvement roadmap tailored to your profile",
      "Private history of your previous eligibility checks",
    ],
  },
  {
    id: "analyst",
    icon: Landmark,
    title: "Bank Officer / Analyst",
    subtitle: "Underwriting diagnostics & manual review queue",
    points: [
      "Full calibrated risk probabilities and TreeSHAP drivers",
      "Approve or decline borderline Manual Review applications",
      "Interactive What-If stress testing across income, grade, and APR",
      "AI Risk Assistant grounded in bank underwriting thresholds",
    ],
  },
  {
    id: "admin",
    icon: Settings,
    title: "Administrator",
    subtitle: "User access control, model & dataset governance",
    points: [
      "User directory with role assignment and block/unblock controls",
      "Full model performance benchmarks and feature importance",
      "Live data visualizations across 32,581 historical credit records",
      "Complete system-wide audit trail with CSV report export",
    ],
  },
];

export default function HomePage({ onOpenAuth, onOpenDashboard, health }) {
  const scrollToSection = (id) => {
    if (id === "top") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="public-page" id="top">
      <Navbar
        onOpenAuth={onOpenAuth}
        onNavigateSection={scrollToSection}
        onOpenDashboard={onOpenDashboard}
        inDashboard={false}
      />

      {/* Editorial Hero Section */}
      <section className="hero-section">
        <div className="container hero-grid">
          <div className="hero-copy">
            <div className="eyebrow-badge">
              <span className={`dot ${health.online ? "online" : "offline"}`} />
              <span>
                {health.online
                  ? "Underwriting Engine Active • PostgreSQL & Risk API Connected"
                  : "Institutional Credit Underwriting Platform"}
              </span>
            </div>

            <h1 className="hero-title">
              Transparent credit decisions built for borrowers, officers, and risk teams.
            </h1>

            <p className="hero-lead">
              SentinelStream pairs calibrated machine learning underwriting with clear,
              parameter-level explanations. Applicants receive understandable guidance on
              why they qualify—while analysts and administrators retain full auditability,
              portfolio analytics, and access control.
            </p>

            <div className="hero-cta-row">
              <button
                type="button"
                className="btn-hero-primary"
                onClick={() => onOpenAuth("register")}
              >
                Apply or Check Eligibility
                <ArrowRight size={17} />
              </button>
              <button
                type="button"
                className="btn-hero-secondary"
                onClick={() => onOpenAuth("login")}
              >
                Sign In to Portal
              </button>
            </div>

            <div className="hero-proof-strip">
              <div className="proof-item">
                <span className="proof-val mono">32,581</span>
                <span className="proof-lbl">Historical loan records modeled</span>
              </div>
              <div className="proof-divider" />
              <div className="proof-item">
                <span className="proof-val mono">93.55%</span>
                <span className="proof-lbl">Held-out validation accuracy</span>
              </div>
              <div className="proof-divider" />
              <div className="proof-item">
                <span className="proof-val mono">4 Roles</span>
                <span className="proof-lbl">Scoped access &amp; dashboards</span>
              </div>
            </div>
          </div>

          {/* Authentic Product Snapshot Showcase */}
          <div className="hero-showcase">
            <div className="showcase-card">
              <div className="showcase-header">
                <div>
                  <div className="showcase-kicker">Sample Underwriting Report</div>
                  <div className="showcase-title">Application #LN-84F2A109</div>
                </div>
                <span className="status-pill eligible">Eligible • Prime</span>
              </div>

              <div className="showcase-metrics">
                <div className="showcase-metric">
                  <span>Credit Health</span>
                  <strong className="mono" style={{ color: "#059669" }}>810 / 850</strong>
                </div>
                <div className="showcase-metric">
                  <span>Suggested Offer</span>
                  <strong className="mono">$12,000</strong>
                </div>
                <div className="showcase-metric">
                  <span>Est. Monthly EMI</span>
                  <strong className="mono">$540 / mo</strong>
                </div>
              </div>

              <div className="showcase-params">
                <div className="showcase-params-head">Parameter Assessment</div>
                <div className="showcase-param-row">
                  <span>Loan-to-Income Ratio (14.1%)</span>
                  <span className="param-tag strong">Strong</span>
                </div>
                <div className="showcase-param-row">
                  <span>Credit Bureau Record (No Defaults)</span>
                  <span className="param-tag strong">Strong</span>
                </div>
                <div className="showcase-param-row">
                  <span>Employment Continuity (7.0 yrs)</span>
                  <span className="param-tag strong">Strong</span>
                </div>
                <div className="showcase-param-row">
                  <span>Assigned Credit Tier (Grade A)</span>
                  <span className="param-tag acceptable">Verified</span>
                </div>
              </div>

              <div className="showcase-footer-note">
                <CheckCircle2 size={15} color="#059669" />
                <span>
                  Every decision includes exact reasons and actionable borrowing guidance.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Architecture Overview */}
      <section className="section-surface" id="platform">
        <div className="container">
          <div className="section-header-center">
            <div className="section-kicker">Unified Lending Architecture</div>
            <h2 className="section-title">One risk engine, tailored views for every stakeholder</h2>
            <p className="section-desc">
              End-users see simple, actionable eligibility explanations—never overwhelming
              technical metrics. Bank officers and administrators access full underwriting
              diagnostics, dataset distributions, and governance controls.
            </p>
          </div>

          <div className="feature-trio">
            <div className="editorial-card">
              <div className="editorial-icon">
                <FileCheck2 size={20} />
              </div>
              <h3>Consumer-First Clarity</h3>
              <p>
                Applicants see exactly which parameters helped or hurt their application—such
                as debt-to-income ratio, employment tenure, interest rate, and credit history—in
                plain language.
              </p>
            </div>

            <div className="editorial-card">
              <div className="editorial-icon">
                <TrendingUp size={20} />
              </div>
              <h3>Calibrated Risk Intelligence</h3>
              <p>
                Powered by 5-fold cross-validated gradient boosting calibrated against real
                repayment outcomes, delivering reliable probability estimates and safe loan sizing.
              </p>
            </div>

            <div className="editorial-card">
              <div className="editorial-icon">
                <Lock size={20} />
              </div>
              <h3>Role-Scoped Governance</h3>
              <p>
                Strict separation between borrower portals, officer review queues, and
                administrator user management—secured by JWT authentication and PostgreSQL.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Roles Section */}
      <section className="section-light" id="roles">
        <div className="container">
          <div className="section-header-split">
            <div>
              <div className="section-kicker">Role-Based Workspaces</div>
              <h2 className="section-title">Four dedicated portals built around real lending roles</h2>
            </div>
            <button
              type="button"
              className="btn-hero-secondary"
              onClick={() => onOpenAuth("login")}
            >
              Sign In to Your Portal
              <ArrowRight size={15} />
            </button>
          </div>

          <div className="roles-grid">
            {ROLE_CARDS.map((role) => {
              const Icon = role.icon;
              return (
                <div className="role-card" key={role.id}>
                  <div className="role-card-top">
                    <div className="role-icon-box">
                      <Icon size={20} />
                    </div>
                    <div>
                      <h3>{role.title}</h3>
                      <p>{role.subtitle}</p>
                    </div>
                  </div>
                  <ul className="role-points">
                    {role.points.map((pt, i) => (
                      <li key={i}>
                        <CheckCircle2 size={14} color="#1d4ed8" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="role-card-foot">
                    <span style={{ fontSize: "0.76rem", color: "#64748b" }}>
                      Role-based access workspace
                    </span>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => onOpenAuth(role.id === "applicant" || role.id === "customer" ? "register" : "login")}
                    >
                      Access Portal →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Workflow Section */}
      <section className="section-surface" id="workflow">
        <div className="container">
          <div className="section-header-center">
            <div className="section-kicker">Underwriting Flow</div>
            <h2 className="section-title">From loan inquiry to transparent decision in seconds</h2>
          </div>

          <div className="steps-grid">
            <div className="step-card">
              <div className="step-num mono">01</div>
              <h4>Submit Financial Profile</h4>
              <p>
                Applicants enter income, requested loan amount, employment length, housing status,
                credit history, and loan purpose. Debt-to-income ratio calculates automatically.
              </p>
            </div>
            <div className="step-card">
              <div className="step-num mono">02</div>
              <h4>Automated Risk Evaluation</h4>
              <p>
                Our FastAPI service scores the profile through the calibrated model pipeline and
                persists each decision in PostgreSQL with an eligibility tier.
              </p>
            </div>
            <div className="step-card">
              <div className="step-num mono">03</div>
              <h4>Parameter Guidance &amp; Review</h4>
              <p>
                Borrowers receive a detailed parameter-by-parameter explanation and safe offer
                sizing, while borderline cases route straight to a Bank Officer for verification.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Governance & Compliance */}
      <section className="section-light" id="governance">
        <div className="container governance-box">
          <div>
            <div className="section-kicker">Auditability &amp; Control</div>
            <h2 className="section-title" style={{ marginBottom: 12 }}>
              Built for responsible lending and institutional oversight
            </h2>
            <p className="section-desc" style={{ margin: 0 }}>
              Every prediction is persisted in PostgreSQL with timestamp, applicant profile,
              risk score, and officer review status. Administrators can suspend compromised
              accounts instantaneously and inspect historical dataset distributions across loan
              grades, income brackets, and borrowing intents.
            </p>
            <div style={{ marginTop: 22, display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn-hero-primary"
                onClick={() => onOpenAuth("register")}
              >
                Create Borrower Account
              </button>
              <button
                type="button"
                className="btn-hero-secondary"
                onClick={() => onOpenAuth("login")}
              >
                Staff &amp; Admin Sign In
              </button>
            </div>
          </div>

          <div className="governance-metrics">
            <div className="gov-stat">
              <Building2 size={18} color="#1d4ed8" />
              <div>
                <div className="gov-val mono">0.9501</div>
                <div className="gov-lbl">Validation ROC-AUC</div>
              </div>
            </div>
            <div className="gov-stat">
              <ShieldCheck size={18} color="#059669" />
              <div>
                <div className="gov-val mono">94.42%</div>
                <div className="gov-lbl">Default Precision</div>
              </div>
            </div>
            <div className="gov-stat">
              <Users size={18} color="#1d4ed8" />
              <div>
                <div className="gov-val mono">JWT + DB</div>
                <div className="gov-lbl">Role-Based Access Control</div>
              </div>
            </div>
            <div className="gov-stat">
              <FileCheck2 size={18} color="#059669" />
              <div>
                <div className="gov-val mono">100%</div>
                <div className="gov-lbl">Logged Audit Trail</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
              <ShieldCheck size={18} color="#1d4ed8" />
              <span>SentinelStream</span>
            </div>
            <p className="footer-note">
              Credit Risk Intelligence &amp; Loan Underwriting Platform powered by FastAPI,
              PostgreSQL, and Calibrated XGBoost.
            </p>
          </div>
          <div className="footer-links">
            <a href="#platform" onClick={(e) => { e.preventDefault(); scrollToSection("platform"); }}>Platform</a>
            <a href="#roles" onClick={(e) => { e.preventDefault(); scrollToSection("roles"); }}>Roles</a>
            <a href="#workflow" onClick={(e) => { e.preventDefault(); scrollToSection("workflow"); }}>Workflow</a>
            <button type="button" className="link-btn" onClick={() => onOpenAuth("login")}>
              Portal Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
