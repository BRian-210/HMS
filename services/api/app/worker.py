import os

from celery import Celery

redis_url = os.getenv("REDIS_URL", "redis://localhost:6379/0")
celery_app = Celery("northstar", broker=redis_url, backend=redis_url)
celery_app.conf.update(task_serializer="json", accept_content=["json"], result_serializer="json")


@celery_app.task(name="northstar.refresh_daily_operations_digest")
def refresh_daily_operations_digest() -> dict[str, str]:
    """Starter task placeholder for a scheduled hospital operations digest."""
    return {"status": "queued", "message": "Connect an approved reporting workflow before scheduling."}
