import logging
from datetime import datetime, timezone, timedelta

from app.worker.celery_app import celery_app
from app.core.database import SessionLocal
from app.models.report_run import ReportRun
from app.services import execution_service

logger = logging.getLogger(__name__)


@celery_app.task(bind=True, name="tasks.run_report", max_retries=0)
def run_report_task(self, run_id: int) -> dict:
    """
    Execute a single report run inside a sandboxed Docker container.

    Args:
        run_id: Primary key of the ReportRun to execute.

    Returns:
        A dict with run_id and final status.
    """
    logger.info("Starting report run %s", run_id)
    db = SessionLocal()
    try:
        execution_service.execute_run(db, run_id)
        run = db.get(ReportRun, run_id)
        status = run.status.value if run else "unknown"
        logger.info("Report run %s finished with status: %s", run_id, status)
        return {"run_id": run_id, "status": status}
    except Exception as exc:
        logger.exception("Unexpected error in run_report_task for run %s", run_id)
        raise
    finally:
        db.close()


@celery_app.task(name="tasks.schedule_due_reports")
def schedule_due_reports() -> None:
    """
    Periodic task executed by Celery Beat.
    Checks which active reports are due according to their cron schedule
    and dispatches a run_report_task for each.
    """
    from croniter import croniter
    from sqlalchemy import select
    from app.models.report import Report
    from app.services import report_service, execution_service

    db = SessionLocal()
    try:
        stmt = select(Report).where(Report.is_active == True, Report.schedule != None)  # noqa: E711, E712
        reports = list(db.scalars(stmt))

        now = datetime.now(timezone.utc)
        # Look back 61 seconds to catch any cron tick that occurred in the last minute
        window_start = now - timedelta(seconds=61)

        for report in reports:
            try:
                cron = croniter(report.schedule, window_start)
                next_tick = cron.get_next(datetime)
                # Only trigger if a cron tick fell within (window_start, now]
                if next_tick <= now:
                    versions = report_service.list_versions(db, report.id)
                    if versions:
                        run = execution_service.create_run(
                            db, report=report, version=versions[0], user_id=None
                        )
                        run_report_task.delay(run.id)
                        logger.info("Scheduled run %s for report %s", run.id, report.id)
            except Exception:
                logger.exception("Error scheduling report %s", report.id)
    finally:
        db.close()
