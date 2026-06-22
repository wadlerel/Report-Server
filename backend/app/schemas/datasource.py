from datetime import datetime
from pydantic import BaseModel

from app.models.datasource import DbType


class DatasourceCreate(BaseModel):
    name: str
    description: str | None = None
    db_type: DbType = DbType.postgresql
    host: str
    port: int | None = None  # defaults per db_type if not provided
    database: str
    username: str
    password: str  # plain text on input — encrypted before persistence


class DatasourceUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    db_type: DbType | None = None
    host: str | None = None
    port: int | None = None
    database: str | None = None
    username: str | None = None
    password: str | None = None  # only updated if provided


class DatasourceRead(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    name: str
    description: str | None
    db_type: DbType
    host: str
    port: int
    database: str
    username: str
    has_password: bool = True  # password is never returned — always True once set
    created_by: int
    created_at: datetime
    updated_at: datetime


class DatasourceTestResult(BaseModel):
    success: bool
    message: str


class ReportDatasourceLink(BaseModel):
    """Payload to link a datasource to a report."""

    datasource_id: int
    env_var_name: str  # e.g. "DB_MAIN" — injected as env var into sandbox


class ReportDatasourceLinkRead(BaseModel):
    model_config = {"from_attributes": True}

    datasource_id: int
    env_var_name: str
    db_type: DbType
    name: str
    host: str
    port: int
    database: str
    username: str
