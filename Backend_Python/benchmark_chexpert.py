"""Evaluate a saved CheXpert checkpoint on an untouched labeled CSV split."""
import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from torch.utils.data import DataLoader
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

from train_chexpert import LABELS, CheXpertImages, load_table, make_model


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-root", required=True, type=Path)
    parser.add_argument("--checkpoint", required=True, type=Path)
    parser.add_argument("--csv", default="valid.csv", help="Evaluation CSV; keep it untouched during model selection")
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--workers", type=int, default=0)
    parser.add_argument("--output", type=Path, default=Path("benchmark_results.json"))
    parser.add_argument("--bootstrap-samples", type=int, default=200)
    parser.add_argument("--seed", type=int, default=2026)
    args = parser.parse_args()

    root = args.dataset_root.resolve()
    table = load_table(root, args.csv)
    checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=False)
    if checkpoint.get("pathologies") != LABELS:
        raise ValueError("Checkpoint label order does not match this benchmark")

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = make_model()
    model.load_state_dict(checkpoint["state_dict"])
    model.to(device).eval()
    loader = DataLoader(
        CheXpertImages(table, root, uncertainty_policy="ignore"),
        batch_size=args.batch_size,
        shuffle=False,
        num_workers=args.workers
    )

    all_scores, all_targets, all_masks = [], [], []
    with torch.no_grad():
        for images, targets, mask in loader:
            scores = torch.sigmoid(model(images.to(device))).cpu().numpy()
            all_scores.append(scores)
            all_targets.append(targets.numpy())
            all_masks.append(mask.numpy())

    scores = np.concatenate(all_scores)
    targets = np.concatenate(all_targets)
    masks = np.concatenate(all_masks).astype(bool)
    per_label = {}
    aucs, aps = [], []
    for index, label in enumerate(LABELS):
        valid = masks[:, index]
        y_true = targets[valid, index].astype(int)
        y_score = scores[valid, index]
        if len(np.unique(y_true)) < 2:
            per_label[label] = {"n": int(valid.sum()), "auroc": None, "auprc": None,
                                "brier": None, "sensitivity_at_0_5": None,
                                "specificity_at_0_5": None}
            continue
        predicted = y_score >= 0.5
        positives = y_true == 1
        negatives = ~positives
        auc = float(roc_auc_score(y_true, y_score))
        ap = float(average_precision_score(y_true, y_score))
        per_label[label] = {
            "n": int(valid.sum()),
            "positive_n": int(positives.sum()),
            "auroc": auc,
            "auprc": ap,
            "brier": float(brier_score_loss(y_true, y_score)),
            "sensitivity_at_0_5": float(predicted[positives].mean()),
            "specificity_at_0_5": float((~predicted[negatives]).mean())
        }
        aucs.append(auc)
        aps.append(ap)

    patient_ids = table.patient_id.to_numpy()
    unique_patients = np.unique(patient_ids)
    patient_rows = {patient: np.flatnonzero(patient_ids == patient) for patient in unique_patients}
    rng = np.random.default_rng(args.seed)
    bootstrap_auroc, bootstrap_auprc = [], []
    for _ in range(args.bootstrap_samples):
        sampled_patients = rng.choice(unique_patients, size=len(unique_patients), replace=True)
        sampled_rows = np.concatenate([patient_rows[patient] for patient in sampled_patients])
        sample_aucs, sample_aps = [], []
        for index in range(len(LABELS)):
            valid = masks[sampled_rows, index]
            y_true = targets[sampled_rows[valid], index].astype(int)
            if len(np.unique(y_true)) < 2:
                continue
            y_score = scores[sampled_rows[valid], index]
            sample_aucs.append(roc_auc_score(y_true, y_score))
            sample_aps.append(average_precision_score(y_true, y_score))
        if sample_aucs:
            bootstrap_auroc.append(float(np.mean(sample_aucs)))
            bootstrap_auprc.append(float(np.mean(sample_aps)))

    def interval(values):
        return [float(value) for value in np.percentile(values, [2.5, 97.5])] if values else None

    result = {
        "checkpoint": str(args.checkpoint),
        "evaluation_csv": args.csv,
        "patient_count": int(table.patient_id.nunique()),
        "image_count": int(len(table)),
        "threshold_for_sensitivity_specificity": 0.5,
        "macro_auroc": float(np.mean(aucs)) if aucs else None,
        "macro_auprc": float(np.mean(aps)) if aps else None,
        "macro_auroc_patient_bootstrap_95_ci": interval(bootstrap_auroc),
        "macro_auprc_patient_bootstrap_95_ci": interval(bootstrap_auprc),
        "per_label": per_label,
        "warning": "Research benchmark only; not a clinical performance or safety validation."
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result, indent=2))
    print(f"Saved benchmark results: {args.output.resolve()}")


if __name__ == "__main__":
    main()
