import os
import io
import re
from typing import List, Dict, Any, Optional
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Response
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
import edge_tts

# Carica variabili d'ambiente da .env
load_dotenv()

from tutor_engine import TutorEngine
from drive_service import GoogleDriveManager

app = FastAPI(
    title="Professore Vocale AI",
    description="Tutor didattico vocale interattivo con Tecnica di Feynman, Quiz orali e sync su Google Drive.",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

tutor = TutorEngine()
drive_manager = GoogleDriveManager()

class ChatRequest(BaseModel):
    messages: List[Dict[str, str]]
    mode: str = "study"  # "study" oppure "quiz"
    study_material: Optional[str] = ""
    subject: Optional[str] = "Generale"
    api_key: Optional[str] = None

class SaveDriveRequest(BaseModel):
    messages: List[Dict[str, str]]
    subject: str = "Studio Vocale"
    api_key: Optional[str] = None

class TTSRequest(BaseModel):
    text: str
    voice: Optional[str] = "it-IT-DiegoNeural"
    rate: Optional[str] = "+0%"

def clean_text_for_speech(text: str) -> str:
    text = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', text)
    text = re.sub(r'[*_`#~]', '', text)
    text = re.sub(r'\s+', ' ', text).strip()
    return text

@app.get("/api/tts-stream")
async def tts_stream_get(text: str, voice: Optional[str] = "it-IT-DiegoNeural", rate: Optional[str] = "+0%"):
    try:
        clean_text = clean_text_for_speech(text)
        if not clean_text:
            raise HTTPException(status_code=400, detail="Testo vuoto")
        voice_to_use = voice or "it-IT-DiegoNeural"
        communicate = edge_tts.Communicate(clean_text, voice=voice_to_use, rate=rate or "+0%")
        
        async def audio_generator():
            async for chunk in communicate.stream():
                if chunk["type"] == "audio":
                    yield chunk["data"]

        return StreamingResponse(
            audio_generator(),
            media_type="audio/mpeg",
            headers={"Accept-Ranges": "bytes"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/tts")
async def tts_endpoint(req: TTSRequest):
    return await tts_stream_get(req.text, req.voice, req.rate)



@app.get("/api/status")
async def get_status():
    has_gemini_key = bool(os.getenv("GEMINI_API_KEY"))
    has_drive_creds = drive_manager.is_configured()
    return {
        "gemini_configured": has_gemini_key,
        "drive_configured": has_drive_creds,
        "default_model": os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
    }

@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest):
    try:
        active_engine = tutor
        if req.api_key:
            active_engine = TutorEngine(api_key=req.api_key)

        reply = active_engine.generate_response(
            messages=req.messages,
            mode=req.mode,
            study_material=req.study_material or ""
        )
        return {"reply": reply}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):
    try:
        import pypdf
        content = await file.read()
        reader = pypdf.PdfReader(io.BytesIO(content))
        text_parts = []
        for i, page in enumerate(reader.pages):
            page_text = page.extract_text()
            if page_text:
                text_parts.append(page_text)

        full_text = "\n\n".join(text_parts)
        if not full_text.strip():
            raise ValueError("Il PDF non contiene testo leggibile o è scansionato come sola immagine.")

        return {
            "filename": file.filename,
            "pages": len(reader.pages),
            "characters": len(full_text),
            "text": full_text
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Errore lettura PDF: {str(e)}")

@app.post("/api/save-drive")
async def save_drive_endpoint(req: SaveDriveRequest):
    try:
        active_engine = tutor
        if req.api_key:
            active_engine = TutorEngine(api_key=req.api_key)

        if not req.messages:
            raise HTTPException(status_code=400, detail="Nessun messaggio presente nella sessione di studio.")

        # 1. Genera la scheda di studio strutturata
        summary_markdown = active_engine.generate_study_summary(
            conversation_history=req.messages,
            subject=req.subject
        )

        # 2. Salva su Google Drive (o backup locale)
        result = drive_manager.save_note(
            subject=req.subject,
            content=summary_markdown
        )
        result["summary_preview"] = summary_markdown
        return result

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# Servizio file statici e interfaccia
app.mount("/static", StaticFiles(directory="static"), name="static")

@app.get("/")
async def root():
    return FileResponse("static/index.html")

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    print(f"🚀 Professore Vocale AI avviato su http://localhost:{port}")
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
