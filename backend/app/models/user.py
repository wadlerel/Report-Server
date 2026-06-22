from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    email: Mapped[str] = mapped_column(
        String(255), unique=True, index=True, nullable=False
    )
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    reports: Mapped[list["Report"]] = relationship(back_populates="creator")  # noqa: F821
    report_versions: Mapped[list["ReportVersion"]] = relationship(
        back_populates="changed_by_user"
    )  # noqa: F821
    report_runs: Mapped[list["ReportRun"]] = relationship(
        back_populates="triggered_by_user"
    )  # noqa: F821
