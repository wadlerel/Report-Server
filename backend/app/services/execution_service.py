import os
from datetime import datetime, timezone
from pathlib import Path

import docker
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.report import Report
from app.models.report_run import ReportRun, RunStatus
from app.models.report_version import ReportVersion
from app.services.datasource_service import get_plain_connection_strings


def create_run(
    db: Session, report: Report, version: ReportVersion, user_id: int | None
) -> ReportRun:
    """Create a ReportRun record with status=pending and return it."""
    run = ReportRun(
        report_id=report.id,
        version_id=version.id,
        triggered_by=user_id,
        status=RunStatus.pending,
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def execute_run(db: Session, run_id: int) -> None:
    """
    Execute the report in a sandboxed Docker container.

    Convention:
        - The user script must write its output to /output/<filename>.<ext>
          Any file format is supported (xlsx, csv, pdf, txt, json, …).
          The first file found in /output (excluding report.py) is served as
          the download.  If the script produces no file the run is marked failed.
        - The container runs with --network none for isolation
        - Resource limits: 512 MB RAM, 0.5 CPU

    Volume strategy:
        The run output directory lives on a bind-mounted volume shared between
        the host and the worker container (REPORTS_VOLUME_PATH in docker-compose).
        Writing the script there lets the Docker daemon (which uses host paths)
        bind-mount it directly into the sandbox — no tempfile needed.
    """
    run = db.get(ReportRun, run_id)
    if run is None:
        raise ValueError(f"ReportRun {run_id} not found")

    # Eagerly fetch version code to avoid DetachedInstanceError later
    version = db.get(ReportVersion, run.version_id)
    if version is None:
        _set_status(db, run, RunStatus.failed, error_message="Report version not found")
        return

    # Container-side path (accessible inside the worker)
    container_output_dir = (
        Path(settings.REPORTS_BASE_PATH) / str(run.report_id) / str(run.id)
    )
    container_output_dir.mkdir(parents=True, exist_ok=True)

    # Host-side path for the Docker daemon bind mount
    # /reports/1/2  →  <REPORTS_HOST_PATH>/1/2
    relative = container_output_dir.relative_to(settings.REPORTS_BASE_PATH)
    host_output_dir = str(Path(settings.REPORTS_HOST_PATH) / relative)

    script_path = container_output_dir / "report.py"
    try:
        # Mark as running only after the directory/script are ready
        script_path.write_text(version.code, encoding="utf-8")
        _set_status(db, run, RunStatus.running)

        client = docker.from_env()

        # Build env vars: inject datasource connection strings
        env_vars = get_plain_connection_strings(db, run.report_id)

        container_logs = client.containers.run(
            image=settings.SANDBOX_IMAGE,
            command=["/output/report.py"],
            volumes={
                host_output_dir: {"bind": "/output", "mode": "rw"},
            },
            environment=env_vars,
            network_disabled=True,
            mem_limit="512m",
            nano_cpus=500_000_000,  # 0.5 CPU
            remove=True,
            stdout=True,
            stderr=True,
        )

        # Accept any output file the script wrote — any file that is not the
        # injected report.py counts as a result (xlsx, csv, pdf, txt, …).
        output_files = sorted(
            f
            for f in container_output_dir.iterdir()
            if f.is_file() and f.name != "report.py"
        )
        if output_files:
            _set_status(
                db,
                run,
                RunStatus.success,
                output_path=str(output_files[0]),
            )
        else:
            logs = (
                container_logs.decode("utf-8", errors="replace")
                if isinstance(container_logs, bytes)
                else str(container_logs)
            )
            _set_status(
                db,
                run,
                RunStatus.failed,
                error_message=f"No output file found in /output.\nContainer output:\n{logs}",
            )

    except docker.errors.ContainerError as exc:
        stderr_text = (
            exc.stderr.decode("utf-8", errors="replace") if exc.stderr else str(exc)
        )
        _set_status(
            db,
            run,
            RunStatus.failed,
            error_message=f"Container exited with error:\n{stderr_text}",
        )
    except Exception as exc:  # noqa: BLE001
        _set_status(db, run, RunStatus.failed, error_message=str(exc))
    finally:
        # Clean up the script file; output file is kept for download
        if script_path.exists():
            script_path.unlink()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _set_status(
    db: Session,
    run: ReportRun,
    status: RunStatus,
    output_path: str | None = None,
    error_message: str | None = None,
) -> None:
    run.status = status
    # Only record finished_at when the run actually ends (not on the running transition)
    if status not in (RunStatus.pending, RunStatus.running):
        run.finished_at = datetime.now(timezone.utc)
    if output_path is not None:
        run.output_path = output_path
    if error_message is not None:
        run.error_message = error_message
    db.commit()
