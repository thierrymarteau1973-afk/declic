/**
 * Persistance locale 100 % privée (localStorage) — DÉCLIC
 * Aucune donnée personnelle ne quitte l'appareil de l'utilisateur.
 */

const STORAGE_KEYS = {
  SETTINGS: 'declic_settings_v1',
  PLANS: 'declic_plans_v1'
};

export const DEFAULT_SETTINGS = {
  voiceEnabled: true,
  soundEnabled: true,
  voiceProvider: 'piper', // 'piper' | 'system' | 'gemini' | 'openai' | 'elevenlabs'
  piperVoiceId: 'fr_FR-siwis-medium',
  preferredVoiceURI: '',
  rateUrgence: 0.84, // Plage recommandée : 0.82 à 0.85
  ratePlanification: 0.94, // Plage recommandée : 0.92 à 0.95
  tonePreference: 'recul_cinema', // 'recul_cinema' | 'essentiel_sobre'
  consumeMode: 'audio', // 'audio' | 'lecture' (choix rapide selon environnement)
  aiApiKey: '',
  aiVoiceName: 'Aoede'
};

function getStorage(customStorage) {
  if (customStorage) return customStorage;
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  return null;
}

export function clampRate(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(max, Math.max(min, num)) * 100) / 100;
}

export function loadSettings(customStorage = null) {
  const store = getStorage(customStorage);
  if (!store) return { ...DEFAULT_SETTINGS };
  try {
    const raw = store.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      rateUrgence: clampRate(parsed.rateUrgence, 0.72, 0.98, DEFAULT_SETTINGS.rateUrgence),
      ratePlanification: clampRate(parsed.ratePlanification, 0.78, 1.12, DEFAULT_SETTINGS.ratePlanification),
      tonePreference: parsed.tonePreference === 'essentiel_sobre' ? 'essentiel_sobre' : 'recul_cinema',
      consumeMode: parsed.consumeMode === 'lecture' ? 'lecture' : 'audio'
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(patch, customStorage = null) {
  const current = loadSettings(customStorage);
  const rawConsume = patch.consumeMode ?? current.consumeMode;
  const next = {
    ...current,
    ...patch,
    consumeMode: rawConsume === 'lecture' ? 'lecture' : 'audio',
    rateUrgence: clampRate(
      patch.rateUrgence ?? current.rateUrgence,
      0.72,
      0.98,
      DEFAULT_SETTINGS.rateUrgence
    ),
    ratePlanification: clampRate(
      patch.ratePlanification ?? current.ratePlanification,
      0.78,
      1.12,
      DEFAULT_SETTINGS.ratePlanification
    )
  };
  const store = getStorage(customStorage);
  if (store) {
    try {
      store.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
    } catch {
      // Quota ou navigation privée : on continue sans erreur bloquante
    }
  }
  return next;
}

/**
 * Suivi local des défis jusqu'au Jour J.
 * Chaque plan : { id, ficheId, titre, dateIso: 'YYYY-MM-DD', note, createdAt }
 */
export function loadPlans(customStorage = null) {
  const store = getStorage(customStorage);
  if (!store) return [];
  try {
    const raw = store.getItem(STORAGE_KEYS.PLANS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => p && typeof p.dateIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.dateIso))
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  } catch {
    return [];
  }
}

export function savePlan({ ficheId, titre, dateIso, note = '' }, customStorage = null) {
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    throw new Error('Date du Jour J invalide (format attendu YYYY-MM-DD).');
  }
  const plans = loadPlans(customStorage);
  const plan = {
    id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ficheId: String(ficheId || ''),
    titre: String(titre || 'Mon défi à préparer').trim(),
    dateIso,
    note: String(note || '').trim().slice(0, 240),
    createdAt: new Date().toISOString()
  };
  const next = [...plans, plan].sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  const store = getStorage(customStorage);
  if (store) {
    try {
      store.setItem(STORAGE_KEYS.PLANS, JSON.stringify(next));
    } catch {
      // Ignorer
    }
  }
  return { plan, plans: next };
}

export function deletePlan(planId, customStorage = null) {
  const plans = loadPlans(customStorage).filter((p) => p.id !== planId);
  const store = getStorage(customStorage);
  if (store) {
    try {
      store.setItem(STORAGE_KEYS.PLANS, JSON.stringify(plans));
    } catch {
      // Ignorer
    }
  }
  return plans;
}

/**
 * Calcule le statut d'un défi par rapport à aujourd'hui (date locale YYYY-MM-DD).
 * Retourne { daysRemaining, isToday, isPast, label }.
 */
export function getPlanCountdown(dateIso, referenceDate = new Date()) {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  const todayIso = `${y}-${m}-${d}`;

  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [py, pm, pd] = dateIso.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const targetUtc = Date.UTC(py, pm - 1, pd);
  const diffDays = Math.round((targetUtc - todayUtc) / 86400000);

  if (diffDays === 0) {
    return { daysRemaining: 0, isToday: true, isPast: false, label: "C'est aujourd'hui — Jour J" };
  }
  if (diffDays === 1) {
    return { daysRemaining: 1, isToday: false, isPast: false, label: 'Demain (J-1)' };
  }
  if (diffDays > 1) {
    return { daysRemaining: diffDays, isToday: false, isPast: false, label: `Dans ${diffDays} jours (J-${diffDays})` };
  }
  return { daysRemaining: diffDays, isToday: false, isPast: true, label: 'Échéance passée' };
}
