FROM python:3.12-slim

WORKDIR /code

# ── System dependencies ────────────────────────────────────────────────────
# unixODBC     : required by pyodbc (MSSQL)
# curl, gnupg  : used to add Microsoft & IBM package repos
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    g++ \
    curl \
    gnupg \
    unixodbc \
    unixodbc-dev \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# ── Microsoft ODBC Driver 18 for SQL Server ────────────────────────────────
RUN curl -fsSL https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor -o /usr/share/keyrings/microsoft-prod.gpg \
    && curl -fsSL https://packages.microsoft.com/config/debian/12/prod.list \
       > /etc/apt/sources.list.d/mssql-release.list \
    && apt-get update \
    && ACCEPT_EULA=Y apt-get install -y --no-install-recommends msodbcsql18 \
    && rm -rf /var/lib/apt/lists/*

# ── IBM DB2 ODBC/CLI driver ────────────────────────────────────────────────
# ibm-db installs the IBM Data Server Driver via pip (clidriver bundled).
# No separate apt step needed — the pip package bundles the shared libs.

# ── Python packages ────────────────────────────────────────────────────────
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Entrypoint is python; the script path is passed as the command by the worker.
ENTRYPOINT ["python"]
