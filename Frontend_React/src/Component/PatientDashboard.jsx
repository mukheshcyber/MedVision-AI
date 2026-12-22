
import { useCallback, useEffect, useState } from "react";

const API = "http://127.0.0.1:8000";

function PatientDashboard({ patient: currentPatient, showRegistration = true }) {
  const [patients, setPatients] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [scans, setScans] = useState([]);
  const [reports, setReports] = useState([]);
  const [message, setMessage] = useState("");

  const [form, setForm] = useState({
    name: "",
    age: "",
    gender: "",
    phone: ""
  });

  const loadPatients = useCallback(async () => {
    const response = await fetch(`${API}/api/patients`);
    const data = await response.json();
    setPatients(currentPatient
      ? data.filter(patient => patient.patient_id === currentPatient.patient_id)
      : data);
  }, [currentPatient]);

  useEffect(() => {
    void (async () => { await loadPatients(); })();
  }, [loadPatients]);

  async function registerPatient(e) {
    e.preventDefault();
    setMessage("");

    try {
      const response = await fetch(
        `${API}/api/patients/register`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            ...form,
            age: form.age ? Number(form.age) : null
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Registration failed");
      }

      setMessage(
        "Registered! Patient ID: " +
        data.patient.patient_id
      );

      setForm({
        name: "",
        age: "",
        gender: "",
        phone: ""
      });

      await loadPatients();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function loadPatientHistory(patientId) {
    setSelectedId(patientId);

    try {
      const [scanResponse, reportResponse] =
        await Promise.all([
          fetch(`${API}/api/patients/${patientId}/scans`),
          fetch(`${API}/api/patients/${patientId}/reports`)
        ]);

      if (!scanResponse.ok || !reportResponse.ok) {
        throw new Error("Unable to load patient history");
      }

      setScans(await scanResponse.json());
      setReports(await reportResponse.json());
    } catch (error) {
      setMessage(error.message);
      setScans([]);
      setReports([]);
    }
  }

  return (
    <div className="card">
      {showRegistration && <>
        <h2>Patient Registration</h2>
        <form onSubmit={registerPatient}>
          <input placeholder="Patient Name" value={form.name}
            onChange={e => setForm({ ...form, name: e.target.value })} required />
          <input required type="number" min="0" max="120" placeholder="Age" value={form.age}
            onChange={e => setForm({ ...form, age: e.target.value })} />
          <select required value={form.gender}
            onChange={e => setForm({ ...form, gender: e.target.value })}>
            <option value="">Select gender</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>
          <input placeholder="Phone (optional)" value={form.phone}
            onChange={e => setForm({ ...form, phone: e.target.value })} />
          <button type="submit">Register Patient</button>
        </form>
        {message && <p>{message}</p>}
        <hr />
      </>}

      <h2>Patient List</h2>

      {patients.map(patient => (
        <div key={patient.patient_id}>
          <p>
            <strong>{patient.name}</strong>
            {" - "}
            {patient.patient_id}
          </p>

          <button
            type="button"
            aria-expanded={selectedId === patient.patient_id}
            onClick={() => {
              if (selectedId === patient.patient_id) {
                setSelectedId("");
                setScans([]);
                setReports([]);
                setMessage("");
                return;
              }
              loadPatientHistory(patient.patient_id);
            }}
          >
            {selectedId === patient.patient_id ? "Close History" : "View History"}
          </button>
        </div>
      ))}

      {selectedId && (
        <>
          <hr />
          <h2>Scan History: {selectedId}</h2>

          {scans.length === 0
            ? <p>No scans found.</p>
            : scans.map(scan => (
                <div key={scan.scan_id}>
                  <p>Scan Date: {scan.scan_date}</p>
                  <pre>
                    {JSON.stringify(
                      scan.findings_scores,
                      null,
                      2
                    )}
                  </pre>
                </div>
              ))
          }

          <hr />
          <h2>Previous Reports</h2>

          {reports.length === 0
            ? <p>No previous reports found.</p>
            : reports.map(report => (
                <div key={report.id}>
                  <h3>{report.title}</h3>
                  <p>Date: {report.scan_date}</p>
                  <p>Findings: {report.findings}</p>
                  <p>Impression: {report.impression}</p>
                  <p>Reviewer: {report.reviewer_name}</p>
                </div>
              ))
          }
        </>
      )}
    </div>
  );
}

export default PatientDashboard;
