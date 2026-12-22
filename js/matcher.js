/**
 * Moteur local de correspondance vocale & textuelle vers les Fiches Élan — DÉCLIC
 * Fonctionne 100 % hors ligne, normalise les accents et pondère mots-clés, titres et catégories.
 */

const STOP_WORDS = new Set([
  'je', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles',
  'me', 'te', 'se', 'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'd',
  'au', 'aux', 'en', 'et', 'ou', 'mais', 'donc', 'or', 'ni', 'car',
  'que', 'qui', 'quoi', 'dont', 'ce', 'cet', 'cette', 'ces', 'mon', 'ma', 'mes',
  'ton', 'ta', 'tes', 'son', 'sa', 'ses', 'pour', 'par', 'avec', 'sans', 'sur', 'dans',
  'est', 'suis', 'es', 'etre', 'avoir', 'ai', 'as', 'a', 'fait', 'faire', 'tres', 'trop',
  'plus', 'moins', 'tout', 'tous', 'toute', 'toutes', 'pas', 'ne', 'n', 'qu', 'j', 'm', 't', 's', 'l',
  'vraiment', 'beaucoup', 'peu', 'comme', 'quand', 'alors', 'depuis', 'aujourd', 'hui', 'demain'
]);

export function normalizeFrench(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text) {
  return normalizeFrench(text)
    .split(' ')
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function stemLight(word) {
  if (word.length <= 4) return word;
  return word.replace(/(?:ement|ation|itions?|euses?|eurs?|antes?|ents?|ees?|er|es|s)$/, '');
}

/**
 * Classe les fiches par pertinence décroissante par rapport à une requête vocale ou écrite.
 * Retourne [{ fiche, score, matchedTerms }].
 */
export function matchFiches(query, fiches, { categorie = 'Tout' } = {}) {
  const validFiches = (Array.isArray(fiches) ? fiches : []).filter(
    (f) => f && f.statut_verification === 'valide'
  );

  const scoped = categorie && categorie !== 'Tout'
    ? validFiches.filter((f) => f.categorie === categorie)
    : validFiches;

  const normQuery = normalizeFrench(query);
  if (!normQuery) {
    return scoped.map((fiche) => ({ fiche, score: 0, matchedTerms: [] }));
  }

  const queryTokens = tokenize(query);
  const queryStems = queryTokens.map(stemLight);

  const scored = scoped.map((fiche) => {
    let score = 0;
    const matchedTerms = new Set();

    const keywords = (fiche.mots_cles_vocaux || []).map(normalizeFrench);
    const titleNorm = normalizeFrench(fiche.situation_titre);
    const catNorm = normalizeFrench(fiche.categorie);
    const bodyNorm = normalizeFrench(`${fiche.contexte_actualite || ''} ${fiche.validation || ''} ${fiche.coaching || ''}`);

    // 1. Correspondance exacte d'un mot-clé vocal (poids le plus fort)
    for (const kw of keywords) {
      if (!kw) continue;
      if (normQuery.includes(kw)) {
        score += kw.includes(' ') ? 14 : 10;
        matchedTerms.add(kw);
      } else {
        const kwStem = stemLight(kw);
        if (kwStem.length >= 4 && queryStems.some((qs) => qs.startsWith(kwStem) || kwStem.startsWith(qs))) {
          score += 6;
          matchedTerms.add(kw);
        }
      }
    }

    // 2. Correspondance dans le titre de la situation
    for (let i = 0; i < queryTokens.length; i += 1) {
      const tok = queryTokens[i];
      const stem = queryStems[i];
      if (titleNorm.includes(tok)) {
        score += 5;
        matchedTerms.add(tok);
      } else if (stem.length >= 4 && titleNorm.includes(stem)) {
        score += 3;
        matchedTerms.add(tok);
      }
      if (catNorm.includes(tok)) {
        score += 3;
      }
      if (bodyNorm.includes(tok)) {
        score += 1.5;
      }
    }

    return {
      fiche,
      score: Math.round(score * 10) / 10,
      matchedTerms: [...matchedTerms]
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

/**
 * Retourne la fiche la plus proche (ou null si aucune correspondance pertinente).
 */
export function findBestFiche(query, fiches) {
  const ranked = matchFiches(query, fiches);
  if (ranked.length === 0) return null;
  if (ranked[0].score > 0) return ranked[0];
  return null;
}
