from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    client: Mapped[str | None] = mapped_column(String(255), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    current_code: Mapped[str] = mapped_column(Text, nullable=False, default="")
    schedule: Mapped[str | None] = mapped_column(
        String(100), nullable=True
    )  # cron string
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    creator: Mapped["User"] = relationship(back_populates="reports")  # noqa: F821
    versions: Mapped[list["ReportVersion"]] = relationship(  # noqa: F821
        back_populates="report",
        order_by="ReportVersion.version_number",
        cascade="all, delete-orphan",
    )
    runs: Mapped[list["ReportRun"]] = relationship(  # noqa: F821
        back_populates="report", cascade="all, delete-orphan"
    )
    datasources: Mapped[list["Datasource"]] = relationship(  # noqa: F821
        "Datasource",
        secondary="report_datasources",
        back_populates="reports",
    )
