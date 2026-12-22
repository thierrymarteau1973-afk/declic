/**
 * Moteur Vocal Fluide & Naturel — DÉCLIC (Estime de soi • Audio & Coaching)
 *
 * Exigence extrême de fluidité, naturel et fiabilité multi-appareils (Android, iOS, Windows, macOS) :
 * 1. Parseur natif des marqueurs [pause 1s], [pause 2s], [pause Ns] exécutés via setTimeout annulable.
 * 2. Normalisation orale française (zéro symbole lu maladroitement, zéro crochet prononcé).
 * 3. Découpage en phrases courtes naturelles (<= 145 car.) pour un rythme apaisant sans coupure Chrome Android.
 * 4. Moteur multi-couches :
 *    - Couche 1 : Voix neurales françaises gratuites & hors ligne Piper VITS (@diffusionstudio/vits-web)
 *      avec pré-synthèse en pipeline de la phrase suivante pendant la lecture courante.
 *    - Couche 2 : Sélecteur explicite des voix françaises installées sur l'appareil (Web Speech API)
 *      avec priorité aux voix neurales/naturelles (Microsoft Natural, Apple Siri/Améliorée, Google Network).
 *    - Couche 3 : Option Voix IA Studio (Gemini 2.5 Flash TTS / OpenAI gpt-4o-mini-tts / ElevenLabs).
 * 5. Débits distincts par mode : Urgence Stress (défaut 0.84) et Planification (défaut 0.94).
 * 6. Mode de secours visuel immédiat : sous-titres synchronisés phrase par phrase même sans synthèse vocale.
 * 7. Repères harmoniques doux Web Audio API + vibrations haptiques + Screen Wake Lock.
 */

const VITS_WEB_CDN_URL = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/vits-web@1.0.3/+esm';

export const AUTONOMY_CLOSING_PHRASE =
  "Garde en tête que DÉCLIC est un coup de pouce pour avancer en autonomie, et qu'il ne remplace pas l'écoute d'un psychologue. [pause 1s] Si un jour le poids est trop lourd à porter seul, t'appuyer sur un professionnel reste l'une des plus belles preuves d'estime de soi.";

export const PIPER_FRENCH_VOICES = [
  { id: 'fr_FR-siwis-medium', label: 'Siwis — Féminine neurale douce & fluide (Gratuite • ~60 Mo)', gender: 'female' },
  { id: 'fr_FR-upmc-medium', label: 'UPMC — Féminine neurale claire & posée (Gratuite • ~60 Mo)', gender: 'female' },
  { id: 'fr_FR-tom-medium', label: 'Tom — Masculine neurale calme & rassurante (Gratuite • ~60 Mo)', gender: 'male' },
  { id: 'fr_FR-siwis-low', label: 'Siwis Légère — Féminine rapide (Gratuite • ~25 Mo)', gender: 'female' },
  { id: 'fr_FR-gilles-low', label: 'Gilles — Masculine rapide (Gratuite • ~25 Mo)', gender: 'male' }
];

export const STUDIO_AI_VOICES = {
  gemini: [
    { id: 'Aoede', label: 'Aoede — Féminine douce et chaleureuse (Gemini)' },
    { id: 'Leda', label: 'Leda — Féminine posée et bienveillante (Gemini)' },
    { id: 'Kore', label: 'Kore — Féminine claire et apaisante (Gemini)' },
    { id: 'Charon', label: 'Charon — Masculine calme et rassurante (Gemini)' },
    { id: 'Puck', label: 'Puck — Masculine naturelle et posée (Gemini)' }
  ],
  openai: [
    { id: 'coral', label: 'Coral — Féminine chaleureuse (OpenAI)' },
    { id: 'sage', label: 'Sage — Posée et apaisante (OpenAI)' },
    { id: 'shimmer', label: 'Shimmer — Douce et fluide (OpenAI)' },
    { id: 'alloy', label: 'Alloy — Neutre et claire (OpenAI)' },
    { id: 'onyx', label: 'Onyx — Masculine grave et calme (OpenAI)' }
  ],
  elevenlabs: [
    { id: '21m00Tcm4TlvDq8ikWAM', label: 'Rachel — Douce et posée (ElevenLabs Multilingual)' },
    { id: 'EXAVITQu4vr4xnSDxMaL', label: 'Bella — Chaleureuse et naturelle (ElevenLabs Multilingual)' }
  ]
};

const NEURAL_VOICE_PATTERNS = [
  /microsoft.*(vivienne|r[eé]my|denise|henri|eloise|alain|brigitte|celeste|claude|jerome|josephine|maurice|yves).*natural/i,
  /natural|neural|wavenet|studio|chirp|multilingual/i,
  /google\s+fran[cç]ais/i,
  /fr-fr-x-fr[abcd]-network/i,
  /(am[eé]lie|thomas|audrey|aur[eé]lie|marie|nicolas|daniel).*(enhanced|premium|am[eé]lior[eé]|siri)/i,
  /siri/i
];

const ROBOTIC_VOICE_PATTERNS = [
  /espeak|compact|whisper|bells|trinoids|zarvox|bad\s*news|good\s*news|boing|bubbles|cellos|deranged|hysterical|organ|superstar|wobble/i,
  /microsoft\s+(hortense|paul|julie)\b(?!.*natural)/i
];

/**
 * Normalisation orale française fluide (aucun symbole technique prononcé).
 */
export function normalizeFrenchForSpeech(rawText) {
  let txt = String(rawText || '').trim();
  if (!txt) return '';

  txt = txt
    .replace(/[•·]/g, ', ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*\/\s*/g, ' ou ')
    .replace(/[↻✓→←▶⏸●◆★]/g, '')
    .replace(/\b(\d+)\s*min\b/gi, '$1 minutes')
    .replace(/\b(\d+)\s*s\b/g, '$1 secondes')
    .replace(/\b(\d+)\s*h\b/gi, '$1 heures')
    .replace(/[«»"“”]/g, '')
    .replace(/\s+,/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return txt;
}

/**
 * Découpe un bloc de texte en phrases courtes complètes (<= 145 caractères)
 * sans hacher les virgules naturelles courtes.
 */
export function splitIntoShortPhrases(text, maxLen = 145) {
  const clean = normalizeFrenchForSpeech(text);
  if (!clean) return [];

  const rawSentences = clean.match(/[^.!?…]+[.!?…]*/g) || [clean];
  const phrases = [];

  for (const raw of rawSentences) {
    const sentence = raw.trim();
    if (!sentence) continue;

    if (sentence.length <= maxLen) {
      phrases.push(sentence);
    } else {
      const parts = sentence.split(/(?<=;|,|:)\s+/);
      let buf = '';
      for (const p of parts) {
        if (buf && buf.length + p.length + 1 > maxLen) {
          phrases.push(buf.trim());
          buf = p;
        } else {
          buf = buf ? `${buf} ${p}` : p;
        }
      }
      if (buf.trim()) phrases.push(buf.trim());
    }
  }

  return phrases;
}

/**
 * Parse un script oral contenant des marqueurs [pause 1s], [pause 2s], [pause 1.5s]
 * en une liste ordonnée de segments :
 * - { type: 'speech', text: string, sectionId?: string }
 * - { type: 'pause', ms: number, sectionId?: string }
 */
export function parseVoiceScript(rawScript, { sectionId = null, defaultSentencePauseMs = 320 } = {}) {
  const input = String(rawScript || '');
  if (!input.trim()) return [];

  const segments = [];
  const pauseRegex = /\[pause\s+(\d+(?:[.,]\d+)?)\s*s\]/gi;
  let lastIndex = 0;
  let match;

  const pushSpeechChunk = (chunk) => {
    const phrases = splitIntoShortPhrases(chunk);
    for (let i = 0; i < phrases.length; i += 1) {
      segments.push({ type: 'speech', text: phrases[i], sectionId });
      if (i + 1 < phrases.length && defaultSentencePauseMs > 0) {
        segments.push({ type: 'pause', ms: defaultSentencePauseMs, sectionId });
      }
    }
  };

  while ((match = pauseRegex.exec(input)) !== null) {
    const before = input.slice(lastIndex, match.index);
    if (before.trim()) pushSpeechChunk(before);

    const seconds = Number(String(match[1]).replace(',', '.'));
    if (Number.isFinite(seconds) && seconds > 0) {
      segments.push({
        type: 'pause',
        ms: Math.min(10000, Math.max(200, Math.round(seconds * 1000))),
        sectionId
      });
    }
    lastIndex = pauseRegex.lastIndex;
  }

  const tail = input.slice(lastIndex);
  if (tail.trim()) pushSpeechChunk(tail);

  return segments;
}

/**
 * Construit le script structuré complet d'une Fiche Élan selon le ton choisi
 * ('recul_cinema' ou 'essentiel_sobre'), en ajoutant SYSTÉMATIQUEMENT
 * la phrase de clôture d'autonomie après la question d'impulsion.
 */
export function buildFicheSpeechSegments(fiche, { tonePreference = 'recul_cinema' } = {}) {
  if (!fiche) return [];
  const blocks = [
    { id: 'validation', text: fiche.validation, afterPauseMs: 1200 },
    {
      id: 'citation',
      text: `${fiche.citation} [pause 1s] Une pensée de ${fiche.auteur.split('—')[0].trim()}.`,
      afterPauseMs: 1200
    }
  ];

  if (tonePreference === 'recul_cinema' && fiche.recul_culturel) {
    blocks.push({ id: 'recul_culturel', text: fiche.recul_culturel, afterPauseMs: 1200 });
  }

  blocks.push(
    { id: 'coaching', text: fiche.coaching, afterPauseMs: 1400 },
    { id: 'question_impulsion', text: fiche.question_impulsion, afterPauseMs: 1800 },
    { id: 'cloture_autonomie', text: AUTONOMY_CLOSING_PHRASE, afterPauseMs: 0 }
  );

  const segments = [];
  for (const block of blocks) {
    const blockSegs = parseVoiceScript(block.text, {
      sectionId: block.id,
      defaultSentencePauseMs: 360
    });
    segments.push(...blockSegs);
    if (block.afterPauseMs > 0) {
      segments.push({ type: 'pause', ms: block.afterPauseMs, sectionId: block.id });
    }
  }
  return segments;
}

/**
 * Nettoie un texte pour l'affichage visuel à l'écran (supprime les balises [pause Ns]).
 */
export function stripPauseMarkersForDisplay(text) {
  return String(text || '')
    .replace(/\s*\[pause\s+\d+(?:[.,]\d+)?\s*s\]\s*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function scoreFrenchVoice(voice) {
  if (!voice) return -999;
  const name = `${voice.name || ''} ${voice.voiceURI || ''}`;
  const lang = String(voice.lang || '');
  let score = 0;

  if (/^fr[-_]FR/i.test(lang)) score += 55;
  else if (/^fr[-_](BE|CH|CA)/i.test(lang)) score += 35;
  else if (/^fr/i.test(lang)) score += 20;

  if (ROBOTIC_VOICE_PATTERNS.some((rx) => rx.test(name))) score -= 220;

  if (/microsoft.*(vivienne|r[eé]my|denise|henri|eloise).*natural/i.test(name)) score += 145;
  else if (/natural|neural|wavenet|studio|chirp|multilingual/i.test(name)) score += 130;
  else if (/premium|enhanced|am[eé]lior[eé]|siri/i.test(name)) score += 120;
  else if (/google\s+fran[cç]ais|fr-fr-x-fr[abcd]-network/i.test(name)) score += 112;
  else if (/(am[eé]lie|thomas|audrey|aur[eé]lie|denise|henri|marie)/i.test(name)) score += 50;

  if (!voice.localService) score += 28;
  if (voice.default) score += 3;

  return score;
}

export function getVoiceTier(voice) {
  const name = `${voice?.name || ''} ${voice?.voiceURI || ''}`;
  if (ROBOTIC_VOICE_PATTERNS.some((rx) => rx.test(name))) return 'basic';
  if (NEURAL_VOICE_PATTERNS.some((rx) => rx.test(name))) return 'neural';
  return 'standard';
}

export class DeclicVoiceEngine {
  constructor() {
    this.voiceEnabled = true;
    this.soundEnabled = true;
    this.voiceProvider = 'piper'; // 'piper' | 'system' | 'gemini' | 'openai' | 'elevenlabs'
    this.piperVoiceId = 'fr_FR-siwis-medium';
    this.preferredVoiceURI = '';
    this.rateUrgence = 0.84;
    this.ratePlanification = 0.94;
    this.aiApiKey = '';
    this.aiVoiceName = 'Aoede';

    this.availableFrenchVoices = [];
    this.selectedVoice = null;
    this.isSpeaking = false;
    this.isPaused = false;
    this.speechSynthesisSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

    this.audioCtx = null;
    this.wakeLock = null;

    this._speechToken = 0;
    this._pauseTimers = new Set();
    this._activeAudioEl = null;
    this._currentUtterance = null;
    this._audioCache = new Map();
    this._pauseResolver = null;

    this._voicesListeners = new Set();
    this._speakingListeners = new Set();
    this._captionListeners = new Set();
    this._piperStatusListeners = new Set();

    // État moteur neural hors ligne Piper VITS
    this._piperLibPromise = null;
    this._piperReadyVoices = new Set();
    this._piperDownloading = false;
    this._piperStatus = {
      status: 'idle',
      progress: 0,
      voiceId: this.piperVoiceId,
      message: 'Voix neurale française gratuite prête au téléchargement (100 % hors ligne après cache)'
    };

    this._initSystemVoices();
  }

  configure(settings = {}) {
    if (typeof settings.voiceEnabled === 'boolean') this.voiceEnabled = settings.voiceEnabled;
    if (typeof settings.soundEnabled === 'boolean') this.soundEnabled = settings.soundEnabled;
    if (typeof settings.voiceProvider === 'string') this.voiceProvider = settings.voiceProvider;
    if (typeof settings.piperVoiceId === 'string' && settings.piperVoiceId) {
      this.piperVoiceId = settings.piperVoiceId;
    }
    if (typeof settings.preferredVoiceURI === 'string') {
      this.preferredVoiceURI = settings.preferredVoiceURI;
      this._resolveSelectedVoice();
    }
    if (typeof settings.rateUrgence === 'number') this.rateUrgence = settings.rateUrgence;
    if (typeof settings.ratePlanification === 'number') this.ratePlanification = settings.ratePlanification;
    if (typeof settings.aiApiKey === 'string') this.aiApiKey = settings.aiApiKey.trim();
    if (typeof settings.aiVoiceName === 'string' && settings.aiVoiceName) {
      this.aiVoiceName = settings.aiVoiceName;
    }
    if (this.voiceProvider === 'piper') {
      this.refreshPiperStored();
    }
  }

  getRateForMode(mode = 'planification') {
    if (mode === 'urgence') return Math.min(0.98, Math.max(0.72, this.rateUrgence));
    if (mode === 'crisis') return 0.88;
    return Math.min(1.12, Math.max(0.78, this.ratePlanification));
  }

  onVoicesUpdated(fn) {
    this._voicesListeners.add(fn);
    fn(this.getSystemVoiceCatalog());
    return () => this._voicesListeners.delete(fn);
  }

  onSpeakingChange(fn) {
    this._speakingListeners.add(fn);
    return () => this._speakingListeners.delete(fn);
  }

  onCaptionChange(fn) {
    this._captionListeners.add(fn);
    return () => this._captionListeners.delete(fn);
  }

  onPiperStatusChange(fn) {
    this._piperStatusListeners.add(fn);
    fn(this._piperStatus);
    return () => this._piperStatusListeners.delete(fn);
  }

  _emitSpeaking(flag) {
    const next = Boolean(flag);
    if (this.isSpeaking === next) return;
    this.isSpeaking = next;
    this._speakingListeners.forEach((fn) => {
      try { fn({ speaking: next, paused: this.isPaused }); } catch { /* ignore */ }
    });
  }

  _emitCaption(payload) {
    this._captionListeners.forEach((fn) => {
      try { fn(payload); } catch { /* ignore */ }
    });
  }

  _emitPiperStatus(patch) {
    this._piperStatus = { ...this._piperStatus, ...patch };
    this._piperStatusListeners.forEach((fn) => {
      try { fn(this._piperStatus); } catch { /* ignore */ }
    });
  }

  _initSystemVoices() {
    if (!this.speechSynthesisSupported) return;

    const refresh = () => {
      const all = window.speechSynthesis.getVoices() || [];
      if (all.length === 0) return;

      this.availableFrenchVoices = all
        .filter((v) => /^fr([-_]|$)/i.test(v.lang))
        .map((voice) => ({
          voice,
          score: scoreFrenchVoice(voice),
          tier: getVoiceTier(voice)
        }))
        .sort((a, b) => b.score - a.score);

      this._resolveSelectedVoice(all);
      const catalog = this.getSystemVoiceCatalog();
      this._voicesListeners.forEach((fn) => {
        try { fn(catalog); } catch { /* ignore */ }
      });
    };

    refresh();
    window.speechSynthesis.onvoiceschanged = refresh;
  }

  _resolveSelectedVoice(allVoices = null) {
    if (!this.speechSynthesisSupported) return;
    const voices = allVoices || window.speechSynthesis.getVoices() || [];
    if (this.preferredVoiceURI) {
      const explicit = voices.find((v) => v.voiceURI === this.preferredVoiceURI);
      if (explicit) {
        this.selectedVoice = explicit;
        return;
      }
    }
    if (this.availableFrenchVoices.length > 0) {
      this.selectedVoice = this.availableFrenchVoices[0].voice;
    } else if (voices.length > 0) {
      this.selectedVoice = voices[0];
    }
  }

  getSystemVoiceCatalog() {
    return this.availableFrenchVoices.map(({ voice, tier }) => ({
      voiceURI: voice.voiceURI,
      name: voice.name,
      lang: voice.lang,
      tier,
      tierLabel:
        tier === 'neural'
          ? 'Neurale / Naturelle'
          : tier === 'standard'
            ? 'Standard'
            : 'Ancienne voix système'
    }));
  }

  isSystemVoiceRobotic() {
    if (!this.selectedVoice) return false;
    return getVoiceTier(this.selectedVoice) === 'basic';
  }

  getActiveVoiceSummary() {
    if (!this.voiceEnabled) return 'Mode visuel silencieux';
    if (this.voiceProvider === 'piper') {
      const meta = PIPER_FRENCH_VOICES.find((v) => v.id === this.piperVoiceId);
      const ready = this._piperReadyVoices.has(this.piperVoiceId);
      if (ready) return `Piper Neurale • ${meta ? meta.label.split('—')[0].trim() : this.piperVoiceId}`;
      return this.selectedVoice
        ? `${this.selectedVoice.name} (Piper prêt à télécharger)`
        : 'Voix française automatique';
    }
    if ((this.voiceProvider === 'gemini' || this.voiceProvider === 'openai' || this.voiceProvider === 'elevenlabs') && this.aiApiKey) {
      return `Voix Studio ${this.voiceProvider.toUpperCase()} • ${this.aiVoiceName}`;
    }
    if (this.selectedVoice) {
      const tier = getVoiceTier(this.selectedVoice);
      const tag = tier === 'neural' ? ' • Naturelle' : tier === 'basic' ? ' • Voix ancienne' : '';
      return `${this.selectedVoice.name}${tag}`;
    }
    return this.speechSynthesisSupported ? 'Voix française automatique' : 'Secours visuel actif';
  }

  async _loadPiperLib() {
    if (typeof window === 'undefined') return null;
    if (!this._piperLibPromise) {
      this._piperLibPromise = import(VITS_WEB_CDN_URL).catch((err) => {
        this._piperLibPromise = null;
        throw err;
      });
    }
    return this._piperLibPromise;
  }

  async refreshPiperStored() {
    if (typeof window === 'undefined' || !navigator.storage?.getDirectory) return false;
    try {
      const lib = await this._loadPiperLib();
      if (!lib || typeof lib.stored !== 'function') return false;
      const list = await lib.stored();
      if (Array.isArray(list)) {
        list.forEach((id) => this._piperReadyVoices.add(id));
      }
      if (this._piperReadyVoices.has(this.piperVoiceId)) {
        const meta = PIPER_FRENCH_VOICES.find((v) => v.id === this.piperVoiceId);
        this._emitPiperStatus({
          status: 'ready',
          progress: 100,
          voiceId: this.piperVoiceId,
          message: `Voix neurale hors ligne active : ${meta ? meta.label : this.piperVoiceId}`
        });
        return true;
      }
    } catch {
      // Hors ligne ou CDN non joignable : repli transparent
    }
    return false;
  }

  async downloadPiperVoice(voiceId = this.piperVoiceId) {
    if (typeof window === 'undefined') return false;
    if (this._piperReadyVoices.has(voiceId)) {
      const meta = PIPER_FRENCH_VOICES.find((v) => v.id === voiceId);
      this._emitPiperStatus({
        status: 'ready',
        progress: 100,
        voiceId,
        message: `Voix neurale hors ligne prête : ${meta ? meta.label : voiceId}`
      });
      return true;
    }
    if (this._piperDownloading) return false;
    this._piperDownloading = true;
    this._emitPiperStatus({
      status: 'downloading',
      progress: 1,
      voiceId,
      message: 'Téléchargement de la voix neurale française (1 %)...'
    });

    try {
      const lib = await this._loadPiperLib();
      await lib.download(voiceId, (prog) => {
        const pct = prog && prog.total > 0
          ? Math.min(99, Math.max(1, Math.round((prog.loaded / prog.total) * 100)))
          : 50;
        this._emitPiperStatus({
          status: 'downloading',
          progress: pct,
          voiceId,
          message: `Téléchargement de la voix neurale française : ${pct} %...`
        });
      });
      this._piperReadyVoices.add(voiceId);
      const meta = PIPER_FRENCH_VOICES.find((v) => v.id === voiceId);
      this._emitPiperStatus({
        status: 'ready',
        progress: 100,
        voiceId,
        message: `Voix neurale prête et en cache hors ligne : ${meta ? meta.label : voiceId}`
      });
      return true;
    } catch {
      this._emitPiperStatus({
        status: 'error',
        progress: 0,
        voiceId,
        message: 'Téléchargement indisponible hors connexion — meilleure voix système française utilisée.'
      });
      return false;
    } finally {
      this._piperDownloading = false;
    }
  }

  _clearTimers() {
    this._pauseTimers.forEach((id) => clearTimeout(id));
    this._pauseTimers.clear();
  }

  _waitMs(ms, token) {
    return new Promise((resolve) => {
      if (token !== this._speechToken) {
        resolve();
        return;
      }
      const tid = setTimeout(() => {
        this._pauseTimers.delete(tid);
        resolve();
      }, ms);
      this._pauseTimers.add(tid);
    });
  }

  async _waitIfPaused(token) {
    while (this.isPaused && token === this._speechToken) {
      await new Promise((resolve) => {
        this._pauseResolver = resolve;
      });
    }
  }

  pause() {
    if (!this.isSpeaking || this.isPaused) return;
    this.isPaused = true;
    if (this._activeAudioEl) {
      try { this._activeAudioEl.pause(); } catch { /* ignore */ }
    }
    if (this.speechSynthesisSupported) {
      try { window.speechSynthesis.pause(); } catch { /* ignore */ }
    }
    this._speakingListeners.forEach((fn) => {
      try { fn({ speaking: true, paused: true }); } catch { /* ignore */ }
    });
  }

  resume() {
    if (!this.isPaused) return;
    this.isPaused = false;
    if (this._activeAudioEl) {
      try { this._activeAudioEl.play(); } catch { /* ignore */ }
    }
    if (this.speechSynthesisSupported) {
      try { window.speechSynthesis.resume(); } catch { /* ignore */ }
    }
    if (this._pauseResolver) {
      const r = this._pauseResolver;
      this._pauseResolver = null;
      r();
    }
    this._speakingListeners.forEach((fn) => {
      try { fn({ speaking: this.isSpeaking, paused: false }); } catch { /* ignore */ }
    });
  }

  stop() {
    this._speechToken += 1;
    this.isPaused = false;
    this._currentUtterance = null;
    this._clearTimers();
    if (this._pauseResolver) {
      const r = this._pauseResolver;
      this._pauseResolver = null;
      r();
    }
    if (this._activeAudioEl) {
      try {
        this._activeAudioEl.pause();
        this._activeAudioEl.currentTime = 0;
      } catch { /* ignore */ }
      this._activeAudioEl = null;
    }
    if (this.speechSynthesisSupported) {
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    }
    this._emitSpeaking(false);
    this._emitCaption({ text: '', sectionId: null, index: 0, total: 0, speaking: false, visualFallback: false });
  }

  /**
   * Lit un texte (avec marqueurs [pause Ns]) dans le mode demandé ('urgence' | 'planification' | 'crisis').
   */
  speak(rawText, { mode = 'planification', sectionId = null, interrupt = true, onEnd = null } = {}) {
    const segments = parseVoiceScript(rawText, {
      sectionId,
      defaultSentencePauseMs: mode === 'urgence' ? 480 : 320
    });
    return this.speakSegments(segments, { mode, interrupt, onEnd });
  }

  /**
   * Lit une séquence structurée de segments { type: 'speech' | 'pause' }.
   */
  async speakSegments(segments, { mode = 'planification', interrupt = true, onEnd = null } = {}) {
    if (interrupt) this.stop();
    const token = this._speechToken;

    if (!Array.isArray(segments) || segments.length === 0) {
      if (onEnd) onEnd();
      return;
    }

    const speechCount = segments.filter((s) => s.type === 'speech').length;
    const rate = this.getRateForMode(mode);
    const usePiper = this.voiceEnabled && this.voiceProvider === 'piper' && this._piperReadyVoices.has(this.piperVoiceId);
    const useStudio = this.voiceEnabled && (this.voiceProvider === 'gemini' || this.voiceProvider === 'openai' || this.voiceProvider === 'elevenlabs') && Boolean(this.aiApiKey);
    const canSpeakAudio = this.voiceEnabled && (usePiper || useStudio || this.speechSynthesisSupported);

    this._emitSpeaking(true);

    let piperLib = null;
    let nextPiperPromise = null;
    const speechIndices = segments
      .map((seg, i) => (seg.type === 'speech' ? i : -1))
      .filter((i) => i >= 0);

    if (usePiper) {
      try {
        piperLib = await this._loadPiperLib();
        if (speechIndices.length > 0 && piperLib?.predict) {
          nextPiperPromise = this._synthesizePiper(piperLib, this.piperVoiceId, segments[speechIndices[0]].text);
        }
      } catch {
        piperLib = null;
      }
    }

    let spokenIndex = 0;

    try {
      for (let i = 0; i < segments.length; i += 1) {
        if (token !== this._speechToken) return;
        await this._waitIfPaused(token);
        if (token !== this._speechToken) return;

        const seg = segments[i];

        if (seg.type === 'pause') {
          await this._waitMs(seg.ms, token);
          continue;
        }

        spokenIndex += 1;
        this._emitCaption({
          text: seg.text,
          sectionId: seg.sectionId || null,
          index: spokenIndex,
          total: speechCount,
          speaking: true,
          visualFallback: !canSpeakAudio
        });

        if (!canSpeakAudio) {
          // Mode de secours visuel rythmé : laisse un temps de lecture confortable
          const readMs = Math.max(1800, Math.round((seg.text.length / 13) * 1000 / Math.max(0.75, rate)));
          await this._waitMs(readMs, token);
          continue;
        }

        if (piperLib && nextPiperPromise) {
          const currentPos = speechIndices.indexOf(i);
          const currentUrl = await nextPiperPromise.catch(() => null);
          if (currentPos >= 0 && currentPos + 1 < speechIndices.length) {
            const nextText = segments[speechIndices[currentPos + 1]].text;
            nextPiperPromise = this._synthesizePiper(piperLib, this.piperVoiceId, nextText).catch(() => null);
          } else {
            nextPiperPromise = null;
          }

          if (currentUrl && token === this._speechToken) {
            await this._playAudioUrl(currentUrl, rate, token);
            continue;
          }
        }

        if (useStudio) {
          try {
            const url = await this._synthesizeStudioAI(seg.text, mode, rate);
            if (url && token === this._speechToken) {
              await this._playAudioUrl(url, this.voiceProvider === 'gemini' ? rate : 1.0, token);
              continue;
            }
          } catch {
            // Repli fluide sur la meilleure voix système française
          }
        }

        if (this.speechSynthesisSupported) {
          await this._speakPhraseSystem(seg.text, rate, mode, token);
        } else {
          const readMs = Math.max(1800, Math.round((seg.text.length / 13) * 1000));
          await this._waitMs(readMs, token);
        }
      }

      if (token === this._speechToken) {
        this._emitSpeaking(false);
        this._emitCaption({ text: '', sectionId: null, index: speechCount, total: speechCount, speaking: false, visualFallback: !canSpeakAudio });
        if (onEnd) onEnd();
      }
    } catch {
      if (token === this._speechToken) {
        this._emitSpeaking(false);
        if (onEnd) onEnd();
      }
    }
  }

  async _synthesizePiper(lib, voiceId, phrase) {
    const cacheKey = `piper:${voiceId}:${phrase}`;
    const cached = this._audioCache.get(cacheKey);
    if (cached) return cached;

    const wavBlob = await lib.predict({ text: phrase, voiceId });
    const url = URL.createObjectURL(wavBlob);
    this._putCache(cacheKey, url);
    return url;
  }

  _putCache(key, url) {
    if (this._audioCache.size > 72) {
      const oldest = this._audioCache.keys().next().value;
      try { URL.revokeObjectURL(this._audioCache.get(oldest)); } catch { /* ignore */ }
      this._audioCache.delete(oldest);
    }
    this._audioCache.set(key, url);
  }

  _playAudioUrl(url, playbackRate, token) {
    return new Promise((resolve) => {
      if (token !== this._speechToken) {
        resolve();
        return;
      }
      const audio = new Audio(url);
      audio.playbackRate = Math.min(1.15, Math.max(0.78, playbackRate));
      if ('preservesPitch' in audio) audio.preservesPitch = true;
      this._activeAudioEl = audio;

      const done = () => {
        if (this._activeAudioEl === audio) this._activeAudioEl = null;
        resolve();
      };
      audio.onended = done;
      audio.onerror = done;
      audio.play().catch(done);
    });
  }

  _speakPhraseSystem(phrase, rate, mode, token) {
    return new Promise((resolve) => {
      if (token !== this._speechToken || !this.speechSynthesisSupported) {
        resolve();
        return;
      }

      try {
        const utt = new SpeechSynthesisUtterance(phrase);
        utt.lang = 'fr-FR';
        if (this.selectedVoice) utt.voice = this.selectedVoice;
        utt.rate = Math.min(1.12, Math.max(0.72, rate));
        // Pitch proche de 1.0 : zéro distorsion métallique sur Android/iOS/Windows
        utt.pitch = mode === 'urgence' ? 0.98 : mode === 'crisis' ? 0.99 : 1.0;
        utt.volume = 1.0;
        this._currentUtterance = utt;

        let finished = false;
        let safetyExtensions = 0;
        let safetyId = null;

        const clearSafety = () => {
          if (safetyId) {
            clearTimeout(safetyId);
            this._pauseTimers.delete(safetyId);
            safetyId = null;
          }
        };

        const finish = () => {
          if (finished) return;
          finished = true;
          clearSafety();
          if (this._currentUtterance === utt) this._currentUtterance = null;
          resolve();
        };

        // Filet anti-blocage respectant la parole active (ne coupe jamais une phrase en cours)
        const estimatedMs = Math.max(
          7500,
          Math.round((phrase.length / 5.2) * 1000 / Math.max(0.7, utt.rate)) + 5500
        );
        const armSafety = (delayMs) => {
          clearSafety();
          safetyId = setTimeout(() => {
            this._pauseTimers.delete(safetyId);
            safetyId = null;
            if (finished || token !== this._speechToken) return;
            try {
              if ((window.speechSynthesis.speaking || this.isPaused) && safetyExtensions < 5) {
                safetyExtensions += 1;
                armSafety(3500);
                return;
              }
            } catch { /* ignore */ }
            finish();
          }, delayMs);
          this._pauseTimers.add(safetyId);
        };
        armSafety(estimatedMs);

        utt.onend = finish;
        utt.onerror = (ev) => {
          if (token !== this._speechToken) return finish();
          if (ev && (ev.error === 'interrupted' || ev.error === 'canceled')) return finish();
          finish();
        };

        window.speechSynthesis.speak(utt);
      } catch {
        this._currentUtterance = null;
        resolve();
      }
    });
  }

  _pcmBase64ToWavBlob(base64Pcm, sampleRate = 24000) {
    const binary = atob(base64Pcm);
    const pcmLen = binary.length;
    const buffer = new ArrayBuffer(44 + pcmLen);
    const view = new DataView(buffer);
    const writeStr = (offset, s) => {
      for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + pcmLen, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, pcmLen, true);
    const out = new Uint8Array(buffer, 44);
    for (let i = 0; i < pcmLen; i += 1) out[i] = binary.charCodeAt(i);
    return new Blob([buffer], { type: 'audio/wav' });
  }

  async _synthesizeStudioAI(phrase, mode, rate) {
    const cacheKey = `${this.voiceProvider}:${this.aiVoiceName}:${mode}:${phrase}`;
    const cached = this._audioCache.get(cacheKey);
    if (cached) return cached;

    const styleDesc =
      mode === 'urgence'
        ? 'Voix française très douce, chaleureuse, lente et apaisante de sophrologue, respiration calme et naturelle.'
        : mode === 'crisis'
          ? 'Voix française profondément calme, bienveillante, sobre et rassurante, sans aucune urgence ni dramatisation.'
          : 'Voix française naturelle, chaleureuse, respectueuse et posée de coach en estime de soi.';

    let blob;
    if (this.voiceProvider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(this.aiApiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Lis en français (${styleDesc}) : ${phrase}` }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: this.aiVoiceName || 'Aoede' } }
            }
          }
        })
      });
      if (!res.ok) throw new Error(`Gemini TTS HTTP ${res.status}`);
      const json = await res.json();
      const inlineData = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) throw new Error('Audio Gemini manquant');
      const mime = String(inlineData.mimeType || '');
      const rateMatch = mime.match(/rate=(\d+)/i);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
      blob = /wav|mpeg|ogg/i.test(mime)
        ? new Blob([Uint8Array.from(atob(inlineData.data), (c) => c.charCodeAt(0))], { type: mime })
        : this._pcmBase64ToWavBlob(inlineData.data, sampleRate);
    } else if (this.voiceProvider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.aiApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini-tts',
          voice: this.aiVoiceName || 'coral',
          input: phrase,
          instructions: styleDesc,
          speed: Math.min(1.15, Math.max(0.78, rate))
        })
      });
      if (!res.ok) throw new Error(`OpenAI TTS HTTP ${res.status}`);
      blob = await res.blob();
    } else {
      const voiceId = this.aiVoiceName && this.aiVoiceName.length > 10 ? this.aiVoiceName : '21m00Tcm4TlvDq8ikWAM';
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
        method: 'POST',
        headers: {
          'xi-api-key': this.aiApiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text: phrase,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: mode === 'urgence' ? 0.78 : 0.65,
            similarity_boost: 0.8,
            style: 0.15
          }
        })
      });
      if (!res.ok) throw new Error(`ElevenLabs HTTP ${res.status}`);
      blob = await res.blob();
    }

    const objectUrl = URL.createObjectURL(blob);
    this._putCache(cacheKey, objectUrl);
    return objectUrl;
  }

  unlockAudio() {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.audioCtx) this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
    } catch { /* ignore */ }
  }

  _playWarmTone(freq, durationSec, { gain = 0.1, delaySec = 0, addFifth = false } = {}) {
    if (!this.soundEnabled) return;
    this.unlockAudio();
    if (!this.audioCtx) return;
    try {
      const now = this.audioCtx.currentTime + delaySec;
      const playPartial = (f, amp) => {
        const osc = this.audioCtx.createOscillator();
        const env = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(amp, now + 0.04);
        env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
        osc.connect(env);
        env.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.04);
      };
      playPartial(freq, gain);
      if (addFifth) playPartial(freq * 1.5, gain * 0.22);
    } catch { /* ignore */ }
  }

  playBreathPhase(phase) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        if (phase === 'inhale') navigator.vibrate(30);
        else if (phase === 'exhale') navigator.vibrate([20, 40, 20]);
      } catch { /* ignore */ }
    }
    if (phase === 'inhale') {
      this._playWarmTone(293.66, 0.4, { gain: 0.09, delaySec: 0 });
      this._playWarmTone(392.0, 0.5, { gain: 0.1, delaySec: 0.16, addFifth: true });
    } else if (phase === 'exhale') {
      this._playWarmTone(392.0, 0.4, { gain: 0.09, delaySec: 0 });
      this._playWarmTone(261.63, 0.55, { gain: 0.1, delaySec: 0.16 });
    } else if (phase === 'complete') {
      this._playWarmTone(329.63, 0.3, { gain: 0.1, delaySec: 0 });
      this._playWarmTone(440.0, 0.45, { gain: 0.11, delaySec: 0.18, addFifth: true });
    }
  }

  async requestWakeLock() {
    try {
      if (typeof navigator !== 'undefined' && 'wakeLock' in navigator && !this.wakeLock && document.visibilityState === 'visible') {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => { this.wakeLock = null; });
      }
    } catch { /* ignore */ }
  }

  async releaseWakeLock() {
    try {
      if (this.wakeLock) {
        await this.wakeLock.release();
        this.wakeLock = null;
      }
    } catch {
      this.wakeLock = null;
    }
  }
}

export const voiceEngine = new DeclicVoiceEngine();
