
import { useState } from "react";

const API = "http://127.0.0.1:8000";

function ClinicalChat() {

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
      const response = await fetch(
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
    <div className="card clinical-chat">

      <h2>MedVision AI Assistant</h2>

      <p>Ask about medical terms, symptoms, tests, medicines, or general health topics. Answers use simple language.</p>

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
        Educational information only. This assistant cannot diagnose or replace a healthcare professional. For trusted patient-friendly health information, visit <a href="https://medlineplus.gov/" target="_blank" rel="noreferrer">MedlinePlus</a>.
      </p>

    </div>
  );
}

export default ClinicalChat;
