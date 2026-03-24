from celery import Celery
from backend.rag.pipeline import process_video
from backend.config import REDIS_URL

celery = Celery("tasks", broker=REDIS_URL)

@celery.task
def process_video_task(user_id, video_id, url):
    process_video(user_id, video_id, url)