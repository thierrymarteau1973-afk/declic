/**
 * Orchestrateur principal de la PWA DÉCLIC — Estime de soi • Audio & Coaching (v3)
 * Interface mobile zéro-balayage à 4 boutons carrés, sous-menus allégés repliables à double
 * pictogramme Texte / Audio, bascule rapide Vocal / Lecture selon l'environnement,
 * moteur vocal fluide multi-couches, sas physiologique Urgence Stress, détection critique hybride
 * et suivi local Jour J.
 */

import {
  voiceEngine,
  PIPER_FRENCH_VOICES,
  STUDIO_AI_VOICES,
  AUTONOMY_CLOSING_PHRASE,
  buildFicheSpeechSegments,
  stripPauseMarkersForDisplay
} from './voice.js?v=5';
import { speechInput } from './speech-input.js?v=5';
import { analyzeCrisisRisk, prioritizeCrisisNumbers } from './crisis-detector.js?v=5';
import { matchFiches, findBestFiche } from './matcher.js?v=5';
import {
  CardiacCoherenceTimer,
  URGENCE_SCRIPTS,
  DEFAULT_MIN_CYCLES
} from './breathing.js?v=5';
import {
  loadSettings,
  saveSettings,
  loadPlans,
  savePlan,
  deletePlan,
  getPlanCountdown
} from './storage.js?v=5';

const CANONICAL_SHARE_URL = 'https://thierrymarteau1973-afk.github.io/declic/';
const SHARE_TITLE = 'DÉCLIC — Estime de soi • Audio & Coaching';
const SHARE_MESSAGE =
  "Découvre DÉCLIC : une application gratuite, sombre et guidée à la voix pour apaiser le stress et renforcer son estime de soi.";

const PAUSE_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"></rect><rect x="14" y="4" width="4" height="16" rx="1"></rect></svg>';
const PLAY_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';
const CHEVRON_RIGHT_SVG =
  '<svg class="situation-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';
const DETAILS_BOOK_SVG =
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z"></path><line x1="8" y1="8" x2="16" y2="8"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>';

const CRISIS_SPOKEN_MESSAGE =
  "Tu n'es pas seul. [pause 1s] Ce que tu traverses compte vraiment. [pause 1s] Tu peux appeler tout de suite le 3114, gratuit et confidentiel, vingt-quatre heures sur vingt-quatre, ou l'un des numéros officiels affichés sur ton écran.";

const SOFT_CHECK_SPOKEN_MESSAGE =
  "Prenons un instant au calme. [pause 1s] Ce que tu vis semble lourd à porter aujourd'hui. [pause 1s] Dis-moi simplement si tu as besoin de parler à quelqu'un tout de suite, ou si tu cherches un accompagnement sobre sur ton stress.";

const state = {
  settings: loadSettings(),
  plans: loadPlans(),
  fiches: [],
  crisisData: null,
  currentView: 'home',
  selectedCategory: 'Tout',
  searchQuery: '',
  activeFiche: null,
  openFicheSection: null,
  playingFicheSection: null,
  savedPlansOpen: false,
  urgenceStep: 1,
  urgencePlayingCard: null,
  pendingSoftQuery: '',
  detectedCrisisCategory: null
};

let breathTimer = null;
let toastTimer = null;

const $ = (id) => document.getElementById(id);

/* ==========================================================================
   Toast discret & Modale de partage (WhatsApp, Réseaux sociaux, SMS, Copie)
   ========================================================================== */
function showToast(message, durationMs = 3200) {
  const el = $('app-toast');
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
    toastTimer = null;
  }, durationMs);
}

function getShareUrl() {
  if (typeof window !== 'undefined' && /^https:$/i.test(window.location.protocol)) {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return CANONICAL_SHARE_URL;
}

function populateShareLinks() {
  const url = getShareUrl();
  const fullText = `${SHARE_MESSAGE} ${url}`;
  const encUrl = encodeURIComponent(url);
  const encMsg = encodeURIComponent(SHARE_MESSAGE);
  const encFull = encodeURIComponent(fullText);
  const encTitle = encodeURIComponent(SHARE_TITLE);

  const map = {
    'share-link-whatsapp': `https://wa.me/?text=${encFull}`,
    'share-link-sms': `sms:?&body=${encFull}`,
    'share-link-facebook': `https://www.facebook.com/sharer/sharer.php?u=${encUrl}`,
    'share-link-linkedin': `https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}`,
    'share-link-x': `https://twitter.com/intent/tweet?text=${encMsg}&url=${encUrl}`,
    'share-link-telegram': `https://t.me/share/url?url=${encUrl}&text=${encMsg}`,
    'share-link-email': `mailto:?subject=${encTitle}&body=${encodeURIComponent(`${SHARE_MESSAGE}\n\n${url}`)}`
  };

  Object.entries(map).forEach(([id, href]) => {
    const el = $(id);
    if (el) el.setAttribute('href', href);
  });

  if ($('share-url-input')) $('share-url-input').value = url;

  const nativeBtn = $('btn-native-share');
  if (nativeBtn) {
    nativeBtn.hidden = !(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }
}

function openShareModal() {
  populateShareLinks();
  const copyBtn = $('btn-share-copy');
  if (copyBtn) copyBtn.classList.remove('is-copied');
  if ($('share-copy-label')) $('share-copy-label').textContent = 'Copier le lien';
  const modal = $('share-modal');
  if (!modal) return;
  modal.hidden = false;
  $('btn-close-share')?.focus();
}

function closeShareModal() {
  const modal = $('share-modal');
  if (modal) modal.hidden = true;
}

async function copyShareLink() {
  const url = getShareUrl();
  let copied = false;

  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      copied = false;
    }
  }

  if (!copied) {
    try {
      const input = $('share-url-input');
      if (input) {
        input.focus();
        input.select();
        input.setSelectionRange(0, url.length);
        copied = document.execCommand('copy');
      }
    } catch {
      copied = false;
    }
  }

  if (copied) {
    $('btn-share-copy')?.classList.add('is-copied');
    if ($('share-copy-label')) $('share-copy-label').textContent = 'Lien copié ✓';
    showToast('Lien de DÉCLIC copié, prêt à partager.');
  } else {
    $('share-url-input')?.select();
    showToast('Lien sélectionné : appuie sur Copier.');
  }
}

async function triggerNativeShare() {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
  const url = getShareUrl();
  try {
    await navigator.share({
      title: SHARE_TITLE,
      text: SHARE_MESSAGE,
      url
    });
    closeShareModal();
    showToast('Merci pour le partage de DÉCLIC.');
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    showToast('Utilise un bouton de partage ci-dessus ou Copier le lien.');
  }
}

function shareApp() {
  openShareModal();
}

/* ==========================================================================
   Navigation & Gestion propre des ressources (Voix / Micro / Respiration)
   ========================================================================== */
function stopAllActiveMedia() {
  voiceEngine.stop();
  speechInput.stop();
  if (breathTimer) {
    breathTimer.stop();
    breathTimer = null;
  }
  resetMicVisuals();
  highlightFicheSection(null);
  highlightUrgenceCard(null);
  if ($('fiche-caption-wrap')) $('fiche-caption-wrap').hidden = true;
  voiceEngine.releaseWakeLock();
}

function showView(viewName, { keepMedia = false } = {}) {
  if (!keepMedia) stopAllActiveMedia();
  state.currentView = viewName;

  const views = ['home', 'urgence', 'plan', 'fiche', 'soft-check', 'crisis'];
  for (const v of views) {
    const el = $(`view-${v}`);
    if (el) el.hidden = v !== viewName;
  }

  if (viewName === 'home') renderHomeStatusPill();
  if (viewName === 'plan') {
    renderSituationList();
    renderSavedPlans({ syncDefaultDrawer: true });
  }
  if (viewName === 'crisis') {
    renderCrisisNumbers(state.detectedCrisisCategory);
  }

  window.scrollTo({ top: 0, behavior: 'instant' });
  $('main-content')?.focus({ preventScroll: true });
}

/* ==========================================================================
   Chargement des bases vérifiées (citations.json & crisis_numbers.json)
   ========================================================================== */
async function loadData() {
  try {
    const [fichesRes, crisisRes] = await Promise.all([
      fetch('./data/citations.json'),
      fetch('./data/crisis_numbers.json')
    ]);
    if (fichesRes.ok) {
      const list = await fichesRes.json();
      state.fiches = Array.isArray(list) ? list.filter((f) => f.statut_verification === 'valide') : [];
    }
    if (crisisRes.ok) {
      state.crisisData = await crisisRes.json();
    }
  } catch (err) {
    console.error('Erreur chargement données DÉCLIC :', err);
  }
}

/* ==========================================================================
   Protocole de détection critique hybride + routage d'une phrase utilisateur
   ========================================================================== */
function handleUserSituationInput(rawText, feedbackEl = null) {
  const query = String(rawText || '').trim();
  if (!query) {
    if (feedbackEl) feedbackEl.textContent = 'Écris ou dicte quelques mots sur ce qui te préoccupe.';
    return;
  }

  const risk = analyzeCrisisRisk(query);

  // Niveau 1 CRITIQUE : interruption immédiate, zéro citation, zéro humour, numéros officiels + voix sobre
  if (risk.level === 'critical') {
    if ($('home-text-input')) $('home-text-input').value = '';
    if ($('urgence-text-input')) $('urgence-text-input').value = '';
    state.detectedCrisisCategory = risk.category;
    showView('crisis');
    voiceEngine.speak(CRISIS_SPOKEN_MESSAGE, { mode: 'crisis' });
    return;
  }

  // Niveau 2 AMBIGU / IMPLICITE : désamorçage doux avec 2 boutons clairs
  if (risk.level === 'ambiguous') {
    if ($('home-text-input')) $('home-text-input').value = '';
    if ($('urgence-text-input')) $('urgence-text-input').value = '';
    state.pendingSoftQuery = query;
    state.detectedCrisisCategory = risk.category;
    showView('soft-check');
    voiceEngine.speak(SOFT_CHECK_SPOKEN_MESSAGE, { mode: 'crisis' });
    return;
  }

  // Parcours classique : orientation vers la Fiche Élan la plus proche
  const best = findBestFiche(query, state.fiches);
  if (best && best.fiche) {
    if ($('home-text-input')) $('home-text-input').value = '';
    openFiche(best.fiche, { autoAnnounce: false });
    return;
  }

  state.searchQuery = query;
  state.selectedCategory = 'Tout';
  $('plan-search-input').value = query;
  updateCategoryPills();
  showView('plan');
  if ($('plan-mic-feedback')) {
    $('plan-mic-feedback').textContent = 'Choisis ci-dessous la situation la plus proche de ce que tu vis.';
  }
}

/* ==========================================================================
   Accueil : Pilule compacte Suivi Jour J (Passerelle auto Urgence Stress)
   ========================================================================== */
function renderHomeStatusPill() {
  state.plans = loadPlans();
  const pill = $('home-status-pill');
  const txt = $('home-status-text');
  if (!pill || !txt) return;

  const upcoming = state.plans
    .map((p) => ({ plan: p, cd: getPlanCountdown(p.dateIso) }))
    .filter((item) => !item.cd.isPast);

  if (upcoming.length === 0) {
    pill.classList.remove('is-today');
    txt.textContent = 'Estime de soi • Audio & Coaching';
    pill.onclick = () => showView('plan');
    return;
  }

  const next = upcoming[0];
  const label = next.plan.note || next.plan.titre;
  pill.classList.toggle('is-today', next.cd.isToday);

  if (next.cd.isToday) {
    txt.textContent = `Jour J : ${label} — Lancer Urgence`;
    pill.onclick = () => startUrgenceMode();
  } else {
    txt.textContent = `${next.cd.label} : ${label}`;
    pill.onclick = () => {
      const targetFiche = state.fiches.find((f) => f.id === next.plan.ficheId) || state.fiches[0];
      if (targetFiche) openFiche(targetFiche);
    };
  }
}

/* ==========================================================================
   Mode URGENCE STRESS (Sas physiologique en 4 temps)
   ========================================================================== */
function startUrgenceMode() {
  showView('urgence');
  voiceEngine.requestWakeLock();
  $('urgence-rate-badge').textContent = `Débit : ${state.settings.rateUrgence.toFixed(2)}×`;
  $('btn-breath-sound').textContent = state.settings.soundEnabled
    ? 'Sons : Activés'
    : 'Sons : Coupés';
  setUrgenceStep(1, { autoSpeak: false });
}

function setUrgenceTextOpen(cardKey, open) {
  const body = $(`${cardKey}-body`);
  const btn = $(`btn-${cardKey}-toggle-text`);
  const card = document.querySelector(`[data-urgence-card="${cardKey}"]`);
  if (body) body.hidden = !open;
  if (card) card.classList.toggle('is-open', open);
  if (btn) {
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.classList.toggle('is-active-text', open);
  }
}

function toggleUrgenceText(cardKey) {
  const body = $(`${cardKey}-body`);
  if (!body) return;
  setUrgenceTextOpen(cardKey, body.hidden);
}

function highlightUrgenceCard(cardKey) {
  state.urgencePlayingCard = cardKey || null;
  ['sophro', 'hypno'].forEach((key) => {
    const active = Boolean(cardKey) && cardKey === key;
    document.querySelector(`[data-urgence-card="${key}"]`)?.classList.toggle('is-reading', active);
    $(`btn-${key}-replay`)?.classList.toggle('is-active-audio', active);
  });
}

function playUrgenceCard(cardKey) {
  const script =
    cardKey === 'sophro' ? URGENCE_SCRIPTS.sophrologieFlash : URGENCE_SCRIPTS.autohypnoseDouce;
  if (voiceEngine.isSpeaking && state.urgencePlayingCard === cardKey) {
    voiceEngine.stop();
    highlightUrgenceCard(null);
    return;
  }
  voiceEngine.unlockAudio();
  // L'écoute vocale ne déplie JAMAIS le texte : l'écran reste épuré.
  voiceEngine.speak(script, {
    mode: 'urgence',
    sectionId: cardKey,
    onEnd: () => highlightUrgenceCard(null)
  });
  highlightUrgenceCard(cardKey);
}

function setUrgenceStep(stepNum, { autoSpeak = true } = {}) {
  voiceEngine.stop();
  highlightUrgenceCard(null);
  setUrgenceTextOpen('sophro', false);
  setUrgenceTextOpen('hypno', false);

  if (breathTimer && stepNum !== 1) {
    breathTimer.stop();
    breathTimer = null;
  }

  state.urgenceStep = stepNum;
  for (let i = 1; i <= 4; i += 1) {
    const panel = $(`urgence-panel-${i}`);
    if (panel) panel.hidden = i !== stepNum;
  }

  document.querySelectorAll('.urgence-step-btn').forEach((btn) => {
    const n = Number(btn.dataset.step);
    btn.classList.toggle('is-active', n === stepNum);
    btn.classList.toggle('is-done', n < stepNum);
    btn.setAttribute('aria-selected', n === stepNum ? 'true' : 'false');
  });

  const canAutoSpeak = autoSpeak && state.settings.consumeMode !== 'lecture';

  if (stepNum === 1) {
    resetBreathOrbUI();
    $('urgence-live-caption').textContent = stripPauseMarkersForDisplay(URGENCE_SCRIPTS.introRespiration);
    if (canAutoSpeak) voiceEngine.speak(URGENCE_SCRIPTS.introRespiration, { mode: 'urgence' });
  } else if (stepNum === 2) {
    $('sophro-text').textContent = stripPauseMarkersForDisplay(URGENCE_SCRIPTS.sophrologieFlash);
    $('urgence-live-caption').textContent =
      'Appuie sur le haut-parleur pour écouter, ou sur le livre pour lire le texte.';
    if (canAutoSpeak) playUrgenceCard('sophro');
  } else if (stepNum === 3) {
    $('hypno-text').textContent = stripPauseMarkersForDisplay(URGENCE_SCRIPTS.autohypnoseDouce);
    $('urgence-live-caption').textContent =
      'Appuie sur le haut-parleur pour écouter, ou sur le livre pour lire le texte.';
    if (canAutoSpeak) playUrgenceCard('hypno');
  } else if (stepNum === 4) {
    $('urgence-live-caption').textContent = stripPauseMarkersForDisplay(URGENCE_SCRIPTS.transitionVoix);
    if (canAutoSpeak) voiceEngine.speak(URGENCE_SCRIPTS.transitionVoix, { mode: 'urgence' });
  }
}

function resetBreathOrbUI() {
  const ring = $('breath-orb-ring');
  ring.classList.remove('phase-inhale', 'phase-exhale', 'is-paused');
  $('breath-phase-text').textContent = 'Prêt à respirer';
  $('breath-countdown').textContent = '5 s';
  $('breath-cycle-text').textContent = `Cycle 1 / ${DEFAULT_MIN_CYCLES}`;
  $('btn-breath-toggle').textContent = `▶ Démarrer (${DEFAULT_MIN_CYCLES})`;
}

function startOrToggleBreathing() {
  voiceEngine.unlockAudio();
  const ring = $('breath-orb-ring');
  const toggleBtn = $('btn-breath-toggle');

  if (breathTimer && breathTimer.running && !breathTimer.paused) {
    breathTimer.pause();
    voiceEngine.pause();
    ring.classList.add('is-paused');
    toggleBtn.textContent = '▶ Reprendre';
    return;
  }

  if (breathTimer && breathTimer.running && breathTimer.paused) {
    breathTimer.resume();
    voiceEngine.resume();
    ring.classList.remove('is-paused');
    toggleBtn.textContent = '⏸ Pause';
    return;
  }

  breathTimer = new CardiacCoherenceTimer({
    totalCycles: DEFAULT_MIN_CYCLES,
    onPhaseChange: ({ phase, cycle, totalCycles }) => {
      ring.classList.remove('phase-inhale', 'phase-exhale', 'is-paused');
      void ring.offsetWidth;
      ring.classList.add(phase === 'inhale' ? 'phase-inhale' : 'phase-exhale');
      $('breath-phase-text').textContent = phase === 'inhale' ? 'Inspire doucement' : 'Expire lentement';
      $('breath-cycle-text').textContent = `Cycle ${cycle} / ${totalCycles}`;
      voiceEngine.playBreathPhase(phase);

      const vocalCue =
        phase === 'inhale'
          ? cycle === 1
            ? 'Inspire doucement par le nez pendant cinq secondes.'
            : 'Inspire calmement.'
          : cycle === 1
            ? 'Expire lentement par la bouche, relâche les épaules.'
            : 'Expire doucement.';
      voiceEngine.speak(vocalCue, { mode: 'urgence', interrupt: true });
    },
    onTick: ({ remainingSec, cycle, totalCycles }) => {
      $('breath-countdown').textContent = `${remainingSec} s`;
      $('breath-cycle-text').textContent = `Cycle ${cycle} / ${totalCycles}`;
    },
    onComplete: () => {
      voiceEngine.playBreathPhase('complete');
      toggleBtn.textContent = '▶ Recommencer';
      setUrgenceStep(2, { autoSpeak: true });
    }
  });

  toggleBtn.textContent = '⏸ Pause';
  breathTimer.start();
}

/* ==========================================================================
   Mode PLANIFICATION & Liste des Fiches Élan
   ========================================================================== */
function updateCategoryPills() {
  document.querySelectorAll('#category-filters .pill-btn').forEach((btn) => {
    const active = btn.dataset.cat === state.selectedCategory;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function renderSituationList() {
  const container = $('situation-list');
  if (!container) return;

  const ranked = matchFiches(state.searchQuery, state.fiches, {
    categorie: state.selectedCategory
  });

  const filtered = state.searchQuery.trim()
    ? ranked.filter((r) => r.score > 0)
    : ranked;

  const listToShow = filtered.length > 0 ? filtered : ranked;
  container.innerHTML = '';

  if (state.searchQuery.trim() && filtered.length === 0) {
    const note = document.createElement('p');
    note.className = 'mic-feedback';
    note.textContent = 'Aucune correspondance exacte : voici les situations disponibles dans cette famille.';
    container.appendChild(note);
  }

  for (const { fiche } of listToShow) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'situation-card-btn';
    btn.innerHTML = `
      <span class="situation-card-text">
        <span class="situation-cat">${escapeHtml(fiche.categorie)}</span>
        <span class="situation-title">${escapeHtml(fiche.situation_titre)}</span>
      </span>
      ${CHEVRON_RIGHT_SVG}
    `;
    btn.addEventListener('click', () => openFiche(fiche));
    container.appendChild(btn);
  }
}

function setSavedPlansDrawer(open) {
  state.savedPlansOpen = Boolean(open);
  const drawer = $('saved-plans-drawer');
  const titleBtn = $('btn-toggle-saved-plans');
  const pictoBtn = $('btn-picto-saved-plans');
  if (drawer) drawer.hidden = !state.savedPlansOpen;
  [titleBtn, pictoBtn].forEach((b) => {
    if (b) b.setAttribute('aria-expanded', state.savedPlansOpen ? 'true' : 'false');
  });
  if (pictoBtn) {
    pictoBtn.classList.toggle('is-active-text', state.savedPlansOpen);
    const svg = pictoBtn.querySelector('svg');
    if (svg) svg.style.transform = state.savedPlansOpen ? 'rotate(180deg)' : '';
  }
}

function renderSavedPlans({ syncDefaultDrawer = false } = {}) {
  state.plans = loadPlans();
  const container = $('saved-plans-list');
  const titleEl = $('saved-plans-title');
  const hintEl = $('saved-plans-hint');
  if (!container) return;
  container.innerHTML = '';

  const upcoming = state.plans
    .map((p) => ({ plan: p, cd: getPlanCountdown(p.dateIso) }))
    .filter((item) => !item.cd.isPast);
  const hasToday = upcoming.some((item) => item.cd.isToday);

  if (titleEl) {
    titleEl.textContent =
      state.plans.length > 0 ? `Mes défis Jour J (${state.plans.length})` : 'Mes défis Jour J';
  }
  if (hintEl) {
    if (hasToday) {
      hintEl.textContent = "Jour J aujourd'hui — passerelle Urgence active";
    } else if (upcoming.length > 0) {
      hintEl.textContent = `Prochain : ${upcoming[0].cd.label}`;
    } else {
      hintEl.textContent = 'Aucun défi enregistré';
    }
  }

  if (syncDefaultDrawer) {
    setSavedPlansDrawer(hasToday);
  }

  if (state.plans.length === 0) {
    container.innerHTML =
      '<p style="margin:0;color:#cbd5e1;font-size:0.94rem;">Aucun défi planifié. Ouvre une Fiche Élan puis « Ma planification » pour programmer un Jour J.</p>';
    return;
  }

  for (const p of state.plans) {
    const cd = getPlanCountdown(p.dateIso);
    const row = document.createElement('div');
    row.className = `plan-item${cd.isToday ? ' is-today' : ''}`;

    const info = document.createElement('div');
    info.innerHTML = `
      <span class="dday-badge" style="color:${cd.isToday ? '#ffe600' : '#fbbf24'};">${escapeHtml(cd.label)} • ${escapeHtml(p.dateIso)}</span>
      <div style="font-weight:800;font-size:0.98rem;">${escapeHtml(p.note || p.titre)}</div>
    `;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '8px';
    actions.style.flexWrap = 'wrap';

    if (cd.isToday) {
      const urgBtn = document.createElement('button');
      urgBtn.type = 'button';
      urgBtn.className = 'btn-dday-urgent';
      urgBtn.textContent = 'URGENT • STOP STRESS';
      urgBtn.addEventListener('click', () => startUrgenceMode());
      actions.appendChild(urgBtn);
    }

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn btn-sm';
    openBtn.textContent = 'Ouvrir';
    openBtn.addEventListener('click', () => {
      const f = state.fiches.find((item) => item.id === p.ficheId) || state.fiches[0];
      if (f) openFiche(f);
    });
    actions.appendChild(openBtn);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-sm';
    delBtn.setAttribute('aria-label', `Supprimer le suivi ${p.note || p.titre}`);
    delBtn.textContent = 'Supprimer';
    delBtn.addEventListener('click', () => {
      deletePlan(p.id);
      renderSavedPlans();
      renderHomeStatusPill();
    });
    actions.appendChild(delBtn);

    row.appendChild(info);
    row.appendChild(actions);
    container.appendChild(row);
  }
}

/* ==========================================================================
   Vue Fiche Élan — Sous-parties repliées par défaut + Double picto Texte / Audio
   ========================================================================== */
function closeAllFicheTextSections() {
  state.openFicheSection = null;
  document.querySelectorAll('#view-fiche .subpart-body').forEach((body) => {
    body.hidden = true;
  });
  document.querySelectorAll('#view-fiche .subpart-card').forEach((card) => {
    card.classList.remove('is-open');
  });
  document.querySelectorAll('#view-fiche [data-toggle-text]').forEach((btn) => {
    btn.setAttribute('aria-expanded', 'false');
    if (btn.classList.contains('action-picto-btn')) {
      btn.classList.remove('is-active-text');
      const poly = btn.querySelector('polyline');
      if (poly) btn.querySelector('svg').style.transform = '';
    }
  });
}

function toggleFicheTextSection(sectionKey) {
  if (!sectionKey) return;
  const wasOpen = state.openFicheSection === sectionKey;
  closeAllFicheTextSections();
  if (wasOpen) return;

  const body = $(`body-${sectionKey}`);
  const card = document.querySelector(`#view-fiche .subpart-card[data-section="${sectionKey}"]`);
  if (!body) return;

  body.hidden = false;
  state.openFicheSection = sectionKey;
  if (card) card.classList.add('is-open');

  document.querySelectorAll(`#view-fiche [data-toggle-text="${sectionKey}"]`).forEach((btn) => {
    btn.setAttribute('aria-expanded', 'true');
    if (btn.classList.contains('action-picto-btn')) {
      btn.classList.add('is-active-text');
      const poly = btn.querySelector('polyline');
      if (poly) btn.querySelector('svg').style.transform = 'rotate(180deg)';
    }
  });
}

function applyConsumeModeUI() {
  const isLecture = state.settings.consumeMode === 'lecture';
  $('btn-mode-audio')?.classList.toggle('is-active', !isLecture);
  $('btn-mode-audio')?.setAttribute('aria-pressed', !isLecture ? 'true' : 'false');
  $('btn-mode-lecture')?.classList.toggle('is-active', isLecture);
  $('btn-mode-lecture')?.setAttribute('aria-pressed', isLecture ? 'true' : 'false');
}

function openFiche(fiche, { autoAnnounce = false } = {}) {
  state.activeFiche = fiche;
  showView('fiche');

  $('fiche-cat-badge').textContent = fiche.categorie;
  $('fiche-title').textContent = fiche.situation_titre;

  const ctxEl = $('fiche-context-actu');
  if (fiche.contexte_actualite) {
    ctxEl.textContent = fiche.contexte_actualite;
    ctxEl.hidden = false;
  } else {
    ctxEl.hidden = true;
  }

  const shortAuthor = fiche.auteur.split('—')[0].trim();
  if ($('hint-citation-author')) {
    $('hint-citation-author').textContent = shortAuthor || 'Pensée vérifiée';
  }

  $('fiche-validation').textContent = stripPauseMarkersForDisplay(fiche.validation);
  $('fiche-citation').textContent = `« ${fiche.citation} »`;
  $('fiche-auteur').textContent = `— ${fiche.auteur}`;
  $('fiche-recul').textContent = stripPauseMarkersForDisplay(fiche.recul_culturel);
  $('fiche-coaching').textContent = stripPauseMarkersForDisplay(fiche.coaching);
  $('fiche-impulsion').textContent = stripPauseMarkersForDisplay(fiche.question_impulsion);
  $('fiche-cloture').textContent = stripPauseMarkersForDisplay(AUTONOMY_CLOSING_PHRASE);

  // Toutes les parties de développement démarrent repliées pour un écran allégé sans balayage
  closeAllFicheTextSections();
  highlightFicheSection(null);
  if ($('fiche-caption-wrap')) $('fiche-caption-wrap').hidden = true;
  applyToneUI();
  applyConsumeModeUI();

  const todayIso = new Date().toISOString().slice(0, 10);
  $('dday-date').min = todayIso;
  if (!$('dday-date').value) $('dday-date').value = todayIso;
  $('dday-note').value = '';
  $('dday-save-feedback').textContent = '';

  $('fiche-progress-badge').textContent = `Débit : ${state.settings.ratePlanification.toFixed(2)}×`;

  if (autoAnnounce && state.settings.consumeMode !== 'lecture') {
    playActiveFiche();
  }
}

function applyToneUI() {
  const isCinema = state.settings.tonePreference === 'recul_cinema';
  $('btn-tone-cinema')?.classList.toggle('is-active', isCinema);
  $('btn-tone-cinema')?.setAttribute('aria-pressed', isCinema ? 'true' : 'false');
  $('btn-tone-sobre')?.classList.toggle('is-active', !isCinema);
  $('btn-tone-sobre')?.setAttribute('aria-pressed', !isCinema ? 'true' : 'false');
  if ($('fiche-recul-wrap')) $('fiche-recul-wrap').hidden = !isCinema;
  if (!isCinema && state.openFicheSection === 'recul_culturel') {
    closeAllFicheTextSections();
  }
}

function playActiveFiche() {
  if (!state.activeFiche) return;
  voiceEngine.unlockAudio();
  voiceEngine.requestWakeLock();
  // L'écoute globale ne déplie aucun texte : l'utilisateur reste dans une interface épurée.
  const segments = buildFicheSpeechSegments(state.activeFiche, {
    tonePreference: state.settings.tonePreference
  });
  voiceEngine.speakSegments(segments, {
    mode: 'planification',
    onEnd: () => {
      highlightFicheSection(null);
      if ($('fiche-caption-wrap')) $('fiche-caption-wrap').hidden = true;
      $('fiche-progress-badge').textContent = 'Lecture terminée';
      voiceEngine.releaseWakeLock();
    }
  });
}

function playSingleFicheSection(sectionKey) {
  if (!state.activeFiche) return;
  if (voiceEngine.isSpeaking && state.playingFicheSection === sectionKey) {
    voiceEngine.stop();
    highlightFicheSection(null);
    if ($('fiche-caption-wrap')) $('fiche-caption-wrap').hidden = true;
    return;
  }

  voiceEngine.unlockAudio();
  const shortAuthor = state.activeFiche.auteur.split('—')[0].trim();
  const map = {
    validation: state.activeFiche.validation,
    citation: `${state.activeFiche.citation} [pause 1s] Une pensée de ${shortAuthor}.`,
    recul_culturel: state.activeFiche.recul_culturel,
    coaching: state.activeFiche.coaching,
    question_impulsion: state.activeFiche.question_impulsion,
    cloture_autonomie: AUTONOMY_CLOSING_PHRASE
  };
  const text = map[sectionKey];
  if (!text) return;

  // L'écoute d'une sous-partie ne déplie JAMAIS son texte.
  voiceEngine.speak(text, {
    mode: 'planification',
    sectionId: sectionKey,
    onEnd: () => {
      highlightFicheSection(null);
      if ($('fiche-caption-wrap')) $('fiche-caption-wrap').hidden = true;
    }
  });
  highlightFicheSection(sectionKey);
}

function highlightFicheSection(sectionId) {
  state.playingFicheSection = sectionId || null;
  document.querySelectorAll('#view-fiche .subpart-card').forEach((el) => {
    el.classList.toggle('is-reading', Boolean(sectionId) && el.dataset.section === sectionId);
  });
  document.querySelectorAll('#view-fiche [data-play-section]').forEach((btn) => {
    btn.classList.toggle('is-active-audio', Boolean(sectionId) && btn.dataset.playSection === sectionId);
  });
}

/* ==========================================================================
   Écran Numéros Officiels (crisis_numbers.json) — Appels directs + détails repliables
   ========================================================================== */
function renderCrisisNumbers(detectedCategory = null) {
  const listEl = $('crisis-numbers-list');
  const dateEl = $('crisis-verified-date');
  if (!listEl) return;

  listEl.innerHTML = '';

  if (!state.crisisData || !Array.isArray(state.crisisData.dispositifs)) {
    listEl.innerHTML = `
      <div class="crisis-number-card">
        <a href="tel:3114" class="crisis-call-btn">Appeler le 3114 (Prévention du suicide — 24h/24)</a>
        <a href="tel:112" class="crisis-call-btn">Appeler le 112 (Urgences — 24h/24)</a>
        <p class="crisis-meta">Portail officiel : <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F33954" target="_blank" rel="noopener noreferrer">service-public.gouv.fr</a></p>
      </div>
    `;
    return;
  }

  dateEl.textContent = `Base officielle vérifiée le ${state.crisisData.derniere_verification_globale} — France.`;

  const ordered = prioritizeCrisisNumbers(state.crisisData.dispositifs, detectedCategory);
  ordered.forEach((d, idx) => {
    const card = document.createElement('article');
    card.className = 'crisis-number-card';
    const isSms = String(d.tel_href || '').startsWith('sms:');
    const actionLabel = isSms ? `SMS au ${d.numero}` : `Appeler le ${d.numero}`;
    const detailsId = `crisis-details-${idx}`;

    card.innerHTML = `
      <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;">
        <h3 style="margin:0;font-size:1.02rem;font-weight:800;color:#ffffff;">${escapeHtml(d.nom_officiel)}</h3>
        <span style="font-size:0.78rem;font-weight:700;color:#93c5fd;white-space:nowrap;">${escapeHtml(d.horaires.split('(')[0].trim())}</span>
      </div>
      <div class="crisis-card-row">
        <a href="${escapeHtml(d.tel_href)}" class="crisis-call-btn">${escapeHtml(actionLabel)}</a>
        <button type="button" class="action-picto-btn crisis-toggle-btn" aria-expanded="false" aria-controls="${detailsId}" aria-label="Afficher les détails pour ${escapeHtml(d.nom_officiel)}" title="Détails, horaires et source officielle">
          ${DETAILS_BOOK_SVG}
        </button>
      </div>
      <div id="${detailsId}" class="crisis-details-panel" hidden>
        <p class="crisis-meta" style="margin:0;"><strong>Situation :</strong> ${escapeHtml(d.public_situation)}</p>
        <p class="crisis-meta" style="margin:0;"><strong>Horaires :</strong> ${escapeHtml(d.horaires)} • <strong>Tarif :</strong> ${escapeHtml(d.gratuite)}</p>
        <p class="crisis-meta" style="margin:0;">
          Source officielle :
          <a href="${escapeHtml(d.source_officielle)}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.source_officielle)}</a>
          (vérifié le ${escapeHtml(d.date_verification)})
        </p>
      </div>
    `;

    const toggleBtn = card.querySelector('.crisis-toggle-btn');
    const detailsPanel = card.querySelector(`#${detailsId}`);
    toggleBtn.addEventListener('click', () => {
      const opening = detailsPanel.hidden;
      detailsPanel.hidden = !opening;
      toggleBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
      toggleBtn.classList.toggle('is-active-text', opening);
    });

    listEl.appendChild(card);
  });
}

/* ==========================================================================
   Dictée vocale (Accueil Tuile PARLER, Urgence Étape 4, Planification)
   ========================================================================== */
function resetMicVisuals() {
  $('btn-home-mic')?.classList.remove('is-listening');
  if ($('home-mic-title')) $('home-mic-title').textContent = 'PARLER';
  if ($('home-mic-label')) $('home-mic-label').textContent = 'Dictée vocale';

  [
    ['btn-urgence-mic', 'urgence-mic-label', 'Parler au micro'],
    ['btn-plan-mic', 'plan-mic-label', 'Recherche vocale']
  ].forEach(([btnId, labelId, defaultTxt]) => {
    $(btnId)?.classList.remove('is-listening');
    if ($(labelId)) $(labelId).textContent = defaultTxt;
  });
}

function bindMicButton(btnId, labelId, defaultLabel, inputId, feedbackId, { isHomeTile = false } = {}) {
  const btn = $(btnId);
  if (!btn) return;
  btn.addEventListener('click', () => {
    voiceEngine.stop();
    if (speechInput.isListening) {
      speechInput.stop();
      resetMicVisuals();
      return;
    }

    const feedbackEl = $(feedbackId);
    const inputEl = $(inputId);
    if (feedbackEl) feedbackEl.textContent = 'Je t’écoute… parle tranquillement en une phrase.';

    speechInput.start({
      onStateChange: (listening) => {
        btn.classList.toggle('is-listening', listening);
        if (isHomeTile) {
          if ($('home-mic-title')) $('home-mic-title').textContent = listening ? 'ÉCOUTE…' : 'PARLER';
          if ($(labelId)) $(labelId).textContent = listening ? 'Appuyer pour stop' : defaultLabel;
        } else if ($(labelId)) {
          $(labelId).textContent = listening ? 'Écoute en cours… (arrêter)' : defaultLabel;
        }
      },
      onInterim: (text) => {
        if (inputEl) inputEl.value = text;
        if (feedbackEl) feedbackEl.textContent = `« ${text} »`;
      },
      onFinal: (finalText) => {
        if (inputEl) inputEl.value = finalText;
        handleUserSituationInput(finalText, feedbackEl);
      },
      onError: (msg) => {
        if (feedbackEl) feedbackEl.textContent = msg;
      }
    });
  });
}

/* ==========================================================================
   Modale Réglages Voix (Piper Neurale / Voix Système / Studio IA / Débits)
   ========================================================================== */
function openVoiceModal() {
  syncVoiceModalUI();
  $('voice-modal').hidden = false;
  $('btn-close-voice').focus();
}

function closeVoiceModal() {
  $('voice-modal').hidden = true;
}

function populatePiperSelect() {
  const sel = $('opt-piper-voice');
  if (!sel) return;
  sel.innerHTML = '';
  for (const v of PIPER_FRENCH_VOICES) {
    const opt = document.createElement('option');
    opt.value = v.id;
    opt.textContent = v.label;
    sel.appendChild(opt);
  }
  sel.value = state.settings.piperVoiceId;
}

function populateSystemVoicesSelect(catalog) {
  const sel = $('opt-system-voice');
  if (!sel) return;
  sel.innerHTML = '';

  const autoOpt = document.createElement('option');
  autoOpt.value = '';
  autoOpt.textContent = 'Automatique — meilleure voix française naturelle détectée';
  sel.appendChild(autoOpt);

  for (const v of catalog) {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    opt.textContent = `${v.name} (${v.lang}) — ${v.tierLabel}`;
    sel.appendChild(opt);
  }

  sel.value = state.settings.preferredVoiceURI || '';
  updateRoboticWarning();
  updateHeaderVoiceSummary();
}

function populateStudioVoicesSelect(provider) {
  const sel = $('opt-studio-voice');
  if (!sel) return;
  const list = STUDIO_AI_VOICES[provider] || [];
  sel.innerHTML = '';
  for (const v of list) {
    const opt = document.createElement('option');
    opt.value = v.id;
    opt.textContent = v.label;
    sel.appendChild(opt);
  }
  if (list.some((v) => v.id === state.settings.aiVoiceName)) {
    sel.value = state.settings.aiVoiceName;
  } else if (list[0]) {
    sel.value = list[0].id;
  }
}

function updateRoboticWarning() {
  const warn = $('robotic-voice-warning');
  if (!warn) return;
  const show = state.settings.voiceProvider === 'system' && voiceEngine.isSystemVoiceRobotic();
  warn.hidden = !show;
}

function updateHeaderVoiceSummary() {
  const summary = voiceEngine.getActiveVoiceSummary();
  if ($('home-voice-summary')) $('home-voice-summary').textContent = summary;
  [$('header-voice-dot'), $('footer-voice-dot')].forEach((dot) => {
    if (dot) dot.classList.toggle('is-muted', !state.settings.voiceEnabled);
  });
}

function syncVoiceModalUI() {
  const s = state.settings;
  $('opt-voice-enabled').checked = s.voiceEnabled;
  $('opt-sound-enabled').checked = s.soundEnabled;
  $('opt-provider').value = s.voiceProvider;
  $('opt-piper-voice').value = s.piperVoiceId;
  $('opt-system-voice').value = s.preferredVoiceURI || '';
  $('opt-rate-urgence').value = String(s.rateUrgence);
  $('val-rate-urgence').textContent = `${s.rateUrgence.toFixed(2)}×`;
  $('opt-rate-plan').value = String(s.ratePlanification);
  $('val-rate-plan').textContent = `${s.ratePlanification.toFixed(2)}×`;
  $('opt-studio-key').value = s.aiApiKey || '';

  const isPiper = s.voiceProvider === 'piper';
  const isStudio = ['gemini', 'openai', 'elevenlabs'].includes(s.voiceProvider);
  $('box-piper-options').hidden = !isPiper;
  $('box-studio-options').hidden = !isStudio;
  if (isStudio) populateStudioVoicesSelect(s.voiceProvider);
  updateRoboticWarning();
}

function updateSetting(patch) {
  state.settings = saveSettings(patch);
  voiceEngine.configure(state.settings);
  updateHeaderVoiceSummary();
  updateRoboticWarning();
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ==========================================================================
   Initialisation & Branchement des événements
   ========================================================================== */
function bindEvents() {
  // En-tête + Partage discret
  $('btn-brand-home').addEventListener('click', () => showView('home'));
  $('btn-header-share').addEventListener('click', shareApp);
  $('btn-footer-share').addEventListener('click', shareApp);
  $('btn-close-share')?.addEventListener('click', closeShareModal);
  $('share-modal')?.addEventListener('click', (e) => {
    if (e.target === $('share-modal')) closeShareModal();
  });
  $('btn-share-copy')?.addEventListener('click', copyShareLink);
  $('btn-native-share')?.addEventListener('click', triggerNativeShare);
  $('share-url-input')?.addEventListener('click', (e) => e.target.select());

  $('btn-open-voice').addEventListener('click', openVoiceModal);
  $('btn-home-voice-settings').addEventListener('click', openVoiceModal);
  $('btn-close-voice').addEventListener('click', closeVoiceModal);
  $('voice-modal').addEventListener('click', (e) => {
    if (e.target === $('voice-modal')) closeVoiceModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('voice-modal').hidden) closeVoiceModal();
      if ($('share-modal') && !$('share-modal').hidden) closeShareModal();
    }
  });

  // 4 boutons carrés de l'Accueil + secours texte
  $('btn-home-urgence').addEventListener('click', () => startUrgenceMode());
  $('btn-home-plan').addEventListener('click', () => showView('plan'));
  $('btn-home-help').addEventListener('click', () => {
    state.detectedCrisisCategory = null;
    showView('crisis');
  });
  $('home-search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    handleUserSituationInput($('home-text-input').value, $('home-mic-feedback'));
  });
  bindMicButton('btn-home-mic', 'home-mic-label', 'Dictée vocale', 'home-text-input', 'home-mic-feedback', { isHomeTile: true });

  // Urgence Stress
  $('btn-urgence-back').addEventListener('click', () => showView('home'));
  $('btn-urgence-help').addEventListener('click', () => {
    state.detectedCrisisCategory = null;
    showView('crisis');
  });
  document.querySelectorAll('.urgence-step-btn').forEach((btn) => {
    btn.addEventListener('click', () => setUrgenceStep(Number(btn.dataset.step), { autoSpeak: true }));
  });
  $('btn-breath-toggle').addEventListener('click', startOrToggleBreathing);
  $('btn-breath-add').addEventListener('click', () => {
    if (breathTimer && breathTimer.running) {
      breathTimer.addCycles(3);
    } else {
      $('breath-cycle-text').textContent = `Cycle 1 / ${DEFAULT_MIN_CYCLES + 3}`;
    }
  });
  $('btn-breath-next').addEventListener('click', () => setUrgenceStep(2, { autoSpeak: true }));
  $('btn-breath-sound').addEventListener('click', () => {
    const next = !state.settings.soundEnabled;
    updateSetting({ soundEnabled: next });
    $('btn-breath-sound').textContent = next ? 'Sons : Activés' : 'Sons : Coupés';
  });
  $('btn-sophro-toggle-text')?.addEventListener('click', () => toggleUrgenceText('sophro'));
  $('btn-sophro-replay')?.addEventListener('click', () => playUrgenceCard('sophro'));
  $('btn-sophro-title')?.addEventListener('click', () => {
    if (state.settings.consumeMode === 'lecture') toggleUrgenceText('sophro');
    else playUrgenceCard('sophro');
  });
  $('btn-sophro-next').addEventListener('click', () => setUrgenceStep(3, { autoSpeak: true }));

  $('btn-hypno-toggle-text')?.addEventListener('click', () => toggleUrgenceText('hypno'));
  $('btn-hypno-replay')?.addEventListener('click', () => playUrgenceCard('hypno'));
  $('btn-hypno-title')?.addEventListener('click', () => {
    if (state.settings.consumeMode === 'lecture') toggleUrgenceText('hypno');
    else playUrgenceCard('hypno');
  });
  $('btn-hypno-next').addEventListener('click', () => setUrgenceStep(4, { autoSpeak: true }));
  $('urgence-search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    handleUserSituationInput($('urgence-text-input').value, $('urgence-mic-feedback'));
  });
  bindMicButton('btn-urgence-mic', 'urgence-mic-label', 'Parler au micro', 'urgence-text-input', 'urgence-mic-feedback');

  // Planification
  $('btn-plan-back').addEventListener('click', () => showView('home'));
  $('btn-plan-urgence').addEventListener('click', () => startUrgenceMode());
  $('btn-toggle-saved-plans')?.addEventListener('click', () => setSavedPlansDrawer(!state.savedPlansOpen));
  $('btn-picto-saved-plans')?.addEventListener('click', () => setSavedPlansDrawer(!state.savedPlansOpen));
  document.querySelectorAll('#category-filters .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedCategory = btn.dataset.cat;
      updateCategoryPills();
      renderSituationList();
    });
  });
  $('plan-search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('plan-search-input').value.trim();
    const risk = analyzeCrisisRisk(q);
    if (risk.level !== 'none') {
      handleUserSituationInput(q, $('plan-mic-feedback'));
      return;
    }
    state.searchQuery = q;
    renderSituationList();
  });
  $('plan-search-input').addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderSituationList();
  });
  bindMicButton('btn-plan-mic', 'plan-mic-label', 'Recherche vocale', 'plan-search-input', 'plan-mic-feedback');

  // Fiche Élan — bascule rapide Vocal / Lecture + double picto Texte / Audio
  $('btn-fiche-back').addEventListener('click', () => showView('plan'));
  $('btn-fiche-home').addEventListener('click', () => showView('home'));
  $('btn-mode-audio')?.addEventListener('click', () => {
    updateSetting({ consumeMode: 'audio' });
    applyConsumeModeUI();
    closeAllFicheTextSections();
  });
  $('btn-mode-lecture')?.addEventListener('click', () => {
    updateSetting({ consumeMode: 'lecture' });
    applyConsumeModeUI();
    voiceEngine.stop();
    highlightFicheSection(null);
    if ($('fiche-caption-wrap')) $('fiche-caption-wrap').hidden = true;
  });
  $('btn-tone-cinema').addEventListener('click', () => {
    updateSetting({ tonePreference: 'recul_cinema' });
    applyToneUI();
  });
  $('btn-tone-sobre').addEventListener('click', () => {
    updateSetting({ tonePreference: 'essentiel_sobre' });
    applyToneUI();
  });
  $('btn-fiche-play').addEventListener('click', playActiveFiche);
  $('btn-fiche-pause').addEventListener('click', () => {
    if (voiceEngine.isPaused) {
      voiceEngine.resume();
    } else {
      voiceEngine.pause();
    }
  });
  $('btn-fiche-stop').addEventListener('click', () => {
    voiceEngine.stop();
    highlightFicheSection(null);
    if ($('fiche-caption-wrap')) $('fiche-caption-wrap').hidden = true;
    $('fiche-progress-badge').textContent = 'Lecture arrêtée';
  });
  document.querySelectorAll('#view-fiche [data-row-trigger]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = btn.dataset.rowTrigger;
      if (state.settings.consumeMode === 'lecture') {
        toggleFicheTextSection(sec);
      } else {
        playSingleFicheSection(sec);
      }
    });
  });
  document.querySelectorAll('#view-fiche [data-toggle-text]').forEach((btn) => {
    btn.addEventListener('click', () => toggleFicheTextSection(btn.dataset.toggleText));
  });
  document.querySelectorAll('#view-fiche [data-play-section]').forEach((btn) => {
    btn.addEventListener('click', () => playSingleFicheSection(btn.dataset.playSection));
  });

  $('dday-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!state.activeFiche) return;
    const dateIso = $('dday-date').value;
    const note = $('dday-note').value.trim();
    if (!dateIso) return;
    savePlan({
      ficheId: state.activeFiche.id,
      titre: state.activeFiche.situation_titre,
      dateIso,
      note: note || state.activeFiche.situation_titre
    });
    const cd = getPlanCountdown(dateIso);
    $('dday-save-feedback').textContent = cd.isToday
      ? "Jour J enregistré pour aujourd'hui ! La passerelle URGENT • STOP STRESS est active sur ton accueil."
      : `Défi enregistré (${cd.label}). Le jour venu, la passerelle vers URGENT • STOP STRESS s'affichera automatiquement.`;
    renderHomeStatusPill();
  });

  // Désamorçage doux (Niveau 2) & Numéros officiels
  $('btn-soft-need-help').addEventListener('click', () => {
    showView('crisis');
    voiceEngine.speak(CRISIS_SPOKEN_MESSAGE, { mode: 'crisis' });
  });
  $('btn-soft-stress-only').addEventListener('click', () => {
    updateSetting({ tonePreference: 'essentiel_sobre' });
    const best = findBestFiche(state.pendingSoftQuery, state.fiches) || { fiche: state.fiches[0] };
    if (best?.fiche) {
      openFiche(best.fiche, { autoAnnounce: false });
    } else {
      showView('plan');
    }
  });
  $('btn-crisis-back').addEventListener('click', () => showView('home'));

  // Réglages Voix
  $('opt-voice-enabled').addEventListener('change', (e) => updateSetting({ voiceEnabled: e.target.checked }));
  $('opt-sound-enabled').addEventListener('change', (e) => updateSetting({ soundEnabled: e.target.checked }));
  $('opt-provider').addEventListener('change', (e) => {
    const provider = e.target.value;
    const defaultStudio = STUDIO_AI_VOICES[provider]?.[0]?.id || state.settings.aiVoiceName;
    updateSetting({ voiceProvider: provider, aiVoiceName: defaultStudio });
    syncVoiceModalUI();
  });
  $('opt-piper-voice').addEventListener('change', (e) => updateSetting({ piperVoiceId: e.target.value }));
  $('btn-download-piper').addEventListener('click', async () => {
    $('btn-download-piper').disabled = true;
    await voiceEngine.downloadPiperVoice(state.settings.piperVoiceId);
    $('btn-download-piper').disabled = false;
    updateHeaderVoiceSummary();
  });
  $('opt-system-voice').addEventListener('change', (e) => updateSetting({ preferredVoiceURI: e.target.value }));
  $('opt-studio-voice').addEventListener('change', (e) => updateSetting({ aiVoiceName: e.target.value }));
  $('opt-studio-key').addEventListener('change', (e) => updateSetting({ aiApiKey: e.target.value.trim() }));
  $('opt-rate-urgence').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    $('val-rate-urgence').textContent = `${val.toFixed(2)}×`;
    $('urgence-rate-badge').textContent = `Débit : ${val.toFixed(2)}×`;
    updateSetting({ rateUrgence: val });
  });
  $('opt-rate-plan').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    $('val-rate-plan').textContent = `${val.toFixed(2)}×`;
    updateSetting({ ratePlanification: val });
  });
  $('btn-test-voice').addEventListener('click', () => {
    voiceEngine.unlockAudio();
    voiceEngine.speak(
      "Bonjour, je suis la voix de DÉCLIC. [pause 1s] Prends une inspiration calme, et avance à ton rythme.",
      { mode: 'planification' }
    );
  });

  // Événements temps réel du moteur vocal
  voiceEngine.onVoicesUpdated(populateSystemVoicesSelect);
  voiceEngine.onPiperStatusChange((st) => {
    if ($('piper-status-text')) $('piper-status-text').textContent = st.message;
    updateHeaderVoiceSummary();
  });
  voiceEngine.onSpeakingChange(({ speaking, paused }) => {
    [$('header-voice-dot'), $('footer-voice-dot')].forEach((dot) => {
      dot?.classList.toggle('is-speaking', speaking && !paused);
    });
    const pauseBtn = $('btn-fiche-pause');
    if (pauseBtn) {
      pauseBtn.disabled = !speaking;
      pauseBtn.innerHTML = paused ? PLAY_SVG : PAUSE_SVG;
      pauseBtn.setAttribute('aria-label', paused ? 'Reprendre la lecture' : 'Mettre en pause');
      pauseBtn.classList.toggle('is-active-audio', speaking && paused);
    }
    if ($('btn-fiche-stop')) $('btn-fiche-stop').disabled = !speaking;
    if (!speaking) {
      highlightFicheSection(null);
      highlightUrgenceCard(null);
      if ($('fiche-caption-wrap')) $('fiche-caption-wrap').hidden = true;
    }
  });
  voiceEngine.onCaptionChange(({ text, sectionId, index, total, speaking, visualFallback }) => {
    if (!speaking || !text) return;
    if (state.currentView === 'urgence') {
      $('urgence-live-caption').textContent = text;
      if (sectionId === 'sophro' || sectionId === 'hypno') {
        highlightUrgenceCard(sectionId);
      }
    } else if (state.currentView === 'fiche') {
      $('fiche-live-caption').textContent = text;
      $('fiche-progress-badge').textContent = visualFallback
        ? `Secours visuel • ${index}/${total}`
        : `Phrase ${index}/${total}`;
      if (sectionId) highlightFicheSection(sectionId);
      // Ne jamais ouvrir de bandeau texte en écoute vocale normale : secours visuel uniquement si voix coupée/absente.
      if ($('fiche-caption-wrap')) {
        $('fiche-caption-wrap').hidden = !visualFallback;
      }
    }
  });
}

async function init() {
  populatePiperSelect();
  voiceEngine.configure(state.settings);
  bindEvents();
  await loadData();
  renderHomeStatusPill();
  renderSituationList();
  renderSavedPlans();
  updateHeaderVoiceSummary();

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshed = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !refreshed) {
        refreshed = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
}

init();
