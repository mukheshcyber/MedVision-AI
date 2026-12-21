"""Train a 14-label CheXpert DenseNet research model.

Dataset images must be obtained directly from Stanford under its research-use terms.
"""
import argparse
import json
import random
from pathlib import Path, PurePosixPath

import numpy as np
import pandas as pd
import torch
from torch import nn
from torch.utils.data import DataLoader, Dataset
import torchxrayvision as xrv
from PIL import Image


LABELS = [
    "Atelectasis", "Cardiomegaly", "Consolidation", "Edema",
    "Enlarged Cardiomediastinum", "Fracture", "Lung Lesion", "Lung Opacity",
    "No Finding", "Pleural Effusion", "Pleural Other", "Pneumonia",
    "Pneumothorax", "Support Devices"
]


def seed_everything(seed):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def patient_from_path(path):
    parts = PurePosixPath(str(path).replace("\\", "/")).parts
    return next((part for part in parts if part.startswith("patient")), None)


def resolve_image(root, csv_path):
    parts = PurePosixPath(str(csv_path).replace("\\", "/")).parts
    if parts and parts[0].lower().startswith("chexpert-v"):
        parts = parts[1:]
    return root.joinpath(*parts)


def load_table(root, csv_name):
    table = pd.read_csv(root / csv_name)
    required = {"Path", *LABELS}
    missing = sorted(required - set(table.columns))
    if missing:
        raise ValueError(f"{csv_name} is missing required columns: {missing}")
    table = table[table["Path"].astype(str).str.contains("frontal", case=False)].copy()
    table["patient_id"] = table["Path"].map(patient_from_path)
    table = table[table["patient_id"].notna()]
    return table.reset_index(drop=True)


class CheXpertImages(Dataset):
    def __init__(self, table, root, uncertainty_policy="ignore"):
        self.table = table.reset_index(drop=True)
        self.root = root
        self.policy = uncertainty_policy

    def __len__(self):
        return len(self.table)

    def __getitem__(self, index):
        row = self.table.iloc[index]
        path = resolve_image(self.root, row["Path"])
        with Image.open(path) as source:
            image = source.convert("L")
        image_array = np.asarray(image, dtype=np.float32)
        image_array = xrv.datasets.normalize(image_array, 255)
        image_array = xrv.datasets.XRayCenterCrop()(image_array[None, ...])
        image_array = xrv.datasets.XRayResizer(224)(image_array)
        image_tensor = torch.from_numpy(image_array.copy())

        raw = pd.to_numeric(row[LABELS], errors="coerce").to_numpy(dtype=np.float32)
        known = np.isfinite(raw)
        uncertain = raw == -1
        targets = np.nan_to_num(raw, nan=0.0)
        if self.policy == "ignore":
            known &= ~uncertain
            targets[uncertain] = 0
        elif self.policy == "zero":
            targets[uncertain] = 0
        elif self.policy == "one":
            targets[uncertain] = 1
        else:
            raise ValueError(f"Unknown uncertainty policy: {self.policy}")
        return image_tensor, torch.from_numpy(targets), torch.from_numpy(known.astype(np.float32))


def make_model():
    model = xrv.models.DenseNet(num_classes=len(LABELS), in_channels=1, apply_sigmoid=False)
    model.pathologies = LABELS
    return model


def epoch(model, loader, optimizer, device, train):
    model.train(train)
    loss_total = 0.0
    count_total = 0.0
    for images, targets, mask in loader:
        images, targets, mask = images.to(device), targets.to(device), mask.to(device)
        if train:
            optimizer.zero_grad(set_to_none=True)
        with torch.set_grad_enabled(train):
            logits = model(images)
            loss_items = nn.functional.binary_cross_entropy_with_logits(logits, targets, reduction="none")
            loss = (loss_items * mask).sum() / mask.sum().clamp_min(1)
            if train:
                loss.backward()
                optimizer.step()
        loss_total += float((loss_items.detach() * mask).sum().cpu())
        count_total += float(mask.sum().cpu())
    return loss_total / max(count_total, 1.0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-root", required=True, type=Path,
                        help="Extracted CheXpert-v1.0 directory containing train.csv and train/")
    parser.add_argument("--output", type=Path, default=Path("models/chexpert_densenet121.pt"))
    parser.add_argument("--epochs", type=int, default=5)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--workers", type=int, default=0)
    parser.add_argument("--learning-rate", type=float, default=1e-4)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--uncertainty-policy", choices=("ignore", "zero", "one"), default="ignore")
    args = parser.parse_args()

    root = args.dataset_root.resolve()
    if not (root / "train.csv").exists():
        raise SystemExit(f"Cannot find {root / 'train.csv'}; extract the Stanford dataset first.")
    seed_everything(args.seed)
    table = load_table(root, "train.csv")
    patients = table["patient_id"].unique().copy()
    rng = np.random.default_rng(args.seed)
    rng.shuffle(patients)
    validation_count = max(1, int(round(len(patients) * 0.15)))
    validation_patients = set(patients[:validation_count])
    train_table = table[~table.patient_id.isin(validation_patients)]
    validation_table = table[table.patient_id.isin(validation_patients)]

    train_loader = DataLoader(CheXpertImages(train_table, root, args.uncertainty_policy),
                              batch_size=args.batch_size, shuffle=True, num_workers=args.workers)
    validation_loader = DataLoader(CheXpertImages(validation_table, root, args.uncertainty_policy),
                                  batch_size=args.batch_size, shuffle=False, num_workers=args.workers)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = make_model().to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.learning_rate)

    best_loss = float("inf")
    best_state = None
    history = []
    for current_epoch in range(1, args.epochs + 1):
        train_loss = epoch(model, train_loader, optimizer, device, train=True)
        validation_loss = epoch(model, validation_loader, optimizer, device, train=False)
        history.append({"epoch": current_epoch, "train_masked_bce": train_loss,
                        "internal_validation_masked_bce": validation_loss})
        print(json.dumps(history[-1]))
        if validation_loss < best_loss:
            best_loss = validation_loss
            best_state = {key: value.detach().cpu().clone() for key, value in model.state_dict().items()}

    if best_state is None:
        raise RuntimeError("Training produced no checkpoint")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    torch.save({
        "state_dict": best_state,
        "pathologies": LABELS,
        "architecture": "torchxrayvision.DenseNet121",
        "input_resolution": 224,
        "uncertainty_policy": args.uncertainty_policy,
        "seed": args.seed,
        "best_internal_validation_masked_bce": best_loss,
        "history": history
    }, args.output)
    print(f"Saved research checkpoint: {args.output.resolve()}")
    print(f"Device: {device}; images: {len(train_table)} train, {len(validation_table)} internal validation")


if __name__ == "__main__":
    main()
