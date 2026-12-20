
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool

from PIL import Image, UnidentifiedImageError
from io import BytesIO

from model_service import analyze_xray

from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from report_models import ReportRequest, ReviewRequest
from llm_service import generate_report
from pdf_service import create_pdf

app = FastAPI(title="MedVision AI API")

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

        raise HTTPException(
            status_code=500,
            detail="Report generation failed"
        )

@app.post("/api/reports/pdf")
def download_report_pdf(report: ReviewRequest):

    try:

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

        pdf_buffer = create_pdf(report)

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

        print("PDF Error:", str(error))

        raise HTTPException(
            status_code=500,
            detail="PDF generation failed"
        )