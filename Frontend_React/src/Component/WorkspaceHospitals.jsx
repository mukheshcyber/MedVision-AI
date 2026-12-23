import { useState } from "react";

function WorkspaceHospitals() {
  const [mapsUrl, setMapsUrl] = useState("https://www.google.com/maps/search/hospitals/");
  const [message, setMessage] = useState("");

  function useMyLocation() {
    setMessage("");
    if (!navigator.geolocation) {
      setMessage("Location isn’t available in this browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setMapsUrl(`https://www.google.com/maps/search/hospitals/@${coords.latitude},${coords.longitude},14z`);
        setMessage("Location ready.");
      },
      () => setMessage("Location wasn’t shared."),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  return (
    <aside className="workspace-hospital-card" aria-labelledby="workspace-hospital-title">
      <h2 id="workspace-hospital-title">Find nearby hospitals</h2>
      <p>Share your location to center a hospital search in Google Maps.</p>
      <div className="workspace-hospital-actions">
        <button type="button" onClick={useMyLocation}>Use my location</button>
        <a href={mapsUrl} target="_blank" rel="noreferrer">Search hospitals in Google Maps</a>
      </div>
      {message && <p className="workspace-hospital-status" role="status">{message}</p>}
    </aside>
  );
}

export default WorkspaceHospitals;
