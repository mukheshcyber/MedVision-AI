import { useState } from "react";

const API = "http://127.0.0.1:8000";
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
    <div className="auth-page">
      <header>
        <h1>Neural Nexus Team</h1>
        <h2>MedVision AI</h2>
      </header>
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
      </main>
    </div>
  );
}

export default PatientAuth;
