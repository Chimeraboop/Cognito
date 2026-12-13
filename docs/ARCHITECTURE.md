# Architecture

## Vue d'ensemble

Cognito est une application **100 % côté client** : le navigateur interroge directement les API publiques de Wikipédia (CORS autorisé avec `origin=*`). Pas de serveur, pas de base de données, pas de compte. Les données personnelles (progression, quiz) restent dans le `localStorage` de l'appareil.

```
src/
  lib/wiki.ts       client Wikipédia (Action API + REST API)
  lib/suggest.ts    moteur de suggestions
  lib/progress.ts   progression locale, niveaux, révision espacée
  lib/quiz.ts       génération des quiz
  lib/i18n.ts       textes FR / EN
  components/Reader.tsx  lecteur d'article
  components/Quiz.tsx    écran de quiz
  components/ThemeSearch.tsx  champ du thème avec saisie semi-automatique
  App.tsx           écran d’accueil, suggestions et historique (Retour, Alt+←)
```

## Moteur de suggestions (sans IA)

Pour un thème libre :

1. **Résolution** : la recherche Wikipédia trouve l'article principal (« dinosaures » → *Dinosaure*).
2. **Collecte de candidats** depuis trois signaux :
   - les **liens** de l'article (ce dont le thème parle) ;
   - **`morelike:`** du moteur de recherche de Wikipédia (articles au contenu proche) ;
   - les **catégories** de l'article et leurs membres (voisins, sous-groupes).
3. **Métadonnées** par lots de 50 : vues sur 60 jours, longueur, description courte, identifiant Wikidata, image.
4. **Filtrage** : pages d'homonymie, listes, dates, ébauches trop courtes.
5. **Classement** :
   - *pertinence* = somme pondérée des signaux qui citent le candidat ;
   - *Incontournables* = pertinents et plus consultés que la médiane ;
   - *Surprises* = pertinents (au moins deux signaux) mais peu consultés : c'est là que sortent les « clades » et autres sujets inattendus.

La fonction `rank()` est pure et testée (`src/lib/suggest.test.ts`).

### Faut-il de l'IA ?

**Conclusion : non pour la V1.** La structure de Wikipédia (liens, catégories, similarité `morelike`) combinée à la popularité donne déjà des suggestions pertinentes et variées, sans coût, sans clé et sans envoyer les recherches à un tiers.

Les limites connues, et la réponse prévue sans IA :

| Limite | Réponse |
|---|---|
| Liens hors sujet (un article sur les dinosaures cite « Paris ») | Exiger plusieurs signaux ; plus tard, vérifier via Wikidata que le candidat partage une classe avec le thème |
| Thèmes très larges (« science ») | Proposer d'abord des sous-thèmes via les sous-catégories |
| Thèmes très pointus (peu de liens) | Remonter d'un niveau de catégorie |

On réévaluera après des tests réels sur une trentaine de thèmes. Si un cas reste mauvais, l'IA n'interviendrait qu'en **reclassement** optionnel des candidats déjà trouvés (jamais pour inventer du contenu).

## Quiz et progression (sans IA)

Les quiz portent sur les articles lus (dans la langue choisie, à partir de 4). Trois types, avec 3 leurres pris de préférence dans le même thème :
- **Description** : la description courte Wikipédia, retrouver l'article (écartée si elle contient le titre).
- **Image mystère** : l'image principale de l'article (Wikimedia Commons le plus souvent).
- **Le plus ancien** : première date Wikidata trouvée (naissance P569, création P571, début P580, publication P577…).

**Révision espacée** (boîtes de Leitner) : une bonne réponse fait revenir la question dans 1, 2, 4, 8… jours ; une erreur la fait revenir le lendemain. Les questions dues passent en premier.

**Niveaux par thème** : Curieux (3 articles), Connaisseur (10), Expert (25).

## Lecture des articles

`/api/rest_v1/page/html/{titre}` renvoie le HTML de l'article. On retire éditions, bandeaux et boîtes de navigation, on nettoie avec DOMPurify, puis les liens internes rouvrent l'article dans Cognito. Les pages lues sont mises en cache par le service worker pour la lecture hors ligne.

## Bonnes pratiques Wikimedia

- Requêtes groupées (50 titres par appel), pas de requêtes en parallèle massives.
- Mise en cache côté client.
- Attribution CC BY-SA affichée sur chaque article.
