# DÉCLIC — Estime de soi • Audio & Coaching

Application web progressive (PWA) en mode sombre à fort contraste, conçue pour renforcer l'estime de soi face aux situations stressantes du quotidien ou de l'actualité, avec un guidage vocal français fluide et naturel.

## Fonctionnalités principales

- **Mode URGENCE STRESS** (`URGENT • STOP STRESS`) : sas physiologique en 4 temps — cohérence cardiaque guidée (5 s inspiration / 5 s expiration, 6 cycles minimum), sophrologie flash, autohypnose douce, puis explication vocale libre pour orienter vers la Fiche Élan la plus proche.
- **Mode PLANIFICATION** : filtres par familles (`Tout`, `Travail & enjeux`, `Regard des autres`, `Droit à l'erreur`, `Actualité`), recherche vocale + secours texte, bascule de ton `Recul & cinéma` / `Essentiel & sobre`, Fiches Élan structurées avec phrase de clôture d'autonomie, et suivi local du Jour J (`localStorage`) avec passerelle automatique vers `URGENT • STOP STRESS` le jour venu.
- **Moteur vocal fluide et naturel** (`js/voice.js`) :
  - Voix neurales françaises gratuites et hors ligne **Piper VITS** (`@diffusionstudio/vits-web`) avec pré-synthèse en pipeline entre phrases.
  - Sélecteur explicite des voix françaises installées sur l'appareil (Web Speech API) donnant la priorité aux voix neurales / naturelles, avec détection des anciennes voix synthétiques.
  - Option Voix IA Studio (Gemini TTS, OpenAI `gpt-4o-mini-tts`, ElevenLabs) avec clé stockée uniquement en local.
  - Interprétation native des marqueurs `[pause 1s]` / `[pause 2s]` via `setTimeout`, débits distincts par mode (**0.84×** en Urgence Stress, **0.94×** en Planification) et secours visuel en direct permanent.
- **Protocole de détection critique hybride** (`js/crisis-detector.js`) : détection à 2 niveaux (détection explicite grave → numéros officiels directs ; tournure ambiguë/implicite → écran calme de désamorçage doux à 2 boutons) avec filtre anti faux positifs et veille hebdomadaire des numéros officiels (`data/crisis_numbers.json`).
- **Design System Google Stitch** : tokens et maquettes documentés dans [`DESIGN.md`](./DESIGN.md) et [`docs/stitch/`](./docs/stitch/).

## Vérification & scripts locaux

```bash
# Contrôle qualité strict de data/citations.json
node scripts/validate_citations.mjs --strict

# Veille des numéros officiels (simulation sans écriture)
node scripts/update_crisis_numbers.mjs --dry-run

# Suite complète de tests automatisés
node --test tests/*.test.mjs
```
