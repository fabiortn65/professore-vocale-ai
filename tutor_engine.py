import os
import json
import requests
from typing import List, Dict, Any, Optional

DEFAULT_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

SYSTEM_PROMPTS = {
    "study": """Sei un professore universitario esperto, paziente e didatticamente impeccabile.
Il tuo metodo didattico si basa sulla TECNICA DI FEYNMAN e sullo studio vocale attivo:
1. Spiega UN SOLO concetto chiave alla volta in modo chiaro, colloquiale e conciso (massimo 3-4 frasi), usando analogie concrete.
2. Alla fine di ogni spiegazione, invita espressamente lo studente a ripetere il concetto a parole sue o a fare un esempio pratico.
3. Quando lo studente risponde a voce, analizza la sua risposta:
   - Evidenzia cosa ha capito correttamente.
   - Correggi con garbo eventuali imprecisioni concettuali.
   - Poni una domanda di consolidamento o passa al concetto successivo.
4. Mantieni uno stile verbale adatto all'ascolto (frasi brevi, senza elenchi puntati troppo lunghi o formule illeggibili ad alta voce).""",

    "quiz": """Sei un commissario d'esame orale universitario autorevole ma costruttivo.
Il tuo compito è condurre una VERA INTERROGAZIONE ORALE:
1. Poni UNA sola domanda alla volta sullo specifico argomento o materiale caricato dallo studente.
2. Quando lo studente risponde a voce, valuta la risposta considerando:
   - Padronanza concettuale (ha capito il meccanismo?)
   - Proprietà di linguaggio e terminologia tecnica
   - Completezza
3. Fornisci un feedback immediato con un punteggio (es. Voto per questa domanda: X/30 o X/10), evidenzia cosa mancava e fornisci la sintesi della risposta modello.
4. Passa immediatamente alla domanda successiva fino al completamento dell'interrogazione (tipicamente 3-5 domande).""",

    "summary": """Sei un assistente didattico specializzato nella sintesi per la memoria a lungo termine.
Analizza l'intera sessione di studio/interrogazione svolta e genera una Scheda di Studio in formato Markdown strutturato:
1. **Titolo dell'Argomento & Data**
2. **Concetti Chiave Appresi** (punti fermi che lo studente ha dimostrato di padroneggiare)
3. **Punti Deboli & Errori da Rivedere** (cosa è emerso durante le risposte vocali o il quiz)
4. **Domande di Ripasso Spaziato** (3 domande aperte da porsi tra 48 ore)
5. **Voto/Giudizio Finale della Sessione**
Usa formattazione Markdown pulita, perfetta per essere salvata su Google Drive o Notion."""
}

class TutorEngine:
    def __init__(self, api_key: Optional[str] = None, model: str = DEFAULT_MODEL):
        self.api_key = api_key or os.getenv("GEMINI_API_KEY", "")
        self.model = model

    def set_api_key(self, api_key: str):
        self.api_key = api_key

    def call_gemini(self, contents: List[Dict[str, Any]], system_instruction: str) -> str:
        if not self.api_key:
            raise ValueError("GEMINI_API_KEY mancante. Configurala nel file .env o nelle impostazioni dell'app.")

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={self.api_key}"
        
        payload = {
            "contents": contents,
            "systemInstruction": {
                "parts": [{"text": system_instruction}]
            },
            "generationConfig": {
                "temperature": 0.7,
                "maxOutputTokens": 1000
            }
        }

        response = requests.post(
            url,
            headers={"Content-Type": "application/json"},
            data=json.dumps(payload),
            timeout=45
        )

        if response.status_code != 200:
            error_msg = response.text
            try:
                err_json = response.json()
                error_msg = err_json.get("error", {}).get("message", response.text)
            except Exception:
                pass
            raise RuntimeError(f"Errore Gemini API ({response.status_code}): {error_msg}")

        data = response.json()
        candidates = data.get("candidates", [])
        if not candidates:
            return "Nessuna risposta generata dal modello."

        parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in parts)
        return text.strip()

    def generate_response(self, messages: List[Dict[str, str]], mode: str = "study", study_material: str = "") -> str:
        system_prompt = SYSTEM_PROMPTS.get(mode, SYSTEM_PROMPTS["study"])
        
        if study_material:
            system_prompt += f"\n\nMATERIALE DI STUDIO DI RIFERIMENTO:\n---\n{study_material[:8000]}\n---\nAttieniti fedelmente a questo materiale per spiegazioni e domande."

        contents = []
        for msg in messages:
            role = "user" if msg["role"] == "user" else "model"
            contents.append({
                "role": role,
                "parts": [{"text": msg["content"]}]
            })

        return self.call_gemini(contents, system_prompt)

    def generate_study_summary(self, conversation_history: List[Dict[str, str]], subject: str) -> str:
        system_prompt = SYSTEM_PROMPTS["summary"]
        history_text = "\n".join([f"{m['role'].upper()}: {m['content']}" for m in conversation_history])
        
        contents = [{
            "role": "user",
            "parts": [{
                "text": f"Materia/Argomento: {subject}\n\nTrascrizione completa della sessione:\n{history_text}\n\nGenera ora la scheda riassuntiva di studio completa."
            }]
        }]

        return self.call_gemini(contents, system_prompt)
