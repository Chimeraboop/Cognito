/** Progression stockée localement (localStorage), sans compte. */
export interface ReadEntry { title: string; lang: string; theme: string; at: string }
/** Révision espacée (boîtes de Leitner) : `due` = date (AAAA-MM-JJ) où la question revient. */
export interface Review { box: number; due: string }
export interface Progress { read: ReadEntry[]; themes: string[]; days: string[]; reviews: Record<string, Review> }

const KEY = 'cognito.progress.v1'
const empty = (): Progress => ({ read: [], themes: [], days: [], reviews: {} })

export function load(): Progress {
  try { return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return empty() }
}
function save(p: Progress) { localStorage.setItem(KEY, JSON.stringify(p)) }

const day = (d: Date) => d.toISOString().slice(0, 10)
const today = () => day(new Date())

export function markRead(title: string, lang: string, theme: string): Progress {
  const p = load()
  if (!p.read.some((r) => r.title === title && r.lang === lang)) p.read.push({ title, lang, theme, at: new Date().toISOString() })
  if (!p.themes.includes(theme)) p.themes.push(theme)
  if (!p.days.includes(today())) p.days.push(today())
  save(p)
  return p
}

/** Série de jours consécutifs se terminant aujourd'hui ou hier. */
export function streak(days: string[], now = new Date()): number {
  const set = new Set(days)
  const d = new Date(now)
  if (!set.has(day(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (set.has(day(d))) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export type Level = 'curious' | 'connoisseur' | 'expert'
/** Niveau d'un thème selon le nombre d'articles lus. */
export function level(n: number): Level | undefined {
  return n >= 25 ? 'expert' : n >= 10 ? 'connoisseur' : n >= 3 ? 'curious' : undefined
}

/** Nombre d'articles lus par thème, du plus lu au moins lu. */
export function themeCounts(read: ReadEntry[]): [string, number][] {
  const m = new Map<string, number>()
  for (const r of read) m.set(r.theme, (m.get(r.theme) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1])
}

/** Juste : la question revient dans 1, 2, 4, 8… jours. Faux : elle revient demain et repart à zéro. */
export function nextReview(prev: Review | undefined, ok: boolean, now = new Date()): Review {
  const box = ok ? (prev?.box ?? 0) + 1 : 0
  const d = new Date(now)
  d.setDate(d.getDate() + (ok ? 2 ** (box - 1) : 1))
  return { box, due: day(d) }
}

export function recordAnswer(id: string, ok: boolean): Progress {
  const p = load()
  p.reviews[id] = nextReview(p.reviews[id], ok)
  save(p)
  return p
}

export const dueIds = (reviews: Record<string, Review>, now = new Date()) =>
  Object.keys(reviews).filter((id) => reviews[id].due <= day(now))

export const exportProgress = () => JSON.stringify(load(), null, 2)

/** Fusionne une progression exportée avec celle-ci (rien n'est perdu d'un côté ni de l'autre). */
export function importProgress(json: string): Progress {
  const inc = JSON.parse(json)
  if (!Array.isArray(inc?.read) || !Array.isArray(inc.themes) || !Array.isArray(inc.days) || typeof inc.reviews !== 'object')
    throw new Error('Fichier de progression invalide')
  const p = load()
  for (const r of inc.read) if (!p.read.some((x) => x.title === r.title && x.lang === r.lang)) p.read.push(r)
  p.themes = [...new Set([...p.themes, ...inc.themes])]
  p.days = [...new Set([...p.days, ...inc.days])].sort()
  p.reviews = { ...inc.reviews, ...p.reviews }
  save(p)
  return p
}
