/** Quiz générés sans IA à partir des articles lus (descriptions, images, dates Wikidata). */
// 'ai' : question de compréhension écrite par Gemini ; son title est la bonne réponse.
export type Kind = 'desc' | 'image' | 'oldest' | 'ai'
export interface Fact { title: string; theme: string; description?: string; thumbnail?: string; year?: number }
export interface Question { id: string; kind: Kind; title: string; prompt?: string; image?: string; choices: string[] }

export const shuffle = <T,>(a: T[], rand: () => number) => {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] }
  return b
}

/** Une question sur `target`, avec 3 leurres pris de préférence dans le même thème. */
export function makeQuestion(kind: Kind, target: Fact, facts: Fact[], lang: string, rand = Math.random): Question | null {
  let others = facts.filter((f) => f.title !== target.title)
  let prompt: string | undefined, image: string | undefined
  if (kind === 'desc') {
    const d = target.description
    if (!d || d.toLowerCase().includes(target.title.toLowerCase())) return null
    prompt = d
    others = others.filter((f) => f.description !== d)
  } else if (kind === 'image') {
    if (!target.thumbnail) return null
    image = target.thumbnail
  } else {
    if (target.year === undefined) return null
    others = others.filter((f) => f.year !== undefined && f.year > target.year!)
  }
  const sameTheme = others.filter((f) => f.theme === target.theme)
  const pool = sameTheme.length >= 3 ? sameTheme : others
  if (pool.length < 3) return null
  const choices = shuffle([target, ...shuffle(pool, rand).slice(0, 3)].map((f) => f.title), rand)
  return { id: `${lang}|${kind}|${target.title}`, kind, title: target.title, prompt, image, choices }
}

/** Les questions à réviser d'abord, puis de nouvelles questions au hasard. */
export function buildQuiz(facts: Fact[], lang: string, due: string[], rand = Math.random, n = 5): Question[] {
  const byTitle = new Map(facts.map((f) => [f.title, f]))
  const out: Question[] = []
  const seen = new Set<string>()
  const add = (q: Question | null) => { if (q && !seen.has(q.title) && out.length < n) { seen.add(q.title); out.push(q) } }
  for (const id of due) {
    const [l, kind, title] = id.split('|')
    const f = byTitle.get(title)
    if (l === lang && f) add(makeQuestion(kind as Kind, f, facts, lang, rand))
  }
  const kinds: Kind[] = ['desc', 'image', 'oldest']
  for (const f of shuffle(facts, rand)) add(makeQuestion(kinds[Math.floor(rand() * 3)], f, facts, lang, rand) ?? makeQuestion('desc', f, facts, lang, rand))
  return out
}
