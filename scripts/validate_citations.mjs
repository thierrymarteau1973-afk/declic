#!/usr/bin/env node
/**
 * Contrôle qualité strict de l'auto-alimentation — DÉCLIC
 * Vérifie chaque fiche avant intégration dans data/citations.json :
 * 1. Schéma JSON exact et types valides
 * 2. Absence totale d'injonction culpabilisante
 * 3. Présence obligatoire d'une validation émotionnelle sobre et respectueuse
 * 4. Respect du filtre « cercle d'influence » pour la catégorie Actualité
 * 5. Absence de tournure moqueuse ou minimisante dans recul_culturel
 * 6. Absence de parenthèses dans les textes lus à l'oral et validité des marqueurs [pause Ns]
 * 7. Détection des citations apocryphes notoires non sourcées
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ALLOWED_CATEGORIES = [
  'Travail & enjeux',
  'Regard des autres',
  "Droit à l'erreur",
  'Actualité'
];

export const ALLOWED_STATUSES = ['a_valider', 'valide'];

export const REQUIRED_FIELDS = [
  'id',
  'categorie',
  'mots_cles_vocaux',
  'situation_titre',
  'contexte_actualite',
  'validation',
  'citation',
  'auteur',
  'recul_culturel',
  'coaching',
  'question_impulsion',
  'statut_verification'
];

// Liste d'injonctions culpabilisantes strictement bannies par la charte DÉCLIC
const GUILTING_PATTERNS = [
  /quand on veut,?\s*on peut/i,
  /il faut (?:être|rester) fort/i,
  /arrête de (?:te plaindre|stresser|pleurer|douter)/i,
  /secoue[- ]toi/i,
  /prends sur toi/i,
  /c['’]est dans ta tête/i,
  /tu n['’]as qu['’]à/i,
  /les faibles/i,
  /un(?:e)? vrai(?:e)? gagnant/i,
  /n['’]abandonne jamais/i,
  /si tu voulais vraiment/i,
  /pas d['’]excuses/i
];

// Expressions moqueuses ou minimisantes interdites dans le recul culturel et le coaching
const MOCKING_PATTERNS = [
  /c['’]est ridicule/i,
  /tu exagères/i,
  /ce n['’]est rien du tout/i,
  /tu te fais des films/i,
  /ris de toi/i,
  /moque[- ]toi/i,
  /pathétique/i,
  /risible/i,
  /pas de quoi en faire un drame/i
];

// Citations notoirement apocryphes à bloquer automatiquement si proposées par auto-alimentation
const KNOWN_APOCRYPHA = [
  /il n['’]y a pas de réussite facile ni d['’]échecs définitifs/i,
  /je ne perds jamais\.?\s*soit je gagne,?\s*soit j['’]apprends/i,
  /le succès,?\s*c['’]est d['’]aller d['’]échec en échec/i,
  /le succès n['’]est pas final,?\s*l['’]échec n['’]est pas fatal/i,
  /si vous jugez un poisson sur sa capacité à grimper/i,
  /la folie,?\s*c['’]est de faire toujours la même chose/i
];

// Termes témoignant d'une vraie validation émotionnelle
const VALIDATION_MARKERS = [
  /humain|légitime|normal|compréhensible|naturel|droit|pression|malaise|secoue|piquer|difficile|lourd|tendu|fatigu|saturé|inquiétude|amertume|gêne|tiraillement|bloqué/i
];

// Termes indiquant une marge de manœuvre personnelle (cercle d'influence)
const INFLUENCE_CIRCLE_MARKERS = [
  /cercle d['’]influence|posture|organisation|tri|attention|rythme|parole|limite|choix|échelle|concret|priorité|notification|silence|écoute/i
];

/**
 * Valide une fiche individuelle et retourne { valid, errors, warnings }.
 */
export function validateFiche(fiche, { strict = false } = {}) {
  const errors = [];
  const warnings = [];

  if (!fiche || typeof fiche !== 'object' || Array.isArray(fiche)) {
    return { valid: false, errors: ['La fiche doit être un objet JSON valide.'], warnings };
  }

  for (const field of REQUIRED_FIELDS) {
    if (!(field in fiche)) {
      errors.push(`Champ requis manquant : "${field}".`);
    }
  }

  if (typeof fiche.id !== 'string' || !/^[a-z0-9-]+$/.test(fiche.id)) {
    errors.push('Le champ "id" doit être un identifiant slug en minuscules (a-z, 0-9, tirets).');
  }

  if (!ALLOWED_CATEGORIES.includes(fiche.categorie)) {
    errors.push(`Catégorie invalide : "${fiche.categorie}". Valeurs autorisées : ${ALLOWED_CATEGORIES.join(' | ')}.`);
  }

  if (!Array.isArray(fiche.mots_cles_vocaux) || fiche.mots_cles_vocaux.length < 3 || !fiche.mots_cles_vocaux.every((k) => typeof k === 'string' && k.trim().length >= 2)) {
    errors.push('Le champ "mots_cles_vocaux" doit contenir au moins 3 mots-clés textuels non vides.');
  }

  if (!ALLOWED_STATUSES.includes(fiche.statut_verification)) {
    errors.push(`Statut de vérification invalide : "${fiche.statut_verification}". Attendu : a_valider | valide.`);
  }
  if (strict && fiche.statut_verification !== 'valide') {
    errors.push('En mode strict, la fiche doit avoir "statut_verification": "valide".');
  }

  const nonEmptyStringFields = [
    'situation_titre',
    'validation',
    'citation',
    'auteur',
    'recul_culturel',
    'coaching',
    'question_impulsion'
  ];

  for (const field of nonEmptyStringFields) {
    if (typeof fiche[field] !== 'string' || fiche[field].trim().length < 5) {
      errors.push(`Le champ "${field}" doit être une chaîne non vide d'au moins 5 caractères.`);
    }
  }

  if (typeof fiche.contexte_actualite !== 'string') {
    errors.push('Le champ "contexte_actualite" doit être une chaîne (vide "" si non applicable).');
  }

  // Règle orale : pas de parenthèses dans les textes destinés à la lecture vocale
  const spokenFields = ['validation', 'citation', 'recul_culturel', 'coaching', 'question_impulsion'];
  for (const field of spokenFields) {
    const val = String(fiche[field] || '');
    if (/[()]/.test(val)) {
      errors.push(`Parenthèse interdite dans le champ oral "${field}" (règle d'or n°1).`);
    }
    // Vérifier que les crochets ne contiennent QUE des marqueurs [pause Ns]
    const brackets = val.match(/\[[^\]]*\]/g) || [];
    for (const tag of brackets) {
      if (!/^\[pause\s+\d+(?:[.,]\d+)?s\]$/i.test(tag)) {
        errors.push(`Balise entre crochets invalide dans "${field}" : ${tag}. Seuls les marqueurs [pause 1s] / [pause 2s] sont autorisés.`);
      }
    }
  }

  // Règle n°2 : Validation émotionnelle obligatoire
  const validationText = String(fiche.validation || '');
  if (validationText.length < 40) {
    errors.push('La validation émotionnelle doit comporter 1 à 2 phrases complètes (>= 40 caractères).');
  } else if (!VALIDATION_MARKERS.some((rx) => rx.test(validationText))) {
    errors.push('La validation émotionnelle ne contient aucun marqueur explicite de légitimation du ressenti.');
  }

  // Règle n°3 : Dédramatisation respectueuse, jamais moqueuse
  const culturalAndCoaching = `${fiche.recul_culturel || ''} ${fiche.coaching || ''} ${fiche.validation || ''}`;
  for (const rx of MOCKING_PATTERNS) {
    if (rx.test(culturalAndCoaching)) {
      errors.push(`Tonalité moqueuse ou minimisante détectée (${rx}).`);
    }
  }

  // Règle n°4 : Citations vérifiées et absence totale d'injonction culpabilisante
  const fullText = `${fiche.validation || ''} ${fiche.citation || ''} ${fiche.recul_culturel || ''} ${fiche.coaching || ''} ${fiche.question_impulsion || ''}`;
  for (const rx of GUILTING_PATTERNS) {
    if (rx.test(fullText)) {
      errors.push(`Injonction culpabilisante interdite détectée (${rx}).`);
    }
  }
  for (const rx of KNOWN_APOCRYPHA) {
    if (rx.test(String(fiche.citation || ''))) {
      errors.push(`Citation apocryphe ou non sourcée détectée (${rx}).`);
    }
  }

  // Règle n°5 : Filtre d'actualité par cercle d'influence
  if (fiche.categorie === 'Actualité') {
    const ctx = `${fiche.contexte_actualite || ''} ${fiche.coaching || ''}`;
    if (!fiche.contexte_actualite || fiche.contexte_actualite.trim().length < 20) {
      errors.push('Pour la catégorie "Actualité", "contexte_actualite" doit expliquer le lien concret avec le cercle d\'influence.');
    } else if (!INFLUENCE_CIRCLE_MARKERS.some((rx) => rx.test(ctx))) {
      errors.push('La fiche "Actualité" ne montre pas de marge de manœuvre personnelle (cercle d\'influence).');
    }
  }

  // Question d'impulsion : doit se terminer par un point d'interrogation et être unique
  const q = String(fiche.question_impulsion || '').trim();
  if (!q.endsWith('?')) {
    errors.push('La "question_impulsion" doit être une question ouverte se terminant par "?".');
  }
  const questionMarks = (q.match(/\?/g) || []).length;
  if (questionMarks > 1) {
    errors.push('La "question_impulsion" doit contenir une seule question ouverte.');
  }

  // Recommandation sur les pauses orales
  if (!/\[pause\s+\d/i.test(`${fiche.validation || ''} ${fiche.coaching || ''}`)) {
    warnings.push('Aucun marqueur [pause 1s] ou [pause 2s] trouvé dans validation/coaching.');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Valide un tableau complet de fiches (dont unicité des identifiants).
 */
export function validateCitationsCollection(fiches, { strict = false } = {}) {
  const results = [];
  const seenIds = new Set();
  let hasErrors = false;

  if (!Array.isArray(fiches) || fiches.length === 0) {
    return {
      valid: false,
      total: 0,
      results: [{ id: '(racine)', valid: false, errors: ['Le fichier citations.json doit contenir un tableau JSON non vide.'], warnings: [] }]
    };
  }

  for (const fiche of fiches) {
    const res = validateFiche(fiche, { strict });
    if (fiche?.id) {
      if (seenIds.has(fiche.id)) {
        res.valid = false;
        res.errors.push(`Identifiant dupliqué : "${fiche.id}".`);
      }
      seenIds.add(fiche.id);
    }
    if (!res.valid) hasErrors = true;
    results.push({ id: fiche?.id || '(sans id)', ...res });
  }

  return { valid: !hasErrors, total: fiches.length, results };
}

// Exécution directe en CLI
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const strict = args.includes('--strict');
  const fileArg = args.find((a) => !a.startsWith('--'));
  const targetPath = fileArg
    ? path.resolve(fileArg)
    : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/citations.json');

  const raw = fs.readFileSync(targetPath, 'utf8');
  const parsed = JSON.parse(raw);
  const fiches = Array.isArray(parsed) ? parsed : [parsed];
  const report = validateCitationsCollection(fiches, { strict });

  for (const item of report.results) {
    const statusIcon = item.valid ? 'OK' : 'ERREUR';
    console.log(`[${statusIcon}] ${item.id}`);
    for (const err of item.errors) console.error(`   - ERREUR : ${err}`);
    for (const warn of item.warnings) console.warn(`   - AVERTISSEMENT : ${warn}`);
  }

  if (!report.valid) {
    console.error(`\nContrôle qualité ÉCHOUÉ sur ${targetPath}.`);
    process.exit(1);
  }
  console.log(`\nContrôle qualité RÉUSSI : ${report.total} fiche(s) conforme(s) à la charte DÉCLIC.`);
}
