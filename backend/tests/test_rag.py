from backend.rag.storage import get_index_path

def test_path():
    path = get_index_path("u","v")
    assert "u" in path