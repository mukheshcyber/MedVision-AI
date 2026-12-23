
from pydantic import BaseModel
from typing import List

class ReportDraft(BaseModel):

    title: str

    findings: List[str]

    impression: str

    limitations: str

    review_status: str

class ReviewRequest(BaseModel):

    title: str

    patient_id: str
    patient_name: str
    scan_date: str

    findings: str
    impression: str
    limitations: str

    reviewer_name: str

class ReportRequest(BaseModel):

    findings_scores: dict

    patient_id: str = "DEMO-001"

    scan_date: str = "Not provided"