import os
from backend.config import DATA_PATH


def get_index_path(user_id, video_id):
    path = f"{DATA_PATH}/{user_id}/{video_id}/index"
    os.makedirs(path, exist_ok=True)
    return path