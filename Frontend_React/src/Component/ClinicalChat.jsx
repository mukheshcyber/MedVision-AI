
import { useState } from "react";
import { API, apiFetch } from "../api";

function ClinicalChat() {

  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  // const [reportId, setReportId] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  async function sendMessage(e) {
    e.preventDefault();

    if (!message.trim() || loading) return;

    const userMessage = message.trim();

    const history = messages.map(item => ({
      role: item.role,
      content: item.content
    }));

    setMessages(old => [
      ...old,
      { role: "user", content: userMessage }
    ]);

    setMessage("");
    setLoading(true);

    try {
      const response = await apiFetch(
        `${API}/api/chat/ask`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            message: userMessage,
            report_id: null,
            history: history
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        let errorMessage = "Chat failed";

        if (Array.isArray(data.detail)) {
          errorMessage = data.detail
            .map(err =>
              `${err.loc?.join(".")}: ${err.msg}`
            )
            .join("\n");
        } else if (typeof data.detail === "string") {
          errorMessage = data.detail;
        }

        throw new Error(errorMessage);
      }

      setMessages(old => [
        ...old,
        {
          role: "assistant",
          content: data.answer,
          supported: data.supported,
          evidence: data.evidence
        }
      ]);

    } catch (error) {

      setMessages(old => [
        ...old,
        {
          role: "assistant",
          content: error.message
        }
      ]);

    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="doctor-chat-widget" id="assistant">
      <button
        className="doctor-robot-launcher"
        type="button"
        aria-label={isOpen ? "Close doctor help" : "Open doctor help"}
        aria-expanded={isOpen}
        aria-controls="doctor-help-panel"
        onClick={() => setIsOpen(open => !open)}
      >
        <span className="doctor-robot" aria-hidden="true">
          <span className="doctor-robot-antenna" />
          <span className="doctor-robot-head"><i /><i /><b /></span>
          <span className="doctor-robot-body"><b>+</b></span>
          <span className="doctor-robot-wave">✋</span>
        </span>
        <span className="doctor-robot-caption">Medical help</span>
      </button>

      <section className={`card clinical-chat workspace-card doctor-help-panel${isOpen ? " is-open" : ""}`} id="doctor-help-panel" aria-label="Medical question help" aria-hidden={!isOpen}>

      <header className="doctor-help-header">
        <div><h2>MedVision AI Assistant</h2><p>Ask a medical question</p></div>
        <button className="doctor-help-close" type="button" onClick={() => setIsOpen(false)} aria-label="Close help">×</button>
      </header>

      <p>Get educational information from the connected assistant. It cannot diagnose or replace a clinician.</p>

      {/* <label>Report Context (Optional)</label>

      <input
        type="number"
        min="1"
        placeholder="Leave empty for normal AI chat"
        value={reportId}
        onChange={e => setReportId(e.target.value)}
      /> */}

      <div className="chat-messages">

        {messages.map((item, index) => (
          <div className="chat-message" key={index}>

            <strong>
              {item.role === "user"
                ? "You"
                : "MedVision AI"}
            </strong>

            <p>
              {typeof item.content === "string"
                ? item.content
                : JSON.stringify(item.content)}
            </p>

            {Array.isArray(item.evidence) &&
              item.evidence.length > 0 && (
                <div>
                  <strong>Report Evidence:</strong>
                  {item.evidence.map((e, i) => (
                    <p key={i}>• {String(e)}</p>
                  ))}
                </div>
              )
            }

            {item.supported === false && (
              <small className="warning">
                Not supported by selected report.
              </small>
            )}

          </div>
        ))}

        {loading && <p>MedVision AI is thinking...</p>}

      </div>

      <form onSubmit={sendMessage}>

        <textarea
          rows="3"
          placeholder="Message MedVision AI..."
          value={message}
          maxLength={1000}
          onChange={e => setMessage(e.target.value)}
        />

        <button type="submit" disabled={loading}>
          Send
        </button>

      </form>

      <p className="warning">
        Educational information only. Not for diagnosis
        or treatment decisions.
      </p>

      </section>
    </div>
  );
}

export default ClinicalChat;
