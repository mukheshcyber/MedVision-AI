import { useEffect, useState } from "react";

const API = "http://127.0.0.1:8000";

function ReferenceComparison({ result }) {
  const [reference, setReference] = useState(null);
  const [referenceError, setReferenceError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`${API}/api/references`)
      .then(response => {
        if (!response.ok) throw new Error("Reference information is unavailable.");
        return response.json();
      })
      .then(data => { if (active) setReference(data); })
      .catch(() => { if (active) setReferenceError("Could not load the published reference snapshot. The X-ray analysis is still available."); });
    return () => { active = false; };
  }, []);

  const comparison = result.reference_comparison?.items || [];
  const benchmarks = reference?.sources?.find(source => source.metrics && Object.keys(source.metrics).length);

  return (
    <section className="card reference-dashboard">
      <h2>Score and normal-reference comparison</h2>
      <p className="disease-info-intro">This compares model outputs with model-specific operating points and published dataset-level benchmarks. An individual image score is not comparable to sensitivity, specificity, or AUROC.</p>
      <section className="reference-subsection">
        <h3>X-ray analysis score</h3>
        <div className="reference-score-grid">
          {Object.entries(result.findings_scores || {}).sort((a, b) => b[1] - a[1]).map(([label, score]) => {
            const row = comparison.find(item => item.finding === label);
            const status = row?.status || "uncertain";
            return <article className="reference-score-item" key={label}>
              <div className="reference-score-heading"><strong>{label.replaceAll("_", " ")}</strong><span>Model score: {Number(score).toFixed(4)}</span></div>
              <div className="reference-score-track"><span style={{ width: `${Math.max(0, Math.min(100, Number(score) * 100))}%` }} /></div>
              <div className="reference-score-meta">
                <span className={`reference-status status-${status}`}>{status.replace("_", " ")}</span>
                <span>{row?.model_cutoff != null ? `Model cutoff ${Number(row.model_cutoff).toFixed(4)}` : "Cutoff unavailable"}</span>
              </div>
            </article>;
          })}
        </div>
        <p className="warning">A score at or above an operating cutoff is only a model flag. A score below it does not rule out a finding.</p>
      </section>

      <section className="reference-subsection">
        <h3>Normal X-ray reference comparison</h3>
        <p className="disease-info-intro">Typical reference characteristics—not an automated normal diagnosis. The classifier does not directly verify every item.</p>
        <div className="normal-reference-list">
          {(reference?.normal_characteristics || []).map(item => <article key={item.name}>
            <strong>{item.name}</strong><p>{item.description}</p>
            <span>{item.assessment}</span>
            {item.related_findings?.length > 0 && <p className="normal-related-scores">
              Related model scores: {item.related_findings.map(label => `${label.replaceAll("_", " ")} ${result.findings_scores?.[label] == null ? "not returned" : Number(result.findings_scores[label]).toFixed(4)}`).join(" · ")}
            </p>}
          </article>)}
        </div>
      </section>

      <section className="reference-subsection">
        <h3>Published research benchmarks</h3>
        <p className="disease-info-intro">Dataset-level performance from the cited study. These are not MedVision AI performance measurements.</p>
        {benchmarks ? <>
          <p><strong>{benchmarks.model}</strong> on <strong>{benchmarks.dataset}</strong>. {benchmarks.split}</p>
          <div className="reference-table-wrap"><table className="reference-table">
            <thead><tr><th>Finding</th><th>Current model score</th><th>Published AUROC</th><th>Sensitivity</th><th>Specificity</th><th>Precision / Recall</th></tr></thead>
            <tbody>{Object.entries(benchmarks.metrics).map(([label, metrics]) => {
              const score = result.findings_scores?.[label];
              return <tr key={label}><th>{label.replaceAll("_", " ")}</th><td>{score == null ? "—" : Number(score).toFixed(4)}</td><td>{metrics.auroc.toFixed(2)}</td><td>Not listed</td><td>Not listed</td><td>Not listed</td></tr>;
            })}</tbody>
          </table></div>
        </> : <p>Published metrics not available.</p>}
      </section>

      <section className="reference-subsection">
        <h3>Medical reference sources</h3>
        {referenceError && <p className="warning">{referenceError}</p>}
        <p className="disease-info-intro">Snapshot retrieval date: {reference?.retrieved_date || "Loading…"}</p>
        <div className="reference-source-list">{(reference?.sources || []).map(source => <article key={source.name}>
          <div><a href={source.url} target="_blank" rel="noreferrer">{source.name}</a><p>{source.publication}</p></div>
          <span>{source.kind}</span>
        </article>)}</div>
      </section>

      <section className="reference-subsection">
        <h3>Analysis summary</h3>
        <p>{result.status} · {result.model}. The model produced {Object.keys(result.findings_scores || {}).length} finding scores. No published benchmark is used as an individual-patient diagnosis.</p>
        <p className="warning">For educational and research use only. This is not a medical diagnosis; ask a qualified radiologist to interpret the X-ray.</p>
      </section>
    </section>
  );
}

export default ReferenceComparison;
