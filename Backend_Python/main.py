
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError
from io import BytesIO

app = FastAPI(title="MedVision AI API")

# Connect React with Python Backend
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
async def analyze_xray(file: UploadFile = File(...)):

    allowed_types = ["image/jpeg", "image/png"]

    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Upload JPG or PNG image only"
        )

    image_data = await file.read()

    if len(image_data) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="Image must be under 10 MB"
        )

    try:
        image = Image.open(BytesIO(image_data))
        image.verify()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=400,
            detail="Invalid image file"
        )

    return {
        "project": "MedVision AI",
        "filename": file.filename,
        "status": "Image uploaded successfully",
        "analysis": "Demo mode - AI model not connected yet",
        "clinical_warning": (
            "This demo does not provide a medical diagnosis. "
            "A qualified radiologist must review the image."
        )
    }
