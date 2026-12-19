
import { useState } from "react";
import "./UI.css";

function UI() {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const uploadImage = async () => {
    if (!file) {
      alert("Please select an X-ray image");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setLoading(true);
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
        throw new Error(data.detail || "Upload failed");
      }

      setResult(data);

    } catch (error) {
      alert(error.message);
    }

    setLoading(false);
  };

  return (
    <div className="app">
      <header>
        <h1>MedVision AI</h1>
        <p>Intelligent Chest X-Ray Analysis Platform</p>
      </header>

      <main>
        <h2>X-Ray Image Upload</h2>

        <p>
          Upload a chest X-ray image
          for demonstration.
        </p>

        <input
          type="file"
          accept="image/png,image/jpeg"
          onChange={(e) => {
            setFile(e.target.files[0]);
            setResult(null);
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
          {loading ? "Uploading..." : "Upload X-Ray"}
        </button>

        {result && (
          <section className="result">
            <h2>Upload Result</h2>
            <p>{result.status}</p>
            <p>{result.analysis}</p>
            <p>{result.clinical_warning}</p>
          </section>
        )}
      </main>
    </div>
  );
}

export default UI;
