/**
 * Dictée vocale française (Web Speech Recognition) + gestion propre du secours — DÉCLIC
 */

export class SpeechInputController {
  constructor() {
    const SpeechRec = typeof window !== 'undefined'
      ? (window.SpeechRecognition || window.webkitSpeechRecognition || null)
      : null;
    this.SpeechRecognition = SpeechRec;
    this.supported = Boolean(SpeechRec);
    this.isListening = false;
    this._recognition = null;
  }

  start({ onInterim = null, onFinal = null, onStateChange = null, onError = null } = {}) {
    if (!this.supported) {
      if (onError) {
        onError("La dictée vocale n'est pas disponible sur ce navigateur. Tu peux écrire directement ta phrase juste en dessous.");
      }
      return false;
    }

    this.stop();

    try {
      const rec = new this.SpeechRecognition();
      rec.lang = 'fr-FR';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      let finalTranscript = '';

      rec.onstart = () => {
        this.isListening = true;
        if (onStateChange) onStateChange(true);
      };

      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            finalTranscript += `${text} `;
          } else {
            interim += text;
          }
        }
        const combined = `${finalTranscript}${interim}`.trim();
        if (onInterim && combined) onInterim(combined);
      };

      rec.onerror = (ev) => {
        this.isListening = false;
        if (onStateChange) onStateChange(false);
        const code = ev?.error || 'unknown';
        if (code === 'aborted') return;
        const msg =
          code === 'not-allowed' || code === 'service-not-allowed'
            ? "L'accès au micro a été refusé. Autorise le micro dans ton navigateur ou écris ta phrase dans le champ texte."
            : code === 'no-speech'
              ? "Je n'ai rien entendu. Tu peux réessayer en parlant tranquillement, ou taper ta phrase."
              : "La dictée vocale a rencontré un souci momentané. Le champ texte reste disponible juste en dessous.";
        if (onError) onError(msg);
      };

      rec.onend = () => {
        const cleaned = finalTranscript.trim();
        this.isListening = false;
        this._recognition = null;
        if (onStateChange) onStateChange(false);
        if (cleaned && onFinal) onFinal(cleaned);
      };

      this._recognition = rec;
      rec.start();
      return true;
    } catch {
      this.isListening = false;
      if (onStateChange) onStateChange(false);
      if (onError) onError("Impossible de démarrer le micro. Utilise le champ texte de secours.");
      return false;
    }
  }

  stop() {
    if (this._recognition) {
      try { this._recognition.stop(); } catch { /* ignore */ }
      this._recognition = null;
    }
    this.isListening = false;
  }
}

export const speechInput = new SpeechInputController();
