
import torch
import torch.nn as nn
import pandas as pd

from pathlib import Path
from PIL import Image
from torch.utils.data import Dataset, DataLoader
from torchvision import models, transforms
from sklearn.metrics import roc_auc_score

LABELS = [
    "Atelectasis",
    "Cardiomegaly",
    "Consolidation",
    "Edema",
    "Pleural Effusion"
]

class ChestDataset(Dataset):
    def __init__(self, csv_file):
        self.df = pd.read_csv(csv_file)
        self.transform = transforms.Compose([
            transforms.Resize((224, 224)),
            transforms.Grayscale(num_output_channels=3),
            transforms.ToTensor()
        ])

    def __len__(self):
        return len(self.df)

    def __getitem__(self, index):
        row = self.df.iloc[index]

        image_path = Path("data") / row["Path"]
        image = Image.open(image_path).convert("RGB")
        image = self.transform(image)

        labels = row[LABELS].fillna(0).replace(-1, 0)
        labels = torch.tensor(
            labels.to_numpy(dtype="float32")
        )

        return image, labels

device = torch.device(
    "cuda" if torch.cuda.is_available() else "cpu"
)

train_data = ChestDataset("data/train.csv")
valid_data = ChestDataset("data/valid.csv")

train_loader = DataLoader(
    train_data, batch_size=8, shuffle=True
)

valid_loader = DataLoader(
    valid_data, batch_size=8
)

model = models.densenet121(
    weights=models.DenseNet121_Weights.DEFAULT
)

model.classifier = nn.Linear(
    model.classifier.in_features, len(LABELS)
)

model = model.to(device)

criterion = nn.BCEWithLogitsLoss()
optimizer = torch.optim.Adam(
    model.parameters(), lr=0.0001
)

for epoch in range(3):

    model.train()
    total_loss = 0

    for images, labels in train_loader:

        images = images.to(device)
        labels = labels.to(device)

        optimizer.zero_grad()

        outputs = model(images)
        loss = criterion(outputs, labels)

        loss.backward()
        optimizer.step()

        total_loss += loss.item()

    print(
        f"Epoch {epoch + 1}: "
        f"Loss = {total_loss / len(train_loader):.4f}"
    )

torch.save(model.state_dict(), "models/chexpert.pth")

print("Training completed!")