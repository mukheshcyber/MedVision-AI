import "./App.css";
import UI from "./Component/UI";
import PatientDashboard from "./Component/PatientDashboard";
import ClinicalChat from "./Component/ClinicalChat";

function App() {
  return (
    <div>
      <header>
        <h1>Neural Nexus Team</h1>
      </header>

      <PatientDashboard />
      <UI />
      <ClinicalChat />
    </div>
  );
}

export default App;