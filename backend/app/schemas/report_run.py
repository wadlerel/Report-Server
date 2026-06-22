from datetime import datetime

from pydantic import BaseModel

from app.models.report_run import RunStatus


class ReportRunRead(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    report_id: int
    version_id: int
    triggered_by: int | None
    status: RunStatus
    started_at: datetime
    finished_at: datetime | None
    output_path: str | None
    error_message: str | None
