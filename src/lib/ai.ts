/**
 * IA optionnelle avec Gemini (Google AI Studio). Sans clé, l'app fonctionne sans IA.
 * La clé reste sur l'appareil (localStorage) et n'est envoyée qu'à l'API Gemini.
 */
import type { Lang } from './wiki'

const KEY = 'cognito.gemini'
// Flash-Lite : le modèle stable le plus rapide et le moins cher, suffisant pour trier et résumer.
const MODEL = 'gemini-3.5-flash-lite'

export const aiKey = () => localStorage.getItem(KEY) ?? ''
export const setAiKey = (k: string) => (k.trim() ? localStorage.setItem(KEY, k.trim()) : localStorage.removeItem(KEY))

const list = { type: 'ARRAY', items: { type: 'STRING' } }

async function ask(prompt: string, schema: object = list): Promise<unknown> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': aiKey() },
    body: JSON.stringify({
      // Sans cette consigne, le modèle léger écrit parfois sans accents.
      contents: [{ parts: [{ text: prompt + '\n\nÉcris avec une orthographe exacte, accents et majuscules accentuées compris (é, è, à, ç, É…).' }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2 },
    }),
  })
  if (!res.ok) throw new Error(`Gemini ${res.status}`)
  const data = await res.json()
  return JSON.parse(data.candidates?.[0]?.content?.parts?.[0]?.text ?? '[]')
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** Vérifie la clé avec une requête minuscule. Seul un refus de la clé (400, 401, 403) la rejette : un quota épuisé ne doit pas la faire perdre. */
export async function testKey(): Promise<boolean> {
  try { await ask('Réponds par une liste JSON vide.'); return true } catch (e) { return !/Gemini 40[013]/.test(String(e)) }
}

/** Titres sans vrai rapport avec le thème. On n'en écarte jamais plus de la moitié, au cas où l'IA se tromperait. */
export async function offTopic(theme: string, items: { title: string; description?: string }[]): Promise<Set<string>> {
  const lines = items.map((i) => `- ${i.title}${i.description ? ` : ${i.description}` : ''}`).join('\n')
  const out = strings(await ask(
    `Quelqu'un veut se cultiver sur le thème « ${theme} ». Voici des articles Wikipédia proposés.\n` +
    `Renvoie les titres exacts de ceux qui n'ont pas de lien direct avec ce thème (par exemple un pays ou une notion générale cités en passant). ` +
    `Garde tout ce qui aide à comprendre le thème. En cas de doute, garde.\n\n${lines}`,
  ))
  const known = new Set(items.map((i) => i.title))
  return new Set(out.filter((t) => known.has(t)).slice(0, Math.floor(items.length / 2)))
}

/** Consigne commune : relier les notions intéressantes aux articles cités, en [[Titre]] ou [[Titre|texte]]. */
const linkRule = (links: string[]) => links.length
  ? `Quand une notion, une personne ou un lieu intéressant à approfondir correspond à l'un de ces articles Wikipédia cités dans l'article, ` +
    `écris-le en lien sous la forme [[Titre exact]] ou [[Titre exact|texte affiché]] (quelques liens par note, jamais sur des mots banals) : ` +
    links.slice(0, 400).join(' ; ') + '\n\n'
  : ''

/** Découpe un texte de l'IA en morceaux, les [[Titre|texte]] devenant des liens s'ils sont parmi les articles cités. */
export function segments(text: string, links: string[]): { text: string; link?: string }[] {
  const known = new Map(links.map((l) => [l.toLowerCase(), l]))
  return text.split(/(\[\[[^\]]+\]\])/).filter(Boolean).map((part) => {
    const m = part.match(/^\[\[([^|\]]+)(?:\|([^\]]+))?\]\]$/)
    if (!m) return { text: part }
    const link = known.get(m[1].trim().toLowerCase())
    return link ? { text: m[2] ?? m[1], link } : { text: m[2] ?? m[1] }
  })
}

/** L'essentiel d'un article en 3 phrases courtes, dans la langue de l'article. */
export async function keyPoints(lang: Lang, title: string, extract: string, links: string[] = []): Promise<string[]> {
  const language = lang === 'fr' ? 'français' : 'anglais'
  const out = strings(await ask(
    `Voici le début de l'article Wikipédia « ${title} ». Écris en ${language} les 3 idées essentielles à retenir, ` +
    `une phrase courte et simple chacune, sans rien inventer qui ne soit dans le texte.\n\n${linkRule(links)}${extract.slice(0, 6000)}`,
  ))
  return out.slice(0, 3)
}

export interface Note { title: string; body: string }

/** Synthèse de tout l'article en notes atomiques : une idée par note, précise (dates, chiffres, noms), sans rien inventer. */
export async function atomicNotes(lang: Lang, title: string, text: string, links: string[] = []): Promise<Note[]> {
  const language = lang === 'fr' ? 'français' : 'anglais'
  const schema = { type: 'ARRAY', items: { type: 'OBJECT', properties: { title: { type: 'STRING' }, body: { type: 'STRING' } }, required: ['title', 'body'] } }
  const out = await ask(
    `Voici l'article Wikipédia « ${title} ». Synthétise-le en ${language} sous forme de notes atomiques, comme dans Obsidian : ` +
    `une seule idée par note, un titre court qui énonce l'idée, puis 1 à 4 phrases précises (dates, chiffres, noms, causes et conséquences). ` +
    `Couvre tout l'article dans l'ordre, des notions de base aux détails importants, sans rien inventer ni répéter. Entre 8 et 25 notes selon la longueur.\n\n` +
    linkRule(links) + text.slice(0, 60000),
    schema,
  )
  return (Array.isArray(out) ? out : []).filter((n): n is Note => typeof n?.title === 'string' && typeof n?.body === 'string')
}

/** Les notes en Markdown, prêtes à coller dans Obsidian, les liens pointant vers Wikipédia. */
export function notesMarkdown(lang: Lang, title: string, url: string, notes: Note[], links: string[] = []) {
  const md = (text: string) => segments(text, links).map((s) => s.link
    ? `[${s.text}](https://${lang}.wikipedia.org/wiki/${encodeURIComponent(s.link.replace(/ /g, '_'))})`
    : s.text).join('')
  return `# ${title}\n\n` + notes.map((n) => `## ${md(n.title)}\n${md(n.body)}`).join('\n\n') + `\n\nSource : ${url}\n`
}

export interface AiQuestion { article: string; question: string; choices: string[]; answer: string }

/** Une question de compréhension par article lu (QCM à 4 choix), à partir de son résumé. */
export async function quizQuestions(lang: Lang, articles: { title: string; extract: string }[]): Promise<AiQuestion[]> {
  const language = lang === 'fr' ? 'français' : 'anglais'
  const schema = { type: 'ARRAY', items: { type: 'OBJECT', properties: { article: { type: 'STRING' }, question: { type: 'STRING' }, choices: { type: 'ARRAY', items: { type: 'STRING' } }, answer: { type: 'STRING' } }, required: ['article', 'question', 'choices', 'answer'] } }
  const out = await ask(
    `Pour chaque article Wikipédia ci-dessous, écris en ${language} une question de compréhension à choix multiples qui vérifie qu'on a retenu une idée importante (pas un détail). ` +
    `4 choix courts et plausibles, un seul juste ; « answer » reprend exactement le choix juste ; « article » reprend exactement le titre.\n\n` +
    articles.map((a) => `### ${a.title}\n${a.extract.slice(0, 3000)}`).join('\n\n'),
    schema,
  )
  const titles = new Set(articles.map((a) => a.title))
  return (Array.isArray(out) ? out : []).filter((q): q is AiQuestion =>
    titles.has(q?.article) && typeof q?.question === 'string' && Array.isArray(q?.choices) && q.choices.length === 4 && q.choices.includes(q.answer))
}
