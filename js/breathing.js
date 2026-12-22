/**
 * Sas physiologique Mode URGENCE STRESS — DÉCLIC
 *
 * Déroulement en 4 temps :
 * 1. Cohérence cardiaque guidée : 5s inspiration / 5s expiration, au moins 6 cycles (extensible)
 * 2. Sophrologie flash : ancrage des pieds, mâchoire relâchée, épaules basses
 * 3. Autohypnose douce : volume mental qui baisse d'un cran vers le calme et la sécurité
 * 4. Explication vocale libre : micro ouvert pour orienter vers la Fiche Élan la plus proche
 */

export const BREATH_PHASE_SECONDS = 5;
export const DEFAULT_MIN_CYCLES = 6;

export const URGENCE_SCRIPTS = {
  introRespiration:
    "Tu es au bon endroit. [pause 1s] Rien ne presse pendant les deux prochaines minutes. [pause 1s] Suis simplement la bulle lumineuse : inspire cinq secondes, puis expire cinq secondes.",
  sophrologieFlash:
    "Prends maintenant un appui solide sur le sol. [pause 1s] Sens le poids de tes pieds bien posés, stables, qui te portent sans effort. [pause 2s] Desserre légèrement ta mâchoire. [pause 1s] Laisse ta langue reposer au fond de la bouche. [pause 2s] Sur la prochaine expiration, laisse tes épaules descendre doucement de deux centimètres. [pause 2s] Tu relâches ce que tu n'as plus besoin de porter dans cet instant.",
  autohypnoseDouce:
    "Imagine devant toi un bouton de volume très simple. [pause 1s] C'est le volume du bruit mental et des pensées rapides. [pause 2s] Avec calme, tu tournes ce bouton d'un cran vers le bas. [pause 2s] Le son s'adoucit. [pause 1s] Encore un petit cran vers le bas. [pause 2s] L'espace autour de toi devient plus clair, plus calme, plus sûr. [pause 2s] Tu retrouves doucement ton équilibre.",
  transitionVoix:
    "Ton souffle est plus posé. [pause 1s] Quand tu te sens prêt, appuie sur le bouton micro et dis-moi en une phrase simple ce qui te stresse aujourd'hui."
};

export class CardiacCoherenceTimer {
  constructor({ totalCycles = DEFAULT_MIN_CYCLES, onTick = null, onPhaseChange = null, onComplete = null } = {}) {
    this.totalCycles = Math.max(DEFAULT_MIN_CYCLES, totalCycles);
    this.onTick = onTick;
    this.onPhaseChange = onPhaseChange;
    this.onComplete = onComplete;

    this.running = false;
    this.paused = false;
    this.currentCycle = 1;
    this.phase = 'inhale'; // 'inhale' | 'exhale'
    this._phaseStartMs = 0;
    this._elapsedInPhaseMs = 0;
    this._intervalId = null;
  }

  start() {
    this.stop();
    this.running = true;
    this.paused = false;
    this.currentCycle = 1;
    this.phase = 'inhale';
    this._elapsedInPhaseMs = 0;
    this._phaseStartMs = Date.now();

    if (this.onPhaseChange) {
      this.onPhaseChange({ phase: 'inhale', cycle: this.currentCycle, totalCycles: this.totalCycles });
    }
    this._emitTick(0);

    this._intervalId = setInterval(() => this._step(), 100);
  }

  addCycles(extra = 3) {
    this.totalCycles += Math.max(1, extra);
    this._emitTick(this._elapsedInPhaseMs);
  }

  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    this._elapsedInPhaseMs = Date.now() - this._phaseStartMs;
    if (this._intervalId) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
  }

  resume() {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this._phaseStartMs = Date.now() - this._elapsedInPhaseMs;
    this._intervalId = setInterval(() => this._step(), 100);
  }

  stop() {
    this.running = false;
    this.paused = false;
    if (this._intervalId) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
  }

  _step() {
    if (!this.running || this.paused) return;
    const durationMs = BREATH_PHASE_SECONDS * 1000;
    const elapsed = Date.now() - this._phaseStartMs;

    if (elapsed >= durationMs) {
      if (this.phase === 'inhale') {
        this.phase = 'exhale';
        this._phaseStartMs = Date.now();
        this._elapsedInPhaseMs = 0;
        if (this.onPhaseChange) {
          this.onPhaseChange({ phase: 'exhale', cycle: this.currentCycle, totalCycles: this.totalCycles });
        }
        this._emitTick(0);
      } else if (this.currentCycle >= this.totalCycles) {
        this.stop();
        if (this.onComplete) this.onComplete({ totalCycles: this.totalCycles });
      } else {
        this.currentCycle += 1;
        this.phase = 'inhale';
        this._phaseStartMs = Date.now();
        this._elapsedInPhaseMs = 0;
        if (this.onPhaseChange) {
          this.onPhaseChange({ phase: 'inhale', cycle: this.currentCycle, totalCycles: this.totalCycles });
        }
        this._emitTick(0);
      }
      return;
    }

    this._elapsedInPhaseMs = elapsed;
    this._emitTick(elapsed);
  }

  _emitTick(elapsedMs) {
    if (!this.onTick) return;
    const durationMs = BREATH_PHASE_SECONDS * 1000;
    const progress = Math.min(1, Math.max(0, elapsedMs / durationMs));
    const remainingSec = Math.max(1, Math.ceil((durationMs - elapsedMs) / 1000));
    this.onTick({
      phase: this.phase,
      cycle: this.currentCycle,
      totalCycles: this.totalCycles,
      progress,
      remainingSec
    });
  }
}
