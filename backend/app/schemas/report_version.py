from datetime import datetime

from pydantic import BaseModel


class ReportVersionRead(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    report_id: int
    version_number: int
    code: str
    changed_by: int
    changed_at: datetime
    comment: str | None


class SaveVersionRequest(BaseModel):
    """
    Sent when saving a new version of a report's code.
    The code is taken from the report's current_code at save time.
    Optionally a comment describing the change can be provided.
    """

    comment: str | None = None
