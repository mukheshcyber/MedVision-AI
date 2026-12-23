
import { useEffect, useState } from "react";
import { API, apiFetch } from "../api";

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

  async function loadPatients() {
    const response = await apiFetch(`${API}/api/patients`);
    const data = await response.json();
    setPatients(currentPatient
      ? data.filter(patient => patient.patient_id === currentPatient.patient_id)
      : data);
  }

  useEffect(() => {
    loadPatients();
  }, []);

  async function registerPatient(e) {
    e.preventDefault();
    setMessage("");

    try {
      const response = await apiFetch(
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
          apiFetch(`${API}/api/patients/${patientId}/scans`),
          apiFetch(`${API}/api/patients/${patientId}/reports`)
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
    <div className="card workspace-card patient-list-card" id="patient-history">
      {showRegistration && <>
        <h2>Patient Registration</h2>
        <form onSubmit={registerPatient}>
          <input placeholder="Patient Name" value={form.name}
            onChange={e => setForm({ ...form, name: e.target.value })} required />
          <input type="number" placeholder="Age" value={form.age}
            onChange={e => setForm({ ...form, age: e.target.value })} />
          <input placeholder="Gender (optional)" value={form.gender}
            onChange={e => setForm({ ...form, gender: e.target.value })} />
          <input placeholder="Phone (optional)" value={form.phone}
            onChange={e => setForm({ ...form, phone: e.target.value })} />
          <button type="submit">Register Patient</button>
        </form>
        {message && <p>{message}</p>}
        <hr />
      </>}

      <h2>Patient List</h2>

      {patients.map(patient => (
        <div className="patient-list-row" key={patient.patient_id}>
          <p><strong>{patient.name}</strong> — {patient.patient_id}</p>
          <button
            type="button"
            onClick={() =>
              loadPatientHistory(patient.patient_id)
            }
          >
            View History
          </button>
        </div>
      ))}

      {selectedId && (
        <>
          <hr />
          <h2 className="patient-history-heading">Scan History</h2>
          <p className="patient-history-subtitle">Patient {selectedId}</p>

          {scans.length === 0
            ? <p>No scans found.</p>
            : scans.map(scan => (
                <div className="patient-history-item" key={scan.scan_id}>
                  <p><strong>Scan date</strong><span>{scan.scan_date}</span></p>
                  <pre aria-label="Model finding scores">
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
          <h2 className="patient-history-heading">Previous reports</h2>

          {reports.length === 0
            ? <p>No previous reports found.</p>
            : reports.map(report => (
                <div className="patient-report-item" key={report.id}>
                  <h3>{report.title}</h3>
                  <p><strong>Date</strong><span>{report.scan_date}</span></p>
                  <p><strong>Findings</strong><span>{report.findings}</span></p>
                  <p><strong>Impression</strong><span>{report.impression}</span></p>
                  <p><strong>Reviewer</strong><span>{report.reviewer_name}</span></p>
                </div>
              ))
          }
        </>
      )}
    </div>
  );
}

export default PatientDashboard;
