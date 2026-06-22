from sqlalchemy.orm import Session
from sqlalchemy import select, delete

from app.models.datasource import Datasource, DbType, report_datasources
from app.models.report import Report
from app.schemas.datasource import DatasourceCreate, DatasourceUpdate
from app.services.crypto_service import encrypt, decrypt

# Default ports per database type
_DEFAULT_PORTS: dict[DbType, int] = {
    DbType.postgresql: 5432,
    DbType.mysql: 3306,
    DbType.mssql: 1433,
    DbType.db2: 50000,
}


# ---------------------------------------------------------------------------
# Connection-string builder
# ---------------------------------------------------------------------------


def build_connection_string(
    db_type: DbType,
    host: str,
    port: int,
    database: str,
    username: str,
    password: str,
) -> str:
    """
    Build a SQLAlchemy-compatible connection string for the given db_type.

    Drivers used:
        postgresql  → psycopg2
        mysql       → pymysql
        mssql       → pyodbc (ODBC Driver 18 for SQL Server)
        db2         → ibm_db_sa
    """
    if db_type == DbType.postgresql:
        return f"postgresql+psycopg2://{username}:{password}@{host}:{port}/{database}"

    if db_type == DbType.mysql:
        return f"mysql+pymysql://{username}:{password}@{host}:{port}/{database}"

    if db_type == DbType.mssql:
        # pyodbc with ODBC Driver 18 — TrustServerCertificate for self-signed certs
        return (
            f"mssql+pyodbc://{username}:{password}@{host}:{port}/{database}"
            "?driver=ODBC+Driver+18+for+SQL+Server&TrustServerCertificate=yes"
        )

    if db_type == DbType.db2:
        return f"ibm_db_sa://{username}:{password}@{host}:{port}/{database}"

    raise ValueError(f"Unsupported db_type: {db_type}")


# ---------------------------------------------------------------------------
# Datasource CRUD
# ---------------------------------------------------------------------------


def create_datasource(db: Session, data: DatasourceCreate, user_id: int) -> Datasource:
    port = data.port if data.port is not None else _DEFAULT_PORTS[data.db_type]
    ds = Datasource(
        name=data.name,
        description=data.description,
        db_type=data.db_type,
        host=data.host,
        port=port,
        database=data.database,
        username=data.username,
        encrypted_password=encrypt(data.password),
        created_by=user_id,
    )
    db.add(ds)
    db.commit()
    db.refresh(ds)
    return ds


def get_datasource(db: Session, datasource_id: int) -> Datasource | None:
    return db.get(Datasource, datasource_id)


def list_datasources(db: Session, skip: int = 0, limit: int = 100) -> list[Datasource]:
    stmt = select(Datasource).offset(skip).limit(limit).order_by(Datasource.name)
    return list(db.scalars(stmt))


def update_datasource(
    db: Session, ds: Datasource, data: DatasourceUpdate
) -> Datasource:
    update_fields = data.model_dump(exclude_unset=True)
    if "password" in update_fields:
        ds.encrypted_password = encrypt(update_fields.pop("password"))
    for field, value in update_fields.items():
        setattr(ds, field, value)
    db.commit()
    db.refresh(ds)
    return ds


def delete_datasource(db: Session, ds: Datasource) -> None:
    db.delete(ds)
    db.commit()


# ---------------------------------------------------------------------------
# Connection test
# ---------------------------------------------------------------------------


def test_connection(ds: Datasource) -> tuple[bool, str]:
    """
    Attempt a live connection to the datasource from the backend process.
    Returns (success: bool, message: str).

    Note: requires the backend to have the relevant DB driver installed.
    For production use, consider running the test inside the sandbox container.
    """
    try:
        import sqlalchemy as sa

        password = decrypt(ds.encrypted_password)
        url = build_connection_string(
            db_type=ds.db_type,
            host=ds.host,
            port=ds.port,
            database=ds.database,
            username=ds.username,
            password=password,
        )

        connect_args: dict = {}
        if ds.db_type == DbType.postgresql:
            connect_args["connect_timeout"] = 5

        engine = sa.create_engine(url, connect_args=connect_args)
        with engine.connect() as conn:
            conn.execute(sa.text("SELECT 1"))
        engine.dispose()
        return True, "Connection successful"
    except Exception as exc:
        return False, str(exc)


# ---------------------------------------------------------------------------
# Report ↔ Datasource links
# ---------------------------------------------------------------------------


def link_datasource(
    db: Session, report: Report, datasource_id: int, env_var_name: str
) -> None:
    """Link a datasource to a report with a given env var name."""
    # Remove existing link for the same datasource (allow env_var_name update)
    db.execute(
        delete(report_datasources).where(
            report_datasources.c.report_id == report.id,
            report_datasources.c.datasource_id == datasource_id,
        )
    )
    db.execute(
        report_datasources.insert().values(
            report_id=report.id,
            datasource_id=datasource_id,
            env_var_name=env_var_name,
        )
    )
    db.commit()


def unlink_datasource(db: Session, report: Report, datasource_id: int) -> None:
    db.execute(
        delete(report_datasources).where(
            report_datasources.c.report_id == report.id,
            report_datasources.c.datasource_id == datasource_id,
        )
    )
    db.commit()


def get_report_datasource_links(db: Session, report_id: int) -> list[dict]:
    """
    Return a list of dicts with datasource details + env_var_name
    for all datasources linked to a report.
    """
    stmt = (
        select(
            report_datasources.c.datasource_id,
            report_datasources.c.env_var_name,
            Datasource.db_type,
            Datasource.name,
            Datasource.host,
            Datasource.port,
            Datasource.database,
            Datasource.username,
        )
        .join(Datasource, Datasource.id == report_datasources.c.datasource_id)
        .where(report_datasources.c.report_id == report_id)
    )
    rows = db.execute(stmt).mappings().all()
    return [dict(row) for row in rows]


def get_plain_connection_strings(db: Session, report_id: int) -> dict[str, str]:
    """
    Return {env_var_name: connection_string} for all datasources linked to a report.
    Used by execution_service to inject env vars into the sandbox container.
    """
    stmt = (
        select(
            report_datasources.c.env_var_name,
            Datasource.db_type,
            Datasource.host,
            Datasource.port,
            Datasource.database,
            Datasource.username,
            Datasource.encrypted_password,
        )
        .join(Datasource, Datasource.id == report_datasources.c.datasource_id)
        .where(report_datasources.c.report_id == report_id)
    )
    rows = db.execute(stmt).mappings().all()
    result = {}
    for row in rows:
        password = decrypt(row["encrypted_password"])
        conn_str = build_connection_string(
            db_type=row["db_type"],
            host=row["host"],
            port=row["port"],
            database=row["database"],
            username=row["username"],
            password=password,
        )
        result[row["env_var_name"]] = conn_str
    return result
