
import { useState, useEffect } from "react";
import "./UI.css";
import { API, apiFetch } from "../api";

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

const DISEASE_CATEGORIES = [
  { name: "Tuberculosis (TB)", aliases: ["tuberculosis", "tb"], color: "#ef4444" },
  { name: "COVID-19", aliases: ["covid-19", "covid19", "covid"], color: "#22c55e" },
  { name: "Pneumonia", aliases: ["pneumonia"], color: "#eab308" },
  { name: "Lung Opacity", aliases: ["lung opacity"], color: "#a855f7" },
  { name: "Pleural Effusion", aliases: ["pleural effusion", "effusion"], color: "#3b82f6" },
  { name: "Cardiomegaly", aliases: ["cardiomegaly"], color: "#ec4899" },
  { name: "Atelectasis", aliases: ["atelectasis"], color: "#166534" },
  { name: "Pneumothorax", aliases: ["pneumothorax"], color: "#06b6d4" },
  { name: "Chronic Fibrosis", aliases: ["chronic fibrosis", "fibrosis"], color: "#f97316" },
];

const NIH_CXR14_BENCHMARK = [
  ["Atelectasis", 0.76], ["Cardiomegaly", 0.88], ["Consolidation", 0.77],
  ["Edema", 0.85], ["Effusion", 0.85], ["Emphysema", 0.73],
  ["Fibrosis", 0.72], ["Hernia", 0.91], ["Infiltration", 0.68],
  ["Mass", 0.80], ["Nodule", 0.69], ["Pleural Thickening", 0.74],
  ["Pneumonia", 0.71], ["Pneumothorax", 0.75],
].map(([finding, auc]) => ({ finding, auc }));

const PUBLISHED_REFERENCES = [
  {
    title: "TorchXRayVision NIH ChestX-ray14 benchmark",
    citation: "TorchXRayVision benchmark results, updated 2023-07-23.",
    detail: "AUC results use 20% of the named dataset. The XRV-DenseNet121 densenet121-res224-all row is shown separately from this image’s model scores.",
    url: "https://github.com/mlmed/torchxrayvision/blob/main/BENCHMARKS.md",
  },
  {
    title: "NIH ChestX-ray14",
    citation: "Wang et al., ChestX-ray8 / ChestX-ray14, 2017.",
    detail: "Dataset reference; not an evaluation result for an individual image.",
    url: "https://nihcc.app.box.com/v/ChestXray-Nihcc",
  },
  {
    title: "CheXpert",
    citation: "Irvin et al., CheXpert: A Large Chest Radiograph Dataset with Uncertainty Labels and Expert Comparison, AAAI 2019.",
    detail: "Dataset and expert-comparison reference; no CheXpert metric is compared to this single image.",
    url: "https://stanfordmlgroup.github.io/competitions/chexpert/",
  },
  {
    title: "MIMIC-CXR",
    citation: "Johnson et al., MIMIC-CXR, Scientific Data 2019.",
    detail: "Dataset reference; access and use follow PhysioNet requirements.",
    url: "https://physionet.org/content/mimic-cxr/2.1.0/",
  },
  {
    title: "RSNA Pneumonia Detection Challenge",
    citation: "Radiological Society of North America, challenge dataset and benchmark.",
    detail: "Pneumonia localization challenge reference; its results are not this model’s results.",
    url: "https://www.kaggle.com/c/rsna-pneumonia-detection-challenge",
  },
];

const NORMAL_REFERENCE_FEATURES = [
  "Lung fields appear clear",
  "Cardiac silhouette is within expected size",
  "No visible pleural effusion",
  "No obvious focal air-space opacity",
  "Major thoracic structures appear normally positioned",
];

function normalizeLabel(label) {
  return String(label).toLowerCase().replaceAll("_", " ").replaceAll("-", " ").trim();
}

function toPercent(score) {
  const numericScore = Number(score);
  if (!Number.isFinite(numericScore)) return null;
  return Math.round(Math.max(0, Math.min(1, numericScore)) * 100);
}

function categoryForLabel(label) {
  const normalized = normalizeLabel(label);
  return DISEASE_CATEGORIES.find(category =>
    category.aliases.some(alias => normalizeLabel(alias) === normalized)
  );
}

function displayLabel(label) {
  return categoryForLabel(label)?.name || String(label).replaceAll("_", " ");
}

function makeThermalPreview(sourceUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return reject(new Error("Thermal preview is unavailable in this browser."));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const stops = [
        [0, [17, 58, 210]],
        [0.33, [0, 190, 150]],
        [0.66, [255, 221, 40]],
        [1, [224, 40, 45]],
      ];
      for (let i = 0; i < pixels.data.length; i += 4) {
        const intensity = (pixels.data[i] * 0.299 + pixels.data[i + 1] * 0.587 + pixels.data[i + 2] * 0.114) / 255;
        let stopIndex = stops.findIndex(([level]) => level >= intensity);
        if (stopIndex <= 0) stopIndex = 1;
        const [lowLevel, lowColor] = stops[stopIndex - 1];
        const [highLevel, highColor] = stops[stopIndex];
        const mix = (intensity - lowLevel) / (highLevel - lowLevel);
        pixels.data[i] = lowColor[0] + (highColor[0] - lowColor[0]) * mix;
        pixels.data[i + 1] = lowColor[1] + (highColor[1] - lowColor[1]) * mix;
        pixels.data[i + 2] = lowColor[2] + (highColor[2] - lowColor[2]) * mix;
      }
      context.putImageData(pixels, 0, 0);
      resolve(canvas.toDataURL("image/jpeg", 0.9));
    };
    image.onerror = () => reject(new Error("Unable to create a thermal preview from this image."));
    image.src = sourceUrl;
  });
}

function UI({ currentPatient }) {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [thermalPreviewUrl, setThermalPreviewUrl] = useState("");
  const [thermalView, setThermalView] = useState(false);
  const [qualityWarning, setQualityWarning] = useState("");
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

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  // Load registered patients
  const loadPatients = async () => {
    try {
      const response = await apiFetch(`${API}/api/patients`);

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

  const handleFileChange = (event) => {
    const nextFile = event.target.files?.[0] || null;
    setFile(nextFile);
    setResult(null);
    setDraft(null);
    setThermalView(false);
    setThermalPreviewUrl("");
    setError("");
    setScanSaveMessage("");
    setQualityWarning("");
    const nextPreviewUrl = nextFile ? URL.createObjectURL(nextFile) : "";
    setPreviewUrl(nextPreviewUrl);

    if (!nextFile) return;
    if (!/^image\/(jpeg|png)$/.test(nextFile.type)) {
      setError("Choose a JPG, JPEG, or PNG chest X-ray image.");
      return;
    }
    if (nextFile.size > 10 * 1024 * 1024) {
      setError("This image is over 10 MB. Choose a smaller JPG or PNG.");
      return;
    }

    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth < 224 || image.naturalHeight < 224) {
        setQualityWarning("This image is smaller than the model input size. Results may be less reliable; choose a larger, clear chest X-ray if possible.");
      }
    };
    image.onerror = () => setQualityWarning("The selected file could not be previewed. Please check the image and try again.");
    image.src = nextPreviewUrl;

    makeThermalPreview(nextPreviewUrl)
      .then(setThermalPreviewUrl)
      .catch(() => setThermalPreviewUrl(""));
  };

  const downloadAnnotatedImage = () => {
    if (!file || !result || !previewUrl) return;
    const image = new Image();
    image.onload = () => {
      const rows = Object.entries(result.findings_scores || {})
        .map(([label, score]) => ({ label, score: toPercent(score), category: categoryForLabel(label) }))
        .filter(row => row.score !== null)
        .sort((a, b) => b.score - a.score);
      const scale = Math.min(1, 850 / image.naturalWidth, 850 / image.naturalHeight);
      const imageWidth = Math.max(1, Math.round(image.naturalWidth * scale));
      const imageHeight = Math.max(1, Math.round(image.naturalHeight * scale));
      const panelWidth = 370;
      const canvas = document.createElement("canvas");
      canvas.width = imageWidth + panelWidth + 72;
      canvas.height = Math.max(560, imageHeight + 136, 230 + rows.length * 35);
      const context = canvas.getContext("2d");
      if (!context) return;

      context.fillStyle = "#061321";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#e8f5ff";
      context.font = "700 26px Arial";
      context.fillText("MedVision AI · Research output", 28, 42);
      context.fillStyle = "#9cb8cb";
      context.font = "14px Arial";
      context.fillText("Model scores are not diagnostic probabilities.", 28, 66);

      const imageY = 94 + Math.max(0, (canvas.height - 94 - imageHeight) / 2);
      context.fillStyle = "#0c2538";
      context.fillRect(24, imageY - 1, imageWidth + 2, imageHeight + 2);
      context.drawImage(image, 25, imageY, imageWidth, imageHeight);

      const panelX = imageWidth + 52;
      context.fillStyle = "#d9effc";
      context.font = "700 18px Arial";
      context.fillText("Model findings", panelX, 112);
      context.fillStyle = "#a8c3d5";
      context.font = "13px Arial";
      context.fillText("Image-level scores · higher is not a diagnosis", panelX, 136);

      if (!rows.length) {
        context.fillStyle = "#c2d8e8";
        context.font = "15px Arial";
        context.fillText("No significant abnormality detected by the model.", panelX, 175);
      } else {
        rows.forEach((row, index) => {
          const y = 174 + index * 35;
          context.fillStyle = row.category?.color || "#9ab6ca";
          context.beginPath();
          context.arc(panelX + 5, y - 5, 5, 0, Math.PI * 2);
          context.fill();
          context.fillStyle = "#e2f1fb";
          context.font = "14px Arial";
          context.fillText(displayLabel(row.label), panelX + 18, y);
          context.fillStyle = row.category?.color || "#a9c2d4";
          context.font = "700 14px Arial";
          context.fillText(`${row.score}% model score`, panelX + 18, y + 17);
        });
      }

      context.fillStyle = "#f5ce83";
      context.font = "12px Arial";
      const footerY = Math.max(530, 174 + rows.length * 35 + 22);
      context.fillText("No localization data was returned; no regions are marked.", panelX, footerY);
      context.fillStyle = "#91aabd";
      context.fillText("For clinician review only. Not a diagnosis.", panelX, footerY + 20);

      canvas.toBlob(blob => {
        if (!blob) {
          setError("Unable to create the annotated image download.");
          return;
        }
        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = downloadUrl;
        link.download = "medvision-analysis.png";
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      }, "image/png");
    };
    image.onerror = () => setError("Unable to prepare the analyzed image for download.");
    image.src = previewUrl;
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

    if (!/^image\/(jpeg|png)$/.test(file.type)) {
      setError("Choose a JPG, JPEG, or PNG chest X-ray image.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("This image is over 10 MB. Choose a smaller JPG or PNG.");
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
      const response = await apiFetch(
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
      const saveResponse = await apiFetch(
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
      const response = await apiFetch(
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
      const response = await apiFetch(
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

  const modelRows = Object.entries(result?.findings_scores || {})
    .map(([label, score]) => ({ label, score: toPercent(score), category: categoryForLabel(label) }))
    .filter(row => row.score !== null)
    .sort((a, b) => b.score - a.score);
  const categoryResults = DISEASE_CATEGORIES.map(category => ({
    ...category,
    prediction: modelRows.find(row => category.aliases.some(alias => normalizeLabel(alias) === normalizeLabel(row.label))) || null,
  }));
  const additionalModelRows = modelRows.filter(row => !row.category);
  const modelBenchmarkRows = NIH_CXR14_BENCHMARK.map(benchmark => ({
    ...benchmark,
    modelRow: modelRows.find(row => normalizeLabel(row.label) === normalizeLabel(benchmark.finding)) || null,
  }));

  return (
    <div className="workspace-analysis-app" id="analysis">
      <main className="workspace-content">

        {/* Patient Selection */}
        <section className="card workspace-card workspace-patient-selector">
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

        <div className="workspace-analysis-grid">
          {/* X-ray Upload */}
          <section className="card workspace-card workspace-upload-card">
          <h2>Upload a Chest X-Ray</h2>

          <input
            type="file"
            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
            onChange={handleFileChange}
          />

          {file && <p className="workspace-selected-file">{file.name}</p>}
          {qualityWarning && <p className="workspace-quality-warning" role="status">{qualityWarning}</p>}
          {previewUrl && (
            <figure className="workspace-upload-preview">
              <div className="xray-view-controls" aria-label="X-ray display mode">
                <button type="button" className={!thermalView ? "is-selected" : ""} aria-pressed={!thermalView} onClick={() => setThermalView(false)}>Original</button>
                <button type="button" className={thermalView ? "is-selected" : ""} aria-pressed={thermalView} disabled={!thermalPreviewUrl} onClick={() => setThermalView(true)}>Thermal view</button>
              </div>
              <img src={thermalView && thermalPreviewUrl ? thermalPreviewUrl : previewUrl} alt={thermalView ? "False-color thermal-style X-ray preview" : "Selected chest X-ray preview"} />
              <figcaption>{thermalView ? "False-color pixel-intensity view. Colors do not represent model activation, disease severity, or affected regions." : "Original image preview. No regions are marked because the model does not return localization data."}</figcaption>
            </figure>
          )}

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

          <section className="card workspace-card workspace-guide-card">
            <h2>Quick guide</h2>
            <ol className="workspace-guide-list">
              <li><span>01</span><div><strong>Select an X-ray</strong><p>Choose a clear chest image in JPG, JPEG, or PNG format.</p></div></li>
              <li><span>02</span><div><strong>Analyze the image</strong><p>MedVision AI will show model findings and available heatmaps.</p></div></li>
              <li><span>03</span><div><strong>Review with a doctor</strong><p>AI results are educational estimates, not a diagnosis.</p></div></li>
            </ol>
            <p className="workspace-guide-note">For best readability, use a full chest X-ray image without cropping or heavy edits.</p>
          </section>
        </div>

        {/* AI Results */}
        {result && (
          <section className="card workspace-card workspace-results-card" id="reports">
            <div className="workspace-results-heading">
              <div>
                <h2>Analysis summary</h2>
                <p>{result.status} · {result.model} · {modelRows.length} finding scores returned</p>
              </div>
              <button type="button" onClick={downloadAnnotatedImage} disabled={!file}>
                Download analyzed image
              </button>
            </div>

            {result.warning && <p className="workspace-clinical-warning">{result.warning}</p>}

            {modelRows.length === 0 ? (
              <p className="workspace-no-findings">No significant abnormality detected by the model.</p>
            ) : (
              <div className="workspace-results-grid">
                <figure className="workspace-result-image">
                  <div className="xray-view-controls" aria-label="X-ray display mode">
                    <button type="button" className={!thermalView ? "is-selected" : ""} aria-pressed={!thermalView} onClick={() => setThermalView(false)}>Original</button>
                    <button type="button" className={thermalView ? "is-selected" : ""} aria-pressed={thermalView} disabled={!thermalPreviewUrl} onClick={() => setThermalView(true)}>Thermal view</button>
                  </div>
                  <img src={thermalView && thermalPreviewUrl ? thermalPreviewUrl : previewUrl} alt={thermalView ? "False-color thermal-style analyzed X-ray" : "Analyzed chest X-ray"} />
                  <figcaption>
                    {thermalView ? "False-color intensity visualization only; it is not an AI heatmap or disease-location map." : "The current model returns image-level scores only. It did not return affected-region coordinates, so no boxes or arrows are drawn."}
                  </figcaption>
                </figure>
                <div className="workspace-findings-panel">
                  <h3>Possible abnormalities for review</h3>
                  <p className="workspace-score-explainer">Scores are model outputs, not calibrated diagnostic confidence.</p>
                  <div className="workspace-disease-grid">
                    {categoryResults.map(category => (
                      <div className={`workspace-disease-chip${category.prediction ? " is-scored" : " is-unscored"}`} key={category.name} style={{ "--disease-color": category.color }}>
                        <span className="workspace-disease-dot" aria-hidden="true" />
                        <span className="workspace-disease-name">{category.name}</span>
                        <strong>{category.prediction ? `${category.prediction.score}% model score` : "Not scored by this model"}</strong>
                      </div>
                    ))}
                  </div>
                  {additionalModelRows.length > 0 && (
                    <details className="workspace-other-scores">
                      <summary>Other model outputs ({additionalModelRows.length})</summary>
                      {additionalModelRows.map(row => (
                        <div className="workspace-other-score" key={row.label}>
                          <span>{displayLabel(row.label)}</span>
                          <strong>{row.score}% model score</strong>
                        </div>
                      ))}
                    </details>
                  )}
                </div>
              </div>
            )}

            <p className="workspace-localization-note">Localization is unavailable from the current model response. The image is not annotated with guessed regions or arrows.</p>

            <section className="reference-comparison-section">
              <h3>Published Research Benchmarks</h3>
              <p className="workspace-score-explainer">The table matches this model’s finding score with the XRV DenseNet121 NIH ChestX-ray14 cohort AUC where available. A per-image score and dataset-level AUC answer different questions and are not directly comparable.</p>
              <div className="reference-table-wrap">
                <table className="reference-score-table">
                  <thead><tr><th>Finding</th><th>This image’s model score</th><th>Published NIH ChestX-ray14 AUC</th></tr></thead>
                  <tbody>
                    {modelBenchmarkRows.map(row => (
                      <tr key={row.finding}>
                        <td>{row.finding}</td>
                        <td>{row.modelRow ? `${row.modelRow.score}% model score` : "Not returned for this image"}</td>
                        <td>{Math.round(row.auc * 100)}% AUC · XRV DenseNet121 · NIH split</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="reference-caveat">The benchmark source reports AUC only. Sensitivity, specificity, precision, and recall are not supplied in this table. MedVision’s clinical performance has not been established here.</p>
            </section>

            <section className="reference-comparison-section normal-reference-section">
              <h3>Normal X-ray Reference Comparison</h3>
              <p className="workspace-score-explainer">Typical reference features for educational context. This app does not verify these features individually; this list is not a diagnosis.</p>
              <ul className="normal-reference-list">
                {NORMAL_REFERENCE_FEATURES.map(feature => <li key={feature}>{feature}</li>)}
              </ul>
            </section>

            <section className="reference-comparison-section">
              <h3>Score and Normal-Reference Comparison</h3>
              <p>The current analysis API returns finding scores but does not return a normal/abnormal classification or checks for the five visual reference features above. This section therefore reports the comparison as unavailable instead of inferring a normal result.</p>
              <div className="reference-score-summary">
                <span>Per-image finding scores</span><strong>{modelRows.length} returned by DenseNet121</strong>
                <span>Normal-reference feature checks</span><strong>Not provided by model</strong>
                <span>MedVision clinical performance</span><strong>Not independently established</strong>
              </div>
            </section>

            <section className="reference-comparison-section">
              <h3>Medical Reference Sources</h3>
              <p className="reference-retrieval-date">Snapshot retrieval date: 2026-12-21. Dataset pages are reference material, not individual diagnoses.</p>
              <div className="reference-source-list">
                {PUBLISHED_REFERENCES.map(source => (
                  <article className="reference-source" key={source.title}>
                    <h4><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></h4>
                    <p className="reference-source-citation">{source.citation}</p>
                    <p>{source.detail}</p>
                  </article>
                ))}
              </div>
            </section>

            <section className="reference-comparison-section heatmap-section">
              <h3>AI Explainability – Heatmap Analysis</h3>
              <label htmlFor="heatmap-method">Select a heatmap</label>
              <select id="heatmap-method" disabled value="unavailable">
                <option value="unavailable">No AI heatmaps returned by the current analysis API</option>
              </select>
              <p>The analysis response contains image-level finding scores only. No Grad-CAM, saliency, attention, or overlay images are available for this scan. The thermal view above is a false-color intensity effect, not an AI explanation.</p>
            </section>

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
          <section className="card workspace-card workspace-report-draft">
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
