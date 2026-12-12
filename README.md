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

App de bureau (support principal) : il faut en plus [Rust](https://rustup.rs) et, sous Windows, les Build Tools C++ de Visual Studio.

```bash
npm run tauri dev    # lance l'app de bureau en mode développement
npm run tauri build  # installeurs dans src-tauri/target/release/bundle/
```

## Stack

| Besoin | Choix | Pourquoi |
|---|---|---|
| Interface | React + TypeScript + Vite | Libre, très répandu, rapide à développer |
| Téléphone | PWA (vite-plugin-pwa) | S'installe depuis le navigateur sur iOS et Android, sans store |
| PC et Mac (support principal) | [Tauri](https://tauri.app) | Vraies apps légères (.exe, .msi, .dmg) à partir du même code |
| Contenu | API publiques de Wikipédia et Wikidata | Gratuites, sans clé, fiables |
| Hébergement | Statique (GitHub Pages, Netlify, Cloudflare Pages…) | Aucun serveur à maintenir, gratuit |

Site de présentation : dossier [site/](site/) (HTML statique, hébergé sur Vercel). Releases : pousser un tag `v*` lance [release.yml](.github/workflows/release.yml), qui publie les installeurs Windows et Mac.

Détails techniques et moteur de suggestions : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Contenu et licences

Les textes viennent de Wikipédia (licence [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr)) ; chaque article affiche sa source et un lien vers l'original. La licence du code reste à choisir avant de rendre le dépôt public.
