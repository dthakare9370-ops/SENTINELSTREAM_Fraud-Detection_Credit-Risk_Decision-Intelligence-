const API_BASE = import.meta.env.VITE_API_BASE_URL || "";
const TOKEN_STORAGE_KEY = "sentinelstream_jwt_v1";

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!response.ok) {
    const message =
      (Array.isArray(data?.detail)
        ? data.detail.map((err) => `${err.loc?.slice(-1)[0] || "field"}: ${err.msg}`).join("; ")
        : data?.detail) ||
      `Request failed with status ${response.status}`;
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return data;
}

export const api = {
  checkHealth: () => request("/health"),
  getModelInfo: () => request("/api/v1/model/info"),
  getDatasetInsights: () => request("/api/v1/dataset/insights"),

  // Auth endpoints (JWT + PostgreSQL)
  login: (email, password) =>
    request("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: ({ name, email, password, role }) =>
    request("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password, role }),
    }),
  getMe: () => request("/api/v1/auth/me"),

  // Admin User Management endpoints (Admin JWT required)
  adminListUsers: () => request("/api/v1/admin/users"),
  adminCreateUser: (payload) =>
    request("/api/v1/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  adminUpdateUserStatus: (userId, status) =>
    request(`/api/v1/admin/users/${userId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  adminUpdateUserRole: (userId, role) =>
    request(`/api/v1/admin/users/${userId}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),

  // ML Prediction & Underwriting endpoints
  predictLoanRisk: (payload) =>
    request("/api/v1/predict", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  simulateWhatIf: (baseline, scenario) =>
    request("/api/v1/what-if", {
      method: "POST",
      body: JSON.stringify({ baseline, scenario }),
    }),
  sendAssistantMessage: (message, application, lastPrediction) =>
    request("/api/v1/assistant/chat", {
      method: "POST",
      body: JSON.stringify({
        message,
        application: application || null,
        last_prediction: lastPrediction || null,
      }),
    }),
  getAnalyticsSummary: (email = null) => {
    const qs = email ? `?email=${encodeURIComponent(email)}` : "";
    return request(`/api/v1/analytics/summary${qs}`);
  },
  reviewApplication: (applicationId, officerStatus, officerNote = "") =>
    request(`/api/v1/analytics/applications/${encodeURIComponent(applicationId)}/review`, {
      method: "PATCH",
      body: JSON.stringify({
        officer_status: officerStatus,
        officer_note: officerNote || null,
      }),
    }),
  clearHistory: () =>
    request("/api/v1/analytics/history", {
      method: "DELETE",
    }),
};
