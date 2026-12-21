# CheXpert training and benchmark workflow

This workflow trains a 14-label DenseNet research model from CheXpert and can save it for MedVision's inference service. It is an experimental classifier, not a medical device or a clinically validated diagnostic system.

## Dataset access

Request and download CheXpert from [Stanford AIMI](https://aimi.stanford.edu/datasets/chexpert-chest-x-rays), then read and follow the dataset's current research-use terms. The dataset is not included in this repository. The download contains patient-linked image paths and report-derived labels, including uncertain labels; do not publish the files or outputs that could identify a patient.

Extract the dataset so this folder contains `train.csv`, `valid.csv`, and `train/`, for example `D:\datasets\CheXpert-v1.0\`.

## Train

Install the research dependencies in the backend environment and run training from `Backend_Python`:

```powershell
venv314\Scripts\python.exe -m pip install -r requirements-research.txt
venv314\Scripts\python.exe train_chexpert.py --dataset-root D:\datasets\CheXpert-v1.0 --epochs 5 --batch-size 4
```

The trainer uses the 14 CheXpert observations, frontal images, a patient-level 85/15 internal split, and a masked loss that ignores uncertain labels by default. Choose `--uncertainty-policy zero` or `one` only for a documented comparison. The checkpoint is written to `Backend_Python/models/chexpert_densenet121.pt`; after a backend restart, MedVision loads it automatically. The application then returns the 14 CheXpert labels rather than the previous 18-label model output.

## Benchmark design

1. Keep all images from each patient in one split. Never split individual views from the same patient across training and evaluation.
2. Use the internal patient-held-out split for model selection only.
3. Keep Stanford's `valid.csv` untouched until final evaluation. It is a small radiologist-labeled validation set, not a large external test cohort. Do not repeatedly tune against it.
4. Report per-label AUROC and AUPRC, sample counts and positive counts, Brier score, and sensitivity/specificity at a threshold declared before evaluation. The script reports the fixed 0.5 operating point as a reference, not as a clinically selected threshold.
5. Report macro AUROC/AUPRC with patient-cluster bootstrap 95% intervals. Add a second institution's patient-level test cohort before making generalization claims; evaluate calibration and subgroup performance where permitted and adequately powered.
6. Keep the model checkpoint, split seed, uncertainty policy, package versions, and benchmark JSON together for reproducibility. Compare only checkpoints whose training data do not include the evaluation patients.

Run the benchmark after training:

```powershell
venv314\Scripts\python.exe benchmark_chexpert.py --dataset-root D:\datasets\CheXpert-v1.0 --checkpoint models\chexpert_densenet121.pt --csv valid.csv --output results\chexpert-valid.json
```

The available Stanford benchmark set and its uncertainty-label conventions are described on the [CheXpert competition page](https://stanfordmlgroup.github.io/competitions/chexpert/). The original study used radiologist-labeled held-out studies and compared different ways of handling uncertain labels; this project keeps uncertainty handling explicit rather than treating it as ordinary positive/negative data.

## Current environment limitation

No CheXpert files are present in this project. The local Python environment also has a CPU-only PyTorch build, even though the machine has an NVIDIA GPU. Training was not run. Install a compatible CUDA-enabled PyTorch build and place the dataset in the path above before running the training command. A full CheXpert training run can take substantial time and storage.
