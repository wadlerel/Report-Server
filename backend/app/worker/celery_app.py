from celery import Celery

from app.core.config import settings

celery_app = Celery(
    "report_worker",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
    include=["app.worker.tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    enable_utc=True,
    broker_connection_retry_on_startup=True,
    # Celery Beat will poll the DB for scheduled reports
    beat_schedule={},
)
