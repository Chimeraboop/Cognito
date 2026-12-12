# Cognito

**Se cultiver sur n'importe quel thème.** Tu tapes un sujet (« dinosaures », « Rome antique », « jazz »…) et Cognito te propose des articles Wikipédia précis à découvrir : les incontournables (le T. rex, le Diplodocus) et des surprises auxquelles on ne pense pas (les clades, les Ornithischiens…). Les articles se lisent directement dans l'app, en français ou en anglais.

> Projet en cours de développement. Voir la [feuille de route](docs/ROADMAP.md).

## Fonctionnalités

- Thème libre, suggestions classées en **Incontournables** et **Surprises**
- Lecture des articles dans l'app, liens internes cliquables
- Français et anglais
- Progression locale (articles lus, thèmes explorés, série de jours), sans compte
- Installable comme application (PWA) sur téléphone, PC et Mac ; articles déjà lus disponibles hors ligne

## Démarrer

Prérequis : Node.js 22 ou plus.

```bash
npm install
npm run dev      # serveur local sur http://localhost:5173
npm test         # tests
npm run build    # version de production dans dist/
```

## Stack

| Besoin | Choix | Pourquoi |
|---|---|---|
| Interface | React + TypeScript + Vite | Libre, très répandu, rapide à développer |
| Téléphone | PWA (vite-plugin-pwa) | S'installe depuis le navigateur sur iOS et Android, sans store |
| PC et Mac | PWA installable, puis [Tauri](https://tauri.app) en option | Tauri produit de vraies apps légères (.exe, .dmg) à partir du même code |
| Contenu | API publiques de Wikipédia et Wikidata | Gratuites, sans clé, fiables |
| Hébergement | Statique (GitHub Pages, Netlify, Cloudflare Pages…) | Aucun serveur à maintenir, gratuit |

Détails techniques et moteur de suggestions : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Contenu et licences

Les textes viennent de Wikipédia (licence [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr)) ; chaque article affiche sa source et un lien vers l'original. La licence du code reste à choisir avant de rendre le dépôt public.
