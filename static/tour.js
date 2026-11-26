// ============================================================
// Professore Vocale AI - Tour Vocale Guidato Interattivo
// ============================================================

(function () {
  const TOUR_STORAGE_KEY = 'prof_tour_completed';

  const TOUR_STEPS = [
    {
      target: null, // Centro schermo
      title: "🎓 Benvenuto in Professore Vocale AI!",
      badge: "Passo 1 di 9 • Benvenuto",
      html: `Sono il tuo <strong>tutor accademico personale</strong>. Ti mostro in un minuto tutti i comandi per personalizzare lo studio, la voce e salvare i tuoi appunti.`,
      speech: "Benvenuto in Professore Vocale AI! Sono il tuo tutor accademico personale. Ti mostro in un minuto tutti i comandi per personalizzare lo studio, la voce e salvare i tuoi appunti."
    },
    {
      target: ".project-card",
      action: () => {
        if (window.expandSidebar) window.expandSidebar();
        const el = document.querySelector('.project-card');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
      title: "📂 Progetto & Argomento di Studio",
      badge: "Passo 2 di 9 • Sessioni",
      html: `Dai un nome alla tua sessione e definisci l'argomento (es. <em>Esame di Diritto</em> o <em>Letteratura</em>) per salvare e organizzare le tue lezioni.`,
      speech: "In questa prima sezione puoi dare un titolo alla tua sessione e definire l'argomento di studio per salvare e organizzare le tue lezioni."
    },
    {
      target: "#sidebar-upload-section",
      fallbackTarget: "#upload-box",
      action: () => {
        if (window.expandSidebar) window.expandSidebar();
        const el = document.getElementById('sidebar-upload-section') || document.getElementById('upload-box');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
      title: "📁 Aggiungi File & Dispense (PDF o Testo)",
      badge: "Passo 3 di 9 • I tuoi Materiali",
      html: `Clicca su <strong>Aggiungi File / Dispense</strong> o trascina i tuoi PDF, slide e note. Il professore si atterrà fedelmente al tuo programma per spiegare e interrogare!`,
      speech: "Qui puoi caricare i tuoi file PDF, slide o appunti. Spiegherò e farò le domande basandomi esattamente sui tuoi testi di studio."
    },
    {
      target: ".mode-selector",
      action: () => {
        if (window.expandSidebar) window.expandSidebar();
        const el = document.querySelector('.mode-selector');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
      title: "🧠 Modalità: Feynman vs Interrogazione",
      badge: "Passo 4 di 9 • Metodo Didattico",
      html: `<ul>
        <li><strong>Spiegazione Feynman:</strong> ti spiego un concetto alla volta con esempi pratici e ti chiedo di rispiegarmelo a parole tue per colmare ogni dubbio.</li>
        <li><strong>Quiz & Interrogazione:</strong> ti pongo domande d'esame e valuto la tua risposta con voto e correzione.</li>
      </ul>`,
      speech: "Scegli come studiare: con la Spiegazione Feynman ti insegno un concetto chiedendoti di rispiegarmelo a voce, mentre con Interrogazione ti farò vere domande d'esame con voto finale."
    },
    {
      target: "#sidebar-personality-section",
      fallbackTarget: "#personality-select",
      action: () => {
        if (window.expandSidebar) window.expandSidebar();
        const el = document.getElementById('sidebar-personality-section') || document.getElementById('personality-select');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
      title: "🌟 Stile & Personalità Docente",
      badge: "Passo 5 di 9 • Personalità",
      html: `Scegli lo stile didattico ideale per te:
        <ul>
          <li><strong>Divulgatore Appassionato</strong> (stile Barbero / Angela)</li>
          <li><strong>Docente Rigoroso</strong> (severo per simulazioni d'esame)</li>
          <li><strong>Tutor Empatico</strong> (incoraggiante e rassicurante)</li>
        </ul>`,
      speech: "Qui puoi scegliere la mia personalità: divulgatore appassionato, docente rigoroso da esame, oppure tutor empatico e amichevole."
    },
    {
      target: "#sidebar-tone-section",
      fallbackTarget: "#quick-pitch-select",
      action: () => {
        if (window.expandSidebar) window.expandSidebar();
        const el = document.getElementById('sidebar-tone-section') || document.getElementById('quick-pitch-select');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
      title: "☕ Calore, Tono Voce & Prova Subito",
      badge: "Passo 6 di 9 • Timbro Vocale",
      html: `Regola l'intonazione della voce: scegli un <strong>timbro caldo e profondo (-30Hz / -45Hz)</strong> per una voce radiofonica avvolgente. Tocca <strong>'🔊 Prova Tono Subito'</strong> per ascoltare all'istante l'anteprima!`,
      speech: "In questa sezione puoi regolare il calore della mia voce su un timbro profondo e rilassante, e toccare Prova Tono Subito per ascoltarne l'anteprima in tempo reale."
    },
    {
      target: "#sidebar-local-save-section",
      fallbackTarget: "#btn-save-manual-summary",
      action: () => {
        if (window.expandSidebar) window.expandSidebar();
        const el = document.getElementById('sidebar-local-save-section') || document.getElementById('btn-save-manual-summary');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
      title: "💾 Salva in Locale (Scegli Cartella)",
      badge: "Passo 7 di 9 • Salvataggio",
      html: `A fine sessione puoi generare la <strong>Scheda di Studio con Nome</strong> (con concetti chiave, punti deboli e domande di ripasso) e scegliere dove salvarla sul tuo PC, oppure esportare l'intera trascrizione della lezione.`,
      speech: "Quando hai finito la lezione, qui puoi generare la scheda riassuntiva con le domande per il ripasso e salvarla direttamente in una cartella a tua scelta sul tuo computer."
    },
    {
      target: "#btn-settings",
      action: () => {
        if (window.expandSidebar) window.expandSidebar();
        const el = document.getElementById('btn-settings');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
      title: "⚙️ Regolazioni & Impostazioni Avanzate",
      badge: "Passo 8 di 9 • Impostazioni",
      html: `Toccando questo pulsante accedi al pannello avanzato: puoi regolare la <strong>velocità di parlata</strong>, attivare la <strong>clonazione vocale gratuita</strong> o con ElevenLabs, e configurare la sincronizzazione con <strong>Google Drive</strong>.`,
      speech: "Da questo pulsante puoi accedere alle impostazioni avanzate per regolare la velocità della voce, clonare un timbro audio personalizzato o collegare il tuo Google Drive."
    },
    {
      target: "#btn-mic",
      action: () => {
        const el = document.getElementById('btn-mic');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
      title: "🎙️ Il Microfono: Parla a Voce Alta!",
      badge: "Passo 9 di 9 • Si Parte!",
      html: `Ed ecco il comando più importante: <strong>tocca il grande microfono in basso</strong> (o premi la barra Spazio) e rispondi a voce. Ascolterò le tue parole e ti risponderò a voce in tempo reale. Tocca Inizia per cominciare!`,
      speech: "Ed ecco il comando fondamentale: tocca il grande microfono in basso e parla normalmente a voce alta. Ascolterò le tue parole e ti risponderò a voce in tempo reale. Tocca Inizia a Studiare per cominciare!"
    }
  ];

  let currentStepIndex = 0;
  let voiceEnabled = true;
  let tourOverlay = null;
  let currentHighlightedEl = null;

  function clearHighlight() {
    if (currentHighlightedEl) {
      currentHighlightedEl.classList.remove('tour-active-element');
      currentHighlightedEl = null;
    }
    document.querySelectorAll('.tour-active-element').forEach(el => el.classList.remove('tour-active-element'));
  }

  function createTourElements() {
    if (document.getElementById('tour-overlay-container')) return;

    const overlay = document.createElement('div');
    overlay.id = 'tour-overlay-container';
    overlay.className = 'tour-overlay-container';
    overlay.innerHTML = `
      <svg class="tour-svg-mask" id="tour-svg-mask" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <mask id="tour-mask-cutout">
            <rect width="100%" height="100%" fill="white" />
            <rect id="tour-mask-hole" x="-9999" y="-9999" width="0" height="0" rx="16" ry="16" fill="black" />
          </mask>
        </defs>
        <rect id="tour-svg-backdrop" width="100%" height="100%" fill="rgba(10, 15, 30, 0.78)" mask="url(#tour-mask-cutout)" />
        <rect id="tour-mask-border" x="-9999" y="-9999" width="0" height="0" rx="16" ry="16" fill="none" stroke="#38bdf8" stroke-width="3" style="display: none;" />
      </svg>

      <div class="tour-card" id="tour-card" role="dialog" aria-modal="true">
        <div class="tour-card-header">
          <span class="tour-badge" id="tour-badge">Passo 1 di 9</span>
          <div class="tour-header-actions">
            <button class="tour-voice-toggle-btn" id="tour-voice-toggle" title="Attiva/Disattiva voce narrante">🔊 Voce ON</button>
            <button class="tour-close-btn" id="tour-btn-close" title="Esci dalla guida">&times;</button>
          </div>
        </div>
        <div class="tour-card-body">
          <h3 class="tour-title" id="tour-title"></h3>
          <div class="tour-content" id="tour-content"></div>
        </div>
        <div class="tour-card-footer">
          <button class="tour-btn-link" id="tour-btn-skip">Salta guida</button>
          <div class="tour-nav-btns">
            <button class="tour-btn-secondary" id="tour-btn-prev">⬅ Indietro</button>
            <button class="tour-btn-primary" id="tour-btn-next">Avanti ➔</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    tourOverlay = overlay;

    // Event listeners dei pulsanti
    document.getElementById('tour-btn-close').addEventListener('click', closeTour);
    document.getElementById('tour-btn-skip').addEventListener('click', closeTour);
    document.getElementById('tour-svg-backdrop').addEventListener('click', closeTour);
    document.getElementById('tour-btn-prev').addEventListener('click', prevStep);
    document.getElementById('tour-btn-next').addEventListener('click', nextStep);

    const voiceBtn = document.getElementById('tour-voice-toggle');
    voiceBtn.addEventListener('click', () => {
      voiceEnabled = !voiceEnabled;
      voiceBtn.textContent = voiceEnabled ? '🔊 Voce ON' : '🔇 Voce MUTA';
      voiceBtn.classList.toggle('muted', !voiceEnabled);
      if (!voiceEnabled && window.stopSpeaking) {
        window.stopSpeaking();
      } else if (voiceEnabled) {
        playCurrentStepAudio();
      }
    });

    // Tasti rapidi da tastiera
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updateSpotlightPosition);
    window.addEventListener('scroll', updateSpotlightPosition, true);
  }

  function handleKeyDown(e) {
    if (!tourOverlay || !tourOverlay.classList.contains('active')) return;
    if (e.key === 'Escape') {
      closeTour();
    } else if (e.key === 'ArrowRight') {
      nextStep();
    } else if (e.key === 'ArrowLeft') {
      prevStep();
    }
  }

  function openTour(startFromBeginning = true) {
    createTourElements();
    if (startFromBeginning) currentStepIndex = 0;
    tourOverlay.classList.add('active');
    document.body.classList.add('tour-active');
    renderStep(currentStepIndex);
  }

  function closeTour() {
    if (window.stopSpeaking) window.stopSpeaking();
    clearHighlight();
    if (tourOverlay) {
      tourOverlay.classList.remove('active');
      document.body.classList.remove('tour-active');
    }
    localStorage.setItem(TOUR_STORAGE_KEY, 'true');
  }

  function nextStep() {
    if (currentStepIndex < TOUR_STEPS.length - 1) {
      currentStepIndex++;
      renderStep(currentStepIndex);
    } else {
      closeTour();
    }
  }

  function prevStep() {
    if (currentStepIndex > 0) {
      currentStepIndex--;
      renderStep(currentStepIndex);
    }
  }

  function playCurrentStepAudio() {
    if (!voiceEnabled) return;
    const step = TOUR_STEPS[currentStepIndex];
    if (step && step.speech && window.speakText) {
      window.speakText(step.speech, true);
    }
  }

  function renderStep(index) {
    const step = TOUR_STEPS[index];
    if (!step) return;

    clearHighlight();

    if (typeof step.action === 'function') {
      try { step.action(); } catch (e) {}
    }

    document.getElementById('tour-badge').textContent = step.badge;
    document.getElementById('tour-title').textContent = step.title;
    document.getElementById('tour-content').innerHTML = step.html;

    const prevBtn = document.getElementById('tour-btn-prev');
    const nextBtn = document.getElementById('tour-btn-next');

    prevBtn.style.display = index === 0 ? 'none' : 'inline-flex';
    nextBtn.textContent = index === TOUR_STEPS.length - 1 ? '🚀 Inizia a Studiare!' : 'Avanti ➔';

    updateSpotlightPosition();
    setTimeout(() => {
      updateSpotlightPosition();
    }, 150);

    // Riproduci voce con piccolo delay per permettere all'utente di orientarsi
    if (window.stopSpeaking) window.stopSpeaking();
    setTimeout(() => {
      playCurrentStepAudio();
    }, 200);
  }

  function updateSpotlightPosition() {
    if (!tourOverlay || !tourOverlay.classList.contains('active')) return;

    const step = TOUR_STEPS[currentStepIndex];
    const maskHole = document.getElementById('tour-mask-hole');
    const maskBorder = document.getElementById('tour-mask-border');
    const card = document.getElementById('tour-card');

    let targetEl = null;
    if (step.target) {
      try { targetEl = document.querySelector(step.target); } catch (e) {}
    }
    if (!targetEl && step.fallbackTarget) {
      try { targetEl = document.querySelector(step.fallbackTarget); } catch (e) {}
    }

    const rect = targetEl ? targetEl.getBoundingClientRect() : null;
    const isVisible = Boolean(targetEl && rect && rect.width > 0 && rect.height > 0);

    if (isVisible) {
      // Elemento presente e visibile: ingrandisci e rendi perfettamente visibile
      targetEl.classList.add('tour-active-element');
      currentHighlightedEl = targetEl;

      const padding = 12;
      const x = Math.max(4, rect.left - padding);
      const y = Math.max(4, rect.top - padding);
      const w = rect.width + padding * 2;
      const h = rect.height + padding * 2;

      // Aggiorna la maschera SVG: buco 100% trasparente (nessuna oscurità sopra!)
      maskHole.setAttribute('x', x);
      maskHole.setAttribute('y', y);
      maskHole.setAttribute('width', w);
      maskHole.setAttribute('height', h);

      maskBorder.setAttribute('x', x);
      maskBorder.setAttribute('y', y);
      maskBorder.setAttribute('width', w);
      maskBorder.setAttribute('height', h);
      maskBorder.style.display = 'block';

      // Posiziona la card in modo intelligente
      positionCardNearTarget(rect, card);
    } else {
      // Centro dello schermo (Welcome o fallback)
      maskHole.setAttribute('x', -9999);
      maskHole.setAttribute('y', -9999);
      maskHole.setAttribute('width', 0);
      maskHole.setAttribute('height', 0);
      maskBorder.style.display = 'none';

      card.style.top = '50%';
      card.style.left = '50%';
      card.style.transform = 'translate(-50%, -50%)';
    }
  }

  function positionCardNearTarget(targetRect, card) {
    const cardWidth = Math.min(420, window.innerWidth - 32);
    card.style.width = `${cardWidth}px`;

    const spaceRight = window.innerWidth - targetRect.right;
    const spaceLeft = targetRect.left;
    const spaceBottom = window.innerHeight - targetRect.bottom;
    const spaceTop = targetRect.top;

    let left = targetRect.right + 24;
    let top = targetRect.top;

    if (window.innerWidth <= 768) {
      // Su mobile, metti sotto o sopra al target
      if (spaceBottom >= 280) {
        left = 16;
        top = targetRect.bottom + 20;
      } else {
        left = 16;
        top = Math.max(16, targetRect.top - 280);
      }
      card.style.left = `${left}px`;
      card.style.top = `${top}px`;
      card.style.transform = 'none';
      return;
    }

    // Su desktop: prova a destra, poi a sinistra, poi sotto
    if (spaceRight >= cardWidth + 30) {
      left = targetRect.right + 24;
      top = Math.min(window.innerHeight - 340, Math.max(20, targetRect.top));
    } else if (spaceLeft >= cardWidth + 30) {
      left = targetRect.left - cardWidth - 24;
      top = Math.min(window.innerHeight - 340, Math.max(20, targetRect.top));
    } else if (spaceBottom >= 260) {
      left = Math.max(20, Math.min(window.innerWidth - cardWidth - 20, targetRect.left));
      top = targetRect.bottom + 20;
    } else {
      left = Math.max(20, Math.min(window.innerWidth - cardWidth - 20, targetRect.left));
      top = Math.max(20, targetRect.top - 260);
    }

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
    card.style.transform = 'none';
  }

  // Inizializzazione automatica
  document.addEventListener('DOMContentLoaded', () => {
    const startTourBtn = document.getElementById('btn-start-tour');
    if (startTourBtn) {
      startTourBtn.addEventListener('click', () => openTour(true));
    }

    // Se l'utente non ha mai visto il tour, suggeriscilo dopo 1.5 secondi
    const hasSeenTour = localStorage.getItem(TOUR_STORAGE_KEY);
    if (!hasSeenTour) {
      setTimeout(() => {
        openTour(true);
      }, 1200);
    }
  });

  // Esponi per avvio manuale da console o altri bottoni
  window.startVoiceTour = openTour;
})();
