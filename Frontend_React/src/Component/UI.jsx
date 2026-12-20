
import { useState } from "react";
import "./UI.css";

function UI() {

  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [draft, setDraft] = useState(null);

  const [patientId, setPatientId] = useState("DEMO-001");
  const [patientName, setPatientName] = useState("Demo Patient");
  const [reviewerName, setReviewerName] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Step 1: Analyze X-ray
  const uploadImage = async () => {

    if (!file) {
      setError("Please select an X-ray image");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setLoading(true);
    setError("");
    setResult(null);
    setDraft(null);

    try {

      const response = await fetch(
        "http://127.0.0.1:8000/api/analyze",
        {
          method: "POST",
          body: formData
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Analysis failed");
      }

      setResult(data);

    } catch (err) {

      setError(err.message);

    } finally {

      setLoading(false);

    }
  };

  // Step 2: Generate LLM report draft
  const generateDraft = async () => {

    if (!result) return;

    setLoading(true);
    setError("");

    try {

      const response = await fetch(
        "http://127.0.0.1:8000/api/reports/draft",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            patient_id: patientId,
            scan_date: new Date().toISOString().slice(0, 10),
            findings_scores: result.findings_scores
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Draft generation failed");
      }

      const report = data.report;

      setDraft({
        title: report.title,
        findings: report.findings.join("\n"),
        impression: report.impression,
        limitations: report.limitations
      });

    } catch (err) {

      setError(err.message);

    } finally {

      setLoading(false);

    }
  };

  // Step 3: Download reviewed PDF
  const downloadPDF = async () => {

    if (!draft) return;

    if (!reviewerName.trim()) {
      setError("Enter reviewer name before downloading");
      return;
    }

    setLoading(true);
    setError("");

    try {

      const response = await fetch(
        "http://127.0.0.1:8000/api/reports/pdf",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            title: draft.title,
            patient_id: patientId,
            patient_name: patientName,
            scan_date: new Date().toISOString().slice(0, 10),
            findings: draft.findings,
            impression: draft.impression,
            limitations: draft.limitations,
            reviewer_name: reviewerName
          })
        }
      );

      if (!response.ok) {

        const data = await response.json();

        throw new Error(
          data.detail || "PDF generation failed"
        );

      }

      const blob = await response.blob();

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;
      link.download = "MedVision_Report.pdf";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);

    } catch (err) {

      setError(err.message);

    } finally {

      setLoading(false);

    }
  };

  return (

    <div className="app">

      <header>
        <h1>MedVision AI</h1>
        <p>AI Research and Clinical Report Draft Platform</p>
      </header>

      <main>

        <section className="card">

          <h2>Patient Information (Demo)</h2>

          <label>Patient ID</label>

          <input
            value={patientId}
            onChange={(e) => setPatientId(e.target.value)}
          />

          <label>Patient Name</label>

          <input
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
          />

        </section>

        <section className="card">

          <h2>Step 1: Upload Chest X-Ray</h2>

          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={(e) => {
              setFile(e.target.files[0]);
              setResult(null);
              setDraft(null);
              setError("");
            }}
          />

          <button
            onClick={uploadImage}
            disabled={loading}
          >
            {loading ? "Processing..." : "Analyze X-Ray"}
          </button>

        </section>

        {result && (

          <section className="card">

            <h2>Step 2: AI Model Scores</h2>

            <p>{result.status}</p>

            {Object.entries(result.findings_scores).map(
              ([label, score]) => (

                <div className="finding" key={label}>
                  <span>{label}</span>
                  <strong>{Number(score).toFixed(4)}</strong>
                </div>

              )
            )}

            <p className="warning">
              Model scores are research outputs,
              not diagnostic probabilities.
            </p>

            <button
              onClick={generateDraft}
              disabled={loading}
            >
              Generate Report Draft
            </button>

          </section>

        )}

        {draft && (

          <section className="card">

            <h2>Step 3: LLM Report Draft</h2>

            <p className="warning">
              AI-generated educational draft.
              Not a medical diagnosis.
            </p>

            <label>Report Title</label>

            <input
              value={draft.title}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  title: e.target.value
                })
              }
            />

            <label>Findings</label>

            <textarea
              rows="7"
              value={draft.findings}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  findings: e.target.value
                })
              }
            />

            <label>Impression</label>

            <textarea
              rows="4"
              value={draft.impression}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  impression: e.target.value
                })
              }
            />

            <label>Limitations</label>

            <textarea
              rows="3"
              value={draft.limitations}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  limitations: e.target.value
                })
              }
            />

            <label>Reviewer Name</label>

            <input
              value={reviewerName}
              onChange={(e) =>
                setReviewerName(e.target.value)
              }
              placeholder="Enter reviewer name"
            />

            <button
              onClick={downloadPDF}
              disabled={loading}
            >
              {loading ? "Generating PDF..." : "Download PDF Report"}
            </button>

          </section>

        )}

        {error && (

          <p className="error">
            {error}
          </p>

        )}

      </main>

    </div>

  );

}

export default UI;