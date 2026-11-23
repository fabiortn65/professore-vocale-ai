# 🎓 Professore Vocale AI

[![Python 3.10+](https://img.shields.io/badge/python-3.10+-blue.svg)](https://www.python.org/downloads/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg)](https://fastapi.tiangolo.com)
[![Gemini API](https://img.shields.io/badge/Google%20Gemini-2.5%20Flash-4285F4.svg)](https://ai.google.dev/)
[![Google Drive](https://img.shields.io/badge/Cloud-Google%20Drive-34A853.svg)](https://developers.google.com/drive)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Un tutor accademico intelligente con **interazione vocale in tempo reale**, basato sulla **Tecnica di Feynman**, progettato per spiegare concetti complessi, verificare la tua comprensione chiedendoti di rispiegarli a voce, condurre **interrogazioni e quiz orali con voti**, e salvare automaticamente schede di ripasso strutturate direttamente nel tuo **Google Drive**.

---

## ✨ Funzionalità Principali

- 🎙️ **Dialogo Vocale Naturale a Due Vie:**
  - **Ascolto (Speech-to-Text):** Parla liberamente al microfono senza dover digitare una sola parola.
  - **Risposta Vocale (Text-to-Speech):** Il professore risponde con una voce italiana fluida e naturale.
  - **Visualizer Audio Dinamico:** Effetto waveform quando il professore parla o quando stai parlando tu.

- 🧠 **Modalità Didattica Feynman (Spiegazione & Ripetizione):**
  - Il professore spiega un concetto alla volta in modo conciso e focalizzato.
  - Ti invita a ripeterlo a parole tue o a formulare un esempio concreto.
  - Analizza il tuo parlato, individua eventuali buchi concettuali e ti corregge con precisione.

- 🎯 **Modalità Quiz & Interrogazione Orale:**
  - Ti pone domande aperte tipiche di un esame universitario o scolastico.
  - Valuta a voce la tua risposta considerando padronanza, terminologia tecnica e completezza.
  - Assegna un voto e fornisce la risposta modello ideale.

- 📄 **Caricamento Dispense & PDF (RAG su misura):**
  - Carica le tue slide o dispense: il professore vocale si atterrà fedelmente al tuo programma di studio per spiegare e interrogare.

- ☁️ **Sincronizzazione Cloud con Google Drive:**
  - Al termine dello studio, genera una **Scheda di Studio Strutturata** con:
    - Concetti padroneggiati.
    - Punti deboli ed errori commessi durante la voce.
    - 3 domande per la ripetizione spaziata (*spaced repetition* a 48 ore).
  - La carica automaticamente in una cartella dedicata su Google Drive in formato Google Doc/Markdown (con fallback su backup locale se non autenticato).

---

## 📁 Struttura del Progetto

```
professore-vocale-ai/
│
├── main.py               # Server FastAPI e API endpoints
├── tutor_engine.py       # Motore logico didattico (Gemini API & System Prompts)
├── drive_service.py      # Integrazione Google Drive API e salvataggio schede
├── requirements.txt      # Dipendenze Python
├── .env.example          # Template variabili d'ambiente
├── .gitignore            # Esclusione credenziali, token e cache per GitHub
│
└── static/
    ├── index.html        # Interfaccia grafica Single-Page
    ├── style.css         # Stile moderno Dark-Mode con animazioni waveform
    └── app.js            # Gestione audio STT/TTS, chiamate API e turni di voce
```

---

## 🚀 Guida all'Installazione

### 1. Prerequisiti
- **Python 3.10 o superiore** installato sul sistema.
- Un browser moderno come **Google Chrome** o **Microsoft Edge** (che supportano nativamente la Web Speech API per il microfono in lingua italiana).

### 2. Clona il Repository e Installa le Dipendenze
```bash
git clone https://github.com/TUO-USERNAME/professore-vocale-ai.git
cd professore-vocale-ai

# Crea un ambiente virtuale (consigliato)
python -m venv venv

# Attiva l'ambiente virtuale
# Su Windows:
venv\Scripts\activate
# Su Linux/macOS:
source venv/bin/activate

# Installa i pacchetti
pip install -r requirements.txt
```

### 3. Configura le Variabili d'Ambiente
Copia il file di esempio `.env.example` in `.env`:
```bash
cp .env.example .env
```
Apri `.env` e imposta la tua chiave API di Google Gemini (gratuita su [Google AI Studio](https://aistudio.google.com/)):
```ini
GEMINI_API_KEY=LaTuaChiaveGeminiQui
GEMINI_MODEL=gemini-2.5-flash
PORT=8000
```
*(Nota: puoi anche inserire la chiave API direttamente dall'interfaccia grafica nelle Impostazioni ⚙️).*

---

## ☁️ Configurazione Google Drive (Opzionale)

Se vuoi salvare le schede di studio direttamente sul tuo Google Drive:
1. Vai su [Google Cloud Console](https://console.cloud.google.com/).
2. Crea un progetto e abilita la **Google Drive API**.
3. Nella sezione **Credentials / Credenziali**, crea un **OAuth 2.0 Client ID** (tipo di applicazione: *Desktop Application*).
4. Scarica il file JSON e rinominalo in `credentials.json` all'interno della cartella principale del progetto.
5. Al primo salvataggio, il browser ti chiederà l'autorizzazione all'accesso al Drive.

> 💡 **Nota:** Se non configuri le credenziali di Google Drive, l'applicazione continuerà a funzionare regolarmente salvando tutte le schede in locale nella cartella `saved_notes/`.

---

## 🏃 Avvio dell'Applicazione

Avvia il server:
```bash
python main.py
```
Apri il browser su:
```
http://localhost:8000
```
*(Puoi anche aprirlo dallo smartphone collegato alla stessa rete Wi-Fi inserendo l'indirizzo IP locale del tuo PC, es. `http://192.168.1.X:8000`)*.

---

## 📤 Come Caricare il Progetto su GitHub

Se vuoi pubblicare questo progetto sul tuo profilo GitHub:

```bash
# Inizializza il repository git
git init

# Aggiungi tutti i file (il .gitignore protegge credenziali e chiavi)
git add .

# Esegui il primo commit
git commit -m "Initial commit: Professore Vocale AI con Metodo Feynman e sync Drive"

# Rinomina il ramo in main
git branch -M main

# Collega il repository remoto creato su GitHub
git remote add origin https://github.com/TUO-USERNAME/professore-vocale-ai.git

# Fai il push
git push -u origin main
```

---

## 🤝 Contributi e Licenza

I contributi sono benvenuti! Sentiti libero di aprire una Issue o una Pull Request per proporre nuove funzionalità didattiche o miglioramenti audio.

Rilasciato sotto licenza [MIT](LICENSE).
