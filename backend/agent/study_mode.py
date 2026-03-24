from langchain_community.llms import Ollama

llm = Ollama(model="llama3")


def study_pack(text):
    return {
        "summary": llm(f"Summarize:\n{text}"),
        "notes": llm(f"Create notes:\n{text}"),
        "flashcards": llm(f"Flashcards:\n{text}"),
        "quiz": llm(f"Quiz:\n{text}")
    }