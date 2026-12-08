import React, { useState } from "react";
import { Check, Download, History, Search, Trash2, X } from "lucide-react";

function badgeClass(decision) {
  if (decision === "Eligible") return "eligible";
  if (decision === "Manual Review") return "review";
  return "rejected";
}

function officerBadgeClass(status) {
  if (status === "Officer Approved" || status === "Auto-Cleared") return "eligible";
  if (status === "Pending Review") return "review";
  return "rejected";
}

export default function AuditHistoryTable({ records, onClear, onReview, canClear = true }) {
  const [query, setQuery] = useState("");
  const [filterDecision, setFilterDecision] = useState("ALL");

  const filtered = (records || []).filter((item) => {
    const matchesQuery =
      !query.trim() ||
      item.applicant_name.toLowerCase().includes(query.toLowerCase()) ||
      item.application_id.toLowerCase().includes(query.toLowerCase()) ||
      (item.submitted_by_email || "").toLowerCase().includes(query.toLowerCase()) ||
      item.loan_intent.toLowerCase().includes(query.toLowerCase());
    const matchesDecision =
      filterDecision === "ALL" || item.decision === filterDecision;
    return matchesQuery && matchesDecision;
  });

  const exportCsv = () => {
    if (!filtered.length) return;
    const headers = [
      "Application ID",
      "Applicant Name",
      "Submitted By",
      "Loan Amount",
      "Annual Income",
      "Grade",
      "Intent",
      "Default Risk %",
      "Credit Score",
      "Model Decision",
      "Officer Status",
      "Timestamp",
    ];
    const rows = filtered.map((r) => [
      r.application_id,
      `"${r.applicant_name.replace(/"/g, '""')}"`,
      r.submitted_by_email || "internal",
      r.loan_amnt,
      r.person_income,
      r.loan_grade,
      r.loan_intent,
      (r.default_probability * 100).toFixed(2),
      r.credit_score,
      r.decision,
      r.officer_status,
      r.timestamp,
    ]);
    const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `sentinelstream_audit_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="card">
      <div className="card-header" style={{ flexWrap: "wrap" }}>
        <div>
          <div className="card-title">
            <History size={18} color="#1d4ed8" />
            Underwriting Audit Trail &amp; Review Queue
          </div>
          <div className="card-subtitle">
            Traceable log of evaluated applications with manual officer override controls
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ position: "relative" }}>
            <Search
              size={14}
              style={{ position: "absolute", left: 10, top: 11, color: "#64748b" }}
            />
            <input
              type="text"
              placeholder="Search ID, name, email..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{
                padding: "8px 10px 8px 30px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                fontSize: "0.82rem",
              }}
            />
          </div>

          <select
            value={filterDecision}
            onChange={(e) => setFilterDecision(e.target.value)}
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: "0.82rem",
              background: "#fff",
            }}
          >
            <option value="ALL">All Decisions</option>
            <option value="Eligible">Eligible</option>
            <option value="Manual Review">Manual Review</option>
            <option value="Not Eligible">Not Eligible</option>
          </select>

          {filtered.length > 0 && (
            <button type="button" className="btn-secondary" onClick={exportCsv}>
              <Download size={14} />
              Export CSV
            </button>
          )}

          {canClear && records?.length > 0 && (
            <button type="button" className="btn-secondary" onClick={onClear}>
              <Trash2 size={14} />
              Clear
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p style={{ fontSize: "0.9rem" }}>
            No prediction records match your filter. Evaluate an application to populate the audit trail.
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Application ID</th>
                <th>Applicant</th>
                <th>Loan / Income</th>
                <th>Grade &amp; Intent</th>
                <th>Default Risk</th>
                <th>Score</th>
                <th>Model Decision</th>
                <th>Officer Review</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((rec) => (
                <tr key={rec.application_id}>
                  <td className="mono">{rec.application_id}</td>
                  <td>
                    <strong>{rec.applicant_name}</strong>
                    {rec.submitted_by_email && (
                      <div style={{ fontSize: "0.74rem", color: "#64748b" }}>
                        {rec.submitted_by_email}
                      </div>
                    )}
                  </td>
                  <td className="mono">
                    ${rec.loan_amnt.toLocaleString()} / ${rec.person_income.toLocaleString()}
                  </td>
                  <td>
                    Grade {rec.loan_grade} • {rec.loan_intent}
                  </td>
                  <td className="mono">{(rec.default_probability * 100).toFixed(2)}%</td>
                  <td className="mono">{rec.credit_score}</td>
                  <td>
                    <span className={`status-pill ${badgeClass(rec.decision)}`}>
                      {rec.decision}
                    </span>
                  </td>
                  <td>
                    <span className={`status-pill ${officerBadgeClass(rec.officer_status)}`}>
                      {rec.officer_status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                        onClick={() => onReview?.(rec.application_id, "Officer Approved")}
                        title="Approve application"
                      >
                        <Check size={13} color="#059669" />
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                        onClick={() => onReview?.(rec.application_id, "Officer Declined")}
                        title="Decline application"
                      >
                        <X size={13} color="#dc2626" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
