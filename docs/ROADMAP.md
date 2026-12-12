# Feuille de route

## Phase 0 · Socle ✅
- Dépôt, stack React + TypeScript + Vite, PWA
- Client Wikipédia FR/EN, moteur de suggestions v1, lecteur d'article
- Progression locale de base (articles lus, thèmes, série de jours)
- Tests et intégration continue

## Phase 1 · Découverte de qualité
- Tester le moteur sur ~30 thèmes variés (dinosaures, volcans, Rome antique, jazz, échecs…) et ajuster les poids
- Filtre Wikidata : garder les candidats qui partagent une classe (P31/P279) avec le thème
- Thèmes larges : proposer des sous-thèmes ; thèmes pointus : élargir
- Écran d'accueil avec des thèmes suggérés pour ceux qui ne savent pas par où commencer
- « Encore ! » : charger d'autres suggestions ; chaque suggestion peut devenir un nouveau thème
- Logo et identité visuelle (fil séparé), puis palette définitive

## Phase 2 · Progression et quiz (en cours)
Tout reste en local, sans compte.
- **Carte de connaissances** : chaque thème exploré devient une « constellation » qui s'allume à mesure qu'on lit
- ✅ **Niveaux par thème** : Curieux (3 articles) → Connaisseur (10) → Expert (25, dont des surprises)
- ✅ **Quiz après lecture**, générés sans IA à partir de Wikipédia et Wikidata :
  - « Quel article correspond à cette description ? » (description courte + 3 leurres du même thème)
  - « Qui est le plus ancien / le plus grand ? » à partir des propriétés Wikidata (dates, tailles, lieux)
  - Image mystère : une image Wikimedia Commons, retrouver le sujet
- ✅ **Révision espacée** : les questions ratées reviennent quelques jours plus tard
- Série de jours, badges discrets, « fait du jour »
- Export / import de la progression (fichier) pour changer d'appareil

## Phase 3 · Autres sources fiables
Toutes gratuites et sans clé, sauf mention :
- **Wikimedia Commons** : images et cartes
- **Wikidata** : faits structurés (dates, lieux, classifications)
- **Wiktionnaire** : définitions des mots difficiles
- **Vikidia** (FR) : version plus simple pour les plus jeunes
- **GBIF** et **iNaturalist** : espèces animales et végétales
- **NASA Image Library** : espace
- **The Met Open Access** : art
- **Gallica (BnF)** : documents historiques
- **OpenAlex** : articles scientifiques pour aller plus loin

## Phase 4 · Distribution
- Hébergement statique (GitHub Pages ou Cloudflare Pages) avec domaine éventuel
- Apps PC et Mac avec Tauri (Windows .exe/.msi, macOS .dmg) depuis le même code
- Choix de la licence du code, puis passage du dépôt en public

## Plus tard (si besoin)
- Comptes et synchronisation entre appareils
- Autres langues
