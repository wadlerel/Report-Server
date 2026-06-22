from datetime import datetime

from pydantic import BaseModel


class ReportCreate(BaseModel):
    name: str
    client: str | None = None
    description: str | None = None
    current_code: str = ""
    schedule: str | None = None


class ReportUpdate(BaseModel):
    name: str | None = None
    client: str | None = None
    description: str | None = None
    current_code: str | None = None
    schedule: str | None = None
    is_active: bool | None = None


class ReportRead(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    name: str
    client: str | None
    description: str | None
    current_code: str
    schedule: str | None
    is_active: bool
    created_by: int
    created_at: datetime
    updated_at: datetime
