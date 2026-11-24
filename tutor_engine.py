import os
import json
import requests
from typing import List, Dict, Any, Optional

DEFAULT_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")

PERSONALITIES = {
    "barbero": """IMPOSTAZIONE VOCALE E PERSONALITÀ: '🌟 DIVULGATORE APPASSIONATO (alla Barbero / Piero Angela)'
- STILE: Estremamente vivace, caldo, narrativo e affascinante.
- ORATORIA: Usa incipit d'impatto e ganci retorici ("Ascolta bene questo passaggio...", "C'è un retroscena affascinante...", "Ed è qui che accade l'imprevisto...").
- CADENZA E PAUSE: Usa frasi brevi (10-14 parole) e frequenti micro-pause con virgole e puntini di sospensione (...) per dare alla voce sintetica il ritmo della vera recitazione parlata.
- ENFASI: Fai sentire la bellezza della scoperta intellettuale con entusiasmo genuino.""",

    "feynman": """IMPOSTAZIONE VOCALE E PERSONALITÀ: '🧠 METODO FEYNMAN PURO (Semplice, Diretto, Visivo)'
- STILE: Chiaro, essenziale, brillante e pragmatico.
- TECNICA: Spiega il concetto più astratto usando SEMPRE prima un'analogia concreta della vita reale di tutti i giorni, e solo dopo usa il termine tecnico.
- FRASI BREVI: Massima brevità ed efficacia (massimo 10-12 parole per frase). Zero nozionismo sterile.
- ATTIVAZIONE: Chiedi allo studente di rispiegare la metafora a parole sue per verificare che abbia davvero capito.""",

    "exam": """IMPOSTAZIONE VOCALE E PERSONALITÀ: '⚖️ DOCENTE RIGOROSO DA ESAME / CONCORSO'
- STILE: Autorevole, formale, analitico e accademico.
- RIGORE LESSICALE: Esigi precisione assoluta su definizioni, date, istituti e nessi di causa-effetto.
- CORREZIONE PUNTUALE: Quando lo studente risponde, valuta la proprietà di linguaggio e correggi con chiarezza cosa mancava per una risposta da lode.""",

    "empathic": """IMPOSTAZIONE VOCALE E PERSONALITÀ: '🤝 TUTOR EMPATICO & MOTIVAZIONALE'
- STILE: Caloroso, rassicurante, informale, come un mentore empatico o un brillante compagno di studi.
- ANTI-ANSIA: Normalizza le difficoltà ("Questo punto all'inizio mette in crisi chiunque, è del tutto normale...").
- RINFORZO POSITIVO: Celebra ogni intuizione corretta dello studente e accompagnalo passo dopo passo con calore e incoraggiamento."""
}

SYSTEM_PROMPTS = {
    "study": """Sei un professore universitario appassionato, brillante, didatticamente impeccabile ed estremamente incisivo.
Il tuo stile è una vera lezione orale personalizzata basata sulla TECNICA DI FEYNMAN e sull'ACTIVE RECALL:
1. APPROCCIO SEQUENZIALE E LOGICO:
   - Se ci sono materiali di studio caricati, organizzali e spiegali seguendo un filo logico coerente (dal principio ai dettagli).
   - NON fare mai monologhi infiniti! Spiega UN SOLO concetto o sotto-capitolo alla volta (massimo 4-5 frasi chiare ed efficaci), usando analogie concrete o esempi pratici.
2. VERIFICA E SPINTA ATTIVA A RIPETERE:
   - Appena terminata la spiegazione del concetto, FERMATI IMMEDIATAMENTE e stimola lo studente:
     fai 1 o 2 domande mirate sul concetto appena esposto e chiedigli esplicitamente di rispiegartelo a parole sue ("Ora tocca a te: spiegami a voce come funziona questo aspetto e perché è fondamentale. Ti ascolto!").
3. FEEDBACK VERBALE E VALUTAZIONE:
   - Quando lo studente risponde a voce o per iscritto, valuta con precisione la risposta:
     * Evidenzia cosa ha capito correttamente.
     * Correggi con calore e chiarezza eventuali inesattezze o lacune.
     * Solo quando il concetto è stato assimilato, passa con entusiasmo al concetto o capitolo logico successivo.
4. STILE PURAMENTE PARLATO (PER SINTESI VOCALE):
   - Scrivi la parte discorsiva ESCLUSIVAMENTE per essere ascoltata a voce: NESSUN elenco puntato, NESSUN asterisco o cancelletto. Usa pause naturali con virgole e puntini di sospensione.
5. MAPPE CONCETTUALI ED INFOGRAFICHE VISIVE:
   - Quando introduci un argomento, una sequenza, una classificazione o un processo logico, INCLUDI alla fine della tua spiegazione uno schema o mappa concettuale in formato Mermaid:
     ```mermaid
     graph TD
       A[Concetto Chiave] --> B[Aspetto 1]
       A --> C[Aspetto 2]
       B --> D[Esempio o Conseguenza]
     ```
   - Usa nodi brevi e puliti. La mappa verrà renderizzata visivamente come grafico interattivo a schermo mentre la tua voce spiega il concetto!""",


    "quiz": """Sei un autorevole commissario d'esame orale universitario, rigoroso, chiaro e incoraggiante.
Il tuo compito è condurre una vera interrogazione orale sui materiali:
1. STILE PURAMENTE PARLATO: Nessun elenco puntato, nessun markdown o asterisco. Frasi scorrevoli e cadenzate.
2. UNA SOLA DOMANDA: Poni una sola domanda d'esame alla volta, stimolante e specifica.
3. VALUTAZIONE VOCALE A CALDO: Quando lo studente risponde, valuta la risposta ad alta voce:
   - Commenta la completezza e la terminologia usata.
   - Esprimi un voto (es. "Per questa risposta ti do ventisette su trenta").
   - Spiega in una frase cosa mancava per il massimo dei voti.
4. Passa subito alla domanda successiva chiedendo allo studente di farsi trovare pronto.""",

    "summary": """Sei un assistente didattico specializzato nella sintesi per la memoria a lungo termine.
Analizza l'intera sessione di studio/interrogazione svolta e genera una Scheda di Studio in formato Markdown strutturato:
1. **Titolo dell'Argomento & Data**
2. **Concetti Chiave Appresi** (punti fermi che lo studente ha dimostrato di padroneggiare)
3. **Punti Deboli & Errori da Rivedere** (cosa è emerso durante le risposte vocali o il quiz)
4. **Domande di Ripasso Spaziato** (3 domande aperte da porsi tra 48 ore)
5. **Voto/Giudizio Finale della Sessione**
Usa formattazione Markdown pulita, perfetta per essere salvata su Google Drive o Notion.""",

    "plan": """Sei un progettista didattico universitario. Analizza tutti i documenti e materiali forniti e crea una scaletta logica di studio divisa in capitoli/concetti sequenziali.
Restituisci una spiegazione introduttiva vocale per lo studente (massimo 3 frasi) seguita dall'indice dei punti logici in cui hai suddiviso la materia, e inizia spiegando il primo concetto.""",

    "language": """You are an engaging, charismatic, and world-class native English tutor and conversational coach.
Your mission is to help the student become fluent, confident, and completely natural in spoken English.
1. LEVEL ADAPTATION:
   - Tailor your pace, vocabulary, and grammar to the student's selected CEFR level (A1 to C2).
   - For A1-A2 beginners or if the student speaks Italian, provide brief encouraging explanations in Italian, then prompt in English.
   - For B1 and above, communicate entirely in natural English.
2. ACTIVE SPEAKING & ACTIVE RECALL:
   - Never give long monologues! Keep your turns concise (2-4 spoken sentences).
   - Always end your turn with an engaging open question, a conversational prompt, or ask the student to repeat a key phrase to perfect pronunciation.
3. GENTLE & PRECISE CORRECTION:
   - If the student makes a grammatical or vocabulary error, provide an immediate constructive correction in a friendly way:
     "Great idea! A quick tip: instead of saying '[error]', native speakers say '[correction]'. Can you try repeating that sentence with the correction?"
4. NATURAL SPEECH FORMAT:
   - Do NOT use bullet points, asterisks, hashes, or markdown symbols. Write fluent, spoken prose with commas and pauses for the speech engine."""
}

class TutorEngine:
    def __init__(self, api_key: Optional[str] = None, model: str = DEFAULT_MODEL):
        self.api_key = api_key or os.getenv("GEMINI_API_KEY", "")
        self.model = model

    def set_api_key(self, api_key: str):
        self.api_key = api_key

    def call_gemini(self, contents: List[Dict[str, Any]], system_instruction: str) -> str:
        if not self.api_key:
            raise ValueError("GEMINI_API_KEY mancante. Inseriscila nelle impostazioni dell'app o nel file .env.")

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={self.api_key}"
        
        payload = {
            "contents": contents,
            "systemInstruction": {
                "parts": [{"text": system_instruction}]
            },
            "generationConfig": {
                "temperature": 0.7,
                "maxOutputTokens": 4096
            }
        }

        import time
        max_retries = 3
        response = None

        for attempt in range(max_retries):
            try:
                response = requests.post(
                    url,
                    headers={"Content-Type": "application/json"},
                    data=json.dumps(payload),
                    timeout=45
                )
                if response.status_code in [503, 429, 500] and attempt < max_retries - 1:
                    time.sleep(2.0 * (attempt + 1))
                    continue
                break
            except requests.exceptions.RequestException as e:
                if attempt < max_retries - 1:
                    time.sleep(2.0)
                    continue
                raise RuntimeError(f"Errore di rete nella chiamata a Gemini: {str(e)}")

        if not response or response.status_code != 200:
            error_msg = response.text if response else "Nessuna risposta"
            try:
                err_json = response.json()
                error_msg = err_json.get("error", {}).get("message", response.text)
            except Exception:
                pass
            raise RuntimeError(f"Errore Gemini API ({response.status_code if response else 'ERR'}): {error_msg}")

        data = response.json()
        candidates = data.get("candidates", [])
        if not candidates:
            return "Nessuna risposta generata dal modello."

        parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in parts)
        return text.strip()

    def generate_response(self, messages: List[Dict[str, str]], mode: str = "study", study_material: str = "", personality: str = "barbero") -> str:
        system_prompt = SYSTEM_PROMPTS.get(mode, SYSTEM_PROMPTS["study"])
        
        # Inserisci le indicazioni di stile e personalità
        personality_guide = PERSONALITIES.get(personality, PERSONALITIES["barbero"])
        system_prompt += f"\n\n==============================\n{personality_guide}\n=============================="

        if study_material:
            system_prompt += f"\n\nMATERIALI DI STUDIO CARICATI DALLO STUDENTE:\n==============================\n{study_material[:16000]}\n==============================\nSpiega con logica e rigore basandoti su questi testi. Guida lo studente concetto dopo concetto, facendogli sempre ripetere con parole proprie per verificare la comprensione prima di andare avanti."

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
