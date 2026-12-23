import "./App.css";
import PatientAuth from "./Component/PatientAuth";
import UI from "./Component/UI";
import PatientDashboard from "./Component/PatientDashboard";
import ClinicalChat from "./Component/ClinicalChat";
import WorkspaceHospitals from "./Component/WorkspaceHospitals";

function App() {
  return (
    <PatientAuth>
      {({ patient, logout }) => (
        <div className="workspace-shell" id="workspace-top">
          <video className="workspace-background-video" autoPlay muted loop playsInline aria-hidden="true">
            <source src="/v2.webm" type="video/webm" />
          </video>
          <header className="workspace-header">
            <p>Signed in as <strong>{patient.name}</strong> · {patient.patient_id}</p>
            <button type="button" onClick={logout}>Sign out</button>
          </header>
          <section className="workspace-brand-bar">
            <div className="workspace-brand-inner">
              <div className="workspace-brand-copy">
                <h1>MedVision AI</h1>
                <p>AI Research and Clinical Report Draft Platform</p>
              </div>
              <WorkspaceHospitals />
            </div>
          </section>
          <nav className="workspace-nav" aria-label="Workspace sections">
            <a href="#patient-history">Overview</a>
            <a href="#analysis">Analyze X-ray</a>
            <a href="#reports">Reports</a>
            <a href="#assistant">AI assistant</a>
          </nav>
          <PatientDashboard patient={patient} showRegistration={false} />
          <UI currentPatient={patient} />
          <ClinicalChat />
        </div>
      )}
    </PatientAuth>
  );
}

export default App;
