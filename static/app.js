// Stato globale applicazione
const state = {
  currentProjectId: null,
  projectName: 'Studio Generale',
  mode: 'study', // 'study' oppure 'quiz'
  subject: 'Studio Generale',
  uploadedFiles: [], // array di { filename, pages, characters, text }
  studyMaterial: '',
  messages: [],
  isRecording: false,
  isSpeaking: false,
  autoSpeak: true,
  apiKey: localStorage.getItem('gemini_api_key') || '',
  neuralVoice: localStorage.getItem('neural_voice') || 'it-IT-DiegoNeural',
  voiceRate: parseFloat(localStorage.getItem('voice_rate') || '1.0'),
  langLevel: 'B1 (Intermedio)',
  langFocus: 'Conversazione Libera & Fluency',
  langVoice: 'en-US-ChristopherNeural',
  langMic: 'en-US',
  ttsProvider: localStorage.getItem('tts_provider') || 'edge',
  elevenKey: localStorage.getItem('eleven_key') || '',
  elevenVoiceId: localStorage.getItem('eleven_voice_id') || '21m00Tcm4TlvDq8ikWAM',
  customVoiceId: localStorage.getItem('custom_voice_id') || '',
  personality: localStorage.getItem('tutor_personality') || 'barbero',
  voicePitch: (localStorage.getItem('voice_pitch') && localStorage.getItem('voice_pitch') !== '-3Hz') ? localStorage.getItem('voice_pitch') : '-30Hz'
};

let currentAudio = null;
let audioPlayToken = 0;
let isSendingMessage = false;

// Elementi DOM Principali
const chatContainer = document.getElementById('chat-container');
const btnMic = document.getElementById('btn-mic');
const micHint = document.getElementById('mic-hint');
const textInput = document.getElementById('text-input');
const btnSend = document.getElementById('btn-send');
const btnStopAudio = document.getElementById('btn-stop-audio');
const visualizer = document.getElementById('visualizer-container');
const voiceStateLabel = document.getElementById('voice-state-label');
const subjectInput = document.getElementById('subject-input');
const modeStudy = document.getElementById('mode-study');
const modeQuiz = document.getElementById('mode-quiz');
const modeLanguage = document.getElementById('mode-language');
const languageOptionsCard = document.getElementById('language-options-card');
const langLevelSelect = document.getElementById('lang-level-select');
const langFocusSelect = document.getElementById('lang-focus-select');
const langAccentSelect = document.getElementById('lang-accent-select');
const langMicSelect = document.getElementById('lang-mic-select');
const currentModeTitle = document.getElementById('current-mode-title');
const btnSaveDrive = document.getElementById('btn-save-drive');
const driveFeedback = document.getElementById('drive-feedback');
const autoSpeakToggle = document.getElementById('auto-speak-toggle');
const personalitySelect = document.getElementById('personality-select');

// Elementi Progetti
const projectSelect = document.getElementById('project-select');
const projectNameInput = document.getElementById('project-name-input');
const btnSaveProject = document.getElementById('btn-save-project');
const btnNewProject = document.getElementById('btn-new-project');
const btnDeleteProject = document.getElementById('btn-delete-project');
const projectSaveStatus = document.getElementById('project-save-status');

// Elementi Multi-File
const filesInput = document.getElementById('files-input');
const filesList = document.getElementById('files-list');
const btnStartLecture = document.getElementById('btn-start-lecture');

// Modal Impostazioni & Drive
const settingsModal = document.getElementById('settings-modal');
const btnSettings = document.getElementById('btn-settings');
const btnCloseModal = document.getElementById('btn-close-modal');
const geminiKeyInput = document.getElementById('gemini-key-input');
const voiceSelect = document.getElementById('voice-select');
const voiceRateInput = document.getElementById('voice-rate');
const rateValue = document.getElementById('rate-value');
const voicePitchSelect = document.getElementById('voice-pitch-select');
const btnSaveSettings = document.getElementById('btn-save-settings');

const driveModalStatus = document.getElementById('drive-modal-status');
const credentialsFileInput = document.getElementById('credentials-file-input');
const btnUploadCredentials = document.getElementById('btn-upload-credentials');
const credentialsUploadFeedback = document.getElementById('credentials-upload-feedback');
const btnConnectDriveOAuth = document.getElementById('btn-connect-drive-oauth');
const oauthConnectFeedback = document.getElementById('oauth-connect-feedback');

// Inizializzazione Riconoscimento Vocale (STT Continuo)
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let currentRecordedText = '';
let silenceTimeout = null;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = 'it-IT';
  recognition.continuous = true; // Registrazione CONTINUA: non si ferma mentre pensi o fai pause
  recognition.interimResults = true; // Trascrizione in tempo reale

  recognition.onstart = () => {
    state.isRecording = true;
    currentRecordedText = '';
    btnMic.classList.add('recording');
    visualizer.classList.add('listening');
    micHint.textContent = 'Parla liberamente (tocca per inviare)';
    voiceStateLabel.textContent = '🎙️ Ti sto ascoltando... fai tutte le pause che ti servono';
  };

  recognition.onresult = (event) => {
    let interim = '';
    let final = '';

    for (let i = 0; i < event.results.length; i++) {
      const res = event.results[i];
      if (res.isFinal) {
        final += res[0].transcript + ' ';
      } else {
        interim += res[0].transcript;
      }
    }

    currentRecordedText = (final + interim).trim();
    textInput.value = currentRecordedText;

    // Timer di silenzio prolungato: auto-invia solo se resti in silenzio per 4 secondi interi
    if (silenceTimeout) clearTimeout(silenceTimeout);
    silenceTimeout = setTimeout(() => {
      if (state.isRecording && currentRecordedText.length > 5) {
        state.isRecording = false;
        if (recognition) {
          try { recognition.stop(); } catch (e) {}
        }
        stopRecording();
        sendMessage(currentRecordedText);
      }
    }, 4500);
  };

  recognition.onerror = (event) => {
    if (event.error === 'no-speech') {
      return; // Ignora brevi pause di silenzio
    }
    console.warn('Speech recognition error:', event.error);
    if (event.error !== 'aborted') {
      stopRecording();
      voiceStateLabel.textContent = 'Microfono in attesa';
    }
  };

  recognition.onend = () => {
    // Se siamo ancora in modalità registrazione, riavvia per non interrompere mai
    if (state.isRecording) {
      try {
        recognition.start();
      } catch (e) {
        stopRecording();
      }
    } else {
      stopRecording();
    }
  };
} else {
  micHint.textContent = 'Microfono non supportato nel browser (usa Chrome/Edge)';
}

function startRecording() {
  if (state.isSpeaking) stopSpeaking();
  if (recognition) {
    textInput.value = '';
    currentRecordedText = '';
    try { recognition.start(); } catch (e) {}
  }
}

function stopRecording() {
  if (silenceTimeout) clearTimeout(silenceTimeout);
  state.isRecording = false;
  btnMic.classList.remove('recording');
  visualizer.classList.remove('listening');
  micHint.textContent = 'Tocca per parlare';
  if (!state.isSpeaking) {
    voiceStateLabel.textContent = 'In attesa del tuo intervento';
  }
}

// Voci Neurali Didattiche di Alta Qualità (Edge-TTS)
const NEURAL_VOICES = [
  { id: 'it-IT-DiegoNeural', label: '👨‍🏫 Professore Diego (Italiano puro, naturale e caldo - Consigliato)' },
  { id: 'it-IT-ElsaNeural', label: '👩‍🏫 Professoressa Elsa (Italiano puro, chiaro ed empatico)' },
  { id: 'it-IT-GiuseppeMultilingualNeural', label: '👨‍🏫 Docente Giuseppe (Multilingue - inflessioni accademiche)' },
  { id: 'it-IT-IsabellaNeural', label: '👩‍🏫 Professoressa Isabella (Italiano calmo e riflessivo)' }
];

function loadVoices() {
  voiceSelect.innerHTML = '';
  NEURAL_VOICES.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v.id;
    opt.textContent = v.label;
    if (v.id === state.neuralVoice) opt.selected = true;
    voiceSelect.appendChild(opt);
  });
}
loadVoices();

function stopSpeaking() {
  audioPlayToken++; // Invalida immediatamente qualsiasi audio precedente in riproduzione o in caricamento
  if (currentAudio) {
    try {
      currentAudio.onplay = null;
      currentAudio.onended = null;
      currentAudio.onerror = null;
      currentAudio.pause();
      currentAudio.src = '';
      currentAudio.load();
    } catch (e) {}
    currentAudio = null;
  }
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch (e) {}
  }
  state.isSpeaking = false;
  visualizer.classList.remove('speaking');
  voiceStateLabel.textContent = 'Pronto per la tua risposta o domanda';
}

function fallbackSpeech(text, token) {
  // Se questo token non è più l'ultimo audio autorizzato, annulla
  if (token && token !== audioPlayToken) return;
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = state.mode === 'language' ? state.langMic : 'it-IT';
      utterance.rate = state.voiceRate;
      utterance.onend = () => {
        if (!token || token === audioPlayToken) stopSpeaking();
      };
      utterance.onerror = () => {
        if (!token || token === audioPlayToken) stopSpeaking();
      };
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      stopSpeaking();
    }
  } else {
    stopSpeaking();
  }
}

async function speakText(text, isManual = false) {
  if (!text) return;
  if (!isManual && !state.autoSpeak) return;

  // Interrompi categoricamente qualsiasi audio o sintesi precedente
  stopSpeaking();
  const myToken = ++audioPlayToken;

  state.isSpeaking = true;
  visualizer.classList.add('speaking');
  voiceStateLabel.textContent = '🔊 Il Professore sta per parlare...';

  try {
    const ratePercent = Math.round((state.voiceRate - 1.0) * 100);
    const rateStr = ratePercent >= 0 ? `+${ratePercent}%` : `${ratePercent}%`;

    const voiceToUse = state.mode === 'language' ? state.langVoice : state.neuralVoice;
    let ttsUrl = `/api/tts-stream?text=${encodeURIComponent(text)}&voice=${encodeURIComponent(voiceToUse)}&rate=${encodeURIComponent(rateStr)}&pitch=${encodeURIComponent(state.voicePitch || '-30Hz')}&provider=${encodeURIComponent(state.ttsProvider)}&_t=${Date.now()}`;
    if (state.ttsProvider === 'elevenlabs') {
      ttsUrl += `&eleven_key=${encodeURIComponent(state.elevenKey)}&eleven_voice_id=${encodeURIComponent(state.elevenVoiceId)}`;
    } else if (state.ttsProvider === 'free_clone') {
      ttsUrl += `&custom_voice_id=${encodeURIComponent(state.customVoiceId)}`;
    }

    // Pre-buffering completo tramite Blob in memoria locale:
    // Elimina del tutto le interruzioni casuali e i buchi di silenzio a metà frase dovuti a micro-latenze di streaming
    const res = await fetch(ttsUrl);
    if (!res.ok) throw new Error('Errore scaricamento audio');
    if (myToken !== audioPlayToken) return;

    const audioBlob = await res.blob();
    if (myToken !== audioPlayToken) return;

    const blobUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(blobUrl);
    currentAudio = audio;

    audio.onplay = () => {
      // Se nel frattempo è partita un'altra voce o è stato premuto stop, blocca subito
      if (myToken !== audioPlayToken) {
        audio.pause();
        try { URL.revokeObjectURL(blobUrl); } catch (e) {}
        return;
      }
      state.isSpeaking = true;
      visualizer.classList.add('speaking');
      voiceStateLabel.textContent = '🔊 Il Professore sta spiegando...';
    };

    audio.onended = () => {
      try { URL.revokeObjectURL(blobUrl); } catch (e) {}
      if (myToken === audioPlayToken) {
        stopSpeaking();
      }
    };

    audio.onerror = (e) => {
      try { URL.revokeObjectURL(blobUrl); } catch (e) {}
      if (myToken !== audioPlayToken) return;
      console.warn('Errore riproduzione audio neurale, fallback su sintesi browser:', e);
      fallbackSpeech(text, myToken);
    };

    await audio.play();

  } catch (err) {
    if (myToken !== audioPlayToken) return;
    // Se la riproduzione è stata interrotta da un nuovo caricamento o da stop, NON lanciare il fallback!
    if (err && (err.name === 'AbortError' || err.message?.includes('interrupted'))) {
      return;
    }
    console.warn('Fallback immediato:', err);
    fallbackSpeech(text, myToken);
  }
}

// Gestione Messaggi e Invio
async function sendMessage(content) {
  if (!content || !content.trim()) return;
  if (isSendingMessage) return; // Evita richieste concorrenti che causerebbero risposte e voci sovrapposte

  // Cancella qualsiasi timer di silenzio attivo
  if (silenceTimeout) {
    clearTimeout(silenceTimeout);
    silenceTimeout = null;
  }
  if (state.isRecording) {
    state.isRecording = false;
    if (recognition) {
      try { recognition.stop(); } catch (e) {}
    }
    stopRecording();
  }

  isSendingMessage = true;
  const userText = content.trim();
  textInput.value = '';
  appendMessage('user', userText);

  state.messages.push({ role: 'user', content: userText });
  voiceStateLabel.textContent = '⏳ Il professore sta elaborando...';

  try {
    let materialPayload = state.studyMaterial || '';
    if (state.mode === 'language') {
      materialPayload = `[CEFR LEVEL: ${state.langLevel}]\n[LESSON FOCUS: ${state.langFocus}]\n` + materialPayload;
    }

    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: state.messages,
        mode: state.mode,
        study_material: materialPayload,
        subject: state.subject,
        api_key: state.apiKey || undefined,
        personality: state.personality || 'barbero'
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.detail || 'Errore nella comunicazione con il server');
    }

    const reply = data.reply;
    appendMessage('professor', reply);
    state.messages.push({ role: 'model', content: reply });

    if (state.autoSpeak) {
      speakText(cleanTextForSpeechOnly(reply));
    }

    // Auto-salva lo stato del progetto in background se è un progetto esistente
    if (state.currentProjectId) {
      saveProjectSilently();
    }

  } catch (err) {
    console.error(err);
    appendMessage('professor', `⚠️ Si è verificato un errore: ${err.message}`);
    voiceStateLabel.textContent = 'Errore durante la risposta';
  } finally {
    isSendingMessage = false;
  }
}

function extractMermaidCode(text) {
  const match = text.match(/```mermaid\s*([\s\S]*?)\s*```/i);
  return match ? match[1].trim() : null;
}

function cleanTextForSpeechOnly(text) {
  return text.replace(/```mermaid[\s\S]*?```/gi, '').trim();
}

function appendMessage(role, text) {
  const bubble = document.createElement('div');
  bubble.className = `message-bubble ${role === 'user' ? 'user' : 'professor'}`;

  const author = document.createElement('div');
  author.className = 'msg-author';
  author.textContent = role === 'user' ? 'Tu' : 'Professore';

  const mermaidCode = role === 'professor' ? extractMermaidCode(text) : null;
  const spokenText = role === 'professor' ? cleanTextForSpeechOnly(text) : text;

  const content = document.createElement('div');
  content.className = 'msg-content';
  content.innerText = spokenText;

  bubble.appendChild(author);
  bubble.appendChild(content);

  // Se c'è una mappa concettuale o infografica Mermaid
  if (mermaidCode) {
    const mapCard = document.createElement('div');
    mapCard.className = 'concept-map-card';

    const mapHeader = document.createElement('div');
    mapHeader.className = 'concept-map-header';
    mapHeader.innerHTML = '<span>🗺️ Mappa Concettuale / Schema Visivo</span>';

    const expandBtn = document.createElement('button');
    expandBtn.className = 'expand-map-btn';
    expandBtn.textContent = '🔍 Ingrandisci';
    expandBtn.onclick = () => {
      const mapModal = document.getElementById('map-modal');
      const mapModalContent = document.getElementById('map-modal-content');
      if (mapModal && mapModalContent) {
        mapModalContent.innerHTML = mapCard.querySelector('.mermaid')?.innerHTML || '';
        mapModal.classList.add('active');
      }
    };
    mapHeader.appendChild(expandBtn);
    mapCard.appendChild(mapHeader);

    const mermaidPre = document.createElement('pre');
    mermaidPre.className = 'mermaid';
    mermaidPre.textContent = mermaidCode;
    mapCard.appendChild(mermaidPre);

    bubble.appendChild(mapCard);

    setTimeout(() => {
      if (window.mermaid) {
        try { window.mermaid.run({ nodes: [mermaidPre] }); } catch (e) { console.warn('Mermaid render:', e); }
      }
    }, 60);
  }

  if (role === 'professor') {
    const actions = document.createElement('div');
    actions.className = 'msg-actions';
    const listenBtn = document.createElement('button');
    listenBtn.className = 'speak-msg-btn';
    listenBtn.textContent = '🔊 Ascolta';
    listenBtn.onclick = () => speakText(spokenText, true);
    actions.appendChild(listenBtn);
    bubble.appendChild(actions);
  }

  chatContainer.appendChild(bubble);
  chatContainer.scrollTop = chatContainer.scrollHeight;
}

// Inizializza pulsante ascolto messaggio di benvenuto
const btnWelcomeSpeak = document.getElementById('btn-welcome-speak');
if (btnWelcomeSpeak) {
  btnWelcomeSpeak.addEventListener('click', () => {
    const welcomeMsg = document.querySelector('.welcome-bubble .msg-content');
    if (welcomeMsg) {
      speakText(welcomeMsg.innerText.trim(), true);
    }
  });
}

// Gestione File Multipli
filesInput.addEventListener('change', async (e) => {
  const files = Array.from(e.target.files);
  if (!files || files.length === 0) return;

  const formData = new FormData();
  files.forEach(f => formData.append('files', f));

  voiceStateLabel.textContent = 'Caricamento ed estrazione testi in corso...';

  try {
    const res = await fetch('/api/upload-files', {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail);

    data.uploaded.forEach(item => {
      // Evita duplicati per nome
      if (!state.uploadedFiles.some(f => f.filename === item.filename)) {
        state.uploadedFiles.push(item);
      }
    });

    updateCombinedStudyMaterial();
    renderFilesList();

    appendMessage('professor', `Ho aggiunto ${data.uploaded.length} file ai tuoi materiali di studio. Quando sei pronto, clicca sul pulsante "Inizia Spiegazione Logica" e cominceremo a sviscerare i concetti passo dopo passo!`);

  } catch (err) {
    alert(`Errore nel caricamento dei file: ${err.message}`);
  } finally {
    filesInput.value = '';
  }
});

function updateCombinedStudyMaterial() {
  if (state.uploadedFiles.length === 0) {
    state.studyMaterial = '';
    return;
  }
  const parts = state.uploadedFiles.map((f, i) => {
    return `=== DOCUMENTO ${i+1}: ${f.filename} (${f.pages} pag.) ===\n${f.text}`;
  });
  state.studyMaterial = parts.join('\n\n');
}

function renderFilesList() {
  filesList.innerHTML = '';
  if (state.uploadedFiles.length === 0) {
    filesList.innerHTML = '<div class="empty-files-hint">Nessun file caricato. Puoi caricare più PDF o appunti insieme.</div>';
    btnStartLecture.style.display = 'none';
    return;
  }

  btnStartLecture.style.display = 'block';

  state.uploadedFiles.forEach((file, index) => {
    const chip = document.createElement('div');
    chip.className = 'file-chip';

    const info = document.createElement('div');
    info.className = 'file-chip-info';

    const title = document.createElement('span');
    title.className = 'file-chip-title';
    title.textContent = file.filename;

    const sub = document.createElement('span');
    sub.className = 'file-chip-sub';
    sub.textContent = `${file.pages} pag. • ${(file.characters/1000).toFixed(1)}k caratteri`;

    info.appendChild(title);
    info.appendChild(sub);

    const delBtn = document.createElement('button');
    delBtn.className = 'file-chip-del';
    delBtn.innerHTML = '&times;';
    delBtn.title = 'Rimuovi file';
    delBtn.onclick = (e) => {
      e.stopPropagation();
      state.uploadedFiles.splice(index, 1);
      updateCombinedStudyMaterial();
      renderFilesList();
    };

    chip.appendChild(info);
    chip.appendChild(delBtn);
    filesList.appendChild(chip);
  });
}

// Pulsante "Inizia Spiegazione Logica dei Materiali"
btnStartLecture.addEventListener('click', () => {
  if (state.uploadedFiles.length === 0) {
    alert('Carica prima uno o più file PDF o appunti!');
    return;
  }
  state.mode = 'study';
  modeStudy.classList.add('active');
  modeQuiz.classList.remove('active');
  currentModeTitle.textContent = 'Modalità Spiegazione & Tecnica di Feynman';

  const fileNames = state.uploadedFiles.map(f => f.filename).join(', ');
  const prompt = `Ho caricato i seguenti materiali di studio: ${fileNames}. 
Ti chiedo di strutturare tutto il contenuto con logica e metodo sequenziale. 
Annuncia brevemente all'inizio come hai organizzato il percorso di studio, poi spiegami SUBITO il primo concetto fondamentale in modo chiaro e incisivo.
Al termine della spiegazione, fermati e fammi una o due domande mirate, chiedendomi di rispiegartelo a parole mie per verificare se ho capito prima di passare oltre!`;

  sendMessage(prompt);
});

// Gestione Progetti di Studio (Salvataggio & Ricaricamento)
async function fetchProjects() {
  try {
    const res = await fetch('/api/projects');
    const data = await res.json();
    projectSelect.innerHTML = '<option value="">-- Nuovo Progetto --</option>';
    data.projects.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.name} (${p.subject})`;
      if (p.id === state.currentProjectId) opt.selected = true;
      projectSelect.appendChild(opt);
    });
  } catch (e) {
    console.error('Errore recupero progetti', e);
  }
}

async function loadProject(projectId) {
  if (!projectId) {
    resetToNewProject();
    return;
  }
  try {
    const res = await fetch(`/api/projects/${projectId}`);
    if (!res.ok) throw new Error('Progetto non trovato');
    const p = await res.json();

    state.currentProjectId = p.id;
    state.projectName = p.name;
    state.subject = p.subject || 'Studio Generale';
    state.uploadedFiles = p.files || [];
    state.messages = p.messages || [];
    if (p.personality) {
      state.personality = p.personality;
      if (personalitySelect) personalitySelect.value = p.personality;
      localStorage.setItem('tutor_personality', p.personality);
    }

    projectNameInput.value = state.projectName;
    subjectInput.value = state.subject;

    updateCombinedStudyMaterial();
    renderFilesList();

    // Ricarica la cronologia messaggi nella chat
    chatContainer.innerHTML = '';
    if (state.messages.length === 0) {
      appendMessage('professor', `Bentornato nel progetto "${state.projectName}". I materiali sono pronti. Vuoi iniziare la spiegazione o fare un quiz?`);
    } else {
      state.messages.forEach(m => {
        appendMessage(m.role === 'user' ? 'user' : 'professor', m.content);
      });
    }

    projectSaveStatus.textContent = `Caricato: ${state.projectName}`;
    setTimeout(() => { projectSaveStatus.textContent = ''; }, 3000);

  } catch (err) {
    alert(`Errore nel caricamento del progetto: ${err.message}`);
  }
}

async function saveCurrentProject() {
  const name = projectNameInput.value.trim() || 'Progetto Studio';
  state.projectName = name;
  state.subject = subjectInput.value.trim() || 'Generale';

  projectSaveStatus.textContent = 'Salvataggio progetto...';

  try {
    const payload = {
      id: state.currentProjectId,
      name: state.projectName,
      subject: state.subject,
      personality: state.personality,
      files: state.uploadedFiles,
      messages: state.messages
    };

    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.detail);

    state.currentProjectId = data.project.id;
    await fetchProjects();
    projectSelect.value = state.currentProjectId;
    projectSaveStatus.textContent = '✅ Progetto salvato!';
    setTimeout(() => { projectSaveStatus.textContent = ''; }, 3000);

  } catch (err) {
    projectSaveStatus.textContent = `⚠️ Errore salvataggio: ${err.message}`;
  }
}

async function saveProjectSilently() {
  try {
    await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: state.currentProjectId,
        name: state.projectName,
        subject: state.subject,
        personality: state.personality,
        files: state.uploadedFiles,
        messages: state.messages
      })
    });
  } catch (e) {}
}

function resetToNewProject() {
  state.currentProjectId = null;
  state.projectName = 'Nuovo Studio';
  state.subject = 'Studio Generale';
  state.uploadedFiles = [];
  state.studyMaterial = '';
  state.messages = [];

  projectNameInput.value = '';
  subjectInput.value = 'Studio Generale';
  projectSelect.value = '';

  renderFilesList();
  chatContainer.innerHTML = '';
  appendMessage('professor', 'Nuovo progetto creato. Carica i file delle lezioni o scrivi l\'argomento per cominciare!');
  projectSaveStatus.textContent = 'Nuova sessione pronta';
  setTimeout(() => { projectSaveStatus.textContent = ''; }, 3000);
}

async function deleteCurrentProject() {
  if (!state.currentProjectId) {
    alert('Nessun progetto salvato selezionato da eliminare.');
    return;
  }
  if (!confirm(`Sei sicuro di voler eliminare il progetto "${state.projectName}"?`)) return;

  try {
    await fetch(`/api/projects/${state.currentProjectId}`, { method: 'DELETE' });
    resetToNewProject();
    await fetchProjects();
    alert('Progetto eliminato.');
  } catch (e) {
    alert('Errore eliminazione: ' + e.message);
  }
}

projectSelect.addEventListener('change', (e) => loadProject(e.target.value));
btnSaveProject.addEventListener('click', saveCurrentProject);
btnNewProject.addEventListener('click', resetToNewProject);
btnDeleteProject.addEventListener('click', deleteCurrentProject);

// Google Drive Integration & Settings
async function checkDriveStatus() {
  try {
    const res = await fetch('/api/drive/status');
    const data = await res.json();
    if (data.has_token) {
      driveModalStatus.textContent = '✅ Connesso a Google Drive (Token attivo)';
      driveModalStatus.className = 'drive-status-badge connected';
      driveFeedback.innerHTML = '✅ Google Drive collegato';
    } else if (data.has_credentials) {
      driveModalStatus.textContent = '⚠️ credentials.json presente. Clicca su "Connetti Google Drive" per autorizzare.';
      driveModalStatus.className = 'drive-status-badge';
    } else {
      driveModalStatus.textContent = '❌ Nessun file credentials.json caricato.';
      driveModalStatus.className = 'drive-status-badge';
    }
  } catch (e) {
    driveModalStatus.textContent = 'Errore verifica stato Google Drive';
  }
}

btnUploadCredentials.addEventListener('click', async () => {
  const file = credentialsFileInput.files[0];
  if (!file) {
    alert('Seleziona prima il file JSON scaricato da Google Cloud Console!');
    return;
  }
  const formData = new FormData();
  formData.append('file', file);
  credentialsUploadFeedback.textContent = 'Caricamento in corso...';

  try {
    const res = await fetch('/api/drive/upload-credentials', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail);
    credentialsUploadFeedback.textContent = '✅ ' + data.message;
    await checkDriveStatus();
  } catch (err) {
    credentialsUploadFeedback.textContent = '⚠️ ' + err.message;
  }
});

btnConnectDriveOAuth.addEventListener('click', async () => {
  oauthConnectFeedback.textContent = 'Apertura schermata di autorizzazione Google nel browser...';
  try {
    const res = await fetch('/api/drive/connect', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail);
    oauthConnectFeedback.textContent = '✅ ' + data.message;
    await checkDriveStatus();
  } catch (err) {
    oauthConnectFeedback.textContent = '⚠️ ' + err.message;
  }
});

// Salvataggio Scheda su Drive dalla Sidebar
btnSaveDrive.addEventListener('click', async () => {
  if (state.messages.length === 0) {
    alert('Fai prima una sessione di studio o quiz prima di salvare la scheda!');
    return;
  }

  driveFeedback.textContent = 'Generazione scheda e salvataggio in corso...';
  btnSaveDrive.disabled = true;

  try {
    const res = await fetch('/api/save-drive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: state.messages,
        subject: state.subject,
        api_key: state.apiKey || undefined
      })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.detail);

    if (data.url) {
      driveFeedback.innerHTML = `✅ <a href="${data.url}" target="_blank" style="color: #38bdf8; text-decoration: underline;">Apri su Google Drive</a>`;
    } else {
      driveFeedback.textContent = `✅ ${data.message}`;
    }

    appendMessage('professor', `📄 Ho generato e salvato la scheda di studio! Trovi i concetti consolidati, i punti deboli e le domande di ripasso spaziato.`);

  } catch (err) {
    driveFeedback.textContent = `⚠️ Errore salvataggio: ${err.message}`;
  } finally {
    btnSaveDrive.disabled = false;
  }
});

// Event Listeners Base
btnMic.addEventListener('click', () => {
  if (state.isRecording) {
    if (silenceTimeout) clearTimeout(silenceTimeout);
    state.isRecording = false;
    if (recognition) {
      try { recognition.stop(); } catch (e) {}
    }
    stopRecording();
    const spoken = textInput.value.trim();
    if (spoken) {
      sendMessage(spoken);
    }
  } else {
    startRecording();
  }
});

btnSend.addEventListener('click', () => {
  if (silenceTimeout) clearTimeout(silenceTimeout);
  sendMessage(textInput.value);
});
textInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    if (silenceTimeout) clearTimeout(silenceTimeout);
    sendMessage(textInput.value);
  }
});

btnStopAudio.addEventListener('click', stopSpeaking);

autoSpeakToggle.addEventListener('change', (e) => {
  state.autoSpeak = e.target.checked;
  if (!state.autoSpeak) stopSpeaking();
});

subjectInput.addEventListener('change', (e) => {
  state.subject = e.target.value.trim() || 'Studio Generale';
});

if (personalitySelect) {
  personalitySelect.value = state.personality;
  personalitySelect.addEventListener('change', (e) => {
    state.personality = e.target.value;
    localStorage.setItem('tutor_personality', state.personality);
    if (state.currentProjectId) {
      saveProjectSilently();
    }
  });
}

// Gestione Calore & Tono della Voce (Auto-Save Istantaneo)
const quickPitchSelect = document.getElementById('quick-pitch-select');
const btnQuickPreview = document.getElementById('btn-quick-preview');
const quickPreviewStatus = document.getElementById('quick-preview-status');

function updatePitchGlobally(newPitch) {
  state.voicePitch = newPitch;
  localStorage.setItem('voice_pitch', newPitch);
  if (quickPitchSelect && quickPitchSelect.value !== newPitch) {
    quickPitchSelect.value = newPitch;
  }
  if (voicePitchSelect && voicePitchSelect.value !== newPitch) {
    voicePitchSelect.value = newPitch;
  }
}

if (quickPitchSelect) {
  quickPitchSelect.value = state.voicePitch;
  quickPitchSelect.addEventListener('change', (e) => {
    updatePitchGlobally(e.target.value);
  });
}

if (voicePitchSelect) {
  voicePitchSelect.value = state.voicePitch;
  voicePitchSelect.addEventListener('change', (e) => {
    updatePitchGlobally(e.target.value);
  });
}

async function playTonePreview(statusElement, buttonElement) {
  const selectedVoice = voiceSelect ? voiceSelect.value : state.neuralVoice;
  const selectedPitch = state.voicePitch || '-30Hz';
  const selectedRate = voiceRateInput ? parseFloat(voiceRateInput.value) : state.voiceRate;
  const ratePercent = Math.round((selectedRate - 1.0) * 100);
  const rateStr = ratePercent >= 0 ? `+${ratePercent}%` : `${ratePercent}%`;

  if (statusElement) statusElement.textContent = 'Caricamento...';
  if (buttonElement) buttonElement.disabled = true;

  try {
    stopSpeaking();
    const sampleText = "Ascolta questo passaggio. Questa è una prova di tonalità calda per il professore vocale.";
    const previewUrl = `/api/tts-stream?text=${encodeURIComponent(sampleText)}&voice=${encodeURIComponent(selectedVoice)}&rate=${encodeURIComponent(rateStr)}&pitch=${encodeURIComponent(selectedPitch)}&provider=edge&_t=${Date.now()}`;
    
    const res = await fetch(previewUrl);
    if (!res.ok) throw new Error('Errore preview');
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);

    const audio = new Audio(blobUrl);
    currentAudio = audio;
    audio.onplay = () => {
      if (statusElement) statusElement.textContent = '🔊 In riproduzione...';
    };
    audio.onended = () => {
      try { URL.revokeObjectURL(blobUrl); } catch (e) {}
      if (statusElement) statusElement.textContent = '';
      if (buttonElement) buttonElement.disabled = false;
      stopSpeaking();
    };
    audio.onerror = () => {
      try { URL.revokeObjectURL(blobUrl); } catch (e) {}
      if (statusElement) statusElement.textContent = '⚠️ Errore';
      if (buttonElement) buttonElement.disabled = false;
    };
    await audio.play();
  } catch (e) {
    if (statusElement) statusElement.textContent = '';
    if (buttonElement) buttonElement.disabled = false;
  }
}

if (btnQuickPreview) {
  btnQuickPreview.addEventListener('click', () => {
    playTonePreview(quickPreviewStatus, btnQuickPreview);
  });
}

// Modalità
modeStudy.addEventListener('click', () => {
  state.mode = 'study';
  modeStudy.classList.add('active');
  modeQuiz.classList.remove('active');
  modeLanguage.classList.remove('active');
  languageOptionsCard.style.display = 'none';
  if (recognition) recognition.lang = 'it-IT';
  currentModeTitle.textContent = 'Modalità Spiegazione & Tecnica di Feynman';
  appendMessage('professor', `Perfetto! Siamo in modalità Spiegazione sequenziale su "${state.subject}". Di cosa vuoi che ti parli, oppure clicca su Inizia Spiegazione!`);
});

modeQuiz.addEventListener('click', () => {
  state.mode = 'quiz';
  modeQuiz.classList.add('active');
  modeStudy.classList.remove('active');
  modeLanguage.classList.remove('active');
  languageOptionsCard.style.display = 'none';
  if (recognition) recognition.lang = 'it-IT';
  currentModeTitle.textContent = 'Modalità Interrogazione & Quiz Orale';
  appendMessage('professor', `Modalità esame orale attivata su "${state.subject}"! Sei pronto per la prima domanda? Dimmi "Inizia" a voce o con un messaggio.`);
});

modeLanguage.addEventListener('click', () => {
  state.mode = 'language';
  modeLanguage.classList.add('active');
  modeStudy.classList.remove('active');
  modeQuiz.classList.remove('active');
  languageOptionsCard.style.display = 'flex';
  if (recognition) recognition.lang = state.langMic;
  currentModeTitle.textContent = `🇬🇧 English Language Tutor (${state.langLevel})`;

  const introMsg = `Hello! I'm your English conversational coach. We are practicing for level ${state.langLevel} focusing on ${state.langFocus}. Whenever you speak, I'll keep the conversation going and gently correct any mistakes. What would you like to discuss today?`;
  appendMessage('professor', introMsg);
  if (state.autoSpeak) {
    speakText(introMsg);
  }
});

// Eventi Selettori Lingua
langLevelSelect.addEventListener('change', (e) => {
  state.langLevel = e.target.value;
  currentModeTitle.textContent = `🇬🇧 English Language Tutor (${state.langLevel})`;
});
langFocusSelect.addEventListener('change', (e) => {
  state.langFocus = e.target.value;
});
langAccentSelect.addEventListener('change', (e) => {
  state.langVoice = e.target.value;
});
langMicSelect.addEventListener('change', (e) => {
  state.langMic = e.target.value;
  if (recognition) recognition.lang = state.langMic;
});


// ==========================================
// Salvataggio Manuale con Scelta Cartella
// ==========================================
const btnSaveManualSummary = document.getElementById('btn-save-manual-summary');
const btnExportTranscript = document.getElementById('btn-export-transcript');
const manualSaveFeedback = document.getElementById('manual-save-feedback');

async function saveTextToFileWithPicker(text, defaultFilename) {
  if ('showSaveFilePicker' in window) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: defaultFilename,
        types: [{
          description: 'Documento di Testo / Markdown',
          accept: { 'text/markdown': ['.md'], 'text/plain': ['.txt'] }
        }]
      });
      const writable = await handle.createWritable();
      await writable.write(text);
      await writable.close();
      return true;
    } catch (err) {
      if (err.name === 'AbortError') return false; // Utente ha premuto Annulla
      console.warn('showSaveFilePicker non riuscito, fallback download classico', err);
    }
  }

  // Fallback download classico per tutti i browser
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}

if (btnSaveManualSummary) {
  btnSaveManualSummary.addEventListener('click', async () => {
    if (state.messages.length === 0) {
      alert('Non hai ancora svolto nessuna conversazione o lezione!');
      return;
    }
    manualSaveFeedback.textContent = 'Generazione della scheda didattica in corso...';
    btnSaveManualSummary.disabled = true;

    try {
      const res = await fetch('/api/generate-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: state.messages,
          subject: state.subject,
          api_key: state.apiKey || undefined
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);

      const timestamp = new Date().toISOString().slice(0, 10);
      const safeSubject = state.subject.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `Scheda_${safeSubject}_${timestamp}.md`;

      const saved = await saveTextToFileWithPicker(data.summary, filename);
      if (saved) {
        manualSaveFeedback.textContent = '✅ Scheda salvata con successo nella cartella scelta!';
        setTimeout(() => { manualSaveFeedback.textContent = ''; }, 4000);
      } else {
        manualSaveFeedback.textContent = 'Salvataggio annullato.';
      }
    } catch (err) {
      manualSaveFeedback.textContent = '⚠️ Errore: ' + err.message;
    } finally {
      btnSaveManualSummary.disabled = false;
    }
  });
}

if (btnExportTranscript) {
  btnExportTranscript.addEventListener('click', async () => {
    if (state.messages.length === 0) {
      alert('Nessun messaggio da esportare!');
      return;
    }
    const lines = state.messages.map(m => `[${m.role === 'user' ? 'STUDENTE' : 'PROFESSORE'}]\n${m.content}\n`);
    const header = `=== TRASCRIZIONE LEZIONE: ${state.subject} ===\nData: ${new Date().toLocaleString()}\n\n`;
    const fullText = header + lines.join('\n----------------------------------------\n\n');

    const timestamp = new Date().toISOString().slice(0, 10);
    const safeSubject = state.subject.replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `Trascrizione_${safeSubject}_${timestamp}.txt`;

    const saved = await saveTextToFileWithPicker(fullText, filename);
    if (saved) {
      manualSaveFeedback.textContent = '✅ Trascrizione esportata con successo!';
      setTimeout(() => { manualSaveFeedback.textContent = ''; }, 4000);
    }
  });
}

// ==========================================
// Impostazioni, ElevenLabs & Clonazione Gratis
// ==========================================
const ttsProviderSelect = document.getElementById('tts-provider-select');
const elevenlabsSettingsWrap = document.getElementById('elevenlabs-settings-wrap');
const elevenKeyInput = document.getElementById('eleven-key-input');
const elevenVoiceSelect = document.getElementById('eleven-voice-select');
const btnRefreshElevenVoices = document.getElementById('btn-refresh-eleven-voices');
const cloneVoiceName = document.getElementById('clone-voice-name');
const cloneAudioFile = document.getElementById('clone-audio-file');
const btnCloneVoice = document.getElementById('btn-clone-voice');
const cloneFeedback = document.getElementById('clone-feedback');

// Elementi Clonazione Vocale Gratuita Open-Source
const freeCloneSettingsWrap = document.getElementById('free-clone-settings-wrap');
const freeVoiceSelect = document.getElementById('free-voice-select');
const freeCloneName = document.getElementById('free-clone-name');
const freeCloneFile = document.getElementById('free-clone-file');
const btnUploadFreeClone = document.getElementById('btn-upload-free-clone');
const freeCloneFeedback = document.getElementById('free-clone-feedback');

function updateTTSProviderUI() {
  const prov = ttsProviderSelect.value;
  if (elevenlabsSettingsWrap) {
    elevenlabsSettingsWrap.style.display = prov === 'elevenlabs' ? 'flex' : 'none';
  }
  if (freeCloneSettingsWrap) {
    freeCloneSettingsWrap.style.display = prov === 'free_clone' ? 'flex' : 'none';
  }
}

async function fetchCustomVoices() {
  if (!freeVoiceSelect) return;
  try {
    const res = await fetch('/api/custom-voices');
    const data = await res.json();
    freeVoiceSelect.innerHTML = '';
    if (data.voices && data.voices.length > 0) {
      data.voices.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.id;
        opt.textContent = `🧬 ${v.name} (${v.format || 'audio'})`;
        if (v.id === state.customVoiceId) opt.selected = true;
        freeVoiceSelect.appendChild(opt);
      });
      if (!state.customVoiceId && data.voices.length > 0) {
        state.customVoiceId = data.voices[0].id;
        localStorage.setItem('custom_voice_id', state.customVoiceId);
      }
    } else {
      freeVoiceSelect.innerHTML = '<option value="">-- Nessun campione vocale caricato --</option>';
    }
  } catch (err) {
    console.warn('Errore recupero voci clonate gratuite:', err);
  }
}

if (btnUploadFreeClone) {
  btnUploadFreeClone.addEventListener('click', async () => {
    const name = freeCloneName.value.trim() || 'Voce Personalizzata';
    const file = freeCloneFile.files[0];
    if (!file) {
      alert('Seleziona un file audio (MP3 o WAV) di 5-15 secondi con la voce da clonare!');
      return;
    }

    freeCloneFeedback.textContent = 'Salvataggio campione e registrazione voce in corso...';
    btnUploadFreeClone.disabled = true;

    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('file', file);

      const res = await fetch('/api/custom-voices/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);

      state.customVoiceId = data.id;
      localStorage.setItem('custom_voice_id', data.id);

      await fetchCustomVoices();
      freeCloneFeedback.textContent = `✅ Campione salvato con successo! Voce attiva: ${name}`;
      freeCloneFile.value = '';
      alert(`Campione vocale "${name}" salvato con successo! È ora selezionato per la voce del Professore.`);
    } catch (err) {
      freeCloneFeedback.textContent = '⚠️ Errore salvataggio campione: ' + err.message;
    } finally {
      btnUploadFreeClone.disabled = false;
    }
  });
}

if (ttsProviderSelect) {
  ttsProviderSelect.value = state.ttsProvider;
  updateTTSProviderUI();
  ttsProviderSelect.addEventListener('change', updateTTSProviderUI);
}

if (btnRefreshElevenVoices) {
  btnRefreshElevenVoices.addEventListener('click', async () => {
    const key = elevenKeyInput.value.trim() || state.elevenKey;
    if (!key) {
      alert('Inserisci prima la tua ElevenLabs API Key!');
      return;
    }
    try {
      const res = await fetch(`/api/elevenlabs/voices?api_key=${encodeURIComponent(key)}`);
      const data = await res.json();
      if (data.voices && data.voices.length > 0) {
        elevenVoiceSelect.innerHTML = '';
        data.voices.forEach(v => {
          const opt = document.createElement('option');
          opt.value = v.id;
          opt.textContent = `${v.name} (${v.category || 'voice'})`;
          if (v.id === state.elevenVoiceId) opt.selected = true;
          elevenVoiceSelect.appendChild(opt);
        });
        alert(`Trovate ${data.voices.length} voci nel tuo account ElevenLabs!`);
      } else {
        alert('Nessuna voce trovata o chiave errata.');
      }
    } catch (e) {
      alert('Errore caricamento voci ElevenLabs: ' + e.message);
    }
  });
}

if (btnCloneVoice) {
  btnCloneVoice.addEventListener('click', async () => {
    const key = elevenKeyInput.value.trim() || state.elevenKey;
    if (!key) {
      alert('Inserisci prima la tua ElevenLabs API Key per usare la clonazione vocale!');
      return;
    }
    const name = cloneVoiceName.value.trim() || 'Voce Professore';
    const file = cloneAudioFile.files[0];
    if (!file) {
      alert('Seleziona un file audio MP3 o WAV con la registrazione vocale da clonare!');
      return;
    }

    cloneFeedback.textContent = 'Clonazione in corso su ElevenLabs... attendi qualche secondo';
    btnCloneVoice.disabled = true;

    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('api_key', key);
      formData.append('file', file);

      const res = await fetch('/api/elevenlabs/clone', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);

      const newVoiceId = data.voice_id;
      state.elevenVoiceId = newVoiceId;
      localStorage.setItem('eleven_voice_id', newVoiceId);

      const opt = document.createElement('option');
      opt.value = newVoiceId;
      opt.textContent = `⭐ ${name} (Clonata da file)`;
      opt.selected = true;
      elevenVoiceSelect.appendChild(opt);

      cloneFeedback.textContent = `✅ Voce clonata con successo! Voice ID: ${newVoiceId}`;
      alert(`Voce "${name}" clonata e impostata come voce attiva del Professore!`);
    } catch (err) {
      cloneFeedback.textContent = '⚠️ Errore clonazione: ' + err.message;
    } finally {
      btnCloneVoice.disabled = false;
    }
  });
}

// Impostazioni
btnSettings.addEventListener('click', async () => {
  geminiKeyInput.value = state.apiKey;
  voiceRateInput.value = state.voiceRate;
  rateValue.textContent = `${state.voiceRate.toFixed(1)}x`;
  if (voicePitchSelect) voicePitchSelect.value = state.voicePitch;
  
  if (ttsProviderSelect) ttsProviderSelect.value = state.ttsProvider;
  if (elevenKeyInput) elevenKeyInput.value = state.elevenKey;
  updateTTSProviderUI();

  await fetchCustomVoices();
  await checkDriveStatus();
  settingsModal.classList.add('active');
});

btnCloseModal.addEventListener('click', () => settingsModal.classList.remove('active'));

const btnPreviewVoice = document.getElementById('btn-preview-voice');
const previewVoiceStatus = document.getElementById('preview-voice-status');

if (btnPreviewVoice) {
  btnPreviewVoice.addEventListener('click', () => {
    playTonePreview(previewVoiceStatus, btnPreviewVoice);
  });
}

voiceSelect.addEventListener('change', (e) => {
  state.neuralVoice = e.target.value;
  localStorage.setItem('neural_voice', state.neuralVoice);
});

voiceRateInput.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  rateValue.textContent = `${val.toFixed(1)}x`;
  state.voiceRate = val;
  localStorage.setItem('voice_rate', state.voiceRate);
});

btnSaveSettings.addEventListener('click', () => {
  const key = geminiKeyInput.value.trim();
  state.apiKey = key;
  if (key) localStorage.setItem('gemini_api_key', key);
  else localStorage.removeItem('gemini_api_key');

  const voiceId = voiceSelect.value;
  state.neuralVoice = voiceId;
  localStorage.setItem('neural_voice', voiceId);

  state.voiceRate = parseFloat(voiceRateInput.value);
  localStorage.setItem('voice_rate', state.voiceRate);

  if (voicePitchSelect) {
    state.voicePitch = voicePitchSelect.value;
    localStorage.setItem('voice_pitch', state.voicePitch);
  }

  if (ttsProviderSelect) {
    state.ttsProvider = ttsProviderSelect.value;
    localStorage.setItem('tts_provider', state.ttsProvider);
  }
  if (elevenKeyInput) {
    state.elevenKey = elevenKeyInput.value.trim();
    localStorage.setItem('eleven_key', state.elevenKey);
  }
  if (elevenVoiceSelect && elevenVoiceSelect.value) {
    state.elevenVoiceId = elevenVoiceSelect.value;
    localStorage.setItem('eleven_voice_id', state.elevenVoiceId);
  }
  if (freeVoiceSelect && freeVoiceSelect.value) {
    state.customVoiceId = freeVoiceSelect.value;
    localStorage.setItem('custom_voice_id', state.customVoiceId);
  }

  settingsModal.classList.remove('active');
  alert('Tutte le impostazioni, voci e provider sono stati salvati!');
});

// ==========================================
// Sidebar Collassabile & Tema Chiaro/Scuro
// ==========================================
const sidebar = document.getElementById('sidebar');
const btnCollapseSidebar = document.getElementById('btn-collapse-sidebar');
const btnExpandSidebar = document.getElementById('btn-expand-sidebar');
const btnThemeToggle = document.getElementById('btn-theme-toggle');

if (btnCollapseSidebar && btnExpandSidebar) {
  btnCollapseSidebar.addEventListener('click', () => {
    sidebar.classList.add('collapsed');
    btnExpandSidebar.style.display = 'flex';
  });

  btnExpandSidebar.addEventListener('click', () => {
    sidebar.classList.remove('collapsed');
    btnExpandSidebar.style.display = 'none';
  });
}

// Gestione Tema (Default: Splendido Chiaro Accademico)
function initTheme() {
  const savedTheme = localStorage.getItem('theme') || 'light';
  if (savedTheme === 'dark') {
    document.body.classList.add('dark-mode');
    if (btnThemeToggle) btnThemeToggle.textContent = '☀️';
  } else {
    document.body.classList.remove('dark-mode');
    if (btnThemeToggle) btnThemeToggle.textContent = '🌙';
  }
}

if (btnThemeToggle) {
  btnThemeToggle.addEventListener('click', () => {
    const isDark = document.body.classList.toggle('dark-mode');
    btnThemeToggle.textContent = isDark ? '☀️' : '🌙';
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
  });
}

// All'avvio dell'applicazione
const btnCloseMapModal = document.getElementById('btn-close-map-modal');
const btnCloseMapBtn = document.getElementById('btn-close-map-btn');
const mapModal = document.getElementById('map-modal');

if (btnCloseMapModal && mapModal) {
  btnCloseMapModal.addEventListener('click', () => mapModal.classList.remove('active'));
}
if (btnCloseMapBtn && mapModal) {
  btnCloseMapBtn.addEventListener('click', () => mapModal.classList.remove('active'));
}

initTheme();
fetchProjects();
fetchCustomVoices();
checkDriveStatus();

// Esponi per il tour guidato e moduli esterni
window.speakText = speakText;
window.stopSpeaking = stopSpeaking;
window.expandSidebar = () => {
  if (sidebar && sidebar.classList.contains('collapsed')) {
    sidebar.classList.remove('collapsed');
    if (btnExpandSidebar) btnExpandSidebar.style.display = 'none';
  }
};
