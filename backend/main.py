from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from backend.tasks import process_video_task

app = FastAPI(title="VideoRAG API", version="1.0.0")

# Allow frontend (file:// and localhost) to connect
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"status": "ok", "service": "VideoRAG API"}


@app.post("/process")
def process(
    user_id: str = Query(..., description="Unique user identifier"),
    video_id: str = Query(..., description="Unique video identifier"),
    url: str = Query(..., description="Video URL to process"),
):
    """Submit a video URL for async transcription and RAG indexing."""
    process_video_task.delay(user_id, video_id, url)
    return {"status": "queued", "user_id": user_id, "video_id": video_id}


@app.post("/query")
def query_video(
    user_id: str = Query(..., description="User identifier"),
    video_id: str = Query(..., description="Video identifier"),
    query: str = Query(..., description="Question to ask"),
):
    """Query the RAG index for a processed video."""
    from backend.rag.storage import get_index_path
    from langchain_community.vectorstores import FAISS
    from langchain_community.embeddings import HuggingFaceEmbeddings
    from langchain_community.llms import Ollama

    index_path = get_index_path(user_id, video_id)
    embeddings = HuggingFaceEmbeddings()
    db = FAISS.load_local(index_path, embeddings, allow_dangerous_deserialization=True)
    docs = db.similarity_search(query, k=4)
    context = "\n".join([d.page_content for d in docs])

    llm = Ollama(model="llama3")
    answer = llm(f"Answer based on context:\n{context}\n\nQuestion: {query}")
    return {"answer": answer, "user_id": user_id, "video_id": video_id}


@app.post("/study")
def study_mode(payload: dict):
    """Generate a full AI study pack from text."""
    from backend.agent.study_mode import study_pack

    text = payload.get("text", "")
    if not text:
        return {"error": "text is required"}

    result = study_pack(text)
    result["user_id"]  = payload.get("user_id")
    result["video_id"] = payload.get("video_id")
    return result