import whisper
from backend.rag.storage import get_index_path
from langchain_community.vectorstores import FAISS
from langchain_community.embeddings import HuggingFaceEmbeddings


def process_video(user_id, video_id, url):
    model = whisper.load_model("base")
    result = model.transcribe(url)

    text = result["text"]
    chunks = [text[i:i+500] for i in range(0, len(text), 500)]

    embeddings = HuggingFaceEmbeddings()
    db = FAISS.from_texts(chunks, embeddings)

    index_path = get_index_path(user_id, video_id)
    db.save_local(index_path)