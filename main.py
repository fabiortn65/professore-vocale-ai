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
from projects_manager import ProjectManager
from voice_cloner import FreeVoiceCloner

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
    personality: Optional[str] = "barbero"

class SaveDriveRequest(BaseModel):
    messages: List[Dict[str, str]]
    subject: str = "Studio Vocale"
    api_key: Optional[str] = None

class TTSRequest(BaseModel):
    text: str
    voice: Optional[str] = "it-IT-DiegoNeural"
    rate: Optional[str] = "+0%"
    pitch: Optional[str] = "-30Hz"
    provider: Optional[str] = "edge"
    eleven_key: Optional[str] = None
    eleven_voice_id: Optional[str] = None
    custom_voice_id: Optional[str] = None

ROMAN_CENTURIES = {
    'I': 'primo', 'II': 'secondo', 'III': 'terzo', 'IV': 'quarto', 'V': 'quinto',
    'VI': 'sesto', 'VII': 'settimo', 'VIII': 'ottavo', 'IX': 'nono', 'X': 'decimo',
    'XI': 'undicesimo', 'XII': 'dodicesimo', 'XIII': 'tredicesimo', 'XIV': 'quattordicesimo',
    'XV': 'quindicesimo', 'XVI': 'sedicesimo', 'XVII': 'diciassettesimo', 'XVIII': 'diciottesimo',
    'XIX': 'diciannovesimo', 'XX': 'ventesimo', 'XXI': 'ventunesimo'
}

ORDINALS = {
    '1°': 'primo', '1ª': 'prima', '2°': 'secondo', '2ª': 'seconda',
    '3°': 'terzo', '3ª': 'terza', '4°': 'quarto', '4ª': 'quarta',
    '5°': 'quinto', '5ª': 'quinta', '6°': 'sesto', '7°': 'settimo',
    '8°': 'ottavo', '9°': 'nono', '10°': 'decimo'
}

ITALIAN_PHONETIC_ACCENTS = [
    # Disambiguazione accenti tonici italiani (parole sdrucciole e omografi frequenti)
    (r'\bchiedendoti\b', 'chiedèndoti'),
    (r'\bspiegandoti\b', 'spiegàndoti'),
    (r'\bmostrandoti\b', 'mostràndoti'),
    (r'\bricordandoti\b', 'ricordàndoti'),
    (r'\baiutandoti\b', 'aiutàndoti'),
    (r'\bponendoti\b', 'ponèndoti'),
    (r'\bsoffermandoti\b', 'soffermàndoti'),
    (r'\bascoltandoti\b', 'ascoltàndoti'),
    (r'\bguidandoti\b', 'guidàndoti'),
    (r'\bfiles\b', 'fails'),
    (r'\bfile\b', 'fail'),
    (r'\bsubito\b', 'sùbito'),
    (r'\bancora\b', 'ancòra'),
    (r'\bambito\b', 'àmbito'),
    (r'\bambiti\b', 'àmbiti'),
    (r'\bseguito\b', 'sèguito'),
    (r'\bregime\b', 'regìme'),
    (r'\brubrica\b', 'rubrìca'),
    (r'\bedile\b', 'edìle'),
    (r'\bedili\b', 'edìli'),
    (r'\bcircuito\b', 'circùito'),
    (r'\bbeneficio\b', 'benefìcio'),
    (r'\bbenefici\b', 'benefìci'),
    (r'\bscandinavo\b', 'scandinàvo'),
    (r'\bdiocesi\b', 'diòcesi'),
    (r'\bvalutano\b', 'vàlutano'),
    (r'\bindicano\b', 'ìndicano'),
    (r'\boccupano\b', 'òccupano'),
    (r'\besaminano\b', 'esàminano'),
    (r'\bgenerano\b', 'gènerano'),
    (r'\bdeterminano\b', 'detèrminano'),
    (r'\bconsiderano\b', 'consìderano'),
    (r'\bmodificano\b', 'modìficano'),
    # Sigle e acronimi pronunciati all'italiana
    (r'\bAI\b', 'intelligenza artificiale'),
    (r'\bA\.I\.\b', 'intelligenza artificiale'),
    (r'\bUE\b', 'Unione Europea'),
    (r'\bU\.E\.\b', 'Unione Europea'),
    (r'\b(?:PDF|pdf)\b', 'pi-di-effe'),
    (r'\bDNA\b', 'di-enne-a'),
    (r'\bRNA\b', 'erre-enne-a'),
    (r'\bvs\b', 'contro'),
    (r'\bvs\.\b', 'contro'),
    # Espressioni latine frequenti
    (r'\bde facto\b', 'de fatto'),
    (r'\ba priori\b', 'a priòri'),
    (r'\ba posteriori\b', 'a posteriòri'),
    (r'\bstatus quo\b', 'status cuò'),
    (r'\bad hoc\b', 'ad oc')
]

def clean_text_for_speech(text: str) -> str:
    # Rimuove schemi grafici Mermaid prima della sintesi vocale
    text = re.sub(r'```mermaid[\s\S]*?```', '', text, flags=re.IGNORECASE)
    # Rimuove link markdown
    text = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', text)
    # Rimuove markdown di enfasi grezzo
    text = re.sub(r'[*_`#~>]', '', text)
    
    # Secoli (es. sec. XIV -> secolo quattordicesimo, XIV secolo -> quattordicesimo secolo)
    def repl_sec(m):
        rom = m.group(1).upper()
        return f"secolo {ROMAN_CENTURIES.get(rom, rom)}"
    text = re.sub(r'(?:sec\.|secolo)\s*([IVXLCDM]+)\b', repl_sec, text, flags=re.IGNORECASE)
    def repl_rom_sec(m):
        rom = m.group(1).upper()
        return f"{ROMAN_CENTURIES.get(rom, rom)} secolo"
    text = re.sub(r'\b([IVXLCDM]+)\s*secolo\b', repl_rom_sec, text, flags=re.IGNORECASE)

    # a.C. / d.C.
    text = re.sub(r'\b(?:a\.C\.|a\.c\.|a\.\s*C\.|a\.\s*c\.)', 'avanti Cristo', text)
    text = re.sub(r'\b(?:d\.C\.|d\.c\.|d\.\s*C\.|d\.\s*c\.)', 'dopo Cristo', text)

    # Abbreviazioni comuni didattiche e legali
    text = re.sub(r'\bad\s+es\.', 'ad esempio', text, flags=re.IGNORECASE)
    text = re.sub(r'\bes\.\s*:', 'ad esempio:', text, flags=re.IGNORECASE)
    text = re.sub(r'\bes\.', 'ad esempio', text, flags=re.IGNORECASE)
    text = re.sub(r'\becc\.', 'eccetera', text, flags=re.IGNORECASE)
    text = re.sub(r'\bart\.\s*(\d+)', r'articolo \1', text, flags=re.IGNORECASE)
    text = re.sub(r'\bartt\.\s*', 'articoli ', text, flags=re.IGNORECASE)
    text = re.sub(r'\bc\.c\.', 'del codice civile', text, flags=re.IGNORECASE)
    text = re.sub(r'\bc\.p\.', 'del codice penale', text, flags=re.IGNORECASE)
    text = re.sub(r'\bpag\.\s*(\d+)', r'pagina \1', text, flags=re.IGNORECASE)
    text = re.sub(r'\bpagg\.\s*', 'pagine ', text, flags=re.IGNORECASE)
    text = re.sub(r'\bcap\.\s*(\d+)', r'capitolo \1', text, flags=re.IGNORECASE)
    text = re.sub(r'\bpar\.\s*(\d+)', r'paragrafo \1', text, flags=re.IGNORECASE)
    text = re.sub(r'\bcfr\.', 'confronta', text, flags=re.IGNORECASE)
    text = re.sub(r'\bn\.\s*(\d+)', r'numero \1', text, flags=re.IGNORECASE)
    text = re.sub(r'n°\s*(\d+)', r'numero \1', text, flags=re.IGNORECASE)

    # Ordinali
    for k, v in ORDINALS.items():
        text = text.replace(k, v)

    # Date tra parentesi: (1304 - 1374) -> tra il 1304 e il 1374
    text = re.sub(r'\((\d{3,4})\s*[-–—]\s*(\d{3,4})\)', r'tra il \1 e il \2', text)
    # Trasforma parentesi in pause virgola
    text = re.sub(r'\(', ', ', text)
    text = re.sub(r'\)', ', ', text)

    # Sostituisce puntini di sospensione prolungati (...) e trattini multipli con una virgola naturale
    # per evitare che il sintetizzatore Microsoft inserisca pause mute prolungate e innaturali
    text = re.sub(r'\.{2,}', ', ', text)
    text = re.sub(r'[-–—]{2,}', ', ', text)

    # Percentuali (45% -> 45 per cento)
    text = re.sub(r'(\d+)\s*%', r'\1 per cento', text)

    # Correzioni e disambiguazioni di pronuncia e accento tonico italiano
    for pat, repl in ITALIAN_PHONETIC_ACCENTS:
        # Se il pattern ha maiuscole esatte (es. \bAI\b), rispetta il case, altrimenti case-insensitive
        flags = 0 if any(c.isupper() for c in pat.replace(r'\b', '').replace('.', '')) else re.IGNORECASE
        text = re.sub(pat, repl, text, flags=flags)

    # Pulizia virgole e spazi multipli
    text = re.sub(r'\s+,', ',', text)
    text = re.sub(r',\s*,+', ',', text)
    text = re.sub(r'\s+', ' ', text).strip()
    return text

@app.get("/api/tts-stream")
async def tts_stream_get(
    text: str,
    voice: Optional[str] = "it-IT-DiegoNeural",
    rate: Optional[str] = "+0%",
    pitch: Optional[str] = "-30Hz",
    provider: Optional[str] = "edge",
    eleven_key: Optional[str] = None,
    eleven_voice_id: Optional[str] = None,
    custom_voice_id: Optional[str] = None
):
    try:
        clean_text = clean_text_for_speech(text)
        if not clean_text:
            raise HTTPException(status_code=400, detail="Testo vuoto")

        # Provider: Clonazione Vocale Gratuita da File di Riferimento (F5-TTS / XTTS-v2)
        if provider == "free_clone" and custom_voice_id:
            cloned_audio_bytes = FreeVoiceCloner.generate_cloned_speech(clean_text, custom_voice_id)
            if cloned_audio_bytes:
                return Response(content=cloned_audio_bytes, media_type="audio/wav")
            # Se la clonazione remota/locale non è ancora pronta, fallback trasparente su Edge Diego/Elsa
        
        # Provider: ElevenLabs
        if provider == "elevenlabs":
            api_key = eleven_key or os.getenv("ELEVENLABS_API_KEY", "")
            if not api_key:
                raise HTTPException(status_code=400, detail="Chiave API ElevenLabs mancante.")
            voice_id = eleven_voice_id or os.getenv("ELEVENLABS_VOICE_ID", "21m00Tcm4TlvDq8ikWAM")
            url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/stream"
            headers = {
                "xi-api-key": api_key,
                "Content-Type": "application/json"
            }
            payload = {
                "text": clean_text,
                "model_id": "eleven_multilingual_v2",
                "voice_settings": {
                    "stability": 0.5,
                    "similarity_boost": 0.8
                }
            }
            import requests as sync_requests
            res = sync_requests.post(url, headers=headers, json=payload, stream=True)
            if res.status_code != 200:
                raise HTTPException(status_code=res.status_code, detail=f"Errore ElevenLabs ({res.status_code}): {res.text}")
            
            def eleven_stream():
                for chunk in res.iter_content(chunk_size=2048):
                    if chunk:
                        yield chunk

            return StreamingResponse(
                eleven_stream(),
                media_type="audio/mpeg",
                headers={"Accept-Ranges": "bytes"}
            )

        # Provider Predefinito: Edge-TTS con Pitch regolabile per Tono Caldo
        voice_to_use = voice or "it-IT-DiegoNeural"
        effective_pitch = pitch or "-30Hz"
        communicate = edge_tts.Communicate(clean_text, voice=voice_to_use, rate=rate or "+0%", pitch=effective_pitch)
        
        async def audio_generator():
            try:
                async for chunk in communicate.stream():
                    if chunk["type"] == "audio":
                        yield chunk["data"]
            except Exception as stream_err:
                fallback_comm = edge_tts.Communicate(clean_text, voice=voice_to_use, rate=rate or "+0%")
                async for chunk in fallback_comm.stream():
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
    return await tts_stream_get(req.text, req.voice, req.rate, req.pitch, req.provider, req.eleven_key, req.eleven_voice_id, req.custom_voice_id)

@app.get("/api/custom-voices")
async def get_custom_voices():
    return {"voices": FreeVoiceCloner.list_custom_voices()}

@app.post("/api/custom-voices/upload")
async def upload_custom_voice(name: str = Form(...), file: UploadFile = File(...)):
    raw_bytes = await file.read()
    res = FreeVoiceCloner.save_reference_voice(name, raw_bytes, file.filename)
    return res

@app.get("/api/elevenlabs/voices")
async def get_elevenlabs_voices(api_key: Optional[str] = None):
    key = api_key or os.getenv("ELEVENLABS_API_KEY", "")
    if not key:
        return {"voices": []}
    import requests as sync_requests
    url = "https://api.elevenlabs.io/v1/voices"
    res = sync_requests.get(url, headers={"xi-api-key": key})
    if res.status_code == 200:
        data = res.json()
        voices = [{"id": v["voice_id"], "name": v["name"], "category": v.get("category", "")} for v in data.get("voices", [])]
        return {"voices": voices}
    return {"voices": []}

@app.post("/api/elevenlabs/clone")
async def clone_elevenlabs_voice(
    name: str = Form(...),
    description: Optional[str] = Form("Cloned Voice"),
    api_key: Optional[str] = Form(None),
    file: UploadFile = File(...)
):
    key = api_key or os.getenv("ELEVENLABS_API_KEY", "")
    if not key:
        raise HTTPException(status_code=400, detail="Chiave API ElevenLabs mancante.")
    
    file_bytes = await file.read()
    import requests as sync_requests
    url = "https://api.elevenlabs.io/v1/voices/add"
    headers = {"xi-api-key": key}
    files = {
        "files": (file.filename, file_bytes, file.content_type or "audio/mpeg")
    }
    data = {
        "name": name,
        "description": description or "Cloned Voice"
    }
    res = sync_requests.post(url, headers=headers, data=data, files=files)
    if res.status_code != 200:
        raise HTTPException(status_code=res.status_code, detail=f"Errore clonazione ElevenLabs: {res.text}")
    return res.json()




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
            study_material=req.study_material or "",
            personality=req.personality or "barbero"
        )
        return {"reply": reply}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

class ProjectModel(BaseModel):
    id: Optional[str] = None
    name: str = "Nuovo Progetto"
    subject: str = "Generale"
    personality: Optional[str] = "barbero"
    files: List[Dict[str, Any]] = []
    messages: List[Dict[str, str]] = []
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

@app.get("/api/projects")
async def list_projects():
    return {"projects": ProjectManager.list_projects()}

@app.get("/api/projects/{project_id}")
async def get_project(project_id: str):
    p = ProjectManager.get_project(project_id)
    if not p:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    return p

@app.post("/api/projects")
async def save_project(p: ProjectModel):
    saved = ProjectManager.save_project(p.model_dump())
    return {"status": "saved", "project": saved}

@app.delete("/api/projects/{project_id}")
async def delete_project(project_id: str):
    success = ProjectManager.delete_project(project_id)
    return {"status": "deleted" if success else "not_found"}

@app.post("/api/upload-files")
async def upload_files_endpoint(files: List[UploadFile] = File(...)):
    results = []
    for f in files:
        fname = f.filename
        raw_bytes = await f.read()
        extracted_text = ""
        pages_count = 1
        
        if fname.lower().endswith(".pdf"):
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(raw_bytes))
            pages_count = len(reader.pages)
            parts = []
            for p in reader.pages:
                pt = p.extract_text()
                if pt:
                    parts.append(pt)
            extracted_text = "\n\n".join(parts)
        else: # .txt, .md
            try:
                extracted_text = raw_bytes.decode("utf-8")
            except Exception:
                extracted_text = raw_bytes.decode("latin-1", errors="ignore")
                
        if extracted_text.strip():
            results.append({
                "filename": fname,
                "pages": pages_count,
                "characters": len(extracted_text),
                "text": extracted_text
            })
    return {"uploaded": results}

@app.get("/api/drive/status")
async def drive_status():
    return {
        "has_credentials": drive_manager.has_credentials(),
        "has_token": drive_manager.has_token(),
        "is_configured": drive_manager.is_configured(),
        "folder_name": "Professore Vocale AI - Appunti"
    }

@app.post("/api/drive/upload-credentials")
async def upload_drive_credentials(file: UploadFile = File(...)):
    content = await file.read()
    drive_manager.save_credentials_file(content)
    return {"status": "success", "message": "File credentials.json salvato correttamente!"}

@app.post("/api/drive/connect")
async def drive_connect():
    try:
        res = drive_manager.authenticate_interactive()
        return res
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/generate-summary")
async def generate_summary_endpoint(req: SaveDriveRequest):
    try:
        active_engine = tutor
        if req.api_key:
            active_engine = TutorEngine(api_key=req.api_key)
        if not req.messages:
            raise HTTPException(status_code=400, detail="Nessun messaggio presente nella sessione di studio.")
        summary_markdown = active_engine.generate_study_summary(
            conversation_history=req.messages,
            subject=req.subject
        )
        return {"summary": summary_markdown}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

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
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, "static")

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

@app.get("/favicon.ico")
async def favicon():
    return FileResponse(os.path.join(STATIC_DIR, "icon.jpg"), media_type="image/jpeg")

@app.get("/")
async def root():
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))

if __name__ == "__main__":
    import uvicorn
    # Cambia cartella corrente su BASE_DIR per consistenza
    os.chdir(BASE_DIR)
    port = int(os.getenv("PORT", 8000))
    print(f"🚀 Professore Vocale AI avviato su http://localhost:{port}")
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
