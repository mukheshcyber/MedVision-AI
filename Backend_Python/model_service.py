
import torch
import torch.nn.functional as F
import torchxrayvision as xrv
import numpy as np
import threading
import os
from pathlib import Path

from PIL import Image
from io import BytesIO
import base64

# Load model only once
MODEL = None
MODEL_LOCK = threading.RLock()
torch.set_num_threads(max(1, min(4, os.cpu_count() or 1)))
RESIZER = xrv.datasets.XRayResizer(224)
CENTER_CROP = xrv.datasets.XRayCenterCrop()
TRAINED_CHECKPOINTS = [
    Path(__file__).parent / "models" / "nih_chestxray14_densenet121.pt",
    Path(__file__).parent / "models" / "chexpert_densenet121.pt"
]

def load_ai_model():
    global MODEL
    with MODEL_LOCK:
        if MODEL is None:
            print("Loading Chest X-ray AI Model...")
            trained_checkpoint = next((path for path in TRAINED_CHECKPOINTS if path.exists()), None)
            if trained_checkpoint:
                checkpoint = torch.load(trained_checkpoint, map_location="cpu", weights_only=False)
                pathologies = checkpoint["pathologies"]
                MODEL = xrv.models.DenseNet(
                    num_classes=len(pathologies), in_channels=1, apply_sigmoid=True
                )
                MODEL.load_state_dict(checkpoint["state_dict"])
                MODEL.pathologies = pathologies
                print(f"Loaded local {checkpoint.get('dataset', 'trained')} research checkpoint: {trained_checkpoint}")
            else:
                MODEL = xrv.models.DenseNet(weights="densenet121-res224-all")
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

    image_array = CENTER_CROP(image_array)

    image_array = RESIZER(image_array)

    # Convert to PyTorch tensor
    image_tensor = torch.from_numpy(
        image_array
    ).unsqueeze(0)

    # Run AI model
    with MODEL_LOCK, torch.inference_mode():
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


def get_reference_cutoffs():
    """Return XRV published operating points only when using its pretrained weights.

    XRV normalizes each published operating point to 0.5 in model output space.
    Locally trained checkpoints do not inherit those calibration values.
    """
    if MODEL is not None and hasattr(MODEL, "op_threshs"):
        return {label: 0.5 for label in MODEL.pathologies}
    return {}


def generate_xray_heatmap(image_bytes, pathology):
    """Create an exploratory Grad-CAM overlay for one model output label."""
    model = load_ai_model()
    if pathology not in model.pathologies:
        raise ValueError("Unknown X-ray finding label")

    image = Image.open(BytesIO(image_bytes)).convert("L")
    original_width, original_height = image.size
    crop_size = min(original_width, original_height)
    left = original_width // 2 - crop_size // 2
    top = original_height // 2 - crop_size // 2
    cropped = image.crop((left, top, left + crop_size, top + crop_size))

    image_array = np.asarray(cropped, dtype=np.float32)
    image_array = xrv.datasets.normalize(image_array, 255)
    image_array = image_array[None, ...]
    image_array = RESIZER(image_array)
    image_tensor = torch.from_numpy(image_array).unsqueeze(0)

    captured = {}

    def capture_activation(_module, _inputs, output):
        output.retain_grad()
        captured["activation"] = output

    with MODEL_LOCK:
        hook = model.features.denseblock4.register_forward_hook(capture_activation)
        try:
            model.zero_grad(set_to_none=True)
            predictions = model(image_tensor)
            class_index = model.pathologies.index(pathology)
            predictions[0, class_index].backward()
            activations = captured["activation"].detach()
            gradients = captured["activation"].grad.detach()
            weights = gradients.mean(dim=(2, 3), keepdim=True)
            cam = torch.relu((weights * activations).sum(dim=1, keepdim=True))
            cam = F.interpolate(cam, size=(224, 224), mode="bilinear", align_corners=False)[0, 0]
            cam = cam.cpu().numpy()
        finally:
            hook.remove()
            model.zero_grad(set_to_none=True)

    cam -= cam.min()
    maximum = float(cam.max())
    if maximum > 0:
        cam /= maximum

    # Color the model's coarse attention map and blend it into the same
    # centered square crop used for inference, preserving the full image frame.
    heat = Image.fromarray(np.uint8(np.clip(cam * 255, 0, 255))).resize(
        (crop_size, crop_size), Image.Resampling.BILINEAR
    )
    heat_values = np.asarray(heat, dtype=np.float32) / 255.0
    red = np.clip(1.5 - np.abs(4 * heat_values - 3), 0, 1)
    green = np.clip(1.5 - np.abs(4 * heat_values - 2), 0, 1)
    blue = np.clip(1.5 - np.abs(4 * heat_values - 1), 0, 1)
    alpha = np.uint8(np.clip((heat_values - 0.12) / 0.88, 0, 1) * 155)
    rgba = np.stack((red * 255, green * 255, blue * 255, alpha), axis=-1).astype(np.uint8)

    # Add a contour around high relative attention. This traces the model map,
    # not an anatomical lesion boundary.
    attention_mask = heat_values >= 0.55
    padded = np.pad(attention_mask, 1, mode="constant", constant_values=False)
    eroded = np.ones_like(attention_mask, dtype=bool)
    for row_offset in range(3):
        for col_offset in range(3):
            eroded &= padded[row_offset:row_offset + crop_size, col_offset:col_offset + crop_size]
    outline = attention_mask & ~eroded
    rgba[outline] = (255, 255, 255, 245)

    heat_layer = Image.fromarray(rgba, mode="RGBA")

    result = image.convert("RGB")
    crop = result.crop((left, top, left + crop_size, top + crop_size)).convert("RGBA")
    crop.alpha_composite(heat_layer)
    result.paste(crop.convert("RGB"), (left, top))
    result.thumbnail((1200, 1200), Image.Resampling.LANCZOS)

    buffer = BytesIO()
    result.save(buffer, format="PNG", optimize=True)
    buffer.seek(0)
    return buffer


def generate_explainability_maps(image_bytes, pathology):
    """Generate real model-derived CAM, CAM++, saliency, IG, and occlusion maps.

    DenseNet has no attention module, and its functional ReLUs prevent a true
    Guided Backprop implementation without changing the model, so those methods
    are explicitly returned as unsupported.
    """
    model = load_ai_model()
    if pathology not in model.pathologies:
        raise ValueError("Unknown X-ray finding label")

    image = Image.open(BytesIO(image_bytes)).convert("L")
    width, height = image.size
    crop_size = min(width, height)
    left, top = (width - crop_size) // 2, (height - crop_size) // 2
    cropped = image.crop((left, top, left + crop_size, top + crop_size))
    array = np.asarray(cropped, dtype=np.float32)
    normalized = xrv.datasets.normalize(array, 255)[None, ...]
    normalized = RESIZER(normalized)
    input_tensor = torch.from_numpy(normalized).unsqueeze(0).requires_grad_(True)
    class_index = model.pathologies.index(pathology)
    activations = {}

    def capture(_module, _inputs, output):
        output.retain_grad()
        activations["value"] = output

    maps = {}
    with MODEL_LOCK:
        hook = model.features.denseblock4.register_forward_hook(capture)
        try:
            model.zero_grad(set_to_none=True)
            prediction = model(input_tensor)[0, class_index]
            gradient = torch.autograd.grad(prediction, activations["value"], retain_graph=True)[0]
            feature = activations["value"]

            # Grad-CAM.
            weights = gradient.mean(dim=(2, 3), keepdim=True)
            cam = torch.relu((weights * feature).sum(dim=1, keepdim=True))
            maps["Grad-CAM"] = F.interpolate(cam, size=(224, 224), mode="bilinear", align_corners=False)[0, 0].detach()

            # Grad-CAM++ using positive second/third derivatives.
            grad2 = gradient.pow(2)
            grad3 = gradient.pow(3)
            denominator = 2 * grad2 + (feature * grad3).sum(dim=(2, 3), keepdim=True)
            alpha = grad2 / (denominator + 1e-8)
            positive_grad = torch.relu(torch.exp(prediction.detach()) * gradient)
            campp_weights = (alpha * positive_grad).sum(dim=(2, 3), keepdim=True)
            campp = torch.relu((campp_weights * feature).sum(dim=1, keepdim=True))
            maps["Grad-CAM++"] = F.interpolate(campp, size=(224, 224), mode="bilinear", align_corners=False)[0, 0].detach()

            # Input saliency.
            input_gradient = torch.autograd.grad(prediction, input_tensor, retain_graph=False)[0].detach()[0, 0]
            maps["Saliency"] = F.interpolate(input_gradient.abs()[None, None], size=(224, 224), mode="bilinear", align_corners=False)[0, 0]
        finally:
            hook.remove()
            model.zero_grad(set_to_none=True)

        # Integrated Gradients, batched to reduce model calls.
        steps = 12
        alphas = torch.linspace(1 / steps, 1, steps).view(steps, 1, 1, 1)
        ig_inputs = (input_tensor.detach() * alphas).requires_grad_(True)
        ig_scores = model(ig_inputs)[:, class_index]
        ig_gradients = torch.autograd.grad(ig_scores.sum(), ig_inputs)[0]
        ig = (input_tensor.detach()[0] * ig_gradients.mean(dim=0)).abs().sum(dim=0)
        maps["Integrated Gradients"] = F.interpolate(ig[None, None], size=(224, 224), mode="bilinear", align_corners=False)[0, 0].detach()

        # Occlusion sensitivity: change in target score after covering 16 patches.
        with torch.inference_mode():
            baseline_score = float(model(input_tensor.detach())[0, class_index])
            patch, stride = 56, 56
            locations = [(y, x) for y in range(0, 224 - patch + 1, stride) for x in range(0, 224 - patch + 1, stride)]
            occluded = input_tensor.detach().repeat(len(locations), 1, 1, 1)
            for index, (y, x) in enumerate(locations):
                occluded[index, :, y:y + patch, x:x + patch] = 0
            changes = baseline_score - model(occluded)[:, class_index]
            occ_map = torch.zeros((224, 224), dtype=torch.float32)
            for change, (y, x) in zip(changes, locations):
                occ_map[y:y + patch, x:x + patch] += change
            maps["Occlusion Sensitivity"] = F.interpolate(occ_map[None, None], size=(224, 224), mode="bilinear", align_corners=False)[0, 0]

    outputs = []
    descriptions = {
        "Grad-CAM": "Coarse regions that influenced this finding score.",
        "Grad-CAM++": "Class-specific activation localization; not a disease boundary.",
        "Saliency": "Pixels with stronger input-gradient influence on the score.",
        "Integrated Gradients": "Accumulated pixel contributions from a neutral baseline to this image.",
        "Occlusion Sensitivity": "Score changes when coarse image patches are masked."
    }
    for name, tensor_map in maps.items():
        values = tensor_map.cpu().numpy().astype(np.float32)
        values = np.maximum(values, 0)
        maximum = float(values.max())
        if maximum > 0:
            values /= maximum
        # Lift subtle activation values for visibility without changing their
        # spatial pattern or treating them as disease severity.
        values = np.power(values, 0.7)
        crop_map = Image.fromarray(np.uint8(np.clip(values * 255, 0, 255))).resize((crop_size, crop_size), Image.Resampling.BICUBIC)
        canvas = Image.new("L", (width, height), 0)
        canvas.paste(crop_map, (left, top))
        heat_values = np.asarray(canvas, dtype=np.float32) / 255.0
        # Blue -> green -> yellow -> red scale.
        stops = np.array([[0, 70, 255], [0, 220, 100], [255, 235, 0], [255, 30, 0]], dtype=np.float32)
        position = heat_values * 3
        lo = np.floor(position).astype(int).clip(0, 2)
        fraction = (position - lo)[..., None]
        rgb = stops[lo] * (1 - fraction) + stops[lo + 1] * fraction
        # The standalone heatmap is opaque within the analyzed crop so low
        # activations remain visible against the dark UI. The separate overlay
        # retains a lighter activation-dependent opacity over the X-ray.
        heat_alpha = np.zeros((height, width), dtype=np.uint8)
        heat_alpha[top:top + crop_size, left:left + crop_size] = 255
        heat_image = Image.fromarray(np.dstack((rgb.astype(np.uint8), heat_alpha)), "RGBA")
        overlay_alpha = np.uint8(np.clip(heat_values * 190, 0, 190))
        overlay_map = Image.fromarray(np.dstack((rgb.astype(np.uint8), overlay_alpha)), "RGBA")
        original = image.convert("RGB").convert("RGBA")
        overlay = Image.alpha_composite(original, overlay_map).convert("RGB")

        def as_data_url(pil_image):
            stream = BytesIO()
            pil_image.save(stream, format="PNG", optimize=True)
            return "data:image/png;base64," + base64.b64encode(stream.getvalue()).decode("ascii")

        outputs.append({
            "method": name,
            "finding": pathology,
            "explanation": descriptions[name],
            "heatmap_url": as_data_url(heat_image),
            "overlay_url": as_data_url(overlay),
            "status": "generated"
        })

    outputs.extend([
        {"method": "Guided Grad-CAM", "finding": pathology, "status": "unsupported", "reason": "This DenseNet implementation uses functional ReLU operations, so guided-backpropagation hooks are not available without modifying the model."},
        {"method": "Attention Map", "finding": pathology, "status": "unsupported", "reason": "The existing DenseNet has no explicit attention layers."}
    ])
    return outputs
