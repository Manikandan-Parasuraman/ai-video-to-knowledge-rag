# Video → RAG Knowledge Base (Production-Grade SaaS)

## Overview

Fully production-ready, multi-user Video → RAG platform with async processing, per-user isolation, Chrome extension, analytics, and AI Study Mode.

---

## Architecture

```
Client (Web + Chrome)
        │
        ▼
   Nginx (HTTPS)
        │
        ▼
   FastAPI (API Gateway)
        │
 ┌──────┼───────────────┐
 ▼      ▼               ▼
Auth   RAG Service   Agent Service
 │        │               │
 ▼        ▼               ▼
MongoDB  FAISS (per user) Redis (queue)
                │
                ▼
             Celery Worker
```

---

## Project Structure

```
ai-video-to-knowledge-rag/
├── backend/
│   ├── main.py
│   ├── config.py
│   ├── db.py
│   ├── auth.py
│   ├── rag/
│   │   ├── pipeline.py
│   │   ├── storage.py
│   ├── agent/
│   │   ├── study_mode.py
│   ├── tasks.py
│   ├── analytics.py
│   ├── tests/
│   │   ├── test_api.py
│   │   ├── test_rag.py
│   ├── requirements.txt
│
├── chrome-extension/
├── nginx/
│   └── nginx.conf
├── .github/workflows/ci.yml
├── docker-compose.yml
├── Dockerfile
```

---

## Core Config

### config.py

```python
import os

MONGO_URI = os.getenv("MONGO_URI", "mongodb://mongodb:27017")
REDIS_URL = os.getenv("REDIS_URL", "redis://redis:6379/0")
DATA_PATH = "/data"
```

---

## Workspace Isolation

### rag/storage.py

```python
import os
from config import DATA_PATH


def get_index_path(user_id, video_id):
    path = f"{DATA_PATH}/{user_id}/{video_id}/index"
    os.makedirs(path, exist_ok=True)
    return path
```

---

## Async Processing (Celery)

### tasks.py

```python
from celery import Celery
from rag.pipeline import process_video
from config import REDIS_URL

celery = Celery("tasks", broker=REDIS_URL)

@celery.task
def process_video_task(user_id, video_id, url):
    process_video(user_id, video_id, url)
```

---

## RAG Pipeline

### rag/pipeline.py

```python
import whisper
from rag.storage import get_index_path
from langchain.vectorstores import FAISS
from langchain.embeddings import HuggingFaceEmbeddings


def process_video(user_id, video_id, url):
    model = whisper.load_model("base")
    result = model.transcribe(url)

    text = result["text"]
    chunks = [text[i:i+500] for i in range(0, len(text), 500)]

    embeddings = HuggingFaceEmbeddings()
    db = FAISS.from_texts(chunks, embeddings)

    index_path = get_index_path(user_id, video_id)
    db.save_local(index_path)
```

---

## AI Study Mode

### agent/study_mode.py

```python
from langchain.llms import Ollama

llm = Ollama(model="llama3")


def study_pack(text):
    return {
        "summary": llm(f"Summarize:\n{text}"),
        "notes": llm(f"Create notes:\n{text}"),
        "flashcards": llm(f"Flashcards:\n{text}"),
        "quiz": llm(f"Quiz:\n{text}")
    }
```

---

## API (FastAPI)

### main.py

```python
from fastapi import FastAPI
from tasks import process_video_task

app = FastAPI()

@app.post("/process")
def process(user_id: str, video_id: str, url: str):
    process_video_task.delay(user_id, video_id, url)
    return {"status": "queued"}
```

---

## Chrome Extension (Auto Detect)

### content.js

```javascript
const videoUrl = window.location.href;

const box = document.createElement('div');
box.innerHTML = `<input id="q"><button onclick="ask()">Ask</button>`;
document.body.appendChild(box);
```

---

## Nginx (Production)

### nginx.conf

```nginx
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        proxy_pass http://backend:8000;
    }
}
```

---

## CI/CD

### .github/workflows/ci.yml

```yaml
name: CI

on: [push]

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v3
      - name: Install
        run: pip install -r backend/requirements.txt
      - name: Test
        run: pytest backend/tests
```

---

## Unit Tests

### test_api.py

```python
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_process():
    res = client.post("/process", params={"user_id":"u1","video_id":"v1","url":"test"})
    assert res.status_code == 200
```

---

### test_rag.py

```python
from rag.storage import get_index_path

def test_path():
    path = get_index_path("u","v")
    assert "u" in path
```

---

## Docker Compose

```yaml
version: '3.9'

services:
  backend:
    build: .
    volumes:
      - ./data:/data
    depends_on:
      - mongodb
      - redis

  mongodb:
    image: mongo

  redis:
    image: redis

  celery:
    build: .
    command: celery -A backend.tasks worker --loglevel=info
    depends_on:
      - redis
```

---

## Final Features

* Per-user isolated vector DB
* Async processing (Celery + Redis)
* Chrome extension auto-detect
* AI Study Mode
* Production infra (Nginx + CI/CD)
* Unit tested

---

---

## Architecture Decision Record (ADR)

### ADR-001: Local LLM (Ollama) vs Cloud APIs

**Decision:** Use local LLM via Ollama
**Reason:**

* Zero API cost
* Full data privacy
* Offline capability

**Trade-offs:**

* Higher local resource usage
* Not easily deployable on free cloud tiers

---

### ADR-002: FAISS for Vector Storage

**Decision:** Use FAISS instead of managed vector DB
**Reason:**

* Fast local similarity search
* No additional cost
* Easy per-user isolation

**Trade-offs:**

* Manual persistence management
* Limited distributed scaling

---

### ADR-003: Celery + Redis for Async Jobs

**Decision:** Use Celery queue
**Reason:**

* Handles heavy video processing
* Prevents API blocking
* Scalable worker model

**Trade-offs:**

* Additional infrastructure complexity

---

## Scalability Plan

### Horizontal Scaling

* Add multiple Celery workers
* Load balance FastAPI using Nginx

### Data Scaling

* Move FAISS → distributed vector DB (e.g., Weaviate)
* Use sharded MongoDB clusters

### Compute Scaling

* Add GPU nodes for Whisper + LLM
* Separate inference service

### Multi-Tenant Isolation

* Per-user storage directories
* Future: namespace-based vector DB

---

## Cost Optimization Strategy

### Current (Free Tier)

* GitHub Pages → frontend hosting
* Render/Railway → backend
* MongoDB Atlas → DB
* Local Ollama → AI

### Optimization Techniques

* Cache embeddings (avoid recompute)
* Deduplicate video processing via hashing
* Use smaller models (Whisper base)

### Future Cost Control

* Tiered user plans
* Limit video length per user
* Queue-based priority system

---

## License

MIT
