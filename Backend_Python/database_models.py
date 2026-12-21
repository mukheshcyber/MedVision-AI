
from pydantic import BaseModel, Field
from typing import Optional


class PatientCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    age: int = Field(ge=0, le=120)
    gender: str = Field(min_length=1, max_length=20)
    phone: Optional[str] = Field(default=None, max_length=20)
    password: str = Field(min_length=8, max_length=128)


class PatientLogin(BaseModel):
    patient_id: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=8, max_length=128)


class PatientResponse(BaseModel):
    patient_id: str
    name: str
    age: Optional[int] = None
    gender: Optional[str] = None
    phone: Optional[str] = None


class ScanCreate(BaseModel):
    patient_id: str
    scan_date: str
    findings_scores: dict
    heatmaps: Optional[list] = None


class ReportResponse(BaseModel):
    id: int
    patient_id: str
    scan_date: str
    title: str
    findings: str
    impression: str
    limitations: str
    reviewer_name: str
