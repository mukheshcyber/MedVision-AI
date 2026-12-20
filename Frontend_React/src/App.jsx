import "./App.css";
import UI from "./Component/UI";
import PatientDashboard from "./Component/PatientDashboard";

function App() {
  return (
    <div>
      <header>
        <h1>Neural Nexus Team</h1>
      </header>

      <PatientDashboard />
      <UI />
    </div>
  );
}

export default App;