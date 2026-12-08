import React from "react";
import {
  Activity,
  BarChart3,
  Bot,
  History,
  Home,
  LogOut,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { ROLE_META } from "../data/demoAuth";

export const APPLICANT_PRESETS = [
  {
    id: "prime",
    label: "Prime Applicant",
    tag: "Low Risk",
    tagClass: "prime",
    data: {
      applicant_name: "Aarav Sharma",
      person_age: 31,
      person_income: 85000,
      person_home_ownership: "MORTGAGE",
      person_emp_length: 7,
      loan_intent: "HOMEIMPROVEMENT",
      loan_grade: "A",
      loan_amnt: 12000,
      loan_int_rate: 7.49,
      cb_person_default_on_file: "N",
      cb_person_cred_hist_length: 8,
      requested_tenure_months: 24,
    },
  },
  {
    id: "review",
    label: "Borderline Profile",
    tag: "Review",
    tagClass: "review",
    data: {
      applicant_name: "Meera Nair",
      person_age: 26,
      person_income: 42000,
      person_home_ownership: "RENT",
      person_emp_length: 2.5,
      loan_intent: "EDUCATION",
      loan_grade: "C",
      loan_amnt: 12500,
      loan_int_rate: 13.8,
      cb_person_default_on_file: "N",
      cb_person_cred_hist_length: 4,
      requested_tenure_months: 36,
    },
  },
  {
    id: "high",
    label: "High Risk Profile",
    tag: "High Risk",
    tagClass: "high",
    data: {
      applicant_name: "Rohan Verma",
      person_age: 22,
      person_income: 19500,
      person_home_ownership: "RENT",
      person_emp_length: 0.5,
      loan_intent: "DEBTCONSOLIDATION",
      loan_grade: "F",
      loan_amnt: 13500,
      loan_int_rate: 19.4,
      cb_person_default_on_file: "Y",
      cb_person_cred_hist_length: 2,
      requested_tenure_months: 36,
    },
  },
];

export default function Sidebar({
  activeTab,
  onTabChange,
  onSelectPreset,
  health,
  historyCount,
  currentUser,
  onBackHome,
  onLogout,
}) {
  const isAdmin = currentUser?.role === "admin";

  const navItems = [
    { id: "assessment", label: "Underwriting Workbench", icon: Activity },
    { id: "analytics", label: isAdmin ? "Model & Data Visualizations" : "Risk Analytics", icon: BarChart3 },
    { id: "history", label: "Review & Audit Trail", icon: History },
    { id: "assistant", label: "AI Risk Assistant", icon: Bot },
    ...(isAdmin ? [{ id: "users", label: "User Management", icon: Users }] : []),
  ];

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-icon">
          <ShieldCheck size={22} />
        </div>
        <div>
          <div className="brand-title">SentinelStream</div>
          <div className="brand-subtitle">
            {ROLE_META[currentUser?.role]?.label || "Risk Console"}
          </div>
        </div>
      </div>

      <nav className="nav-group" aria-label="Primary Navigation">
        <div className="nav-label">Console Modules</div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${isActive ? "active" : ""}`}
              onClick={() => onTabChange(item.id)}
            >
              <Icon size={18} />
              <span>{item.label}</span>
              {item.id === "history" && historyCount > 0 && (
                <span className="nav-badge mono">{historyCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-section">
        <div className="nav-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Sparkles size={12} /> Quick Sample Profiles
        </div>
        {APPLICANT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="preset-btn"
            onClick={() => onSelectPreset(preset.data)}
          >
            <span>{preset.label}</span>
            <span className={`preset-tag ${preset.tagClass}`}>{preset.tag}</span>
          </button>
        ))}
      </div>

      <div className="sidebar-footer">
        <div className="status-card" style={{ marginBottom: 12 }}>
          <div className="status-row">
            <span className={`dot ${health.online ? "online" : "offline"}`} />
            <span>{health.online ? "ML Engine Online" : "Backend Offline"}</span>
          </div>
          <div className="status-meta">
            {health.online
              ? `${health.modelName || "XGBoost"} v${health.version || "1.0"} • 5-Fold Calibrated`
              : "Start FastAPI on port 8000"}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="preset-btn" style={{ marginBottom: 0, justifyContent: "center" }} onClick={onBackHome}>
            <Home size={14} />
            <span>Home</span>
          </button>
          <button type="button" className="preset-btn" style={{ marginBottom: 0, justifyContent: "center" }} onClick={onLogout}>
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
