
import { useState } from "react";
import "./UI.css";

function UI() {

  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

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
        throw new Error(
          data.detail || "Analysis failed"
        );
      }

      setResult(data);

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

        <p>
          Chest X-Ray Research Analysis Platform
        </p>
      </header>

      <main>

        <h2>Upload Chest X-Ray</h2>

        <input
          type="file"
          accept="image/png,image/jpeg"
          onChange={(e) => {
            setFile(e.target.files[0]);
            setResult(null);
            setError("");
          }}
        />

        {file && (

          <div>

            <h3>Selected Image</h3>

            <img
              src={URL.createObjectURL(file)}
              alt="Selected X-ray"
              width="300"
            />

          </div>

        )}

        <button
          onClick={uploadImage}
          disabled={loading}
        >

          {loading
            ? "AI Processing..."
            : "Analyze X-Ray"}

        </button>

        {error && (

          <p className="error">
            {error}
          </p>

        )}

        {result && (

          <section className="result">

            <h2>AI Research Output</h2>

            <p>
              Status: {result.status}
            </p>

            <p>
              Model: {result.model}
            </p>

            <h3>Model Scores</h3>

            {Object.entries(
              result.findings_scores
            ).map(([label, score]) => (

              <div className="finding" key={label}>

                <span>{label}</span>

                <strong>{score.toFixed(4)}</strong>

              </div>

            ))}

            <p className="warning">
              {result.warning}
            </p>

          </section>

        )}

      </main>

    </div>

  );

}

export default UI;
