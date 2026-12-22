import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  validateFiche,
  validateCitationsCollection,
  ALLOWED_CATEGORIES
} from '../scripts/validate_citations.mjs';
import {
  pageConfirmsNumber,
  verifyDispositif
} from '../scripts/update_crisis_numbers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('data/citations.json passe 100 % du contrôle qualité strict', () => {
  const raw = fs.readFileSync(path.join(ROOT, 'data/citations.json'), 'utf8');
  const fiches = JSON.parse(raw);
  const report = validateCitationsCollection(fiches, { strict: true });

  assert.equal(report.valid, true, JSON.stringify(report.results.filter((r) => !r.valid), null, 2));
  assert.ok(fiches.length >= 12, 'Doit contenir au moins 12 fiches vérifiées');

  // Chaque grande famille doit être couverte
  for (const cat of ALLOWED_CATEGORIES) {
    const count = fiches.filter((f) => f.categorie === cat).length;
    assert.ok(count >= 3, `La catégorie "${cat}" doit contenir au moins 3 fiches (trouvé : ${count})`);
  }
});

test('validateFiche rejette une injonction culpabilisante', () => {
  const bad = {
    id: 'test-culpabilisant',
    categorie: 'Travail & enjeux',
    mots_cles_vocaux: ['stress', 'travail', 'enjeu'],
    situation_titre: 'Situation test',
    contexte_actualite: '',
    validation: "C'est humain et légitime de ressentir cette pression avant une réunion.",
    citation: 'Quand on veut, on peut.',
    auteur: 'Auteur test',
    recul_culturel: 'Un exemple de cinéma bienveillant.',
    coaching: 'Avance doucement à ton rythme.',
    question_impulsion: 'Quel petit pas choisis-tu maintenant ?',
    statut_verification: 'a_valider'
  };
  const res = validateFiche(bad);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => /culpabilisante/i.test(e)));
});

test('validateFiche rejette une citation apocryphe connue', () => {
  const bad = {
    id: 'test-apocryphe',
    categorie: "Droit à l'erreur",
    mots_cles_vocaux: ['échec', 'erreur', 'rebond'],
    situation_titre: 'Traverser un échec',
    contexte_actualite: '',
    validation: "C'est humain et légitime d'être déçu après un revers important.",
    citation: "Il n'y a pas de réussite facile ni d'échecs définitifs.",
    auteur: 'Marcel Proust',
    recul_culturel: 'Une scène de cinéma bienveillante.',
    coaching: 'Tu gardes toute ta valeur au-delà du résultat.',
    question_impulsion: 'De quoi as-tu besoin ce soir ?',
    statut_verification: 'a_valider'
  };
  const res = validateFiche(bad);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => /apocryphe/i.test(e)));
});

test('validateFiche rejette une fiche Actualité sans cercle d\'influence', () => {
  const bad = {
    id: 'test-actu-anxiogene',
    categorie: 'Actualité',
    mots_cles_vocaux: ['infos', 'crise', 'monde'],
    situation_titre: 'Suivre une crise internationale',
    contexte_actualite: '',
    validation: "C'est humain de ressentir de l'inquiétude devant les actualités.",
    citation: "L'imperfection est la cime.",
    auteur: 'Yves Bonnefoy',
    recul_culturel: 'Un moment de musique calme.',
    coaching: 'Respire tranquillement.',
    question_impulsion: 'Que vas-tu faire dans dix minutes ?',
    statut_verification: 'a_valider'
  };
  const res = validateFiche(bad);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => /cercle d'influence/i.test(e)));
});

test('validateFiche rejette les parenthèses dans le discours oral et le ton moqueur', () => {
  const bad = {
    id: 'test-moqueur-parentheses',
    categorie: 'Regard des autres',
    mots_cles_vocaux: ['regard', 'honte', 'critique'],
    situation_titre: 'Gérer une remarque',
    contexte_actualite: '',
    validation: "C'est humain et légitime de te sentir blessé (même si ça passe).",
    citation: "L'imperfection est la cime.",
    auteur: 'Yves Bonnefoy',
    recul_culturel: "Franchement tu exagères, c'est ridicule d'y penser.",
    coaching: 'Ta valeur reste intacte.',
    question_impulsion: 'Que choisis-tu de garder ?',
    statut_verification: 'a_valider'
  };
  const res = validateFiche(bad);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => /Parenthèse/i.test(e)));
  assert.ok(res.errors.some((e) => /moqueuse/i.test(e)));
});

test('data/crisis_numbers.json contient tous les champs officiels requis et des dates valides', () => {
  const raw = fs.readFileSync(path.join(ROOT, 'data/crisis_numbers.json'), 'utf8');
  const data = JSON.parse(raw);

  assert.ok(Array.isArray(data.dispositifs) && data.dispositifs.length >= 6);
  const numbers = data.dispositifs.map((d) => d.numero);
  assert.ok(numbers.includes('3114'), 'Le 3114 doit être présent');
  assert.ok(numbers.includes('15'), 'Le 15 doit être présent');
  assert.ok(numbers.includes('112'), 'Le 112 doit être présent');
  assert.ok(numbers.includes('3018'), 'Le 3018 doit être présent');

  for (const d of data.dispositifs) {
    assert.ok(d.nom_officiel && d.numero && d.tel_href);
    assert.ok(d.public_situation && d.horaires && d.gratuite);
    assert.match(d.source_officielle, /^https:\/\//);
    assert.match(d.date_verification, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('update_crisis_numbers conserve la dernière version vérifiée si la source échoue (ne devine jamais)', async () => {
  assert.equal(pageConfirmsNumber('Appelez le 3114 gratuitement 24h/24', '3114'), true);
  assert.equal(pageConfirmsNumber('Numéro 09.72.39.40.50 disponible', '09 72 39 40 50'), true);
  assert.equal(pageConfirmsNumber('Page sans numéro pertinent', '3114'), false);

  const sample = {
    id: 'fr-3114',
    numero: '3114',
    source_verification_url: 'https://3114.fr/',
    date_verification: '2026-12-20',
    statut_verification: 'verifie'
  };

  const failingFetch = async () => ({ ok: false, status: 503 });
  const res = await verifyDispositif(sample, { fetchImpl: failingFetch, todayIso: '2026-12-22' });
  assert.equal(res.confirmed, false);
  assert.equal(res.entry.numero, '3114');
  assert.equal(res.entry.date_verification, '2026-12-20');
  assert.equal(res.entry.statut_verification, 'conserve_derniere_version_verifiee');
});
