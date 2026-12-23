import { useState } from "react";
import { API, apiFetch } from "../api";
const emptyForm = { name: "", age: "", gender: "", phone: "", password: "" };

function PatientAuth({ children }) {
  const [patient, setPatient] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("medvisionPatient")) || null;
    } catch {
      return null;
    }
  });
  const [page, setPage] = useState("login");
  const [form, setForm] = useState(emptyForm);
  const [patientId, setPatientId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [hospitalMessage, setHospitalMessage] = useState("");
  const [mapsUrl, setMapsUrl] = useState("https://www.google.com/maps/search/hospitals/");

  const update = (key, value) => {
    setForm(current => ({ ...current, [key]: value }));
  };

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    setBusy(true);

    try {
      const isRegistration = page === "register";
      const endpoint = isRegistration
        ? "/api/patients/register"
        : "/api/patients/login";
      const body = isRegistration
        ? { ...form, age: form.age ? Number(form.age) : null }
        : { patient_id: patientId.trim().toUpperCase(), password: form.password };

      const response = await apiFetch(`${API}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "Unable to complete request");
      }

      if (isRegistration) {
        setPatientId(data.patient.patient_id);
        setForm(emptyForm);
        setPage("login");
        setMessage(
          `Registration complete. Your Patient ID is ${data.patient.patient_id}. Sign in with this ID and your password.`
        );
      } else {
        localStorage.setItem("medvisionPatient", JSON.stringify(data.patient));
        setPatient(data.patient);
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    localStorage.removeItem("medvisionPatient");
    setPatient(null);
    setForm(emptyForm);
    setMessage("");
  }

  function useMyLocation() {
    setHospitalMessage("");
    if (!navigator.geolocation) {
      setHospitalMessage("Location is not available in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setMapsUrl(`https://www.google.com/maps/search/hospitals/@${coords.latitude},${coords.longitude},14z`);
        setHospitalMessage("Location found. Open the hospital search in Google Maps.");
      },
      () => setHospitalMessage("Location wasn’t shared. You can still search hospitals in Google Maps."),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  if (patient) return children({ patient, logout });

  return (
    <div className="auth-page">
      <video className="auth-background-video" autoPlay muted loop playsInline aria-hidden="true">
        <source src="/v2.webm" type="video/webm" />
      </video>
      <div className="auth-layout">
        <section className="auth-hero" aria-label="MedVision AI introduction">
          <p className="auth-eyebrow">Interactive anatomy · illustrative only</p>
          <h1>Clarity for every scan.</h1>
          <p className="auth-hero-copy">
            A secure space for patient X-ray analysis, understandable findings, and report drafts.
          </p>
          <div className="auth-brand-art" aria-hidden="true">
            <span className="auth-brand-name">MEDVISION</span>
            <span className="auth-brand-ai">AI</span>
          </div>
          <p className="auth-brand-tagline">MULTIMODAL NEURAL CHEST X-RAY ENGINE</p>
        </section>

        <main className="auth-card">
          <h2>{page === "register" ? "Create patient account" : "Patient login"}</h2>
          <p className="auth-intro">
            {page === "register"
              ? "Register to receive your Patient ID, then sign in to continue."
              : "Sign in to access your patient workspace."}
          </p>

          <form onSubmit={submit}>
            {page === "register" && <>
              <label>
                Full name
                <input required minLength="2" value={form.name}
                  onChange={event => update("name", event.target.value)} />
              </label>
              <label>
                Age (optional)
                <input type="number" min="0" max="120" value={form.age}
                  onChange={event => update("age", event.target.value)} />
              </label>
              <label>
                Gender (optional)
                <input value={form.gender}
                  onChange={event => update("gender", event.target.value)} />
              </label>
              <label>
                Phone (optional)
                <input type="tel" value={form.phone}
                  onChange={event => update("phone", event.target.value)} />
              </label>
            </>}

            {page === "login" && (
              <label>
                Patient ID
                <input required autoComplete="username" placeholder="MV-XXXXXXXX"
                  value={patientId}
                  onChange={event => setPatientId(event.target.value)} />
              </label>
            )}
            <label>
              Password
              <input required minLength="8" type="password"
                autoComplete={page === "register" ? "new-password" : "current-password"}
                value={form.password}
                onChange={event => update("password", event.target.value)} />
            </label>
            <button disabled={busy}>
              {busy ? "Please wait…" : page === "register" ? "Register" : "Sign in"}
            </button>
          </form>

          {message && <p role="status" className="auth-message">{message}</p>}
          <button
            type="button"
            className="auth-switch"
            onClick={() => {
              setPage(page === "register" ? "login" : "register");
              setMessage("");
            }}
          >
            {page === "register" ? "Already registered? Sign in" : "New patient? Register"}
          </button>
          <p className="auth-note">
            Patient information is for this research demonstration. AI outputs are not a diagnosis.
          </p>

          <section className="hospital-finder" aria-labelledby="hospital-title">
            <h3 id="hospital-title">Find nearby hospitals</h3>
            <p>Share your location with your browser to center a hospital search in Google Maps.</p>
            <div className="hospital-actions">
              <button className="hospital-button" type="button" onClick={useMyLocation}>
                Use my location
              </button>
              <a className="hospital-link" href={mapsUrl} target="_blank" rel="noreferrer">
                Search hospitals in Google Maps
              </a>
            </div>
            {hospitalMessage && <p className="hospital-status" role="status">{hospitalMessage}</p>}
          </section>
        </main>
      </div>

      <footer className="auth-footer">
        <strong>MEDVISION AI</strong>
        <span>AI Research and Clinical Report Draft Platform</span>
      </footer>
    </div>
  );
}

export default PatientAuth;
