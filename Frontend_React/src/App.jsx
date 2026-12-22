import "./App.css";
import PatientAuth from "./Component/PatientAuth";
import UI from "./Component/UI";
import PatientDashboard from "./Component/PatientDashboard";
import ClinicalChat from "./Component/ClinicalChat";
import NearbyHospitals from "./Component/NearbyHospitals";

function App() {
  return (
    <PatientAuth>
      {({ patient, logout }) => (
        <div className="home-page">
          <header className="workspace-header">
            <div>
              <p>Signed in as {patient.name} · {patient.patient_id}</p>
            </div>
            <button onClick={logout}>Sign out</button>
          </header>
          <header className="home-medvision-banner">
            <div className="home-medvision-title">
              <h1>MedVision AI</h1>
              <p>AI Research and Clinical Report Draft Platform</p>
            </div>
            <NearbyHospitals compact />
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


