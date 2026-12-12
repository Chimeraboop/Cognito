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

export type Source = 'link' | 'morelike' | 'category'
export interface Candidate { title: string; sources: Set<Source> }
export interface Suggestion extends PageInfo { score: number; kind: 'essential' | 'surprise'; sources: Source[] }
export interface SuggestionResult { theme: string; essentials: Suggestion[]; surprises: Suggestion[] }

const WEIGHTS: Record<Source, number> = { link: 1, morelike: 1.5, category: 1.2 }
// Titres peu utiles pour se cultiver : listes, dates, années.
const NOISE = [/^(liste|list) (des?|of)\b/i, /^\d{1,4}( av\. J\.-C\.| BC)?$/, /^\d{1,2} \p{L}+$/u, /\(homonymie\)|\(disambiguation\)/i]

export function isNoise(p: Pick<PageInfo, 'title' | 'isDisambiguation' | 'length'>, theme: string): boolean {
  if (p.isDisambiguation) return true
  if (p.length < 3000) return true // ébauches trop courtes
  if (p.title.toLowerCase() === theme.toLowerCase()) return true
  return NOISE.some((r) => r.test(p.title))
}

/** Classement pur (testable) : pertinence par signaux, popularité pour séparer incontournables / surprises. */
export function rank(theme: string, candidates: Map<string, Candidate>, infos: PageInfo[], perGroup = 12): SuggestionResult {
  const scored: Suggestion[] = []
  for (const info of infos) {
    const c = candidates.get(info.title)
    if (!c || isNoise(info, theme)) continue
    const relevance = [...c.sources].reduce((a, s) => a + WEIGHTS[s], 0)
    scored.push({ ...info, score: relevance, kind: 'essential', sources: [...c.sources] })
  }
  // Seuil de popularité : médiane des vues des candidats retenus.
  const views = scored.map((s) => s.pageviews).sort((a, b) => a - b)
  const median = views[Math.floor(views.length / 2)] ?? 0
  const byScore = (a: Suggestion, b: Suggestion) => b.score - a.score || b.pageviews - a.pageviews
  // Un lien isolé vers un sujet très populaire (ex. "Paris") est souvent hors sujet :
  // on exige au moins deux signaux, sauf s'il n'y a pas assez de résultats.
  const popular = scored.filter((s) => s.pageviews >= median)
  const strong = popular.filter((s) => s.score >= 1.5)
  const essentials = (strong.length >= 6 ? strong : popular).sort(byScore).slice(0, perGroup)
  const surprises = scored
    .filter((s) => s.pageviews < median && s.score >= 1.5) // doit rester pertinent
    .map((s) => ({ ...s, kind: 'surprise' as const }))
    .sort(byScore)
    .slice(0, perGroup)
  return { theme, essentials, surprises }
}

export async function suggest(lang: Lang, query: string): Promise<SuggestionResult | null> {
  const theme = await wiki.resolveTheme(lang, query)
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
  add(links, 'link')
  add(similar, 'morelike')
  const members = await Promise.all(cats.slice(0, 5).map((c) => wiki.categoryMembers(lang, c, 40)))
  for (const m of members) add(m.pages, 'category')

  const infos = await wiki.pageInfos(lang, [...candidates.keys()].slice(0, 300))
  // pageInfos suit les redirections : on rattache les titres finaux aux candidats.
  for (const i of infos) if (!candidates.has(i.title)) candidates.set(i.title, { title: i.title, sources: new Set(['link']) })
  return rank(theme, candidates, infos)
}
