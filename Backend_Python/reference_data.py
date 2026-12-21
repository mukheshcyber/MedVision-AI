"""Curated, source-attributed chest X-ray benchmark snapshot.

Image-level model scores are deliberately kept separate from these dataset-level
metrics. Missing benchmark metrics remain null rather than being estimated.
"""

RETRIEVED_DATE = "2026-12-21"

REFERENCE_SOURCES = [
    {
        "name": "TorchXRayVision benchmark: NIH ChestX-ray14",
        "kind": "Published model benchmark",
        "url": "https://github.com/mlmed/torchxrayvision/blob/main/BENCHMARKS.md",
        "publication": "TorchXRayVision benchmark results, updated 2023-07-23",
        "retrieved_date": RETRIEVED_DATE,
        "model": "XRV-DenseNet121-densenet121-res224-all",
        "dataset": "NIH ChestX-ray14",
        "split": "Benchmark reports AUC on 20% of the dataset; use the source for split details.",
        "metrics": {
            "Atelectasis": {"auroc": 0.76},
            "Cardiomegaly": {"auroc": 0.88},
            "Consolidation": {"auroc": 0.77},
            "Edema": {"auroc": 0.85},
            "Effusion": {"auroc": 0.85},
            "Emphysema": {"auroc": 0.73},
            "Fibrosis": {"auroc": 0.72},
            "Hernia": {"auroc": 0.91},
            "Infiltration": {"auroc": 0.68},
            "Mass": {"auroc": 0.80},
            "Nodule": {"auroc": 0.69},
            "Pleural_Thickening": {"auroc": 0.74},
            "Pneumonia": {"auroc": 0.71},
            "Pneumothorax": {"auroc": 0.75}
        }
    },
    {
        "name": "NIH ChestX-ray14 dataset",
        "kind": "Dataset reference",
        "url": "https://nihcc.app.box.com/v/ChestXray-Nihcc",
        "publication": "Wang et al., ChestX-ray8 / ChestX-ray14, 2017",
        "retrieved_date": RETRIEVED_DATE,
        "metrics": {}
    },
    {
        "name": "CheXpert",
        "kind": "Dataset and expert-comparison reference",
        "url": "https://stanfordmlgroup.github.io/competitions/chexpert/",
        "publication": "Irvin et al., CheXpert: A Large Chest Radiograph Dataset with Uncertainty Labels and Expert Comparison, AAAI 2019",
        "retrieved_date": RETRIEVED_DATE,
        "metrics": {}
    },
    {
        "name": "MIMIC-CXR",
        "kind": "Dataset reference",
        "url": "https://physionet.org/content/mimic-cxr/2.1.0/",
        "publication": "Johnson et al., MIMIC-CXR, Scientific Data 2019",
        "retrieved_date": RETRIEVED_DATE,
        "metrics": {}
    },
    {
        "name": "RSNA Pneumonia Detection Challenge",
        "kind": "Dataset and challenge reference",
        "url": "https://www.kaggle.com/c/rsna-pneumonia-detection-challenge",
        "publication": "RSNA Pneumonia Detection Challenge",
        "retrieved_date": RETRIEVED_DATE,
        "metrics": {}
    }
]


def get_reference_snapshot():
    return {
        "retrieved_date": RETRIEVED_DATE,
        "sources": REFERENCE_SOURCES,
        "metric_policy": "Only values explicitly published for the named model, dataset, and metric are included. Missing sensitivity, specificity, precision, and recall are null/unavailable.",
        "normal_characteristics": [
            {"name": "Lung fields", "description": "Typically appear clear, without an obvious focal opacity.", "assessment": "Reference checklist only; model scores are indirect cues and cannot confirm clear lungs.", "related_findings": ["Lung Opacity", "Infiltration", "Atelectasis", "Edema", "Mass", "Nodule"]},
            {"name": "Cardiac silhouette", "description": "Typically within expected size for the view and patient positioning.", "assessment": "Cardiomegaly and enlarged-cardiomediastinum scores are indirect cues, not a normality test.", "related_findings": ["Cardiomegaly", "Enlarged Cardiomediastinum"]},
            {"name": "Pleural spaces", "description": "No visible pleural effusion or pneumothorax.", "assessment": "Related model labels are indirect cues; a low score does not rule these out.", "related_findings": ["Effusion", "Pleural Effusion", "Pneumothorax"]},
            {"name": "Focal air-space opacity", "description": "No obvious focal consolidation.", "assessment": "Consolidation and lung-opacity scores are indirect cues, not a radiologist read.", "related_findings": ["Consolidation", "Lung Opacity", "Pneumonia"]},
            {"name": "Thoracic structures", "description": "Major structures are in expected position for the image and projection.", "assessment": "Not directly evaluated by this classifier.", "related_findings": []}
        ]
    }
