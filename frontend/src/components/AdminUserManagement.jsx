import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldAlert,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { ROLE_META } from "../data/demoAuth";

export default function AdminUserManagement() {
  const { currentUser } = useAuth();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showAddForm, setShowAddForm] = useState(false);

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("Demo@2026");
  const [newRole, setNewRole] = useState("applicant");
  const [newDept, setNewDept] = useState("");
  const [formError, setFormError] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.adminListUsers();
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message || "Failed to load users from PostgreSQL.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredUsers = users.filter((u) => {
    const q = query.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.department || "").toLowerCase().includes(q);
    const matchesRole = roleFilter === "ALL" || u.role === roleFilter;
    const matchesStatus = statusFilter === "ALL" || u.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const activeCount = users.filter((u) => u.status === "active").length;
  const blockedCount = users.filter((u) => u.status === "blocked").length;
  const staffCount = users.filter((u) => u.role === "admin" || u.role === "analyst").length;

  const handleAddUser = async (e) => {
    e.preventDefault();
    setFormError(null);
    try {
      await api.adminCreateUser({
        name: newName,
        email: newEmail,
        password: newPassword,
        role: newRole,
        department: newDept,
      });
      setNewName("");
      setNewEmail("");
      setNewDept("");
      setShowAddForm(false);
      await loadUsers();
    } catch (err) {
      setFormError(err.message || "Failed to create user.");
    }
  };

  const handleToggleStatus = async (user) => {
    setError(null);
    const nextStatus = user.status === "active" ? "blocked" : "active";
    try {
      const updated = await api.adminUpdateUserStatus(user.id, nextStatus);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    } catch (err) {
      setError(err.message || "Failed to update user status.");
    }
  };

  const handleRoleChange = async (user, nextRole) => {
    setError(null);
    try {
      const updated = await api.adminUpdateUserRole(user.id, nextRole);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    } catch (err) {
      setError(err.message || "Failed to update user role.");
    }
  };

  return (
    <div>
      <div className="stats-grid-4">
        <div className="card">
          <div className="kpi-tile-label">Total Database Users</div>
          <div className="kpi-tile-value mono">{users.length}</div>
          <div className="kpi-tile-sub">Stored in PostgreSQL</div>
        </div>
        <div className="card">
          <div className="kpi-tile-label">Active Accounts</div>
          <div className="kpi-tile-value mono" style={{ color: "#059669" }}>
            {activeCount}
          </div>
          <div className="kpi-tile-sub">Authorized for JWT login</div>
        </div>
        <div className="card">
          <div className="kpi-tile-label">Blocked / Suspended</div>
          <div className="kpi-tile-value mono" style={{ color: "#dc2626" }}>
            {blockedCount}
          </div>
          <div className="kpi-tile-sub">Login access revoked</div>
        </div>
        <div className="card">
          <div className="kpi-tile-label">Officers &amp; Admins</div>
          <div className="kpi-tile-value mono" style={{ color: "#1d4ed8" }}>
            {staffCount}
          </div>
          <div className="kpi-tile-sub">Internal staff accounts</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header" style={{ flexWrap: "wrap" }}>
          <div>
            <div className="card-title">
              <Users size={18} color="#1d4ed8" />
              User Directory &amp; Access Control
            </div>
            <div className="card-subtitle">
              Manage PostgreSQL user accounts, assign roles, or block/unblock login access
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowAddForm((v) => !v)}
            >
              <UserPlus size={15} />
              {showAddForm ? "Close Form" : "Add User"}
            </button>
            <button type="button" className="btn-secondary" onClick={loadUsers} disabled={loading}>
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="alert-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        {showAddForm && (
          <form className="form-section" onSubmit={handleAddUser} style={{ marginBottom: 18 }}>
            <div className="form-section-title">Create New User in PostgreSQL</div>
            {formError && <div className="alert-error">{formError}</div>}
            <div className="form-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
              <div className="field">
                <label>Full Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Neha Patil"
                />
              </div>
              <div className="field">
                <label>Email</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="neha@company.com"
                />
              </div>
              <div className="field">
                <label>Password</label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Role</label>
                <select value={newRole} onChange={(e) => setNewRole(e.target.value)}>
                  <option value="applicant">Loan Applicant</option>
                  <option value="customer">Existing Customer</option>
                  <option value="analyst">Bank Officer / Analyst</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div className="field">
                <label>Department / Segment</label>
                <input
                  type="text"
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                  placeholder="e.g. Retail Credit"
                />
              </div>
              <div className="field" style={{ justifyContent: "flex-end" }}>
                <button type="submit" className="btn-primary" style={{ padding: "9px 14px" }}>
                  Create User
                </button>
              </div>
            </div>
          </form>
        )}

        <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
          <div style={{ position: "relative", flex: "1 1 240px" }}>
            <Search size={14} style={{ position: "absolute", left: 10, top: 11, color: "#64748b" }} />
            <input
              type="text"
              placeholder="Search by name, email, or department..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 10px 8px 32px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                fontSize: "0.84rem",
              }}
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: "0.84rem",
              background: "#fff",
            }}
          >
            <option value="ALL">All Roles</option>
            <option value="applicant">Loan Applicant</option>
            <option value="customer">Existing Customer</option>
            <option value="analyst">Bank Officer / Analyst</option>
            <option value="admin">Administrator</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: "0.84rem",
              background: "#fff",
            }}
          >
            <option value="ALL">All Statuses</option>
            <option value="active">Active</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>

        {loading ? (
          <div className="empty-state">Loading users from database...</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role Assignment</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Last Login</th>
                  <th>Access Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => {
                  const isSelf = currentUser?.id === u.id || u.email === "admin@gmail.com";
                  const isBlocked = u.status === "blocked";
                  return (
                    <tr key={u.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{u.name}</div>
                        <div className="mono" style={{ fontSize: "0.76rem", color: "#64748b" }}>
                          {u.email}
                        </div>
                      </td>
                      <td>
                        <select
                          value={u.role}
                          disabled={isSelf}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          style={{
                            padding: "5px 8px",
                            borderRadius: 7,
                            border: "1px solid #cbd5e1",
                            fontSize: "0.8rem",
                            background: isSelf ? "#f1f5f9" : "#fff",
                          }}
                        >
                          {Object.values(ROLE_META).map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ color: "#475569" }}>{u.department || "—"}</td>
                      <td>
                        <span className={`status-pill ${isBlocked ? "rejected" : "eligible"}`}>
                          {isBlocked ? "Blocked" : "Active"}
                        </span>
                      </td>
                      <td style={{ color: "#64748b", fontSize: "0.78rem" }}>
                        {u.last_login ? new Date(u.last_login).toLocaleString() : "Never"}
                      </td>
                      <td>
                        {isSelf ? (
                          <span className="chip">Primary Admin</span>
                        ) : (
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => handleToggleStatus(u)}
                            style={{
                              borderColor: isBlocked ? "#a7f3d0" : "#fecaca",
                              color: isBlocked ? "#059669" : "#dc2626",
                              background: isBlocked ? "#ecfdf5" : "#fef2f2",
                            }}
                          >
                            {isBlocked ? (
                              <>
                                <CheckCircle2 size={14} /> Unblock User
                              </>
                            ) : (
                              <>
                                <Ban size={14} /> Block User
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div
          style={{
            marginTop: 14,
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: "0.78rem",
            color: "#64748b",
          }}
        >
          <ShieldAlert size={14} />
          <span>
            Blocked users receive HTTP 403 and cannot sign in or call protected APIs until unblocked.
          </span>
        </div>
      </div>
    </div>
  );
}
