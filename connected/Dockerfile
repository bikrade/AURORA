FROM python:3.13-slim-bookworm AS backend
WORKDIR /app

ARG SOURCE_COMMIT
ARG APP_VERSION
LABEL org.opencontainers.image.source="https://github.com/bikrade/AURORA" \
      org.opencontainers.image.revision="${SOURCE_COMMIT}" \
      org.opencontainers.image.version="${APP_VERSION}"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONNOUSERSITE=1 \
    AURORA_ENVIRONMENT=azure \
    AURORA_CONNECTED_RELEASE_COMMIT="${SOURCE_COMMIT}" \
    OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT=false \
    AZURE_TRACING_GEN_AI_CONTENT_RECORDING_ENABLED=false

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
RUN pip install --no-cache-dir -r requirements.lock
COPY pyproject.toml alembic.ini ./
COPY backend/src backend/src
COPY frontend/contracts frontend/contracts
COPY migrations migrations
RUN pip install --no-cache-dir --no-deps . \
    && useradd --uid 10001 --create-home aurora \
    && python -c "import pyodbc; assert 'ODBC Driver 18 for SQL Server' in pyodbc.drivers()"

USER 10001
EXPOSE 8000
CMD ["python", "-m", "aurora.connected.entrypoint", "api"]

FROM backend AS hosted-role
EXPOSE 8088
CMD ["python", "-m", "aurora.connected.entrypoint", "role"]
