import React from "react";
import { ArrowRight, Home, LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { ROLE_META } from "../data/demoAuth";

export default function Navbar({ onOpenAuth, onNavigateSection, onOpenDashboard, inDashboard }) {
  const { currentUser, logout } = useAuth();

  return (
    <header className="site-navbar">
      <div className="site-navbar-inner">
        <a
          href="#top"
          className="nav-brand-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigateSection?.("top");
          }}
        >
          <div className="nav-brand-mark">
            <ShieldCheck size={20} />
          </div>
          <div>
            <span className="nav-brand-name">SentinelStream</span>
            <span className="nav-brand-tag">Credit &amp; Risk</span>
          </div>
        </a>

        {!inDashboard && (
          <nav className="nav-links" aria-label="Public Navigation">
            <a href="#platform" onClick={(e) => { e.preventDefault(); onNavigateSection("platform"); }}>
              Platform
            </a>
            <a href="#roles" onClick={(e) => { e.preventDefault(); onNavigateSection("roles"); }}>
              Roles &amp; Portals
            </a>
            <a href="#workflow" onClick={(e) => { e.preventDefault(); onNavigateSection("workflow"); }}>
              How It Works
            </a>
            <a href="#governance" onClick={(e) => { e.preventDefault(); onNavigateSection("governance"); }}>
              Governance
            </a>
          </nav>
        )}

        <div className="nav-actions">
          {currentUser ? (
            <>
              <div className="nav-user-pill">
                <span className="nav-user-name">{currentUser.name}</span>
                <span className="nav-role-badge">
                  {ROLE_META[currentUser.role]?.shortLabel || currentUser.role}
                </span>
              </div>
              {inDashboard ? (
                <button
                  type="button"
                  className="btn-nav-ghost"
                  onClick={() => onNavigateSection?.("top")}
                  title="Return to Home Page"
                >
                  <Home size={15} />
                  Home
                </button>
              ) : (
                <button type="button" className="btn-nav-primary" onClick={onOpenDashboard}>
                  Open Workspace
                  <ArrowRight size={15} />
                </button>
              )}
              <button type="button" className="btn-nav-ghost" onClick={logout} title="Sign Out">
                <LogOut size={15} />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn-nav-ghost"
                onClick={() => onOpenAuth("login")}
              >
                Sign In
              </button>
              <button
                type="button"
                className="btn-nav-primary"
                onClick={() => onOpenAuth("register")}
              >
                Get Started
                <ArrowRight size={15} />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
