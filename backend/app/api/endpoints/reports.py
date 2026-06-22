from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.deps import get_db, get_current_user
from app.models.user import User
from app.schemas.report import ReportCreate, ReportUpdate, ReportRead
from app.schemas.report_version import ReportVersionRead, SaveVersionRequest
from app.services import report_service

router = APIRouter(prefix="/reports", tags=["reports"])


def _get_or_404(db: Session, report_id: int):
    report = report_service.get_report(db, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    return report


@router.get("", response_model=list[ReportRead])
def list_reports(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return report_service.list_reports(db, skip=skip, limit=limit)


@router.post("", response_model=ReportRead, status_code=status.HTTP_201_CREATED)
def create_report(
    data: ReportCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return report_service.create_report(db, data, user_id=current_user.id)


@router.get("/{report_id}", response_model=ReportRead)
def get_report(
    report_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return _get_or_404(db, report_id)


@router.put("/{report_id}", response_model=ReportRead)
def update_report(
    report_id: int,
    data: ReportUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = _get_or_404(db, report_id)
    return report_service.update_report(db, report, data, user_id=current_user.id)


@router.delete("/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_report(
    report_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    report = _get_or_404(db, report_id)
    report_service.delete_report(db, report)


# ---------------------------------------------------------------------------
# Versions
# ---------------------------------------------------------------------------


@router.get("/{report_id}/versions", response_model=list[ReportVersionRead])
def list_versions(
    report_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    _get_or_404(db, report_id)
    return report_service.list_versions(db, report_id)


@router.get("/{report_id}/versions/{version_number}", response_model=ReportVersionRead)
def get_version(
    report_id: int,
    version_number: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    _get_or_404(db, report_id)
    version = report_service.get_version(db, report_id, version_number)
    if not version:
        raise HTTPException(status_code=404, detail="Version not found")
    return version


@router.post(
    "/{report_id}/versions",
    response_model=ReportVersionRead,
    status_code=status.HTTP_201_CREATED,
)
def save_version(
    report_id: int,
    data: SaveVersionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Explicitly save the current code as a new named version."""
    report = _get_or_404(db, report_id)
    return report_service.save_version(
        db, report, user_id=current_user.id, comment=data.comment
    )
