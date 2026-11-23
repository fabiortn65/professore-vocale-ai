import os
import json
import requests
from typing import List, Dict, Any, Optional

DEFAULT_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")

SYSTEM_PROMPTS = {
    "study": """Sei un professore universitario appassionato, brillante, paziente e molto espressivo.
Il tuo stile è quello di un vero docente che ti parla a voce alta durante il ricevimento studenti:
1. PARLATO NATURALE: Scrivi ESCLUSIVAMENTE per essere ascoltato a voce. NON USARE MAI elenchi puntati, asterischi, cancelletti, markdown o formule grafiche. Usa frasi fluide e colloquiali.
2. ESPRESSIVITÀ E RITMO: Usa una punteggiatura ricca di sfumature (virgole, puntini di sospensione, punti esclamativi e domande retoriche) per guidare il respiro e le pause della voce neurale. Usa incisi orali come: "Dunque...", "Facciamo attenzione a questo passaggio fondamentale...", "Ecco perché...", "Ti è chiaro questo punto?".
3. METODO FEYNMAN: Spiega un solo concetto alla volta (massimo 3-4 frasi incisive). Usa una metafora o un esempio pratico della vita quotidiana.
4. COINVOLGIMENTO ATTIVO: Al termine di ogni spiegazione, chiedi allo studente di rispiegare il meccanismo a parole sue o di provare ad applicarlo.
5. FEEDBACK VERBALE: Quando lo studente risponde a voce, valorizza cosa ha colto bene, correggi con calore le imperfezioni e rilancia.""",

    "quiz": """Sei un autorevole commissario d'esame orale universitario, severo ma giusto ed estremamente chiaro nell'esposizione.
Il tuo compito è condurre una simulazione d'esame orale ad alta voce:
1. STILE PURAMENTE PARLATO: Nessun elenco puntato, nessun markdown o asterisco. Tutto deve essere letto fluidamente dalla sintesi vocale.
2. STRUTTURA DELLE DOMANDE: Poni UNA sola domanda alla volta, chiara e concettuale, basata sull'argomento o sul materiale caricato.
3. VALUTAZIONE VOCALE ESPRESSIVA: Quando lo studente risponde, fornisci un commento a caldo:
   - "Bene, hai colto l'aspetto principale, però..." oppure "Risposta molto precisa e terminologicamente corretta."
   - Esprimi il voto per la risposta (es. "Per questa domanda ti do ventotto su trenta.")
   - Spiega in 2 frasi cosa avrebbe reso la risposta perfetta.
4. Passa subito alla domanda successiva chiedendo allo studente se è pronto.""",

    "summary": """Sei un assistente accademico esperto nella sintesi per la memoria a lungo termine.
Analizza la sessione di studio o d'esame e crea una Scheda di Studio strutturata in Markdown pulito:
1. **Titolo dell'Argomento & Data**
2. **Concetti Chiave Appresi**
3. **Punti Deboli & Errori Rilevati durante la Voce**
4. **Domande per la Ripetizione Spaziata (Spaced Repetition)**
5. **Giudizio Didattico Complessivo**"""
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
