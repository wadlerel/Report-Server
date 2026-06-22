"""Add db_type column to datasources

Revision ID: 0003
Revises: 0002
Create Date: 2026-05-20
"""

from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

# Enum values must match app.models.datasource.DbType exactly
dbtype_enum = sa.Enum("postgresql", "mysql", "mssql", "db2", name="dbtype")


def upgrade() -> None:
    # Create the enum type first
    dbtype_enum.create(op.get_bind(), checkfirst=True)

    op.add_column(
        "datasources",
        sa.Column(
            "db_type",
            dbtype_enum,
            nullable=False,
            server_default="postgresql",
        ),
    )
    # Remove server_default after backfill so future inserts must be explicit
    op.alter_column("datasources", "db_type", server_default=None)


def downgrade() -> None:
    op.drop_column("datasources", "db_type")
    dbtype_enum.drop(op.get_bind(), checkfirst=True)
