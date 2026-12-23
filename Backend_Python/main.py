
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool

from PIL import Image, UnidentifiedImageError
from io import BytesIO

from fastapi.responses import StreamingResponse

from report_models import ReportRequest, ReviewRequest
from llm_service import generate_report
from pdf_service import create_pdf

import uuid
import json
import hashlib
import hmac
from datetime import date
import os

from fastapi import Depends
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

frontend_origins = ["http://localhost:5173"]
frontend_url = os.getenv("FRONTEND_URL")
if frontend_url:
    frontend_origins.append(frontend_url.rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=frontend_origins,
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

        # Keep the large ML stack out of the API startup path. This lets
        # lightweight routes such as /api/health load independently.
        from model_service import analyze_xray

        results = await run_in_threadpool(
            analyze_xray,
            image_bytes
        )

        return {
            "project": "MedVision AI",

            "status": "Research analysis completed",

            "model": "DenseNet121",

            "findings_scores": results,

            "warning": (
                "Research demonstration only. "
                "Scores are not diagnostic probabilities. "
                "Not for medical use or clinical decisions."
            )
        }

    except Exception as error:

        print("AI Model Error:", str(error))

        raise HTTPException(
            status_code=500,
            detail="AI model processing failed. Check backend logs."
        )
        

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

        report = await run_in_threadpool(
            generate_report,
            data.findings_scores,
            data.patient_id,
            data.scan_date
        )

        return {
            "status": "Draft generated",
            "report": report
        }

    except Exception as error:

        print("Report Error:", str(error))

        if getattr(error, "code", None) == 503:
            raise HTTPException(
                status_code=503,
                detail="The report service is temporarily busy. Please try again shortly."
            )

        raise HTTPException(
            status_code=500,
            detail="Report generation failed"
        )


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

        # Save reviewed report in database
        saved_report = Report(
            patient_id=report.patient_id,
            scan_date=report.scan_date,
            title=report.title,
            findings=report.findings,
            impression=report.impression,
            limitations=report.limitations,
            reviewer_name=report.reviewer_name
        )

        db.add(saved_report)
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
        findings_scores=json.dumps(data.findings_scores)
    )

    db.add(scan)
    db.commit()
    db.refresh(scan)

    return {
        "status": "Scan history saved",
        "scan_id": scan.id,
        "patient_id": scan.patient_id
    }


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
            "reviewer_name": r.reviewer_name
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
