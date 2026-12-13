/**
 * Moteur de suggestions sans IA.
 *
 * À partir d'un thème libre, on réunit des candidats depuis plusieurs signaux
 * de la structure de Wikipédia, puis on les classe :
 *   - liens sortants de l'article du thème   -> ce dont le thème parle
 *   - "morelike" (CirrusSearch)              -> articles au contenu proche
 *   - catégories et sous-catégories          -> voisins et angles inattendus
 * Un candidat cité par plusieurs signaux est pertinent. Parmi les pertinents,
 * les très consultés sont les "incontournables", les peu consultés sont les "surprises".
 */
import * as wiki from './wiki'
import type { Lang, PageInfo } from './wiki'
import { aiKey, offTopic } from './ai'

export type Source = 'link' | 'backlink' | 'morelike' | 'category'
export interface Candidate { title: string; sources: Set<Source> }
export interface Suggestion extends PageInfo { score: number; kind: 'essential' | 'surprise'; sources: Source[] }
/** `others` : autres articles possibles pour la recherche, si le thème choisi n'est pas le bon. */
export interface SuggestionResult { theme: string; essentials: Suggestion[]; surprises: Suggestion[]; others?: string[] }

// Lien réciproque : le candidat parle lui aussi du thème, bien plus sûr qu'un lien de passage.
const WEIGHTS: Record<Source, number> = { link: 1, backlink: 1.5, morelike: 1.5, category: 1.2 }
// Titres peu utiles pour se cultiver : listes, dates, années.
const NOISE = [/^(liste|list|outline|index|glossary|glossaire) (des?|du|of)\b/i, /^\d{1,4}( av\. J\.-C\.| BC)?$/, /^\d{1,2} \p{L}+$/u, /\(homonymie\)|\(disambiguation\)/i]

export function isNoise(p: Pick<PageInfo, 'title' | 'isDisambiguation' | 'length'>, theme: string): boolean {
  if (p.isDisambiguation) return true
  if (p.length < 3000) return true // ébauches trop courtes
  if (p.title.toLowerCase() === theme.toLowerCase()) return true
  return NOISE.some((r) => r.test(p.title))
}

const score = (c: Pick<Candidate, 'sources'>) => [...c.sources].reduce((a, s) => a + WEIGHTS[s], 0)
// Départage stable des ex æquo, pour ne pas garder seulement le début de l'alphabet.
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 0)

/** Candidats dont on demande les détails : les mieux reliés au thème (deux signaux passent avant un seul).
 * Chaque titre coûte une part de requête : au-delà de `max`, on gagne surtout de l'attente. */
export function shortlist(candidates: Map<string, Candidate>, max = 150): string[] {
  return [...candidates.values()]
    .sort((a, b) => score(b) - score(a) || hash(a.title) - hash(b.title))
    .slice(0, max)
    .map((c) => c.title)
}

/** Classement pur (testable) : pertinence par signaux, popularité pour séparer incontournables / surprises. */
export function rank(theme: string, candidates: Map<string, Candidate>, infos: PageInfo[], perGroup = 12): SuggestionResult {
  const scored: Suggestion[] = []
  const themeViews = infos.find((i) => i.title === theme)?.pageviews ?? Infinity
  for (const info of infos) {
    const c = candidates.get(info.title)
    // Plusieurs redirections peuvent mener à la même page : on ne la garde qu'une fois.
    if (!c || isNoise(info, theme) || scored.some((s) => s.title === info.title)) continue
    // Sujet bien plus connu que le thème et relié seulement par des liens (ex. « Japon » pour « Volcan ») : trop général.
    if (!c.sources.has('morelike') && !c.sources.has('category') && info.pageviews > 3 * themeViews) continue
    scored.push({ ...info, score: score(c), kind: 'essential', sources: [...c.sources] })
  }
  // Popularité : la moitié la plus consultée d'un côté, l'autre de l'autre. Les ex æquo du milieu restent
  // ensemble, sauf à zéro (vues manquantes), sinon il n'y aurait plus de surprises.
  const byViews = [...scored].sort((a, b) => b.pageviews - a.pageviews)
  const cut = byViews[Math.ceil(byViews.length / 2) - 1]?.pageviews ?? 0
  const half = cut > 0 ? byViews.filter((s) => s.pageviews >= cut).length : Math.ceil(byViews.length / 2)
  const byScore = (a: Suggestion, b: Suggestion) => b.score - a.score || b.pageviews - a.pageviews
  // Un lien isolé vers un sujet très populaire (ex. "Paris") est souvent hors sujet :
  // on exige au moins deux signaux (simple lien, article « proche » ou même catégorie ne suffisent pas seuls),
  // sauf s'il n'y a presque rien : mieux vaut peu d'incontournables que des hors-sujet.
  // Un lien réciproque seul vient souvent d'un bandeau de navigation commun (« Écologie » pour « Mycologie ») :
  // il faut aussi un contenu proche ou la catégorie du thème.
  const sure = (s: Suggestion) => s.sources.length >= 2 && (s.sources.includes('morelike') || s.sources.includes('category'))
  const popular = byViews.slice(0, half)
  const strong = popular.filter(sure)
  const essentials = (strong.length >= 3 ? strong : popular).sort(byScore).slice(0, perGroup)
  const surprises = byViews.slice(half)
    .filter(sure) // doit rester pertinent
    .map((s) => ({ ...s, kind: 'surprise' as const }))
    .sort(byScore)
    .slice(0, perGroup)
  return { theme, essentials, surprises }
}

/** `exact` : la requête est déjà un titre d'article (choisi dans la saisie semi-automatique ou les autres pistes). */
export async function suggest(lang: Lang, query: string, exact = false): Promise<SuggestionResult | null> {
  const found = exact ? [query] : await wiki.searchThemes(lang, query)
  const theme = found[0]
  if (!theme) return null

  const candidates = new Map<string, Candidate>()
  const add = (titles: string[], source: Source) => {
    for (const t of titles) {
      const c = candidates.get(t) ?? { title: t, sources: new Set<Source>() }
      c.sources.add(source)
      candidates.set(t, c)
    }
  }

  const [links, similar, cats] = await Promise.all([
    wiki.outgoingLinks(lang, theme),
    wiki.moreLike(lang, theme),
    wiki.categories(lang, theme),
  ])
  add([...links.keys()], 'link')
  add([...links.keys()].filter((t) => links.get(t)), 'backlink')
  add(similar, 'morelike')
  // Seules les catégories du thème lui-même (« Catégorie:Mycologie ») donnent des sous-sujets ; les autres
  // (« Discipline de la biologie ») donnent des sujets voisins, hors thème.
  const own = cats.filter((c) => c.toLowerCase().includes(theme.replace(/ \(.*\)$/, '').toLowerCase()))
  const members = await Promise.all(own.slice(0, 5).map((c) => wiki.categoryMembers(lang, c, 200)))
  // Les membres arrivent par ordre alphabétique : une petite catégorie apporte tous ses membres,
  // une grande sert seulement à confirmer les candidats déjà trouvés (sinon que des A à C).
  for (const m of members) add(m.pages.length <= 50 ? m.pages : m.pages.filter((p) => candidates.has(p)), 'category')

  const infos = await wiki.pageInfos(lang, [theme, ...shortlist(candidates)], true)
  // pageInfos suit les redirections : on rattache les titres finaux aux candidats.
  for (const i of infos) if (!candidates.has(i.title)) candidates.set(i.title, { title: i.title, sources: new Set(['link']) })
  const r = rank(theme, candidates, infos, 18)
  // Avec l'IA : on écarte les sujets hors thème, puis on garde 12 de chaque. Sans IA ou en cas d'erreur : tels quels.
  const drop = aiKey() ? await offTopic(theme, [...r.essentials, ...r.surprises]).catch(() => new Set<string>()) : new Set<string>()
  const keep = (l: Suggestion[]) => l.filter((s) => !drop.has(s.title)).slice(0, 12)
  return { theme, essentials: keep(r.essentials), surprises: keep(r.surprises), others: found.slice(1) }
}
