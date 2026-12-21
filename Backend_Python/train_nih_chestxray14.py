"""Train a patient-split NIH ChestX-ray14 14-label DenseNet research model."""
import argparse
import json
import random
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from torch import nn
from torch.utils.data import DataLoader, Dataset
import torchxrayvision as xrv
from PIL import Image


LABELS = [
    "Atelectasis", "Cardiomegaly", "Effusion", "Infiltration", "Mass", "Nodule",
    "Pneumonia", "Pneumothorax", "Consolidation", "Edema", "Emphysema", "Fibrosis",
    "Pleural_Thickening", "Hernia"
]


def seed_everything(seed):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def load_metadata(csv_path):
    table = pd.read_csv(csv_path)
    required = {"Image Index", "Finding Labels", "Patient ID"}
    missing = required - set(table.columns)
    if missing:
        raise ValueError(f"NIH metadata is missing columns: {sorted(missing)}")
    table["Patient ID"] = table["Patient ID"].astype(str)
    for label in LABELS:
        table[label] = table["Finding Labels"].fillna("").map(
            lambda labels: float(label in labels.split("|"))
        )
    return table


def patient_splits(table, seed):
    patients = table["Patient ID"].unique().copy()
    np.random.default_rng(seed).shuffle(patients)
    train_end = int(len(patients) * 0.70)
    validation_end = int(len(patients) * 0.85)
    train_ids = set(patients[:train_end])
    validation_ids = set(patients[train_end:validation_end])
    test_ids = set(patients[validation_end:])
    return train_ids, validation_ids, test_ids


def index_images(root):
    lookup = {}
    for folder_name in ("images", *[f"images_{index:03d}" for index in range(1, 13)]):
        folder = root / folder_name
        if folder.exists():
            for image_path in folder.glob("*.png"):
                lookup[image_path.name] = image_path
    if not lookup:
        for image_path in root.glob("*.png"):
            lookup[image_path.name] = image_path
    return lookup


class NIHImages(Dataset):
    def __init__(self, table, image_lookup):
        self.table = table.reset_index(drop=True)
        self.image_lookup = image_lookup

    def __len__(self):
        return len(self.table)

    def __getitem__(self, index):
        row = self.table.iloc[index]
        path = self.image_lookup.get(row["Image Index"])
        if path is None:
            raise FileNotFoundError(f"Image not found: {row['Image Index']}")
        with Image.open(path) as source:
            image = source.convert("L")
        array = np.asarray(image, dtype=np.float32)
        array = xrv.datasets.normalize(array, 255)
        array = xrv.datasets.XRayCenterCrop()(array[None, ...])
        array = xrv.datasets.XRayResizer(224)(array)
        tensor = torch.from_numpy(array.copy())
        target = torch.from_numpy(row[LABELS].to_numpy(dtype=np.float32))
        return tensor, target


def make_model():
    model = xrv.models.DenseNet(num_classes=len(LABELS), in_channels=1, apply_sigmoid=False)
    model.pathologies = LABELS
    return model


def run_epoch(model, loader, optimizer, device, pos_weight=None, train=False):
    model.train(train)
    total_loss, total_images = 0.0, 0
    for images, targets in loader:
        images, targets = images.to(device), targets.to(device)
        if train:
            optimizer.zero_grad(set_to_none=True)
        with torch.set_grad_enabled(train):
            logits = model(images)
            loss = nn.functional.binary_cross_entropy_with_logits(
                logits, targets, pos_weight=pos_weight
            )
            if train:
                loss.backward()
                optimizer.step()
        total_loss += float(loss.detach().cpu()) * len(images)
        total_images += len(images)
    return total_loss / max(total_images, 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-root", required=True, type=Path,
                        help="NIH folder containing Data_Entry_2017_v2020.csv and images_001..images_012")
    parser.add_argument("--output", type=Path, default=Path("models/nih_chestxray14_densenet121.pt"))
    parser.add_argument("--epochs", type=int, default=5)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--workers", type=int, default=0)
    parser.add_argument("--learning-rate", type=float, default=1e-4)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    root = args.dataset_root.resolve()
    csv_path = root / "Data_Entry_2017_v2020.csv"
    if not csv_path.exists():
        csv_path = root / "Data_Entry_2017.csv"
    if not csv_path.exists():
        raise SystemExit(f"NIH metadata CSV not found under {root}")

    seed_everything(args.seed)
    table = load_metadata(csv_path)
    train_ids, validation_ids, test_ids = patient_splits(table, args.seed)
    train_table = table[table["Patient ID"].isin(train_ids)].reset_index(drop=True)
    validation_table = table[table["Patient ID"].isin(validation_ids)].reset_index(drop=True)
    image_lookup = index_images(root)
    if not image_lookup:
        raise SystemExit(f"No PNGs found under {root}; extract the NIH image archives first.")
    missing_count = sum(name not in image_lookup for name in table["Image Index"])
    if missing_count:
        raise SystemExit(f"{missing_count} metadata rows have no matching image file.")

    train_targets = train_table[LABELS].to_numpy(dtype=np.float32)
    positives = train_targets.sum(axis=0).clip(min=1)
    negatives = len(train_targets) - positives
    pos_weight = torch.tensor(np.clip(negatives / positives, 1.0, 10.0), dtype=torch.float32)

    train_loader = DataLoader(NIHImages(train_table, image_lookup), batch_size=args.batch_size,
                              shuffle=True, num_workers=args.workers)
    validation_loader = DataLoader(NIHImages(validation_table, image_lookup), batch_size=args.batch_size,
                                   shuffle=False, num_workers=args.workers)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = make_model().to(device)
    pos_weight = pos_weight.to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.learning_rate)

    best_loss, best_state = float("inf"), None
    history = []
    for current_epoch in range(1, args.epochs + 1):
        train_loss = run_epoch(model, train_loader, optimizer, device, pos_weight, train=True)
        validation_loss = run_epoch(model, validation_loader, optimizer, device, pos_weight, train=False)
        history.append({"epoch": current_epoch, "train_bce": train_loss,
                        "internal_validation_bce": validation_loss})
        print(json.dumps(history[-1]))
        if validation_loss < best_loss:
            best_loss = validation_loss
            best_state = {key: value.detach().cpu().clone() for key, value in model.state_dict().items()}

    args.output.parent.mkdir(parents=True, exist_ok=True)
    torch.save({
        "state_dict": best_state,
        "pathologies": LABELS,
        "architecture": "torchxrayvision.DenseNet121",
        "input_resolution": 224,
        "dataset": "NIH ChestX-ray14",
        "seed": args.seed,
        "patient_split_counts": {"train": len(train_ids), "validation": len(validation_ids), "test": len(test_ids)},
        "best_internal_validation_bce": best_loss,
        "history": history
    }, args.output)
    print(f"Saved research checkpoint: {args.output.resolve()}")
    print(json.dumps({"device": str(device), "train_images": len(train_table),
                      "validation_images": len(validation_table), "held_out_test_images": int(table['Patient ID'].isin(test_ids).sum())}))


if __name__ == "__main__":
    main()
