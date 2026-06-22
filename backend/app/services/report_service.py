from sqlalchemy.orm import Session
from sqlalchemy import select, func

from app.models.report import Report
from app.models.report_version import ReportVersion
from app.schemas.report import ReportCreate, ReportUpdate


def create_report(db: Session, data: ReportCreate, user_id: int) -> Report:
    report = Report(
        name=data.name,
        client=data.client,
        description=data.description,
        current_code=data.current_code,
        schedule=data.schedule,
        created_by=user_id,
    )
    db.add(report)
    db.flush()  # get report.id before commit

    # Create the initial version
    _create_version(db, report=report, user_id=user_id, comment="Initial version")

    db.commit()
    db.refresh(report)
    return report


def get_report(db: Session, report_id: int) -> Report | None:
    return db.get(Report, report_id)


def list_reports(db: Session, skip: int = 0, limit: int = 100) -> list[Report]:
    stmt = select(Report).offset(skip).limit(limit).order_by(Report.created_at.desc())
    return list(db.scalars(stmt))


def update_report(
    db: Session, report: Report, data: ReportUpdate, user_id: int
) -> Report:
    update_fields = data.model_dump(exclude_unset=True)
    code_changed = "current_code" in update_fields

    for field, value in update_fields.items():
        setattr(report, field, value)

    if code_changed:
        _create_version(db, report=report, user_id=user_id, comment=None)

    db.commit()
    db.refresh(report)
    return report


def delete_report(db: Session, report: Report) -> None:
    db.delete(report)
    db.commit()


def save_version(
    db: Session, report: Report, user_id: int, comment: str | None
) -> ReportVersion:
    version = _create_version(db, report=report, user_id=user_id, comment=comment)
    db.commit()
    db.refresh(version)
    return version


def list_versions(db: Session, report_id: int) -> list[ReportVersion]:
    stmt = (
        select(ReportVersion)
        .where(ReportVersion.report_id == report_id)
        .order_by(ReportVersion.version_number.desc())
    )
    return list(db.scalars(stmt))


def get_version(
    db: Session, report_id: int, version_number: int
) -> ReportVersion | None:
    stmt = select(ReportVersion).where(
        ReportVersion.report_id == report_id,
        ReportVersion.version_number == version_number,
    )
    return db.scalar(stmt)


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _next_version_number(db: Session, report_id: int) -> int:
    stmt = select(func.max(ReportVersion.version_number)).where(
        ReportVersion.report_id == report_id
    )
    current_max = db.scalar(stmt)
    return (current_max or 0) + 1


def _create_version(
    db: Session, report: Report, user_id: int, comment: str | None
) -> ReportVersion:
    version = ReportVersion(
        report_id=report.id,
        code=report.current_code,
        version_number=_next_version_number(db, report.id),
        changed_by=user_id,
        comment=comment,
    )
    db.add(version)
    db.flush()
    return version
