
import { useState, useEffect } from "react";
import "./UI.css";

const API = "http://127.0.0.1:8000";

const REPORT_TEMPLATES = {
  standard: {
    title: "Chest X-Ray Report",
    findings: "Image and views: [Enter details]\n\nObservations: [Describe visible findings]\n\nComparison: [Enter prior study or None provided]",
    impression: "[Summarize the observations for clinician review]",
    limitations: "[Enter any limitations, or None noted]"
  },
  limited: {
    title: "Chest X-Ray Report — Limited Study",
    findings: "Image and views: [Enter details]\n\nObservations: [Describe only what can be assessed]\n\nAreas not adequately assessed: [Enter details]",
    impression: "[Summarize the assessable observations and note limitations]",
    limitations: "[Describe image quality, positioning, or other limitations]"
  },
  followup: {
    title: "Chest X-Ray Follow-Up Report",
    findings: "Image and views: [Enter details]\n\nComparison study and date: [Enter details]\n\nCurrent observations: [Describe visible findings]\n\nInterval change: [Describe change, no change, or not assessable]",
    impression: "[Summarize the current observations and interval change for clinician review]",
    limitations: "[Enter any limitations, or None noted]"
  }
};

function UI({ currentPatient }) {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [draft, setDraft] = useState(null);
  const [templateName, setTemplateName] = useState("standard");

  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [patientName, setPatientName] = useState("");
  const [reviewerName, setReviewerName] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [scanSaveMessage, setScanSaveMessage] = useState("");

  // Load registered patients
  const loadPatients = async () => {
    try {
      const response = await fetch(`${API}/api/patients`);

      if (!response.ok) {
        throw new Error("Unable to load patients");
      }

      const allPatients = await response.json();
      const data = currentPatient
        ? allPatients.filter(patient => patient.patient_id === currentPatient.patient_id)
        : allPatients;
      setPatients(data);

      if (data.length === 0) {
        setPatientId("");
        setPatientName("");
        return;
      }

      // Keep selected patient if still registered
      const selected = data.find(
        p => p.patient_id === patientId
      );

      if (selected) {
        setPatientName(selected.name);
      } else {
        setPatientId(data[0].patient_id);
        setPatientName(data[0].name);
      }

    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadPatients();
  }, []);

  // Change selected patient
  const handlePatientChange = (id) => {
    setPatientId(id);

    const selected = patients.find(
      p => p.patient_id === id
    );

    setPatientName(selected ? selected.name : "");
    setResult(null);
    setDraft(null);
    setScanSaveMessage("");
    setError("");
  };

  // Step 1: Analyze X-ray and save scan history
  const uploadImage = async () => {
    if (!file) {
      setError("Please select an X-ray image");
      return;
    }

    if (!patientId) {
      setError("Please register and select a patient first");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setLoading(true);
    setError("");
    setResult(null);
    setDraft(null);
    setScanSaveMessage("");

    try {
      // Analyze X-ray
      const response = await fetch(
        `${API}/api/analyze`,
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

      // Save scan in database
      const saveResponse = await fetch(
        `${API}/api/scans/save`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            patient_id: patientId,
            scan_date: new Date().toISOString().slice(0, 10),
            findings_scores: data.findings_scores
          })
        }
      );

      const saveData = await saveResponse.json();

      if (!saveResponse.ok) {
        throw new Error(
          "Analysis completed, but scan history save failed: " +
          (saveData.detail || "Unknown error")
        );
      }

      setScanSaveMessage(
        `Scan saved successfully! Scan ID: ${saveData.scan_id}`
      );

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
        `${API}/api/reports/draft`,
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
        throw new Error(
          data.detail || "Draft generation failed"
        );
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

  const applyTemplate = () => {
    const template = REPORT_TEMPLATES[templateName];
    setDraft({ ...template });
    setError("");
  };

  // Step 3: Download reviewed PDF
  const downloadPDF = async () => {
    if (!draft) return;

    if (!reviewerName.trim()) {
      setError("Enter reviewer name before downloading");
      return;
    }

    if (!patientId) {
      setError("Please select a patient");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API}/api/reports/pdf`,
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

        {/* Patient Selection */}
        <section className="card">
          <h2>Select Registered Patient</h2>

          <button
            type="button"
            onClick={loadPatients}
            disabled={loading}
          >
            Refresh Patient List
          </button>

          <label>Patient</label>

          <select
            value={patientId}
            onChange={(e) =>
              handlePatientChange(e.target.value)
            }
          >
            <option value="">Select Patient</option>

            {patients.map(patient => (
              <option
                key={patient.patient_id}
                value={patient.patient_id}
              >
                {patient.name} - {patient.patient_id}
              </option>
            ))}
          </select>

          <p>Patient ID: {patientId || "Not selected"}</p>
          <p>Patient Name: {patientName || "Not selected"}</p>

          {patients.length === 0 && (
            <p className="warning">
              No patients found. Register a patient first.
            </p>
          )}
        </section>

        {/* X-ray Upload */}
        <section className="card">
          <h2>Step 1: Upload Chest X-Ray</h2>

          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={(e) => {
              setFile(e.target.files[0] || null);
              setResult(null);
              setDraft(null);
              setError("");
              setScanSaveMessage("");
            }}
          />

          <button
            onClick={uploadImage}
            disabled={loading || !patientId}
          >
            {loading ? "Processing..." : "Analyze X-Ray"}
          </button>

          {scanSaveMessage && (
            <p className="success">
              {scanSaveMessage}
            </p>
          )}
        </section>

        {/* AI Results */}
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

            <div className="report-template-picker">
              <label htmlFor="report-template">Report template</label>
              <select
                id="report-template"
                value={templateName}
                onChange={event => setTemplateName(event.target.value)}
              >
                <option value="standard">Standard chest X-ray</option>
                <option value="limited">Limited study</option>
                <option value="followup">Follow-up comparison</option>
              </select>
              <button type="button" onClick={applyTemplate}>
                Use selected template
              </button>
            </div>
          </section>
        )}

        {/* LLM Report Draft */}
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
          <p className="error">{error}</p>
        )}

      </main>
    </div>
  );
}

export default UI;
