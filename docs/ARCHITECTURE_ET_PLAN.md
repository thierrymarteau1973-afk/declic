# Architecture & Plan d'Implémentation — DÉCLIC (Estime de soi • Audio & Coaching)

**Date** : 22 décembre 2026  
**Dépôt GitHub** : `thierrymarteau1973-afk/declic` (PWA statique prête pour GitHub Pages)  
**Design System** : [`DESIGN.md`](../DESIGN.md) (format Google Stitch)

---

## 1. Vue d'ensemble de l'architecture

DÉCLIC est une **Progressive Web App (PWA) statique, 100 % locale pour les données personnelles (`localStorage`), fonctionnant hors ligne** grâce à un Service Worker dédié (`sw.js`), sans aucun traqueur ni serveur collectant les confidences de l'utilisateur.

```text
declic/
├── index.html                        # Coque applicative sémantique (mode sombre fort contraste)
├── manifest.webmanifest              # Manifeste PWA installable
├── sw.js                             # Cache hors ligne (App Shell + JSON + icônes)
├── .nojekyll                         # Déploiement direct GitHub Pages
├── logo-declic.jpg                   # Emblème spirale ascendante ambre/corail/violet
├── DESIGN.md                         # Design system officiel (compatible Google Stitch)
├── icons/                            # Icônes PWA (192, 512, maskable-512, apple-touch, favicon)
├── css/
│   └── styles.css                    # Design tokens + composants haute accessibilité
├── js/
│   ├── app.js                        # Orchestrateur d'écrans, états, parcours et accessibilité
│   ├── voice.js                      # Moteur vocal ultra-fluide multi-couches + [pause Ns] + Web Audio
│   ├── speech-input.js               # Dictée vocale Web Speech Recognition fr-FR + secours texte
│   ├── crisis-detector.js            # Protocole hybride 2 niveaux (explicite / implicite / anti faux positifs)
│   ├── matcher.js                    # Recherche sémantique locale fr-FR vers la Fiche Élan la plus proche
│   ├── breathing.js                  # Moteur de cohérence cardiaque 5s/5s (>= 6 cycles) + sas 4 étapes
│   └── storage.js                    # Persistance locale (voix, débits par mode, ton, suivi Jour J)
├── data/
│   ├── citations.json                # Fiches Élan vérifiées (schéma JSON strict)
│   └── crisis_numbers.json           # Numéros officiels français vérifiés et datés
├── scripts/
│   ├── validate_citations.mjs        # Contrôle qualité strict avant ajout dans citations.json
│   └── update_crisis_numbers.mjs     # Veille automatisée hebdomadaire des numéros officiels
├── tests/
│   ├── quality_and_watch.test.mjs    # Tests unitaires validateur + données vérifiées
│   └── core_logic.test.mjs           # Tests unitaires détecteur crise, parser vocal [pause Ns], matcher
└── .github/workflows/
    └── weekly-watch.yml              # Veille hebdomadaire automatisée des numéros et contrôle qualité
```

---

## 2. Exigence extrême sur la qualité vocale (`js/voice.js`)

Pour garantir des voix **fluides, chaleureuses, naturelles et sans coupure** sur Android, iOS, Windows et macOS :

1. **Architecture multi-couches avec bascule transparente** :
   - **Couche 1 — Voix neurales françaises gratuites & hors ligne (Piper VITS via `@diffusionstudio/vits-web`)** : modèles `fr_FR-siwis-medium` (féminine naturelle, par défaut), `fr_FR-upmc-medium`, `fr_FR-tom-medium` (masculine posée), `fr_FR-siwis-low` et `fr_FR-gilles-low`. **Pré-synthèse en pipeline** de la phrase `N+1` pendant la lecture de la phrase `N` pour supprimer les temps morts non voulus, cache audio LRU en mémoire et mise en cache OPFS persistante hors ligne.
   - **Couche 2 — Sélecteur explicite des voix système `fr` (Web Speech API)** : classement par score donnant la priorité absolue aux voix neurales/naturelles (Microsoft Vivienne / Denise / Henri / Rémy Natural, Apple Siri / Améliorée / Premium, Google Français Network), détection transparente des anciennes voix robotiques (ex. Hortense / eSpeak) avec recommandation claire, sauvegarde du choix dans `localStorage`.
   - **Couche 3 — Option Voix IA Studio** (facultative, clé API stockée uniquement en local) : Gemini 2.5 Flash TTS, OpenAI `gpt-4o-mini-tts` ou ElevenLabs Multilingual v2, avec consignes prosodiques calibrées pour la sophrologie et le coaching doux.
2. **Interprétation native des marqueurs `[pause 1s]`, `[pause 2s]`, `[pause Ns]`** :
   - Un parseur dédié transforme le texte en séquence structurée `{ type: 'speech', text } | { type: 'pause', ms }`.
   - Chaque pause explicite est exécutée via `setTimeout` annulable instantanément par jeton (`_speechToken`) ; les crochets ne sont jamais prononcés.
3. **Découpage fluide & normalisation française** :
   - Découpage en phrases courtes naturelles (≤ 145 caractères aux ponctuations fortes, sans hachage artificiel aux virgules) afin d'éviter les coupures Chrome Android (~15 s) et le garbage collection de `SpeechSynthesisUtterance`.
   - Normalisation orale (suppression des puces, tirets cadratins remplacés par respirations, unités et nombres prononcés naturellement).
4. **Débits distincts par mode (persistés dans `localStorage`)** :
   - **Mode Urgence Stress** : `0.84` par défaut (plage recommandée `0.82` à `0.85`).
   - **Mode Planification** : `0.94` par défaut (plage recommandée `0.92` à `0.95`).
   - Hauteur (`pitch`) maintenue entre `0.97` et `1.00` (avec `preservesPitch = true` sur les flux audio) pour éviter toute distorsion métallique.
5. **Mode de secours visuel permanent** :
   - Bandeau de sous-titres synchronisé affichant la phrase active en cours de lecture + mise en surbrillance de la section active de la Fiche Élan.
   - Fonctionnement intégral garanti même si `window.speechSynthesis` est absent, bloqué ou coupé.

---

## 3. Protocole de détection critique hybride (`js/crisis-detector.js`)

| Niveau | Déclencheur | Comportement exact |
| --- | --- | --- |
| **Niveau 0 (Normal)** | Stress quotidien, enjeux pros, regard des autres, erreur, actualité (incluant filtre anti faux positifs pour expressions figurées bénignes comme « cette réunion m'a tué de fatigue » ou « je meurs d'envie ») | Parcours Planification / Fiche Élan classique |
| **Niveau 2 (Ambigu / Implicite)** | Épuisement total, sentiment d'être inutile ou un fardeau, ne plus voir d'issue, pressions répétées, isolement profond | **Écran de désamorçage calme** (aucune alarme brutale, aucune citation ni humour) avec 2 boutons explicites : « J'ai besoin de parler à quelqu'un tout de suite » → Numéros officiels, ou « Je cherche juste un accompagnement sur mon stress » → Mode `Essentiel & sobre` |
| **Niveau 1 Critique (Explicite grave)** | Idées suicidaires, envie d'en finir, automutilation, harcèlement grave avéré, violence / danger immédiat | **Interruption immédiate** du parcours classique (zéro citation, zéro humour), message vocal sobre et chaleureux, affichage direct des boutons `tel:` issus de `data/crisis_numbers.json` |

---

## 4. Pipeline Google Stitch → PWA

1. Rédaction de `DESIGN.md` (terminé).
2. Création du projet sur Google Stitch MCP (`https://stitch.googleapis.com/mcp`), import de `DESIGN.md` (`upload_design_md`) et génération des 3 écrans clés (`Accueil`, `Urgence Stress`, `Planification & Fiche Élan`) en `MOBILE` + adaptation responsive `DESKTOP`.
3. Intégration des maquettes Stitch validées dans `index.html` et `css/styles.css` avec contrôle de contraste WCAG AAA, câblage de tous les modules JS, tests unitaires et vérification réelle dans le navigateur.

---

## 5. Stratégie de tests & validation finale

- **Tests automatisés Node (`node --test`)** :
  - Validation stricte de `data/citations.json` et `data/crisis_numbers.json`.
  - Rejet prouvé des fiches non conformes (injonctions culpabilisantes, absence de validation, actualité anxiogène hors cercle d'influence, moquerie).
  - Tests du détecteur critique hybride (cas critiques explicites, cas implicites niveau 2, expressions courantes non critiques sans faux positif).
  - Tests du parseur vocal `[pause 1s]` / `[pause 2s]` et du découpage de phrases.
  - Tests du moteur de recherche sémantique français (`matcher.js`).
- **Tests réels navigateur** : lancement d'un serveur local, inspection visuelle et interactive complète (Accueil, Urgence Stress + bulle 5s/5s, Planification + filtres + bascule `Recul & cinéma` / `Essentiel & sobre` + suivi Jour J + détection critique niveau 1 & 2 + tiroir Réglages Voix).
