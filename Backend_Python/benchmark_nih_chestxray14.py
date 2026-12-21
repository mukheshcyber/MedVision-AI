"""Benchmark a saved NIH ChestX-ray14 model on a patient-held-out test fold."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch
from torch.utils.data import DataLoader
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

from train_nih_chestxray14 import LABELS, NIHImages, index_images, load_metadata, make_model, patient_splits


def percentile_interval(values):
    return [float(value) for value in np.percentile(values, [2.5, 97.5])] if values else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-root", required=True, type=Path)
    parser.add_argument("--checkpoint", required=True, type=Path)
    parser.add_argument("--csv", default="Data_Entry_2017_v2020.csv")
    parser.add_argument("--seed", type=int, default=42, help="Must match the training split seed")
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--workers", type=int, default=0)
    parser.add_argument("--bootstrap-samples", type=int, default=200)
    parser.add_argument("--output", type=Path, default=Path("benchmark_results/nih-chestxray14.json"))
    args = parser.parse_args()

    root = args.dataset_root.resolve()
    csv_path = root / args.csv
    if not csv_path.exists() and args.csv == "Data_Entry_2017_v2020.csv":
        csv_path = root / "Data_Entry_2017.csv"
    table = load_metadata(csv_path)
    _, _, test_ids = patient_splits(table, args.seed)
    test_table = table[table["Patient ID"].isin(test_ids)].reset_index(drop=True)
    checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=False)
    if checkpoint.get("pathologies") != LABELS or checkpoint.get("seed") != args.seed:
        raise ValueError("Checkpoint labels or split seed do not match this benchmark")

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = make_model()
    model.load_state_dict(checkpoint["state_dict"])
    model.to(device).eval()
    loader = DataLoader(NIHImages(test_table, index_images(root)), batch_size=args.batch_size,
                        shuffle=False, num_workers=args.workers)
    scores_parts, target_parts = [], []
    with torch.no_grad():
        for images, targets in loader:
            scores_parts.append(torch.sigmoid(model(images.to(device))).cpu().numpy())
            target_parts.append(targets.numpy())
    scores = np.concatenate(scores_parts)
    targets = np.concatenate(target_parts).astype(int)

    per_label, aucs, aps = {}, [], []
    for index, label in enumerate(LABELS):
        truth, prediction = targets[:, index], scores[:, index]
        if len(np.unique(truth)) < 2:
            per_label[label] = {"n": len(truth), "positive_n": int(truth.sum()),
                                "auroc": None, "auprc": None, "brier": None,
                                "sensitivity_at_0_5": None, "specificity_at_0_5": None}
            continue
        binary_prediction = prediction >= 0.5
        positive, negative = truth == 1, truth == 0
        auc = float(roc_auc_score(truth, prediction))
        ap = float(average_precision_score(truth, prediction))
        per_label[label] = {
            "n": len(truth), "positive_n": int(positive.sum()), "auroc": auc, "auprc": ap,
            "brier": float(brier_score_loss(truth, prediction)),
            "sensitivity_at_0_5": float(binary_prediction[positive].mean()),
            "specificity_at_0_5": float((~binary_prediction[negative]).mean())
        }
        aucs.append(auc)
        aps.append(ap)

    patient_ids = test_table["Patient ID"].to_numpy()
    unique_patients = np.unique(patient_ids)
    patient_rows = {patient: np.flatnonzero(patient_ids == patient) for patient in unique_patients}
    rng = np.random.default_rng(args.seed + 1)
    boot_auc, boot_ap = [], []
    for _ in range(args.bootstrap_samples):
        sampled = rng.choice(unique_patients, size=len(unique_patients), replace=True)
        rows = np.concatenate([patient_rows[patient] for patient in sampled])
        current_auc, current_ap = [], []
        for index in range(len(LABELS)):
            truth = targets[rows, index]
            if len(np.unique(truth)) < 2:
                continue
            prediction = scores[rows, index]
            current_auc.append(roc_auc_score(truth, prediction))
            current_ap.append(average_precision_score(truth, prediction))
        if current_auc:
            boot_auc.append(float(np.mean(current_auc)))
            boot_ap.append(float(np.mean(current_ap)))

    result = {
        "dataset": "NIH ChestX-ray14",
        "checkpoint": str(args.checkpoint),
        "patient_split_seed": args.seed,
        "test_patients": int(test_table["Patient ID"].nunique()),
        "test_images": len(test_table),
        "fixed_threshold": 0.5,
        "macro_auroc": float(np.mean(aucs)) if aucs else None,
        "macro_auprc": float(np.mean(aps)) if aps else None,
        "macro_auroc_patient_bootstrap_95_ci": percentile_interval(boot_auc),
        "macro_auprc_patient_bootstrap_95_ci": percentile_interval(boot_ap),
        "per_label": per_label,
        "warning": "Research benchmark on report-derived labels; not a clinical performance or safety validation."
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result, indent=2))
    print(f"Saved benchmark results: {args.output.resolve()}")


if __name__ == "__main__":
    main()
