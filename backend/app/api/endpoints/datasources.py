from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.deps import get_db, get_current_user
from app.models.user import User
from app.schemas.datasource import (
    DatasourceCreate,
    DatasourceUpdate,
    DatasourceRead,
    DatasourceTestResult,
    ReportDatasourceLink,
    ReportDatasourceLinkRead,
)
from app.services import datasource_service, report_service

router = APIRouter(prefix="/datasources", tags=["datasources"])


def _get_or_404(db: Session, datasource_id: int):
    ds = datasource_service.get_datasource(db, datasource_id)
    if not ds:
        raise HTTPException(status_code=404, detail="Datasource not found")
    return ds


# ---------------------------------------------------------------------------
# Datasource CRUD
# ---------------------------------------------------------------------------


@router.get("", response_model=list[DatasourceRead])
def list_datasources(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return datasource_service.list_datasources(db, skip=skip, limit=limit)


@router.post("", response_model=DatasourceRead, status_code=status.HTTP_201_CREATED)
def create_datasource(
    data: DatasourceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return datasource_service.create_datasource(db, data, user_id=current_user.id)


@router.get("/{datasource_id}", response_model=DatasourceRead)
def get_datasource(
    datasource_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return _get_or_404(db, datasource_id)


@router.put("/{datasource_id}", response_model=DatasourceRead)
def update_datasource(
    datasource_id: int,
    data: DatasourceUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    ds = _get_or_404(db, datasource_id)
    return datasource_service.update_datasource(db, ds, data)


@router.delete("/{datasource_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_datasource(
    datasource_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    ds = _get_or_404(db, datasource_id)
    datasource_service.delete_datasource(db, ds)


# ---------------------------------------------------------------------------
# Connection test
# ---------------------------------------------------------------------------


@router.post("/{datasource_id}/test", response_model=DatasourceTestResult)
def test_datasource(
    datasource_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Test whether the datasource is reachable from the backend."""
    ds = _get_or_404(db, datasource_id)
    success, message = datasource_service.test_connection(ds)
    return DatasourceTestResult(success=success, message=message)


# ---------------------------------------------------------------------------
# Report ↔ Datasource links  (nested under /reports)
# ---------------------------------------------------------------------------

reports_router = APIRouter(tags=["datasources"])


@reports_router.get(
    "/reports/{report_id}/datasources",
    response_model=list[ReportDatasourceLinkRead],
)
def list_report_datasources(
    report_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    if not report_service.get_report(db, report_id):
        raise HTTPException(status_code=404, detail="Report not found")
    links = datasource_service.get_report_datasource_links(db, report_id)
    return [ReportDatasourceLinkRead.model_validate(link) for link in links]


@reports_router.post(
    "/reports/{report_id}/datasources",
    status_code=status.HTTP_201_CREATED,
    response_model=list[ReportDatasourceLinkRead],
)
def link_datasource_to_report(
    report_id: int,
    data: ReportDatasourceLink,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    report = report_service.get_report(db, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    if not datasource_service.get_datasource(db, data.datasource_id):
        raise HTTPException(status_code=404, detail="Datasource not found")

    # Validate env_var_name is a valid identifier
    if not data.env_var_name.isidentifier() or not data.env_var_name.isupper():
        raise HTTPException(
            status_code=422,
            detail="env_var_name must be an uppercase identifier, e.g. DB_MAIN",
        )

    datasource_service.link_datasource(
        db, report, datasource_id=data.datasource_id, env_var_name=data.env_var_name
    )
    links = datasource_service.get_report_datasource_links(db, report_id)
    return [ReportDatasourceLinkRead.model_validate(link) for link in links]


@reports_router.delete(
    "/reports/{report_id}/datasources/{datasource_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def unlink_datasource_from_report(
    report_id: int,
    datasource_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    report = report_service.get_report(db, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    datasource_service.unlink_datasource(db, report, datasource_id)
