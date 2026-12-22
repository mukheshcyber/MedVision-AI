import { useRef, useState } from "react";
import lungsVisual from "../assets/lungs-3d-visual.svg";
import NearbyHospitals from "./NearbyHospitals";

const API = "http://127.0.0.1:8000";
const emptyForm = { name: "", age: "", gender: "", phone: "", password: "" };

function PatientAuth({ children }) {
  const authPageRef = useRef(null);
  const loginVideoRef = useRef(null);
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

  const update = (key, value) => {
    setForm(current => ({ ...current, [key]: value }));
  };

  function moveAuthScene(event) {
    if (event.pointerType === "touch" || !authPageRef.current) return;
    const bounds = authPageRef.current.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    authPageRef.current.style.setProperty("--auth-rotate-y", `${x * 14}deg`);
    authPageRef.current.style.setProperty("--auth-rotate-x", `${y * -12}deg`);
    authPageRef.current.style.setProperty("--auth-shift-x", `${x * -18}px`);
    authPageRef.current.style.setProperty("--auth-shift-y", `${y * -14}px`);
  }

  function resetAuthScene() {
    if (!authPageRef.current) return;
    authPageRef.current.style.setProperty("--auth-rotate-y", "0deg");
    authPageRef.current.style.setProperty("--auth-rotate-x", "0deg");
    authPageRef.current.style.setProperty("--auth-shift-x", "0px");
    authPageRef.current.style.setProperty("--auth-shift-y", "0px");
  }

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

      const response = await fetch(`${API}${endpoint}`, {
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

  if (patient) return children({ patient, logout });

  return (
    <div className="auth-page" ref={authPageRef} onPointerMove={moveAuthScene} onPointerLeave={resetAuthScene}>
      <video ref={loginVideoRef} className="auth-login-video is-playing" src="/medvision-login.webm" muted loop autoPlay playsInline aria-hidden="true" />
      <div className="auth-scene" aria-hidden="true">
        <div className="auth-scene-grid" />
        <div className="auth-topographic-lines" />
        <div className="auth-scene-orbit auth-scene-orbit--one" />
        <div className="auth-scene-orbit auth-scene-orbit--two" />
        <div className="auth-scene-lungs"><img src={lungsVisual} alt="" /></div>
        <div className="auth-map-pin auth-map-pin--upper" />
        <div className="auth-map-pin auth-map-pin--lower" />
        <div className="auth-map-coordinate">MEDVISION · THORACIC ATLAS</div>
        <div className="auth-scene-glow" />
      </div>
      <div className="auth-layout">
        <section className="auth-hero">
          <p className="auth-eyebrow"><span /> INTERACTIVE ANATOMY · ILLUSTRATIVE ONLY</p>
          <h2>Clarity for every scan.</h2>
          <p className="auth-hero-copy">A secure space for patient X-ray analysis, understandable findings, and report drafts.</p>
        </section>
        <main className="auth-card">
          <h2>{page === "register" ? "Create patient account" : "Patient login"}</h2>
          <p>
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
              Age
              <input required type="number" min="0" max="120" value={form.age}
                onChange={event => update("age", event.target.value)} />
            </label>
            <label>
              Gender
              <select required value={form.gender}
                onChange={event => update("gender", event.target.value)}>
                <option value="">Select gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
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
        <NearbyHospitals compact />
        </main>
      </div>
      <header className="auth-brand-footer">
        <h1>MEDVISION AI</h1>
        <h2>AI Research and Clinical Report Draft Platform</h2>
      </header>
    </div>
  );
}

export default PatientAuth;
