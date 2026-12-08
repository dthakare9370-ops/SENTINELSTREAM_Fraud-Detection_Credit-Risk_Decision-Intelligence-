import React, { useCallback, useEffect, useState } from "react";
import { api } from "./api/client";
import AdminUserManagement from "./components/AdminUserManagement";
import AiRiskAssistant from "./components/AiRiskAssistant";
import AnalyticsDashboard from "./components/AnalyticsDashboard";
import AuditHistoryTable from "./components/AuditHistoryTable";
import AuthModal from "./components/AuthModal";
import HomePage from "./components/HomePage";
import LoanApplicationForm from "./components/LoanApplicationForm";
import PredictionResultPanel from "./components/PredictionResultPanel";
import Sidebar, { APPLICANT_PRESETS } from "./components/Sidebar";
import UserPortalDashboard from "./components/UserPortalDashboard";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ROLE_META } from "./data/demoAuth";

const INITIAL_FORM = APPLICANT_PRESETS[0].data;

function MainRouter() {
  const { currentUser, authReady, logout } = useAuth();
  const [viewMode, setViewMode] = useState("home"); // "home" | "workspace"
  const [authModal, setAuthModal] = useState({
    open: false,
    mode: "login",
    role: null,
  });

  const [activeTab, setActiveTab] = useState("assessment");
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [lastSubmittedInput, setLastSubmittedInput] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [health, setHealth] = useState({ online: false, modelName: null, version: null });
  const [modelInfo, setModelInfo] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [datasetInsights, setDatasetInsights] = useState(null);

  const refreshPublicHealth = useCallback(async () => {
    try {
      const h = await api.checkHealth();
      setHealth({
        online: Boolean(h?.model_loaded),
        modelName: h?.model_name,
        version: h?.version,
      });
      const info = await api.getModelInfo();
      setModelInfo(info);
    } catch {
      setHealth({ online: false, modelName: null, version: null });
    }
  }, []);

  const refreshProtectedData = useCallback(async () => {
    if (!currentUser) {
      setAnalytics(null);
      setDatasetInsights(null);
      return;
    }
    try {
      const isStaff = currentUser.role === "admin" || currentUser.role === "analyst";
      const [summary, insights] = await Promise.all([
        api.getAnalyticsSummary().catch(() => null),
        isStaff ? api.getDatasetInsights().catch(() => null) : Promise.resolve(null),
      ]);
      setAnalytics(summary);
      setDatasetInsights(insights);
    } catch {
      // ignore
    }
  }, [currentUser]);

  useEffect(() => {
    refreshPublicHealth();
  }, [refreshPublicHealth]);

  useEffect(() => {
    refreshProtectedData();
  }, [refreshProtectedData]);

  useEffect(() => {
    if (currentUser) {
      setViewMode("workspace");
      setActiveTab(currentUser.role === "admin" ? "analytics" : "assessment");
    } else {
      setViewMode("home");
    }
  }, [currentUser?.id]);

  const handlePredict = async (payload) => {
    setLoading(true);
    setError(null);
    try {
      const enriched = {
        ...payload,
        submitted_by_email: currentUser?.email || null,
        submitted_by_role: currentUser?.role || null,
      };
      const result = await api.predictLoanRisk(enriched);
      setPrediction(result);
      setLastSubmittedInput(enriched);
      await refreshProtectedData();
    } catch (err) {
      setError(err.message || "Unable to connect to prediction service.");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectPreset = (presetData) => {
    setFormData(presetData);
    setActiveTab("assessment");
    setError(null);
    const lpi =
      presetData.person_income > 0
        ? Number((presetData.loan_amnt / presetData.person_income).toFixed(4))
        : 0;
    handlePredict({
      ...presetData,
      loan_percent_income: lpi,
    });
  };

  const handleReviewApplication = async (applicationId, officerStatus) => {
    try {
      await api.reviewApplication(applicationId, officerStatus);
      await refreshProtectedData();
    } catch {
      // ignore
    }
  };

  const handleClearHistory = async () => {
    try {
      await api.clearHistory();
      await refreshProtectedData();
    } catch {
      // ignore
    }
  };

  const openAuth = (mode = "login", role = null) => {
    setAuthModal({ open: true, mode, role });
  };

  if (!authReady) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "#475569" }}>
        Verifying session...
      </div>
    );
  }

  if (!currentUser || viewMode === "home") {
    return (
      <>
        <HomePage
          onOpenAuth={openAuth}
          onOpenDashboard={() => setViewMode("workspace")}
          health={health}
        />
        <AuthModal
          isOpen={authModal.open}
          initialMode={authModal.mode}
          preselectRole={authModal.role}
          onClose={() => setAuthModal({ open: false, mode: "login", role: null })}
          onSuccess={() => {
            setAuthModal({ open: false, mode: "login", role: null });
            setViewMode("workspace");
          }}
        />
      </>
    );
  }

  if (currentUser.role === "applicant" || currentUser.role === "customer") {
    return <UserPortalDashboard onBackHome={() => setViewMode("home")} />;
  }

  const isAdmin = currentUser.role === "admin";
  const pageMeta = {
    assessment: {
      title: "Underwriting Workbench",
      subtitle: "Calibrated XGBoost risk evaluation with TreeSHAP explainability & What-If testing",
    },
    analytics: {
      title: isAdmin ? "Model & Dataset Visualizations" : "Risk & Model Analytics",
      subtitle: "Historical credit_risk_dataset insights, feature importance, and portfolio metrics",
    },
    assistant: {
      title: "AI Risk & Policy Assistant",
      subtitle: "Explain model drivers, inspect policy thresholds, and simulate live scenarios",
    },
    history: {
      title: "Underwriting Audit Trail & Officer Review",
      subtitle: "Review borderline cases, export audit reports, and monitor decisions",
    },
    users: {
      title: "User Management & Access Governance",
      subtitle: "Manage roles, inspect active accounts, and block or unblock system access",
    },
  }[activeTab] || { title: "Workspace", subtitle: "" };

  return (
    <div className="app-shell">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectPreset={handleSelectPreset}
        health={health}
        historyCount={analytics?.total_evaluated || 0}
        currentUser={currentUser}
        onBackHome={() => setViewMode("home")}
        onLogout={logout}
      />

      <div className="main-content">
        <header className="topbar">
          <div>
            <h1 className="topbar-title">{pageMeta.title}</h1>
            <p className="topbar-sub">{pageMeta.subtitle}</p>
          </div>
          <div className="topbar-chips">
            <span className="chip">
              Signed in: <strong>{currentUser.name}</strong> ({ROLE_META[currentUser.role]?.shortLabel})
            </span>
            <span className="chip mono">
              Threshold: {modelInfo?.threshold ?? "0.5774"}
            </span>
          </div>
        </header>

        <main className="page-body">
          {activeTab === "assessment" && (
            <div className="assessment-grid">
              <LoanApplicationForm
                formData={formData}
                onChange={setFormData}
                onSubmit={handlePredict}
                onReset={() => {
                  setFormData(INITIAL_FORM);
                  setError(null);
                }}
                loading={loading}
                error={error}
              />
              <PredictionResultPanel
                prediction={prediction}
                currentInput={lastSubmittedInput || formData}
                onAskAssistant={() => setActiveTab("assistant")}
              />
            </div>
          )}

          {activeTab === "analytics" && (
            <AnalyticsDashboard
              analytics={analytics}
              modelInfo={modelInfo}
              datasetInsights={datasetInsights}
            />
          )}

          {activeTab === "assistant" && (
            <AiRiskAssistant
              activeApplication={lastSubmittedInput}
              activePrediction={prediction}
            />
          )}

          {activeTab === "history" && (
            <AuditHistoryTable
              records={analytics?.recent_applications || []}
              onClear={handleClearHistory}
              onReview={handleReviewApplication}
              canClear={isAdmin}
            />
          )}

          {activeTab === "users" && isAdmin && <AdminUserManagement />}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainRouter />
    </AuthProvider>
  );
}
