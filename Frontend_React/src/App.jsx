import "./App.css";
import PatientAuth from "./Component/PatientAuth";
import UI from "./Component/UI";
import PatientDashboard from "./Component/PatientDashboard";
import ClinicalChat from "./Component/ClinicalChat";

function App() {
  return (
    <PatientAuth>
      {({ patient, logout }) => (
        <div className="workspace-shell">
          <header className="workspace-header">
            <div>
              <p>Signed in as {patient.name} · {patient.patient_id}</p>
            </div>
            <button onClick={logout}>Sign out</button>
          </header>
          <PatientDashboard patient={patient} showRegistration={false} />
          <UI currentPatient={patient} />
          <ClinicalChat />
        </div>
      )}
    </PatientAuth>
  );
}

export default App;
