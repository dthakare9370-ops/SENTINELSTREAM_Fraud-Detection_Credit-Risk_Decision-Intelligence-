import React, { useEffect, useState } from "react";
import { AlertCircle, Lock, Mail, ShieldCheck, User, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function AuthModal({
  isOpen,
  initialMode = "login",
  onClose,
  onSuccess,
}) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [regRole, setRegRole] = useState("applicant");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setPassword("");
  }, [initialMode, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        const user = await login(email, password);
        onSuccess?.(user);
      } else {
        const user = await register({ name, email, password, role: regRole });
        onSuccess?.(user);
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="auth-modal auth-modal-single">
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close modal">
          <X size={18} />
        </button>

        <div className="auth-form-col auth-form-single">
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <ShieldCheck size={20} color="#1d4ed8" />
            <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>SentinelStream Portal</span>
          </div>

          <div className="auth-tabs">
            <button
              type="button"
              className={mode === "login" ? "active" : ""}
              onClick={() => {
                setMode("login");
                setError(null);
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={mode === "register" ? "active" : ""}
              onClick={() => {
                setMode("register");
                setError(null);
              }}
            >
              Create Account
            </button>
          </div>

          <h2 className="auth-heading">
            {mode === "login" ? "Sign in to your workspace" : "Create your borrower account"}
          </h2>
          <p className="auth-sub">
            {mode === "login"
              ? "Enter your registered email and password to access your role dashboard."
              : "Register as a Loan Applicant or Existing Bank Customer to check eligibility."}
          </p>

          {error && (
            <div className="alert-error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            {mode === "register" && (
              <>
                <div className="field">
                  <label htmlFor="auth-name">Full Name</label>
                  <div className="input-icon-wrap">
                    <User size={15} />
                    <input
                      id="auth-name"
                      type="text"
                      placeholder="e.g. Priya Deshmukh"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="auth-role">Account Type</label>
                  <select
                    id="auth-role"
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value)}
                  >
                    <option value="applicant">Loan Applicant (New Application)</option>
                    <option value="customer">Existing Bank Customer</option>
                  </select>
                </div>
              </>
            )}

            <div className="field">
              <label htmlFor="auth-email">Email Address</label>
              <div className="input-icon-wrap">
                <Mail size={15} />
                <input
                  id="auth-email"
                  type="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <div className="input-icon-wrap">
                <Lock size={15} />
                <input
                  id="auth-password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <button type="submit" className="btn-primary" style={{ marginTop: 6 }} disabled={submitting}>
              {submitting
                ? "Authenticating..."
                : mode === "login"
                ? "Sign In"
                : "Create Account & Continue"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
