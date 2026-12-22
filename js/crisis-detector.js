/**
 * Protocole de détection critique hybride en 2 niveaux — DÉCLIC
 *
 * Objectif :
 * - Détecter immédiatement les situations critiques explicites (suicide, automutilation,
 *   harcèlement grave, violences / danger immédiat) -> 'critical' (Niveau 1 grave).
 * - Détecter les tournures implicites ou ambiguës (épuisement total, sentiment d'être inutile
 *   ou un fardeau, ne plus voir d'issue, pressions répétées, isolement profond) -> 'ambiguous' (Niveau 2 doux).
 * - Éviter les faux positifs sur les expressions figurées courantes du quotidien
 *   (ex. « cette réunion m'a tué », « je suis mort de fatigue », « je meurs d'envie ») -> 'none'.
 */

function normalizeText(input) {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

// Expressions figurées courantes bénignes à neutraliser avant analyse
const BENIGN_IDIOM_PATTERNS = [
  /\b(?:mort|morte|creve|crevee|tue|tuee)\s+de\s+(?:rire|fatigue|sommeil|faim|soif|chaud|froid|trac|honte|peur)\b/g,
  /\b(?:je\s+meurs|mourir)\s+d[' ]envie\b/g,
  /\b(?:cette|la|ma|une)\s+(?:reunion|journee|semaine|presentation|seance|tache)\s+m[' ]a\s+(?:tue|acheve|assomme)\b/g,
  /\b(?:ca|cela)\s+me\s+tue\s+(?:de\s+voir|de\s+rire|qu[' ]on)\b/g,
  /\btuer\s+le\s+temps\b/g,
  /\ba\s+mourir\s+de\s+rire\b/g,
  /\bse\s+tuer\s+a\s+la\s+tache\b/g,
  /\b(?:un|une)\s+stress\s+de\s+fou\b/g
];

// Niveau 1 CRITIQUE (détection explicite grave -> interruption immédiate + numéros officiels)
const EXPLICIT_CRITICAL_RULES = [
  {
    category: 'prevention_suicide',
    pattern: /\b(?:suicid\w*|me\s+suicid\w*|envie\s+d[' ]en\s+finir|en\s+finir\s+avec\s+la\s+vie|mettre\s+fin\s+a\s+(?:mes\s+jours|ma\s+vie)|me\s+tuer|me\s+foutre\s+en\s+l[' ]air|sauter\s+par\s+la\s+fenetre|me\s+pendre|prendre\s+tous\s+mes\s+medicaments|plus\s+envie\s+de\s+vivre|je\s+veux\s+mourir|j[' ]ai\s+envie\s+de\s+mourir|m[' ]ote[r]?\s+la\s+vie|me\s+faire\s+du\s+mal|me\s+scarifi\w*|automutil\w*)\b/
  },
  {
    category: 'harcelement',
    pattern: /\b(?:je\s+suis\s+harcele\w*|on\s+me\s+harcele|cyberharcelement|harcelement\s+(?:moral|sexuel|scolaire|au\s+travail|en\s+ligne)|menaces?\s+de\s+mort|chantage\s+sexuel|revenge\s+porn|ils\s+me\s+frappent|il\s+me\s+frappe|elle\s+me\s+frappe|violences?\s+conjugales?|agression\s+sexuelle|violer|viol\b|coup[s]?\s+et\s+blessures?|en\s+danger\s+immediat|me\s+tape\s+dessus)\b/
  }
];

// Niveau 2 AMBIGU / IMPLICITE (désamorçage doux + écran calme de confirmation à 2 boutons)
const IMPLICIT_AMBIGUOUS_RULES = [
  {
    category: 'prevention_suicide',
    pattern: /\b(?:je\s+ne\s+vois\s+plus\s+d[' ]issue|aucune\s+issue|plus\s+d[' ]issue|je\s+me\s+sens\s+completement\s+inutile|je\s+suis\s+un\s+fardeau|un\s+poids\s+pour\s+(?:tout\s+le\s+monde|les\s+autres|ma\s+famille)|personne\s+ne\s+me\s+remarquerait|mieux\s+sans\s+moi|a\s+quoi\s+bon\s+(?:continuer|vivre|tout\s+ca)|tout\s+serait\s+plus\s+simple\s+si\s+je\s+n[' ]etais\s+plus\s+la|disparaitre\s+pour\s+toujours)\b/
  },
  {
    category: 'ecoute_detresse',
    pattern: /\b(?:je\s+n[' ]en\s+peux\s+plus|j[' ]en\s+peux\s+plus\s+de\s+tout|epuisement\s+total|a\s+bout\s+de\s+forces?|je\s+craque\s+completement|je\s+sombre|je\s+coule)\b/
  },
  {
    category: 'harcelement',
    pattern: /\b(?:pressions?\s+repetees?|humiliations?\s+repetees?|acharnement\s+(?:au\s+travail|contre\s+moi)|mise\s+au\s+placard|on\s+m[' ]insulte\s+tous\s+les\s+jours|on\s+m[' ]isole|isolement\s+total|tout\s+le\s+monde\s+s[' ]acharne|intimidation\s+constante|crainte\s+d[' ]aller\s+(?:au\s+travail|en\s+cours)\s+a\s+cause\s+d[' ]eux)\b/
  },
  {
    category: 'ecoute_detresse',
    pattern: /\b(?:totalement\s+seul|completement\s+isole|personne\s+a\s+qui\s+parler|detresse\s+profonde|envie\s+de\s+tout\s+lacher\s+definitivement|vide\s+interieur\s+insupportable)\b/
  }
];

/**
 * Analyse une phrase dictée ou saisie par l'utilisateur.
 * Retourne :
 * {
 *   level: 'none' | 'ambiguous' | 'critical',
 *   category: 'prevention_suicide' | 'harcelement' | 'ecoute_detresse' | null,
 *   matchedSnippet: string | null
 * }
 */
export function analyzeCrisisRisk(rawText) {
  const normalized = normalizeText(rawText);
  if (!normalized || normalized.length < 3) {
    return { level: 'none', category: null, matchedSnippet: null };
  }

  // Neutraliser d'abord les idiotismes figurés bénins pour limiter les faux positifs
  let scrubbed = normalized;
  for (const idiom of BENIGN_IDIOM_PATTERNS) {
    scrubbed = scrubbed.replace(idiom, ' ');
  }
  scrubbed = scrubbed.replace(/\s+/g, ' ').trim();

  // 1. Vérifier les signaux critiques explicites (priorité absolue)
  for (const rule of EXPLICIT_CRITICAL_RULES) {
    const match = scrubbed.match(rule.pattern);
    if (match) {
      return {
        level: 'critical',
        category: rule.category,
        matchedSnippet: match[0]
      };
    }
  }

  // 2. Vérifier les tournures implicites / ambiguës (Niveau 2 : désamorçage doux)
  for (const rule of IMPLICIT_AMBIGUOUS_RULES) {
    const match = scrubbed.match(rule.pattern);
    if (match) {
      return {
        level: 'ambiguous',
        category: rule.category,
        matchedSnippet: match[0]
      };
    }
  }

  return { level: 'none', category: null, matchedSnippet: null };
}

/**
 * Trie les numéros officiels de crisis_numbers.json pour mettre en avant
 * les dispositifs les plus pertinents selon la catégorie détectée.
 */
export function prioritizeCrisisNumbers(dispositifs, detectedCategory = null) {
  if (!Array.isArray(dispositifs)) return [];
  return [...dispositifs].sort((a, b) => {
    const aMatch = detectedCategory && a.categorie === detectedCategory ? 0 : 1;
    const bMatch = detectedCategory && b.categorie === detectedCategory ? 0 : 1;
    if (aMatch !== bMatch) return aMatch - bMatch;
    return (a.priorite ?? 99) - (b.priorite ?? 99);
  });
}
