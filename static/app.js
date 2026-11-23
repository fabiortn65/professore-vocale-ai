// Stato globale applicazione
const state = {
  mode: 'study', // 'study' oppure 'quiz'
  subject: 'Studio Generale',
  studyMaterial: '',
  messages: [],
  isRecording: false,
  isSpeaking: false,
  autoSpeak: true,
  apiKey: localStorage.getItem('gemini_api_key') || '',
  neuralVoice: localStorage.getItem('neural_voice') || 'it-IT-DiegoNeural',
  voiceRate: parseFloat(localStorage.getItem('voice_rate') || '1.0')
};

let currentAudio = null;

// Elementi DOM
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
const currentModeTitle = document.getElementById('current-mode-title');
const pdfInput = document.getElementById('pdf-input');
const materialStatus = document.getElementById('material-status');
const btnSaveDrive = document.getElementById('btn-save-drive');
const driveFeedback = document.getElementById('drive-feedback');
const autoSpeakToggle = document.getElementById('auto-speak-toggle');

// Modal Impostazioni
const settingsModal = document.getElementById('settings-modal');
const btnSettings = document.getElementById('btn-settings');
const btnCloseModal = document.getElementById('btn-close-modal');
const geminiKeyInput = document.getElementById('gemini-key-input');
const voiceSelect = document.getElementById('voice-select');
const voiceRateInput = document.getElementById('voice-rate');
const rateValue = document.getElementById('rate-value');
const btnSaveSettings = document.getElementById('btn-save-settings');

// Inizializzazione Riconoscimento Vocale (STT)
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = 'it-IT';
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onstart = () => {
    state.isRecording = true;
    btnMic.classList.add('recording');
    visualizer.classList.add('listening');
    micHint.textContent = 'Ascolto in corso... parla ora';
    voiceStateLabel.textContent = '🎙️ Ti sto ascoltando...';
  };

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    textInput.value = transcript;
    sendMessage(transcript);
  };

  recognition.onerror = (event) => {
    console.warn('Speech recognition error:', event.error);
    stopRecording();
    voiceStateLabel.textContent = 'Errore microfono o nessun audio rilevato';
  };

  recognition.onend = () => {
    stopRecording();
  };
} else {
  micHint.textContent = 'Microfono non supportato nel browser (usa Chrome/Edge)';
}

function startRecording() {
  if (state.isSpeaking) {
    stopSpeaking();
  }
  if (recognition) {
    try {
      recognition.start();
    } catch (e) {
      console.log('Recognition già avviato', e);
    }
  }
}

function stopRecording() {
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
  { id: 'it-IT-DiegoNeural', label: '👨‍🏫 Professore Diego (Tono caldo, autorevole ed espressivo - Consigliato)' },
  { id: 'it-IT-ElsaNeural', label: '👩‍🏫 Professoressa Elsa (Tono chiaro, brillante ed empatico)' },
  { id: 'it-IT-GiuseppeMultilingualNeural', label: '👨‍🏫 Docente Giuseppe (Tono accademico e formale)' },
  { id: 'it-IT-IsabellaNeural', label: '👩‍🏫 Professoressa Isabella (Tono calmo e riflessivo)' }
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

async function speakText(text, isManual = false) {
  if (!text) return;
  if (!isManual && !state.autoSpeak) return;

  stopSpeaking();
  state.isSpeaking = true;
  visualizer.classList.add('speaking');
  voiceStateLabel.textContent = '🔊 Generazione audio neurale del Professore...';

  try {
    const ratePercent = Math.round((state.voiceRate - 1.0) * 100);
    const rateStr = ratePercent >= 0 ? `+${ratePercent}%` : `${ratePercent}%`;

    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text,
        voice: state.neuralVoice,
        rate: rateStr
      })
    });

    if (!response.ok) {
      throw new Error('TTS server error: ' + response.status);
    }

    const blob = await response.blob();
    const audioUrl = URL.createObjectURL(blob);
    currentAudio = new Audio(audioUrl);

    currentAudio.onplay = () => {
      state.isSpeaking = true;
      visualizer.classList.add('speaking');
      voiceStateLabel.textContent = '🔊 Il Professore sta parlando...';
    };

    currentAudio.onended = () => {
      stopSpeaking();
    };

    currentAudio.onerror = (e) => {
      console.error('Audio playback error', e);
      stopSpeaking();
    };

    await currentAudio.play();

  } catch (err) {
    console.warn('Fallback su sintesi browser:', err);
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'it-IT';
      utterance.rate = state.voiceRate;
      utterance.onend = stopSpeaking;
      utterance.onerror = stopSpeaking;
      window.speechSynthesis.speak(utterance);
    } else {
      stopSpeaking();
    }
  }
}

function stopSpeaking() {
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch (e) {}
    currentAudio = null;
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  state.isSpeaking = false;
  visualizer.classList.remove('speaking');
  voiceStateLabel.textContent = 'Pronto per la tua risposta o domanda';
}


// Gestione invio messaggi e chat
async function sendMessage(content) {
  if (!content || !content.trim()) return;

  const userText = content.trim();
  textInput.value = '';
  appendMessage('user', userText);

  state.messages.push({ role: 'user', content: userText });
  voiceStateLabel.textContent = '⏳ Il professore sta elaborando...';

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: state.messages,
        mode: state.mode,
        study_material: state.studyMaterial,
        subject: state.subject,
        api_key: state.apiKey || undefined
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
      speakText(reply);
    }

  } catch (err) {
    console.error(err);
    appendMessage('professor', `⚠️ Si è verificato un errore: ${err.message}`);
    voiceStateLabel.textContent = 'Errore durante la risposta';
  }
}

function appendMessage(role, text) {
  const bubble = document.createElement('div');
  bubble.className = `message-bubble ${role === 'user' ? 'user' : 'professor'}`;

  const author = document.createElement('div');
  author.className = 'msg-author';
  author.textContent = role === 'user' ? 'Tu' : 'Professore';

  const content = document.createElement('div');
  content.className = 'msg-content';
  content.innerText = text;

  bubble.appendChild(author);
  bubble.appendChild(content);

  if (role === 'professor') {
    const actions = document.createElement('div');
    actions.className = 'msg-actions';
    const listenBtn = document.createElement('button');
    listenBtn.className = 'speak-msg-btn';
    listenBtn.textContent = '🔊 Ascolta';
    listenBtn.onclick = () => speakText(text, true);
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


// Event Listeners
btnMic.addEventListener('click', () => {
  if (state.isRecording) {
    if (recognition) recognition.stop();
    stopRecording();
  } else {
    startRecording();
  }
});

btnSend.addEventListener('click', () => sendMessage(textInput.value));
textInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendMessage(textInput.value);
});

btnStopAudio.addEventListener('click', stopSpeaking);

autoSpeakToggle.addEventListener('change', (e) => {
  state.autoSpeak = e.target.checked;
  if (!state.autoSpeak) stopSpeaking();
});

subjectInput.addEventListener('change', (e) => {
  state.subject = e.target.value.trim() || 'Studio Generale';
});

// Selezione Modalità
modeStudy.addEventListener('click', () => {
  state.mode = 'study';
  modeStudy.classList.add('active');
  modeQuiz.classList.remove('active');
  currentModeTitle.textContent = 'Modalità Spiegazione & Tecnica di Feynman';
  appendMessage('professor', `Perfetto! Siamo in modalità Feynman su "${state.subject}". Di cosa vuoi che ti parli?`);
});

modeQuiz.addEventListener('click', () => {
  state.mode = 'quiz';
  modeQuiz.classList.add('active');
  modeStudy.classList.remove('active');
  currentModeTitle.textContent = 'Modalità Interrogazione & Quiz Orale';
  appendMessage('professor', `Modalità esame orale attivata su "${state.subject}"! Sei pronto per la prima domanda? Dimmi "Inizia" a voce o con un messaggio.`);
});

// Caricamento PDF Dispensa
pdfInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('file', file);
  materialStatus.textContent = 'Caricamento ed estrazione testo...';

  try {
    const res = await fetch('/api/upload-pdf', {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail);

    state.studyMaterial = data.text;
    materialStatus.textContent = `Caricato: ${data.filename} (${data.pages} pag., ${data.characters} car.)`;
    appendMessage('professor', `Ho analizzato la dispensa "${data.filename}". Ora posso spiegarti e farti domande orali basate direttamente su queste note!`);
  } catch (err) {
    materialStatus.textContent = `Errore caricamento: ${err.message}`;
  }
});

// Salvataggio su Google Drive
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

    appendMessage('professor', `📄 Ho generato e salvato la scheda di studio della sessione! Punti deboli ed errori sono stati catalogati per il tuo prossimo ripasso.`);

  } catch (err) {
    driveFeedback.textContent = `⚠️ Errore salvataggio: ${err.message}`;
  } finally {
    btnSaveDrive.disabled = false;
  }
});

// Impostazioni
btnSettings.addEventListener('click', () => {
  geminiKeyInput.value = state.apiKey;
  voiceRateInput.value = state.voiceRate;
  rateValue.textContent = `${state.voiceRate.toFixed(1)}x`;
  settingsModal.classList.add('active');
});

btnCloseModal.addEventListener('click', () => settingsModal.classList.remove('active'));

voiceRateInput.addEventListener('input', (e) => {
  rateValue.textContent = `${parseFloat(e.target.value).toFixed(1)}x`;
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

  settingsModal.classList.remove('active');
  alert('Impostazioni e voce salvate con successo!');
});
