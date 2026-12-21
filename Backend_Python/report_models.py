
from pydantic import BaseModel
from typing import List, Optional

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
    draft_id: Optional[int] = None


class ReportDraftSave(BaseModel):
    patient_id: str
    scan_date: str
    title: str
    findings: str
    impression: str
    limitations: str = ""
    draft_id: Optional[int] = None

class ReportRequest(BaseModel):

    findings_scores: dict

    patient_id: str = "DEMO-001"

    scan_date: str = "Not provided"
