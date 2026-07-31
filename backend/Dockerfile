FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_DEFAULT_TIMEOUT=120

WORKDIR /app

COPY requirements.production.lock ./
COPY alembic.ini ./
COPY app ./app
COPY migrations ./migrations

RUN pip install --no-cache-dir --retries=5 --requirement requirements.production.lock

RUN useradd \
      --create-home \
      --home-dir /home/disiplino \
      --uid 10001 \
      --shell /usr/sbin/nologin \
      disiplino \
    && mkdir -p /app/media \
    && chown -R disiplino:disiplino /app/media

USER 10001:10001

EXPOSE 8000

CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
