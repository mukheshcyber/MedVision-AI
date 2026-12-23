
import torch
import torchxrayvision as xrv
import numpy as np

from PIL import Image
from io import BytesIO

# Load model only once
MODEL = None

def load_ai_model():

    global MODEL

    if MODEL is None:

        print("Loading Chest X-ray AI Model...")

        MODEL = xrv.models.DenseNet(
            weights="densenet121-res224-all"
        )

        MODEL.eval()

        print("AI Model Loaded Successfully!")

    return MODEL

def analyze_xray(image_bytes):

    # Load pretrained model
    model = load_ai_model()

    # Convert uploaded image into grayscale
    image = Image.open(
        BytesIO(image_bytes)
    ).convert("L")

    # Convert image into NumPy array
    image_array = np.asarray(
        image,
        dtype=np.float32
    )

    # Normalize image
    image_array = xrv.datasets.normalize(
        image_array,
        255
    )

    # Add channel dimension
    image_array = image_array[None, ...]

    # # Prepare image
    # transform = torch.nn.Sequential()

    image_array = xrv.datasets.XRayCenterCrop()(
        image_array
    )

    image_array = xrv.datasets.XRayResizer(224)(
        image_array
    )

    # Convert to PyTorch tensor
    image_tensor = torch.from_numpy(
        image_array
    ).unsqueeze(0)

    # Run AI model
    with torch.no_grad():

        predictions = model(image_tensor)

    # Convert results
    scores = predictions[0].cpu().numpy()

    # Map labels and scores
    results = {}

    for label, score in zip(
        model.pathologies,
        scores
    ):

        results[label] = round(
            float(score),
            4
        )

    return results
