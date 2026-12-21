import { useEffect, useMemo, useRef, useState } from "react";

const API = "http://127.0.0.1:8000";

function ExplainabilityGallery({ heatmaps = [], file, reportId }) {
  const [views, setViews] = useState({});
  const [zoom, setZoom] = useState({});
  const [selectedMethod, setSelectedMethod] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const imageFrameRef = useRef(null);
  const originalUrl = useMemo(() => file ? URL.createObjectURL(file) : "", [file]);
  const generated = heatmaps.filter(item => item.status === "generated");
  const unavailable = heatmaps.filter(item => item.status !== "generated");
  const activeItem = generated.find(item => item.method === selectedMethod) || generated[0];

  useEffect(() => {
    const updateFullscreen = () => setIsFullscreen(document.fullscreenElement === imageFrameRef.current);
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  if (!heatmaps.length) return null;

  return <section className="card explainability-section" aria-labelledby="explainability-title">
    <h2 id="explainability-title">AI Explainability – Heatmap Analysis</h2>
    <p className="disease-info-intro">Maps are generated from the model response for <strong>{generated[0]?.finding || unavailable[0]?.finding || "the leading finding"}</strong>. They show relative model influence, not confirmed disease locations or severity. Report ID: {reportId || "saving…"}</p>
    {generated.length > 0 && <>
      <label className="heatmap-method-picker">
        Select a heatmap
        <select value={activeItem?.method || ""} onChange={event => setSelectedMethod(event.target.value)}>
          {generated.map(item => <option value={item.method} key={item.method}>{item.method}</option>)}
        </select>
      </label>
      <div className="explainability-grid single-heatmap-view">
      {[activeItem].filter(Boolean).map(item => {
        const index = generated.indexOf(item);
        const view = views[index] || "overlay";
        const rawImageSrc = view === "original" ? originalUrl : view === "heatmap" ? item.heatmap_url : item.overlay_url;
        const imageSrc = rawImageSrc?.startsWith("/") ? `${API}${rawImageSrc}` : rawImageSrc;
        const fileName = `medvision-${item.method.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}-${item.finding.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}.png`;
        return <article className="explainability-card" key={item.method}>
          <h3>{item.method}</h3>
          <p>{item.explanation}</p>
          <strong>Finding: {item.finding}</strong>
          <div className="explainability-image-frame" ref={imageFrameRef}>
            <img src={imageSrc} alt={`${view} view for ${item.method}, associated with ${item.finding}`} style={{ transform: `scale(${zoom[index] || 1})` }} />
            {isFullscreen && <button type="button" className="fullscreen-exit" onClick={() => document.exitFullscreen?.()}>Exit full screen</button>}
          </div>
          <div className="explainability-actions">
            {[['original', 'View Original Image'], ['heatmap', 'View Heatmap'], ['overlay', 'View Overlay']].map(([key, label]) =>
              <button type="button" className={view === key ? "selected" : ""} key={key} onClick={() => setViews(current => ({ ...current, [index]: key }))}>{label}</button>
            )}
            <button type="button" onClick={() => setZoom(current => ({ ...current, [index]: Math.min(2.5, (current[index] || 1) + .25) }))}>Zoom In</button>
            <button type="button" onClick={() => setZoom(current => ({ ...current, [index]: Math.max(1, (current[index] || 1) - .25) }))}>Zoom Out</button>
            <button type="button" onClick={() => imageFrameRef.current?.requestFullscreen?.()}>Fullscreen</button>
            <a className="explainability-download" href={imageSrc} download={fileName}>Download Visualization</a>
          </div>
        </article>;
      })}
      </div>
    </>}
    {unavailable.length > 0 && <details className="unsupported-heatmaps">
      <summary>Methods unavailable for this model ({unavailable.length})</summary>
      {unavailable.map(item => <p key={item.method}><strong>{item.method}:</strong> {item.reason || "Generation failed for this image."}</p>)}
    </details>}
    <p className="warning">Blue shows lower relative activation; green moderate; yellow higher; red stronger. Intensity does not represent disease severity. Heatmaps are not diagnostic evidence.</p>
  </section>;
}

export default ExplainabilityGallery;
