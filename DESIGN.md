# DESIGN.md — DÉCLIC (Estime de soi • Audio & Coaching)

> Système de design officiel de la PWA **DÉCLIC**, au format compatible **Google Stitch (`DESIGN.md`)** et conforme à la **Charte Qualité de Rendu** (accessibilité visuelle maximale, mode sombre exclusif, zéro éblouissement, parcours pensé pour l'oral).

## 1. Identité & Intention visuelle

- **Nom de l'application** : DÉCLIC — Estime de soi • Audio & Coaching
- **Emblème (`logo-declic.jpg`)** : spirale ascendante fluide ambre → corail → violet sur fond sombre profond (`#0A0B0F`), symbolisant l'élévation, l'impulsion et la clarté intérieure.
- **Atmosphère** : apaisante, nette, rassurante, ancrée. Zéro effet gadgets, zéro surcharge visuelle, zéro grand aplat blanc éblouissant. Chaque écran présente une seule action principale évidente, utilisable d'une main ou intégralement à la voix.

## 2. Palette de couleurs (Mode sombre exclusif à fort contraste)

### Surfaces
- `--bg-canvas`: `#0A0B0F` (fond principal noir-obsidienne mat, anti-éblouissement)
- `--bg-surface`: `#131620` (cartes, panneaux de lecture et barre de navigation)
- `--bg-surface-elevated`: `#1B2030` (contrôles interactifs, boutons secondaires, champ vocal)
- `--bg-surface-hover`: `#232A3E` (survol net des éléments interactifs)

### Typographie (Lisibilité maximale WCAG AAA)
- `--text-primary`: `#FFFFFF` (blanc pur — contraste > 18:1 sur `#0A0B0F`, utilisé pour tous les titres, consignes, textes de fiches et libellés de boutons)
- `--text-secondary`: `#E2E8F0` (blanc cassé haute lisibilité — contraste > 14:1, métadonnées, sous-titres, auteurs)
- `--text-muted`: `#CBD5E1` (jamais plus sombre que `#CBD5E1` — contraste > 11:1 ; proscrire tout gris terne peu lisible)

### Accents de la spirale DÉCLIC (utilisés avec discipline)
- `--accent-amber`: `#F59E0B` (impulsion, focus clavier/accessibilité, icône micro actif, élément sélectionné)
- `--accent-coral`: `#F97360` (chaleur humaine, progression de cycle respiratoire, accent doux)
- `--accent-violet`: `#A78BFA` (clarté, élévation, souffle d'expiration et repères de sérénité — jamais utilisé en texte mince peu lisible sur fond sombre)
- `--accent-gradient`: `linear-gradient(135deg, #F59E0B 0%, #F97360 52%, #A78BFA 100%)` (filets de marque, anneau de la bulle cardiaque, soulignement actif)

### Bouton d'urgence & Sécurité (Spécification contractuelle)
- `--urgent-bg`: `#8B0000` (rouge profond, calme et immédiatement identifiable sans agressivité néon)
- `--urgent-bg-hover`: `#A30B0B`
- `--urgent-text`: `#FFE600` (jaune vif — contraste > 10.5:1 sur `#8B0000`)
- `--urgent-border`: `#FFE600` (`3px solid #FFE600`, contour parfaitement net)
- `--crisis-bg`: `#132030` (écran de désamorçage doux et numéros d'urgence : bleu nuit apaisant, jamais clignotant ni alarmiste)
- `--crisis-border`: `#60A5FA` (`2px solid #60A5FA`)
- `--success-border`: `#34D399` (`2px solid #34D399`, confirmation sobre)

### Contours & Focus (Accessibilité stricte)
- `--border-default`: `#475569` (`2px solid` sur toute carte ou zone structurante)
- `--border-interactive`: `#94A3B8` (`2px solid` sur tout bouton ou champ cliquable au repos)
- `--border-hover`: `#FFFFFF` (`2px solid #FFFFFF` au survol)
- `--focus-ring`: `3px solid #FFE600` avec `outline-offset: 3px` (focus clavier / lecteur d'écran immanquable)

## 3. Typographie & Rythme de lecture

- **Police principale** : `'Atkinson Hyperlegible', 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif` (priorité absolue à la différenciation des caractères et à la lisibilité rapide en état de stress).
- **Graisses autorisées** : `500` (corps), `600` (libellés, sous-titres), `700`–`800` (titres et boutons d'action). Interdiction des graisses fines (`< 400`).
- **Tailles minimales** :
  - Corps de texte : `1.125rem` (18 px), interligne `1.65`
  - Sous-titre vocal en direct (mode secours visuel) : `1.35rem` (21.6 px), `font-weight: 600`
  - Boutons principaux : `1.15rem` à `1.25rem`, `font-weight: 700`
  - Titres d'écran (`<h1>`) : `clamp(1.6rem, 4vw, 2.25rem)`, `font-weight: 800`, `letter-spacing: -0.01em`

## 4. Composants clés & Ergonomie

- **Cibles tactiles** : hauteur minimale `56px` (recommandée `64px` pour les actions principales et `72px` pour `URGENT • STOP STRESS`).
- **Rayons** : `16px` pour les boutons, `20px` pour les cartes, `9999px` pour les filtres pilules et la bulle de cohérence cardiaque.
- **Navigation supérieure fixe (compacte)** : Logo `logo-declic.jpg` + titre `DÉCLIC` à gauche ; deux boutons nets à droite : **Réglages Voix** (avec pastille d'état du moteur vocal actif) et **Aide / Numéros**.
- **Écran 1 — Accueil & Hub vocal** :
  1. Carte **Suivi Jour J** (si un défi est planifié : affichage du compte à rebours ; le jour J, bannière prioritaire avec passerelle directe vers `URGENT • STOP STRESS`).
  2. Grand bouton pleine largeur **`URGENT • STOP STRESS`** (fond `#8B0000`, texte `#FFE600`, bordure `3px solid #FFE600`, sous-texte clair « Redescendre la pression en 2 à 3 minutes »).
  3. Grand bouton pleine largeur **`Mode PLANIFICATION`** (contour net `#F59E0B`, « Préparer un défi à tête reposée »).
  4. Bouton vocal direct **`Parler maintenant (micro)`** + champ de secours texte immédiat (« Dis-moi en une phrase ce qui te préoccupe »).
- **Écran 2 — Mode URGENCE STRESS (Sas physiologique en 4 temps)** :
  - Indicateur d'étape clair (`1. Respiration` → `2. Ancrage corps` → `3. Calme mental` → `4. Exprimer à la voix`).
  - **Bulle de cohérence cardiaque** : anneau lumineux ambre/corail/violet qui se dilate fluidement sur **5,0 s** (« Inspire doucement… ») et se contracte sur **5,0 s** (« Expire lentement… »), minimum **6 cycles**, avec compteur numérique lisible (`Cycle 1 / 6`), bouton `+3 cycles`, contrôle `Pause / Reprendre` et repères sonores harmoniques désactivables.
  - Enchaînement fluide vers **Sophrologie flash** (pieds au sol, mâchoire, épaules), puis **Autohypnose douce** (volume mental qui baisse d'un cran), puis **Micro libre** pour orienter vers la Fiche Élan la plus pertinente.
- **Écran 3 — Mode PLANIFICATION & Fiche Élan** :
  - Barre de recherche vocale + saisie texte de secours.
  - Filtres pilules à contours nets : `Tout`, `Travail & enjeux`, `Regard des autres`, `Droit à l'erreur`, `Actualité`.
  - Sélecteur explicite de ton : **`Recul & cinéma`** / **`Essentiel & sobre`**.
  - **Fiche Élan** : barre de lecture audio dédiée (Lire tout / Pause / Arrêter / Relire la section), suivi visuel en direct du bloc en cours de lecture (mode secours visuel permanent), ordre strict :
    1. Validation émotionnelle
    2. Citation vérifiée & auteur
    3. Recul culturel (masqué si `Essentiel & sobre`)
    4. Coaching de réancrage (estime de soi)
    5. Question d'impulsion finale (action hors écran)
    6. Phrase de clôture d'autonomie
  - Bloc **Planifier mon Jour J** : choix de la date, enregistrement dans `localStorage`.
- **Écran 4 — Désamorçage doux (Niveau 2) & Numéros officiels** :
  - Aucune alarme rouge clignotante, aucune citation ni humour.
  - Niveau 2 : deux grands boutons nets :
    - `J'ai besoin de parler à quelqu'un tout de suite`
    - `Je cherche juste un accompagnement sur mon stress`
  - Écran Numéros officiels : cartes issues de `data/crisis_numbers.json` avec gros boutons `tel:` directs, horaires, gratuité, source officielle et date de vérification.
- **Tiroir / Modale — Réglages Voix (Exigence maximale de fluidité)** :
  - Choix du moteur vocal : **Voix Neurale Piper (Gratuite, fluide & hors ligne)**, **Voix Système (sélecteur explicite des voix `fr` installées avec priorité aux voix neurales/naturelles)**, ou **Voix IA Studio optionnelle (Gemini / OpenAI / ElevenLabs)**.
  - Bouton **Tester cette voix** (phrase d'aperçu avec pause naturelle).
  - Réglage indépendant du débit : **Urgence Stress** (`0.84` par défaut, plage `0.82–0.85` mise en valeur) et **Planification** (`0.94` par défaut, plage `0.92–0.95` mise en valeur).
  - Activation/désactivation des repères sonores harmoniques de respiration.
