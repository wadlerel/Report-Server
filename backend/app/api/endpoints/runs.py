import mimetypes
import os
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.deps import get_db, get_current_user
from app.models.user import User
from app.models.report_run import ReportRun
from app.schemas.report_run import ReportRunRead
from app.services import report_service, execution_service
from app.worker.tasks import run_report_task

router = APIRouter(tags=["runs"])


def _get_run_or_404(db: Session, run_id: int) -> ReportRun:
    run = db.get(ReportRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    return run


@router.post("/reports/{report_id}/run", response_model=ReportRunRead, status_code=202)
def trigger_run(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Manually trigger a report execution."""
    report = report_service.get_report(db, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    # Use the latest version
    versions = report_service.list_versions(db, report_id)
    if not versions:
        raise HTTPException(status_code=400, detail="Report has no versions yet")
    latest_version = versions[0]  # ordered by version_number desc

    if not latest_version.code or not latest_version.code.strip():
        raise HTTPException(
            status_code=400,
            detail="Report code is empty. Open the editor, write your code, and save before running.",
        )

    run = execution_service.create_run(
        db, report=report, version=latest_version, user_id=current_user.id
    )

    # Dispatch to Celery worker
    run_report_task.delay(run.id)

    return run


@router.get("/reports/{report_id}/runs", response_model=list[ReportRunRead])
def list_runs(
    report_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    report = report_service.get_report(db, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    return sorted(report.runs, key=lambda r: r.started_at, reverse=True)


@router.get("/runs/{run_id}", response_model=ReportRunRead)
def get_run(
    run_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return _get_run_or_404(db, run_id)


@router.get("/runs/{run_id}/download")
def download_run(
    run_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Download the output file for a successful run. Supports any file format."""
    run = _get_run_or_404(db, run_id)
    if not run.output_path or not os.path.exists(run.output_path):
        raise HTTPException(status_code=404, detail="Output file not found")

    output_path = Path(run.output_path)
    media_type, _ = mimetypes.guess_type(output_path.name)
    if not media_type:
        media_type = "application/octet-stream"

    filename = f"report_{run.report_id}_run_{run.id}{output_path.suffix}"
    return FileResponse(
        path=run.output_path,
        media_type=media_type,
        filename=filename,
    )
