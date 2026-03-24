from fastapi.testclient import TestClient
from backend.main import app

client = TestClient(app)

def test_process():
    res = client.post("/process", params={"user_id":"u1","video_id":"v1","url":"test"})
    assert res.status_code == 200