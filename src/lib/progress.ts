/** Progression stockée localement (localStorage), sans compte. */
export interface ReadEntry { title: string; lang: string; theme: string; at: string }
export interface Progress { read: ReadEntry[]; themes: string[]; days: string[] }

const KEY = 'cognito.progress.v1'
const empty: Progress = { read: [], themes: [], days: [] }

export function load(): Progress {
  try { return { ...empty, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { ...empty } }
}
function save(p: Progress) { localStorage.setItem(KEY, JSON.stringify(p)) }

const today = () => new Date().toISOString().slice(0, 10)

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
  if (!set.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1)
  let n = 0
  while (set.has(d.toISOString().slice(0, 10))) { n++; d.setDate(d.getDate() - 1) }
  return n
}
