from fastapi import FastAPI
from backend.tasks import process_video_task

app = FastAPI()

@app.post("/process")
def process(user_id: str, video_id: str, url: str):
    process_video_task.delay(user_id, video_id, url)
    return {"status": "queued"}