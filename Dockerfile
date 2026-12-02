FROM python:3.13-slim-bookworm
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    AURORA_ENVIRONMENT=azure

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && curl --fail --silent --show-error --location \
        --output /tmp/packages-microsoft-prod.deb \
        https://packages.microsoft.com/config/debian/12/packages-microsoft-prod.deb \
    && dpkg -i /tmp/packages-microsoft-prod.deb \
    && apt-get update \
    && ACCEPT_EULA=Y apt-get install -y --no-install-recommends \
        msodbcsql18 unixodbc libgssapi-krb5-2 \
    && apt-get clean \
    && rm -f /tmp/packages-microsoft-prod.deb

COPY requirements.lock .
RUN pip install --no-cache-dir -r requirements.lock \
    && python -c "import pyodbc; assert 'ODBC Driver 18 for SQL Server' in pyodbc.drivers()"

COPY pyproject.toml alembic.ini ./
COPY backend/src backend/src
COPY frontend/contracts frontend/contracts
COPY migrations migrations
RUN pip install --no-cache-dir --no-deps . \
    && useradd --uid 10001 --create-home aurora

USER 10001
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
    CMD python -c "from urllib.request import Request, urlopen; from aurora.config import settings; urlopen(Request('http://127.0.0.1:8000/healthz', headers={'Host': settings().allowed_hosts[0]}), timeout=3).close()"
CMD ["uvicorn", "aurora.api:app", "--host", "0.0.0.0", "--port", "8000"]
