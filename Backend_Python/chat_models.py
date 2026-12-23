
from pydantic import BaseModel, Field
from typing import Optional, List


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    report_id: Optional[int] = None
    history: List[dict] = Field(default_factory=list)


class ChatAnswer(BaseModel):
    supported: bool
    answer: str
    evidence: List[str] = []
