
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool

from PIL import Image, UnidentifiedImageError
from io import BytesIO

from model_service import analyze_xray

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