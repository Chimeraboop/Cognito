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
  let res = await fetch(`${actionUrl(lang)}?${qs}`)
  if (res.status === 429) { // trop de requêtes : on attend une seconde et on réessaie une fois
    await new Promise((r) => setTimeout(r, 1000))
    res = await fetch(`${actionUrl(lang)}?${qs}`)
  }
  if (!res.ok) throw new Error(`Wikipedia ${res.status}`)
  const data = await res.json()
  if (data.error) throw new Error(`Wikipedia ${data.error.code}`) // ex. limite de débit, renvoyée avec un statut 200
  return data
}

/** Articles qui correspondent le mieux à un thème libre, du plus probable au moins probable ("dinosaures" -> "Dinosaure", …). */
export async function searchThemes(lang: Lang, query: string, limit = 5): Promise<string[]> {
  const data = await action(lang, {
    action: 'query', list: 'search', srsearch: query, srlimit: limit, srnamespace: 0, srprop: '',
  })
  return data.query?.search?.map((s: { title: string }) => s.title) ?? []
}

/** Saisie semi-automatique : titres qui commencent comme la saisie, en tolérant les fautes de frappe ("dinosores" -> "Dinosauria"). */
export async function completions(lang: Lang, prefix: string, limit = 6): Promise<string[]> {
  const res = await fetch(`${actionUrl(lang)}?${new URLSearchParams({ action: 'opensearch', search: prefix, limit: String(limit), namespace: '0', redirects: 'resolve', format: 'json', origin: '*' })}`)
  if (!res.ok) return []
  const data = await res.json()
  return Array.isArray(data?.[1]) ? [...new Set<string>(data[1])] : []
}

/** Liens sortants de l'article (sujets dont l'article parle), avec pour chacun s'il renvoie vers l'article
 * (lien réciproque = sujet vraiment lié). L'API les rend par ordre alphabétique : on suit la continuation
 * pour ne pas garder que les A à C. */
export async function outgoingLinks(lang: Lang, title: string, max = 2500): Promise<Map<string, boolean>> {
  const out = new Map<string, boolean>()
  let cont: Record<string, string> = {}
  do {
    const data = await action(lang, {
      action: 'query', generator: 'links', titles: title, gplnamespace: 0, gpllimit: 'max', redirects: 1,
      prop: 'links', pltitles: title, pllimit: 'max', ...cont,
    })
    for (const p of data.query?.pages ?? []) if (!p.missing) out.set(p.title, out.get(p.title) || !!p.links?.length)
    cont = data.continue ?? {}
  } while ((cont.gplcontinue || cont.plcontinue) && out.size < max)
  return out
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

/** Lance `fn` sur chaque élément, `n` à la fois au plus (au-delà, Wikipédia répond 429). */
async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]) }))
}

const chunks = <T,>(a: T[], size: number) => Array.from({ length: Math.ceil(a.length / size) }, (_, i) => a.slice(i * size, i * size + size))

/** Vues sur 30 jours. Wikipédia ne calcule qu'une dizaine de pages hors cache par requête et renvoie
 * les autres en continuation (sans vues) : on fait donc des petits lots en parallèle, suivis jusqu'au bout. */
export async function pageviews(lang: Lang, titles: string[]): Promise<Map<string, number>> {
  const views = new Map<string, number>()
  await pool(chunks(titles, 10), 6, async (chunk) => {
    let cont: Record<string, string> = {}
    for (let k = 0; k < 4; k++) {
      const data = await action(lang, { action: 'query', titles: chunk.join('|'), redirects: 1, prop: 'pageviews', pvipdays: 30, ...cont })
      for (const p of data.query?.pages ?? []) {
        if (p.pageviews) views.set(p.title, Object.values(p.pageviews).reduce<number>((a, v) => a + (Number(v) || 0), 0))
      }
      if (!data.continue?.pvipcontinue) break
      cont = { pvipcontinue: data.continue.pvipcontinue }
    }
  })
  return views
}

/** Métadonnées par lots de 50 : longueur, Wikidata, homonymie, description, image ; avec `withViews`, les vues en plus. */
export async function pageInfos(lang: Lang, titles: string[], withViews = false): Promise<PageInfo[]> {
  const results: any[] = []
  const [views] = await Promise.all([
    withViews ? pageviews(lang, titles) : new Map<string, number>(),
    pool(chunks(titles, 50), 4, async (batch) => {
      results.push(await action(lang, {
        action: 'query', titles: batch.join('|'), redirects: 1, prop: 'info|pageprops|description|pageimages',
        ppprop: 'wikibase_item|disambiguation', piprop: 'thumbnail', pithumbsize: 320, pilimit: 50,
      }))
    }),
  ])
  return results.flatMap((data) => (data.query?.pages ?? []).filter((p: any) => !p.missing).map((p: any) => ({
    title: p.title,
    description: p.description,
    pageviews: views.get(p.title) ?? 0,
    length: p.length ?? 0,
    wikidataId: p.pageprops?.wikibase_item,
    isDisambiguation: p.pageprops?.disambiguation !== undefined,
    thumbnail: p.thumbnail?.source,
  })))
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
