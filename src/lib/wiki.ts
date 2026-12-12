/**
 * Client minimal pour les API publiques de Wikipédia (aucune clé requise).
 * - Action API  : https://{lang}.wikipedia.org/w/api.php  (origin=* pour le CORS)
 * - REST API    : https://{lang}.wikipedia.org/api/rest_v1/ (résumés, HTML Parsoid)
 */
export type Lang = 'fr' | 'en'

export interface PageInfo {
  title: string
  description?: string
  pageviews: number
  length: number
  wikidataId?: string
  isDisambiguation: boolean
  thumbnail?: string
}

export interface Summary {
  title: string
  description?: string
  extract: string
  thumbnail?: string
  url: string
}

const actionUrl = (lang: Lang) => `https://${lang}.wikipedia.org/w/api.php`
const restUrl = (lang: Lang) => `https://${lang}.wikipedia.org/api/rest_v1`

export async function action<T = any>(lang: Lang, params: Record<string, string | number>): Promise<T> {
  const qs = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*' })
  for (const [k, v] of Object.entries(params)) qs.set(k, String(v))
  const res = await fetch(`${actionUrl(lang)}?${qs}`)
  if (!res.ok) throw new Error(`Wikipedia ${res.status}`)
  return res.json()
}

/** Trouve l'article qui correspond le mieux à un thème libre ("dinosaures" -> "Dinosaure"). */
export async function resolveTheme(lang: Lang, query: string): Promise<string | null> {
  const data = await action(lang, {
    action: 'query', list: 'search', srsearch: query, srlimit: 1, srnamespace: 0,
  })
  return data.query?.search?.[0]?.title ?? null
}

/** Liens sortants de l'article (sujets dont l'article parle). */
export async function outgoingLinks(lang: Lang, title: string, limit = 200): Promise<string[]> {
  const data = await action(lang, {
    action: 'query', prop: 'links', titles: title, plnamespace: 0, pllimit: limit, redirects: 1,
  })
  return data.query?.pages?.[0]?.links?.map((l: { title: string }) => l.title) ?? []
}

/** Catégories visibles de l'article (les catégories de maintenance sont cachées). */
export async function categories(lang: Lang, title: string): Promise<string[]> {
  const data = await action(lang, {
    action: 'query', prop: 'categories', titles: title, clshow: '!hidden', cllimit: 50, redirects: 1,
  })
  return data.query?.pages?.[0]?.categories?.map((c: { title: string }) => c.title) ?? []
}

/** Pages et sous-catégories d'une catégorie. */
export async function categoryMembers(lang: Lang, category: string, limit = 50) {
  const data = await action(lang, {
    action: 'query', list: 'categorymembers', cmtitle: category, cmtype: 'page|subcat', cmlimit: limit,
  })
  const members: { title: string; ns: number }[] = data.query?.categorymembers ?? []
  return {
    pages: members.filter((m) => m.ns === 0).map((m) => m.title),
    subcats: members.filter((m) => m.ns === 14).map((m) => m.title),
  }
}

/** Articles "proches" selon le moteur de recherche de Wikipédia (CirrusSearch morelike). */
export async function moreLike(lang: Lang, title: string, limit = 30): Promise<string[]> {
  const data = await action(lang, {
    action: 'query', list: 'search', srsearch: `morelike:${title}`, srlimit: limit, srnamespace: 0,
  })
  return data.query?.search?.map((s: { title: string }) => s.title) ?? []
}

/** Métadonnées par lots de 50 : vues sur 60 jours, longueur, Wikidata, homonymie, description. */
export async function pageInfos(lang: Lang, titles: string[]): Promise<PageInfo[]> {
  const out: PageInfo[] = []
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50)
    const data = await action(lang, {
      action: 'query', titles: batch.join('|'), redirects: 1,
      prop: 'pageviews|info|pageprops|description|pageimages',
      ppprop: 'wikibase_item|disambiguation', piprop: 'thumbnail', pithumbsize: 320,
    })
    for (const p of data.query?.pages ?? []) {
      if (p.missing) continue
      const views = Object.values(p.pageviews ?? {}).reduce<number>((a, v) => a + (Number(v) || 0), 0)
      out.push({
        title: p.title,
        description: p.description,
        pageviews: views,
        length: p.length ?? 0,
        wikidataId: p.pageprops?.wikibase_item,
        isDisambiguation: p.pageprops?.disambiguation !== undefined,
        thumbnail: p.thumbnail?.source,
      })
    }
  }
  return out
}

export async function summary(lang: Lang, title: string): Promise<Summary> {
  const res = await fetch(`${restUrl(lang)}/page/summary/${encodeURIComponent(title)}`)
  if (!res.ok) throw new Error(`Wikipedia ${res.status}`)
  const s = await res.json()
  return {
    title: s.title,
    description: s.description,
    extract: s.extract,
    thumbnail: s.thumbnail?.source,
    url: s.content_urls?.desktop?.page,
  }
}

/** HTML complet de l'article (Parsoid), à nettoyer avant affichage. */
export async function articleHtml(lang: Lang, title: string): Promise<string> {
  const res = await fetch(`${restUrl(lang)}/page/html/${encodeURIComponent(title)}`)
  if (!res.ok) throw new Error(`Wikipedia ${res.status}`)
  return res.text()
}

/** Dates Wikidata utiles pour comparer : naissance, création, début, publication, découverte, date. */
const DATE_PROPS = ['P569', 'P571', 'P580', 'P577', 'P575', 'P585']

/** Année de la première date trouvée dans les déclarations Wikidata ("+1879-03-14T00:00:00Z" -> 1879). */
export function yearOf(claims: Record<string, any[]> = {}): number | undefined {
  for (const p of DATE_PROPS) {
    const time = claims[p]?.[0]?.mainsnak?.datavalue?.value?.time
    if (time) return parseInt(time, 10)
  }
}

/** Années par identifiant Wikidata (lots de 50). */
export async function wikidataYears(ids: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {}
  for (let i = 0; i < ids.length; i += 50) {
    const qs = new URLSearchParams({ action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props: 'claims', format: 'json', origin: '*' })
    const res = await fetch(`https://www.wikidata.org/w/api.php?${qs}`)
    if (!res.ok) throw new Error(`Wikidata ${res.status}`)
    const data = await res.json()
    for (const [id, e] of Object.entries<any>(data.entities ?? {})) {
      const y = yearOf(e.claims)
      if (y !== undefined) out[id] = y
    }
  }
  return out
}

export interface DayEvent { year: number; text: string; titles: string[] }

/** « Un jour comme aujourd'hui » : événements du jour avec l'article principal de chacun. */
export async function onThisDay(lang: Lang, d = new Date()): Promise<DayEvent[]> {
  const mm = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0')
  const res = await fetch(`https://api.wikimedia.org/feed/v1/wikipedia/${lang}/onthisday/events/${mm}/${dd}`)
  if (!res.ok) throw new Error(`Wikipedia ${res.status}`)
  const data = await res.json()
  return (data.events ?? []).filter((e: any) => e.pages?.[0]).map((e: any) => ({ year: e.year, text: e.text, titles: e.pages.slice(0, 3).map((p: any) => p.titles.normalized) }))
}
