# NIH ChestX-ray14 training and benchmark

This pipeline trains MedVision's 14-label DenseNet on NIH ChestX-ray14 and can make the resulting checkpoint active in the app. Outputs are research scores, not diagnoses.

## Get the data

Download the images and `Data_Entry_2017_v2020.csv` from the [NIH Clinical Center ChestX-ray14 collection](https://nihcc.app.box.com/v/ChestXray-NIHCC). The dataset contains 112,120 frontal X-rays from 30,805 patients and uses report-mined labels, which can be noisy. Follow the source's attribution requirements and cite Wang et al., CVPR 2017. The project does not download, redistribute, or include the dataset.

Extract the folders so the dataset root contains the CSV and `images_001` through `images_012`, for example `D:\datasets\NIH-ChestXray14\`.

## Train

Run in `Backend_Python`:

```powershell
venv314\Scripts\python.exe -m pip install -r requirements-research.txt
venv314\Scripts\python.exe train_nih_chestxray14.py --dataset-root D:\datasets\NIH-ChestXray14 --epochs 5 --batch-size 4 --seed 42
```

The 14 labels are the NIH ChestX-ray14 targets. The script creates deterministic 70/15/15 train, validation, and test partitions by patient, uses weighted binary cross-entropy, and chooses the checkpoint by internal validation loss. The held-out test patients are not used during training or checkpoint selection. It saves `models/nih_chestxray14_densenet121.pt`.

After training, restart the backend. The inference service prefers the NIH checkpoint, then the CheXpert checkpoint, and finally the existing TorchXRayVision pretrained model. When active, the API returns NIH's 14 labels instead of the previous model's labels.

## Benchmark

Run the benchmark with the same dataset and seed:

```powershell
venv314\Scripts\python.exe benchmark_nih_chestxray14.py --dataset-root D:\datasets\NIH-ChestXray14 --checkpoint models\nih_chestxray14_densenet121.pt --seed 42 --output benchmark_results\nih14.json
```

The report includes per-label AUROC, AUPRC, Brier score, sensitivity and specificity at a fixed 0.5 reference threshold, positive counts, macro metrics, and patient-cluster bootstrap 95% intervals. The threshold is a benchmark reference, not a clinical operating point. The test labels come from automated report mining, not expert re-reading. Do not describe these numbers as clinical accuracy. For stronger validation, evaluate on an independent hospital cohort with expert-adjudicated labels and pre-specify thresholds. NIH provides bounding boxes for only a subset of images; this classification benchmark does not validate lesion boundaries or the app's attention-map outlines.

## Local run limitation

The NIH files are not present in this workspace. The available Python environment has CPU-only PyTorch; training has not been run. This machine reports an NVIDIA GPU, but its current PyTorch build cannot use it. Obtain and extract the dataset, install a compatible CUDA-enabled PyTorch build, then run the commands above. Full-dataset training may take substantial time and disk space.

Dataset citation: Wang X, Peng Y, Lu L, Lu Z, Bagheri M, Summers RM. *ChestX-ray8: Hospital-scale Chest X-ray Database and Benchmarks on Weakly-Supervised Classification and Localization of Common Thorax Diseases*. CVPR 2017.
