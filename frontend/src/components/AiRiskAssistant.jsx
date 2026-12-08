import React, { useState } from "react";
import { Bot, Send, Sparkles } from "lucide-react";
import { api } from "../api/client";

const DEFAULT_PROMPTS = [
  "Why did the model assign this risk score?",
  "What if loan amount is 6000 and grade is B?",
  "How can this applicant improve eligibility?",
  "Explain the bank policy thresholds",
];

export default function AiRiskAssistant({ activeApplication, activePrediction }) {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text:
        "Hello! I am the SentinelStream AI Risk Assistant. Ask me about the active loan evaluation, TreeSHAP feature drivers, underwriting policy thresholds, or test natural-language what-if scenarios (e.g. 'What if loan amount is 7000 and interest rate is 10%?').",
      simulated: null,
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const sendMessage = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setMessages((prev) => [...prev, { role: "user", text: trimmed, simulated: null }]);
    setInput("");
    setSending(true);

    try {
      const res = await api.sendAssistantMessage(
        trimmed,
        activeApplication,
        activePrediction
      );
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.reply,
          simulated: res.simulated_what_if || null,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `Could not reach the assistant endpoint: ${err.message}`,
          simulated: null,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="chat-shell">
      <div className="card chat-window">
        <div
          className="card-header"
          style={{ padding: "16px 20px", marginBottom: 0, borderBottom: "1px solid #e2e8f0" }}
        >
          <div className="card-title">
            <Bot size={19} color="#2563eb" />
            <span>AI Credit &amp; Policy Assistant</span>
          </div>
          <span className="chip">
            {activePrediction
              ? `Context: ${activePrediction.applicant_name} (${activePrediction.risk_percentage.toFixed(1)}% risk)`
              : "No active evaluation"}
          </span>
        </div>

        <div className="chat-messages">
          {messages.map((msg, idx) => (
            <div key={idx} className={`chat-bubble ${msg.role}`}>
              <div>{msg.text}</div>
              {msg.simulated && (
                <div
                  style={{
                    marginTop: 10,
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "#f8fafc",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.8rem",
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>
                    Live Model Simulation Result
                  </div>
                  <div className="mono">
                    Risk: {msg.simulated.baseline.risk_percentage.toFixed(2)}% →{" "}
                    <strong>{msg.simulated.scenario.risk_percentage.toFixed(2)}%</strong> | Score:{" "}
                    {msg.simulated.baseline.credit_score} →{" "}
                    <strong>{msg.simulated.scenario.credit_score}</strong> | Decision:{" "}
                    <strong>{msg.simulated.scenario.decision}</strong>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <form className="chat-input-bar" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Ask about SHAP reasons, policy rules, or a what-if change..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
          />
          <button
            type="submit"
            className="btn-primary"
            style={{ width: "auto", padding: "10px 18px" }}
            disabled={sending || !input.trim()}
          >
            <Send size={16} />
            {sending ? "..." : "Send"}
          </button>
        </form>
      </div>

      <div className="card">
        <div className="card-title" style={{ marginBottom: 12 }}>
          <Sparkles size={16} color="#2563eb" />
          Suggested Prompts
        </div>
        {DEFAULT_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="prompt-chip"
            onClick={() => sendMessage(prompt)}
          >
            {prompt}
          </button>
        ))}

        {activePrediction && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid #e2e8f0" }}>
            <div className="kpi-tile-label">Active Evaluation Summary</div>
            <div style={{ fontSize: "0.83rem", color: "#334155" }}>
              <div>
                <strong>Applicant:</strong> {activePrediction.applicant_name}
              </div>
              <div>
                <strong>Decision:</strong> {activePrediction.decision}
              </div>
              <div>
                <strong>Credit Score:</strong>{" "}
                <span className="mono">{activePrediction.credit_score}</span>
              </div>
              <div>
                <strong>Recommended:</strong>{" "}
                <span className="mono">
                  ${activePrediction.recommendation.recommended_amount.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
