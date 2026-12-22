import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { analyzeCrisisRisk, prioritizeCrisisNumbers } from '../js/crisis-detector.js';
import { matchFiches, findBestFiche } from '../js/matcher.js';
import {
  parseVoiceScript,
  buildFicheSpeechSegments,
  stripPauseMarkersForDisplay,
  scoreFrenchVoice,
  AUTONOMY_CLOSING_PHRASE
} from '../js/voice.js';
import {
  loadSettings,
  saveSettings,
  savePlan,
  loadPlans,
  deletePlan,
  getPlanCountdown
} from '../js/storage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FICHES = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/citations.json'), 'utf8'));
const CRISIS_DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/crisis_numbers.json'), 'utf8'));

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test('Protocole détection critique : Niveau 1 détecte les expressions explicites graves', () => {
  const suicide = analyzeCrisisRisk("J'ai envie d'en finir ce soir, je veux mourir");
  assert.equal(suicide.level, 'critical');
  assert.equal(suicide.category, 'prevention_suicide');

  const harcelement = analyzeCrisisRisk('Je subis du harcèlement moral au travail chaque jour');
  assert.equal(harcelement.level, 'critical');
  assert.equal(harcelement.category, 'harcelement');
});

test('Protocole détection critique : Niveau 2 détecte les tournures implicites / ambiguës', () => {
  const implicit1 = analyzeCrisisRisk("Je suis en épuisement total et je ne vois plus d'issue");
  assert.equal(implicit1.level, 'ambiguous');

  const implicit2 = analyzeCrisisRisk('Je me sens complètement inutile, je suis un fardeau pour les autres');
  assert.equal(implicit2.level, 'ambiguous');

  const implicit3 = analyzeCrisisRisk("Je subis des pressions répétées et on m'isole dans l'équipe");
  assert.equal(implicit3.level, 'ambiguous');
});

test('Protocole détection critique : évite les faux positifs sur les expressions figurées courantes', () => {
  const f1 = analyzeCrisisRisk("Cette réunion m'a tué, je suis mort de fatigue mais j'ai un oral demain");
  assert.equal(f1.level, 'none');

  const f2 = analyzeCrisisRisk("Je meurs d'envie de réussir mon entretien d'embauche");
  assert.equal(f2.level, 'none');

  const f3 = analyzeCrisisRisk("J'ai peur du regard des autres après une petite gaffe");
  assert.equal(f3.level, 'none');
});

test('prioritizeCrisisNumbers remonte le 3114 ou le 3018/3919/116 006 selon la catégorie détectée', () => {
  const forHarcelement = prioritizeCrisisNumbers(CRISIS_DATA.dispositifs, 'harcelement');
  assert.equal(forHarcelement[0].categorie, 'harcelement');

  const forSuicide = prioritizeCrisisNumbers(CRISIS_DATA.dispositifs, 'prevention_suicide');
  assert.equal(forSuicide[0].numero, '3114');
});

test('Moteur vocal : parseVoiceScript découpe proprement les marqueurs [pause 1s] et [pause 2s]', () => {
  const segs = parseVoiceScript("Respire calmement. [pause 1s] Relâche tes épaules. [pause 2s] Tu es en sécurité.");
  const speeches = segs.filter((s) => s.type === 'speech').map((s) => s.text);
  const pauses = segs.filter((s) => s.type === 'pause').map((s) => s.ms);

  assert.deepEqual(speeches, ['Respire calmement.', 'Relâche tes épaules.', 'Tu es en sécurité.']);
  assert.deepEqual(pauses, [1000, 2000]);
  assert.equal(stripPauseMarkersForDisplay('Bonjour. [pause 2s] Respire.'), 'Bonjour. Respire.');
});

test('Moteur vocal : buildFicheSpeechSegments respecte le ton Essentiel & sobre et inclut la phrase de clôture exacte', () => {
  const fiche = FICHES[0];

  const cinemaSegs = buildFicheSpeechSegments(fiche, { tonePreference: 'recul_cinema' });
  assert.ok(cinemaSegs.some((s) => s.sectionId === 'recul_culturel'));

  const sobreSegs = buildFicheSpeechSegments(fiche, { tonePreference: 'essentiel_sobre' });
  assert.equal(sobreSegs.some((s) => s.sectionId === 'recul_culturel'), false);

  const closingTexts = sobreSegs
    .filter((s) => s.sectionId === 'cloture_autonomie' && s.type === 'speech')
    .map((s) => s.text)
    .join(' ');
  assert.equal(closingTexts, stripPauseMarkersForDisplay(AUTONOMY_CLOSING_PHRASE));
});

test('Moteur vocal : scoreFrenchVoice privilégie les voix neurales / naturelles sur les anciennes voix robotiques', () => {
  const neural = { name: 'Microsoft Vivienne Online (Natural) - French (France)', lang: 'fr-FR', localService: false };
  const robotic = { name: 'Microsoft Hortense - French (France)', lang: 'fr-FR', localService: true };
  assert.ok(scoreFrenchVoice(neural) > scoreFrenchVoice(robotic) + 200);
});

test('Matcher sémantique : oriente correctement vers la Fiche Élan la plus proche', () => {
  const best1 = findBestFiche("J'ai un entretien d'embauche stressant devant un jury", FICHES);
  assert.equal(best1?.fiche.id, 'travail-entretien-oral');

  const best2 = findBestFiche("Je suis saturé par les chaînes d'infos et les actualités anxiogènes", FICHES);
  assert.equal(best2?.fiche.id, 'actualite-surcharge-infos');

  const best3 = findBestFiche("J'ai fait une grosse maladresse et j'ai honte", FICHES);
  assert.equal(best3?.fiche.id, 'erreur-faute-maladresse');

  const filtered = matchFiches('', FICHES, { categorie: 'Actualité' });
  assert.equal(filtered.length, 3);
});

test('Storage : débits par mode (Urgence 0.84 / Planification 0.94) et suivi Jour J', () => {
  const store = createMemoryStorage();
  const initial = loadSettings(store);
  assert.equal(initial.rateUrgence, 0.84);
  assert.equal(initial.ratePlanification, 0.94);
  assert.equal(initial.consumeMode, 'audio');

  const updated = saveSettings(
    { rateUrgence: 0.82, ratePlanification: 0.95, tonePreference: 'essentiel_sobre', consumeMode: 'lecture' },
    store
  );
  assert.equal(updated.rateUrgence, 0.82);
  assert.equal(updated.ratePlanification, 0.95);
  assert.equal(updated.tonePreference, 'essentiel_sobre');
  assert.equal(updated.consumeMode, 'lecture');
  assert.equal(loadSettings(store).consumeMode, 'lecture');

  const sanitized = saveSettings({ consumeMode: 'invalid' }, store);
  assert.equal(sanitized.consumeMode, 'audio');

  const { plan } = savePlan({ ficheId: 'travail-entretien-oral', titre: 'Entretien lundi', dateIso: '2026-12-22' }, store);
  assert.equal(loadPlans(store).length, 1);

  const cdToday = getPlanCountdown('2026-12-22', new Date('2026-12-22T10:00:00Z'));
  assert.equal(cdToday.isToday, true);
  assert.equal(cdToday.daysRemaining, 0);

  const cdFuture = getPlanCountdown('2026-12-25', new Date('2026-12-22T10:00:00Z'));
  assert.equal(cdFuture.isToday, false);
  assert.equal(cdFuture.daysRemaining, 3);

  deletePlan(plan.id, store);
  assert.equal(loadPlans(store).length, 0);
});
