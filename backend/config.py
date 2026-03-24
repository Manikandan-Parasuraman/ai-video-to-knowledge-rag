import os

MONGO_URI = os.getenv("MONGO_URI", "mongodb://mongodb:27017")
REDIS_URL = os.getenv("REDIS_URL", "redis://redis:6379/0")
DATA_PATH = "/data"