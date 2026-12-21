import { useState } from "react";

const nearbySearch = "https://www.google.com/maps/search/?api=1&query=hospitals+near+me";

function NearbyHospitals({ compact = false }) {
  const [mapUrl, setMapUrl] = useState(nearbySearch);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  function useLocation() {
    if (!navigator.geolocation) {
      setMessage("Location access is unavailable. You can still search Google Maps.");
      return;
    }
    setLoading(true);
    setMessage("Requesting your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const query = encodeURIComponent(`hospitals near ${coords.latitude},${coords.longitude}`);
        setMapUrl(`https://www.google.com/maps/search/?api=1&query=${query}`);
        setMessage("Location ready. Open Google Maps to see nearby hospitals.");
        setLoading(false);
      },
      () => {
        setMapUrl(nearbySearch);
        setMessage("Location wasn’t shared. You can still search hospitals in Google Maps.");
        setLoading(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  return (
    <section className={`nearby-hospitals${compact ? "" : " card"}`} aria-labelledby={compact ? undefined : "home-nearby-title"}>
      <h3 id={compact ? undefined : "home-nearby-title"}>Find nearby hospitals</h3>
      <p>Share your location with your browser to center a hospital search in Google Maps.</p>
      <button type="button" className="location-button" onClick={useLocation} disabled={loading}>
        {loading ? "Finding location…" : "Use my location"}
      </button>
      <a href={mapUrl} target="_blank" rel="noreferrer">
        {message ? "Open Google Maps" : "Search hospitals in Google Maps"}
      </a>
      {message && <p className="location-message" role="status">{message}</p>}
    </section>
  );
}

export default NearbyHospitals;
