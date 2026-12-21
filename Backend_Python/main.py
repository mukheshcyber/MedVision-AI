
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool

from PIL import Image, UnidentifiedImageError
from io import BytesIO

from model_service import analyze_xray, generate_xray_heatmap, generate_explainability_maps, get_reference_cutoffs
from reference_data import get_reference_snapshot

from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles

from report_models import ReportRequest, ReportDraftSave, ReviewRequest
from llm_service import generate_report
from pdf_service import create_pdf

import uuid
import json
import hashlib
import hmac
import base64
import re
from pathlib import Path
from datetime import date

from fastapi import Depends, Form
from sqlalchemy.orm import Session

from database import (
    get_db, Patient, Scan, Report
)

from database_models import (
    PatientCreate, PatientLogin, ScanCreate
)

from chat_models import ChatRequest
from chat_service import normal_chat, report_chat


app = FastAPI(title="MedVision AI API")
HEATMAP_DIR = Path(__file__).parent / "generated_heatmaps"
HEATMAP_DIR.mkdir(exist_ok=True)
app.mount("/media/heatmaps", StaticFiles(directory=str(HEATMAP_DIR)), name="heatmaps")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def home():

    return {
        "message": "Welcome to MedVision AI"
    }

@app.get("/api/health")
def health():

    return {
        "status": "Backend Running Successfully"
    }

@app.get("/api/references")
def get_medical_references():
    """Return a dated, source-attributed snapshot of published references."""
    return get_reference_snapshot()

@app.post("/api/references/compare")
def compare_analysis_to_references(payload: dict):
    scores = payload.get("findings_scores", {})
    if not isinstance(scores, dict):
        raise HTTPException(status_code=400, detail="findings_scores must be an object")
    cutoffs = get_reference_cutoffs()
    items = []
    for label, raw_score in scores.items():
        try:
            score = float(raw_score)
        except (TypeError, ValueError):
            score = None
        cutoff = cutoffs.get(label)
        if score is None or cutoff is None:
            status = "uncertain"
            comparison = "No validated operating cutoff is available for this model label."
        else:
            status = "detected" if score >= cutoff else "not_detected"
            comparison = "Compared with the published model operating point; this is not a diagnosis."
        items.append({
            "finding": label,
            "model_score": score,
            "model_cutoff": cutoff,
            "status": status,
            "comparison": comparison
        })
    return {
        "items": items,
        "interpretation": "Status is relative to the active model's operating point only. It does not mean a disease is present or absent.",
        "reference_sources": [source["url"] for source in get_reference_snapshot()["sources"]]
    }

@app.post("/api/analyze")
async def analyze(file: UploadFile = File(...)):

    allowed_types = [
        "image/jpeg",
        "image/png"
    ]

    if file.content_type not in allowed_types:

        raise HTTPException(
            status_code=400,
            detail="Upload JPG or PNG only"
        )

    image_bytes = await file.read()

    if len(image_bytes) > 10 * 1024 * 1024:

        raise HTTPException(
            status_code=413,
            detail="Image must be under 10 MB"
        )

    try:

        image = Image.open(
            BytesIO(image_bytes)
        )

        image.verify()

    except (UnidentifiedImageError, OSError):

        raise HTTPException(
            status_code=400,
            detail="Invalid image file"
        )

    try:

        results = await run_in_threadpool(
            analyze_xray,
            image_bytes
        )
        analysis_id = uuid.uuid4().hex
        top_finding = max(results, key=results.get) if results else None
        try:
            heatmaps = await run_in_threadpool(generate_explainability_maps, image_bytes, top_finding) if top_finding else []
            for item in heatmaps:
                if item.get("status") != "generated":
                    continue
                safe_method = re.sub(r"[^a-z0-9]+", "-", item["method"].lower()).strip("-")
                for field, suffix in (("heatmap_url", "heatmap.png"), ("overlay_url", "overlay.png")):
                    encoded = item.pop(field)
                    image_data = base64.b64decode(encoded.split(",", 1)[1])
                    filename = f"{safe_method}-{suffix}"
                    (HEATMAP_DIR / analysis_id).mkdir(exist_ok=True)
                    (HEATMAP_DIR / analysis_id / filename).write_bytes(image_data)
                    item[field] = f"/media/heatmaps/{analysis_id}/{filename}"
        except Exception as heatmap_error:
            print("Explainability generation error:", type(heatmap_error).__name__)
            heatmaps = [{"method": "Explainability maps", "finding": top_finding, "status": "failed", "reason": "Unable to generate explanation maps for this image."}]

        return {
            "project": "MedVision AI",

            "status": "Research analysis completed",

            "model": "DenseNet121",

            "findings_scores": results,

            "analysis_id": analysis_id,

            "report_id": None,

            "heatmap_finding": top_finding,

            "heatmaps": heatmaps,

            "reference_cutoffs": get_reference_cutoffs(),

            "reference_comparison": compare_analysis_to_references({"findings_scores": results}),

            "reference_cutoff_source": "TorchXRayVision published operating points; normalized to 0.5 for this pretrained model",

            "warning": (
                "This computer tool may flag patterns for a doctor to review. "
                "Its scores are not the chance of having a disease and are not a diagnosis."
            )
        }

    except HTTPException:
        raise

    except Exception as error:

        print("AI Model Error:", str(error))

        raise HTTPException(
            status_code=500,
            detail="AI model processing failed. Check backend logs."
        )


@app.post("/api/analyze/heatmap")
async def analyze_heatmap(
    file: UploadFile = File(...),
    pathology: str = Form(...)
):
    if file.content_type not in ("image/jpeg", "image/png"):
        raise HTTPException(status_code=400, detail="Upload a JPG or PNG X-ray image")
    image_bytes = await file.read()
    if len(image_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image must be under 10 MB")
    try:
        image = Image.open(BytesIO(image_bytes))
        image.verify()
        heatmap = await run_in_threadpool(generate_xray_heatmap, image_bytes, pathology)
        return StreamingResponse(
            heatmap,
            media_type="image/png",
            headers={"X-Heatmap-Label": pathology, "Cache-Control": "no-store"}
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=400, detail="Invalid image file")
    except Exception as error:
        print("X-ray heat map error:", str(error))
        raise HTTPException(status_code=500, detail="Unable to generate the X-ray heat map")
        

@app.post("/api/reports/draft")
async def create_report_draft(data: ReportRequest):

    try:

        if len(data.findings_scores) > 100:
            raise HTTPException(
                status_code=400,
                detail="Too many model output labels"
            )

        for label, score in data.findings_scores.items():

            if not isinstance(label, str) or len(label) > 100:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid model output label"
                )

            if (
                isinstance(score, bool)
                or not isinstance(score, (int, float))
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Invalid model score"
                )

            if not 0 <= score <= 1:
                raise HTTPException(
                    status_code=400,
                    detail="Score must be between 0 and 1"
                )

        try:
            report = await run_in_threadpool(
                generate_report,
                data.findings_scores,
                data.patient_id,
                data.scan_date
            )
            report["generation_mode"] = "ai"
        except Exception as error:
            # Keep report drafting available when the external language model is
            # offline, rate-limited, misconfigured, or returns an invalid response.
            print("Report model failed; returning educational template:", type(error).__name__)
            report = {
                "title": "MedVision AI Educational X-ray Report",
                "findings": [
                    f"The computer flagged {label.replace('_', ' ')} with an X-ray score of {float(score):.4f}. "
                    "This score is not a chance of disease and does not confirm a diagnosis."
                    for label, score in data.findings_scores.items()
                ] or ["No model findings were provided for this report."],
                "impression": (
                    "This system does not provide a diagnosis. A qualified radiologist should review "
                    "the original X-ray and the relevant clinical context."
                ),
                "limitations": (
                    "Model scores are not probabilities or diagnoses. This educational draft may be "
                    "incomplete and cannot replace review by a qualified health professional."
                ),
                "review_status": "Needs qualified review",
                "generation_mode": "template"
            }

        return {
            "status": "Draft generated",
            "report": report
        }

    except HTTPException:
        raise

    except Exception as error:

        print("Report Error:", str(error))

        raise HTTPException(
            status_code=500,
            detail="Report generation failed"
        )


@app.post("/api/reports/drafts/save")
def save_report_draft(data: ReportDraftSave, db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.patient_id == data.patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    if not data.title.strip() or not data.findings.strip() or not data.impression.strip():
        raise HTTPException(status_code=400, detail="Title, findings, and impression are required")

    try:
        if data.draft_id:
            report = db.query(Report).filter(
                Report.id == data.draft_id,
                Report.patient_id == data.patient_id,
                Report.status == "draft"
            ).first()
            if not report:
                raise HTTPException(status_code=404, detail="Draft not found")
        else:
            report = Report(patient_id=data.patient_id, status="draft")
            db.add(report)

        report.scan_date = data.scan_date
        report.title = data.title.strip()
        report.findings = data.findings.strip()
        report.impression = data.impression.strip()
        report.limitations = data.limitations.strip()
        report.reviewer_name = None
        db.commit()
        db.refresh(report)
        return {"status": "Draft saved", "draft_id": report.id}
    except HTTPException:
        db.rollback()
        raise
    except Exception as error:
        db.rollback()
        print("Draft Save Error:", str(error))
        raise HTTPException(status_code=500, detail="Unable to save report draft")


# @app.post("/api/reports/pdf")
# def download_report_pdf(report: ReviewRequest):

#     try:

#         if not report.reviewer_name.strip():
#             raise HTTPException(
#                 status_code=400,
#                 detail="Reviewer name is required"
#             )

#         if not report.findings.strip():
#             raise HTTPException(
#                 status_code=400,
#                 detail="Findings cannot be empty"
#             )

#         if not report.impression.strip():
#             raise HTTPException(
#                 status_code=400,
#                 detail="Impression cannot be empty"
#             )

#         pdf_buffer = create_pdf(report)

#         return StreamingResponse(
#             pdf_buffer,
#             media_type="application/pdf",
#             headers={
#                 "Content-Disposition":
#                 "attachment; filename=MedVision_Report.pdf"
#             }
#         )

#     except HTTPException:
#         raise

#     except Exception as error:

#         print("PDF Error:", str(error))

#         raise HTTPException(
#             status_code=500,
#             detail="PDF generation failed"
#         )


@app.post("/api/reports/pdf")
def download_report_pdf(
    report: ReviewRequest,
    db: Session = Depends(get_db)
):
    try:
        # Check whether patient exists
        patient = db.query(Patient).filter(
            Patient.patient_id == report.patient_id
        ).first()

        if not patient:
            raise HTTPException(
                status_code=404,
                detail="Patient not found"
            )

        # Validate report
        if not report.reviewer_name.strip():
            raise HTTPException(
                status_code=400,
                detail="Reviewer name is required"
            )

        if not report.findings.strip():
            raise HTTPException(
                status_code=400,
                detail="Findings cannot be empty"
            )

        if not report.impression.strip():
            raise HTTPException(
                status_code=400,
                detail="Impression cannot be empty"
            )

        # Generate PDF first
        pdf_buffer = create_pdf(report)

        # Finalize the saved draft, or create a report if no draft was saved.
        saved_report = None
        if report.draft_id:
            saved_report = db.query(Report).filter(
                Report.id == report.draft_id,
                Report.patient_id == report.patient_id,
                Report.status == "draft"
            ).first()
            if not saved_report:
                raise HTTPException(status_code=404, detail="Saved draft not found")
        if saved_report is None:
            saved_report = Report(patient_id=report.patient_id)
            db.add(saved_report)
        saved_report.scan_date = report.scan_date
        saved_report.title = report.title
        saved_report.findings = report.findings
        saved_report.impression = report.impression
        saved_report.limitations = report.limitations
        saved_report.reviewer_name = report.reviewer_name
        saved_report.status = "reviewed"
        db.commit()

        return StreamingResponse(
            pdf_buffer,
            media_type="application/pdf",
            headers={
                "Content-Disposition":
                "attachment; filename=MedVision_Report.pdf"
            }
        )

    except HTTPException:
        raise

    except Exception as error:
        db.rollback()
        print("PDF Error:", str(error))

        raise HTTPException(
            status_code=500,
            detail="PDF generation failed"
        )

@app.post("/api/patients/register")
def register_patient(
    data: PatientCreate,
    db: Session = Depends(get_db)
):
    patient_id = "MV-" + uuid.uuid4().hex[:8].upper()
    salt = uuid.uuid4().hex
    password_hash = salt + ":" + hashlib.pbkdf2_hmac(
        "sha256", data.password.encode(), salt.encode(), 200_000
    ).hex()

    patient = Patient(
        patient_id=patient_id,
        name=data.name,
        age=data.age,
        gender=data.gender,
        phone=data.phone,
        password_hash=password_hash
    )

    db.add(patient)
    db.commit()
    db.refresh(patient)

    return {
        "status": "Patient registered successfully",
        "patient": {
            "patient_id": patient.patient_id,
            "name": patient.name,
            "age": patient.age,
            "gender": patient.gender,
            "phone": patient.phone
        }
    }


@app.post("/api/patients/login")
def login_patient(data: PatientLogin, db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.patient_id == data.patient_id).first()
    if not patient or not patient.password_hash or ":" not in patient.password_hash:
        raise HTTPException(status_code=401, detail="Patient ID or password is incorrect")
    salt, expected = patient.password_hash.split(":", 1)
    actual = hashlib.pbkdf2_hmac("sha256", data.password.encode(), salt.encode(), 200_000).hex()
    if not hmac.compare_digest(actual, expected):
        raise HTTPException(status_code=401, detail="Patient ID or password is incorrect")
    return {"status": "Login successful", "patient": {
        "patient_id": patient.patient_id, "name": patient.name, "age": patient.age,
        "gender": patient.gender, "phone": patient.phone
    }}


@app.get("/api/patients")
def get_patients(db: Session = Depends(get_db)):

    patients = db.query(Patient).order_by(
        Patient.id.desc()
    ).all()

    return [
        {
            "patient_id": p.patient_id,
            "name": p.name,
            "age": p.age,
            "gender": p.gender,
            "phone": p.phone
        }
        for p in patients
    ]

@app.post("/api/scans/save")
def save_scan(
    data: ScanCreate,
    db: Session = Depends(get_db)
):
    patient = db.query(Patient).filter(
        Patient.patient_id == data.patient_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient not found"
        )

    scan = Scan(
        patient_id=data.patient_id,
        scan_date=data.scan_date,
        findings_scores=json.dumps(data.findings_scores),
        heatmaps_json=json.dumps(data.heatmaps or [])
    )

    db.add(scan)
    db.commit()
    db.refresh(scan)

    return {
        "status": "Scan history saved",
        "scan_id": scan.id,
        "report_id": scan.id,
        "patient_id": scan.patient_id
    }


@app.get("/api/scans/{scan_id}/heatmaps")
def get_scan_heatmaps(scan_id: int, db: Session = Depends(get_db)):
    scan = db.query(Scan).filter(Scan.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan report not found")
    return {"report_id": scan.id, "heatmaps": json.loads(scan.heatmaps_json or "[]")}


@app.get("/api/patients/{patient_id}/scans")
def get_scan_history(
    patient_id: str,
    db: Session = Depends(get_db)
):
    scans = db.query(Scan).filter(
        Scan.patient_id == patient_id
    ).order_by(Scan.id.desc()).all()

    return [
        {
            "scan_id": s.id,
            "scan_date": s.scan_date,
            "findings_scores": json.loads(s.findings_scores)
        }
        for s in scans
    ]


@app.get("/api/patients/{patient_id}/reports")
def get_previous_reports(
    patient_id: str,
    db: Session = Depends(get_db)
):
    reports = db.query(Report).filter(
        Report.patient_id == patient_id
    ).order_by(Report.id.desc()).all()

    return [
        {
            "id": r.id,
            "patient_id": r.patient_id,
            "scan_date": r.scan_date,
            "title": r.title,
            "findings": r.findings,
            "impression": r.impression,
            "limitations": r.limitations,
            "reviewer_name": r.reviewer_name,
            "status": r.status or "reviewed"
        }
        for r in reports
    ]

@app.post("/api/chat/ask")
async def clinical_chat(
    data: ChatRequest,
    db: Session = Depends(get_db)
):
    try:
        if data.report_id is None:
            result = await run_in_threadpool(
                normal_chat,
                data.message,
                data.history
            )
        else:
            report = db.query(Report).filter(
                Report.id == data.report_id
            ).first()

            if not report:
                raise HTTPException(
                    status_code=404,
                    detail="Report not found"
                )

            result = await run_in_threadpool(
                report_chat,
                report,
                data.message,
                data.history
            )

        return {
            "status": "success",
            "answer": str(result["answer"]),
            "supported": result["supported"],
            "evidence": result["evidence"]
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Chat Error:", str(error))
        raise HTTPException(
            status_code=500,
            detail="AI chat temporarily unavailable"
        )
