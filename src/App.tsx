import { useEffect, useRef, useState } from 'react'
import { suggest, type Suggestion, type SuggestionResult } from './lib/suggest'
import { defaultLang, t } from './lib/i18n'
import { dueIds, exportProgress, importProgress, level, load, markRead, streak, themeCounts } from './lib/progress'
import { onThisDay, type DayEvent, type Lang } from './lib/wiki'
import Reader from './components/Reader'
import Quiz from './components/Quiz'
import ThemeSearch from './components/ThemeSearch'
import { Mark, Ring } from './components/Mark'
import { aiKey, setAiKey, testKey } from './lib/ai'

type Status = 'idle' | 'loading' | 'notFound' | 'error'
/** Une étape de l'historique : l'accueil, un article ou le quiz, et où l'on en était dans la page. */
type Step = { reading?: string; quiz?: boolean; y?: number }
const LEVELS = [3, 10, 25]

// Thèmes déjà explorés pendant cette session : y revenir est instantané.
const seen = new Map<string, SuggestionResult>()

export default function App() {
  const [lang, setLang] = useState<Lang>(defaultLang)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [result, setResult] = useState<SuggestionResult | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [progress, setProgress] = useState(load)
  const [quizzing, setQuizzing] = useState(false)

  // Historique du navigateur : Retour, Alt+← et le bouton « précédent » de la souris remontent les étapes
  // (article précédent, puis résultats), chacune à l'endroit où on l'avait laissée.
  useEffect(() => {
    history.scrollRestoration = 'manual'
    history.replaceState({}, '')
    const onPop = (e: PopStateEvent) => {
      const step: Step = e.state ?? {}
      setReading(step.reading ?? null)
      setQuizzing(!!step.quiz)
      setProgress(load())
    }
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [])
  function go(step: Step) {
    history.replaceState({ ...history.state, y: scrollY }, '')
    history.pushState(step, '')
  }
  // Retour d'un article : on retrouve les résultats là où on les avait laissés.
  useEffect(() => { if (!reading && !quizzing) window.scrollTo(0, history.state?.y ?? 0) }, [reading, quizzing])
  useEffect(() => { document.documentElement.lang = lang }, [lang])

  /** `exact` : `q` est un titre d'article (saisie semi-automatique, autre piste), pas une recherche libre. */
  async function explore(q = query, l = lang, exact = false) {
    if (!q.trim()) return
    if (reading) go({})
    setQuery(q)
    setReading(null)
    window.scrollTo(0, 0)
    setStatus('loading')
    setResult(null)
    try {
      const key = l + (exact ? '=' : ':') + q.trim().toLowerCase()
      const r = seen.get(key) ?? (await suggest(l, q.trim(), exact))
      if (r) seen.set(key, r)
      setResult(r)
      setStatus(r ? 'idle' : 'notFound')
    } catch {
      setStatus('error')
    }
  }

  function home() {
    setResult(null)
    setQuery('')
    setStatus('idle')
    window.scrollTo(0, 0)
  }

  // Thème de la lecture en cours, pour les liens suivis depuis un article (ex. ouvert depuis « Un jour comme aujourd'hui »).
  const theme = useRef('')
  function open(title: string, th = result?.theme ?? theme.current) {
    go({ reading: title })
    theme.current = th
    setReading(title)
    setProgress(markRead(title, lang, th))
  }

  const [backupMsg, setBackupMsg] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([exportProgress()], { type: 'application/json' }))
    a.download = `cognito-progression-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setProgress(importProgress(await file.text()))
      setBackupMsg(t(lang, 'imported'))
    } catch {
      setBackupMsg(t(lang, 'importError'))
    }
  }

  if (quizzing) {
    return <Quiz key={lang} lang={lang} onBack={() => history.back()} />
  }

  const readTitles = new Set(progress.read.filter((r) => r.lang === lang).map((r) => r.title))
  if (reading) {
    // À lire ensuite : la prochaine suggestion du thème pas encore lue.
    const next = result?.essentials.concat(result.surprises).find((s) => s.title !== reading && !readTitles.has(s.title))?.title
    return <Reader key={lang + reading} lang={lang} title={reading} next={next} onBack={() => history.back()} onNavigate={(t) => open(t)} onExplore={explore} />
  }

  const due = dueIds(progress.reviews).filter((id) => id.startsWith(lang + '|')).length
  const readHere = progress.read.filter((r) => r.lang === lang).length
  const themes = themeCounts(progress.read)

  return (
    <div className="shell">
      <header className="bar">
        <button className="brand" onClick={home} aria-label={t(lang, 'home')}>
          <Mark size={26} />
          <span>Cognito</span>
        </button>
        <div className="lang" role="group" aria-label="Langue / Language">
          {(['fr', 'en'] as const).map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => { setLang(l); if (result) explore(query, l) }}>{l.toUpperCase()}</button>
          ))}
        </div>
      </header>

      <div className="home">
        <main className="main">
          <form className={result || status !== 'idle' ? 'ask compact' : 'ask'} onSubmit={(e) => { e.preventDefault(); explore() }}>
            <label htmlFor="q" className="ask-label">{t(lang, 'question')}</label>
            <div className="ask-row">
              <ThemeSearch lang={lang} value={query} placeholder={t(lang, 'placeholder')} onChange={setQuery} onPick={(title) => explore(title, lang, true)} />
              <button type="submit" disabled={status === 'loading'}>{t(lang, 'explore')}</button>
            </div>
          </form>

          {!result && status === 'idle' && (
            <ul className="ideas" aria-label={t(lang, 'ideas')}>
              {IDEAS[lang].map((idea) => <li key={idea}><button onClick={() => explore(idea)}>{idea}</button></li>)}
            </ul>
          )}

          {status === 'loading' && (
            <p className="loading" aria-live="polite"><Mark size={22} spin /> {t(lang, 'loading')}</p>
          )}
          {status === 'notFound' && <p className="notice">{t(lang, 'notFound')}</p>}
          {status === 'error' && <p className="notice">{t(lang, 'error')} <button className="link" onClick={() => explore()}>{t(lang, 'retry')}</button></p>}

          {result && (
            <>
              <h1 className="theme-title">{result.theme}</h1>
              {!!result.others?.length && (
                <div className="others">
                  <span className="muted">{t(lang, 'notThis')}</span>
                  <ul className="ideas">
                    {result.others.map((o) => <li key={o}><button onClick={() => explore(o, lang, true)}>{o}</button></li>)}
                  </ul>
                </div>
              )}
              <Essentials title={t(lang, 'essentials')} items={result.essentials} read={readTitles} readLabel={t(lang, 'readBadge')} onOpen={(t) => open(t)} />
              <Surprises title={t(lang, 'surprises')} hint={t(lang, 'surprisesHint')} items={result.surprises} read={readTitles} readLabel={t(lang, 'readBadge')} onOpen={(t) => open(t)} />
            </>
          )}

          {!result && status !== 'loading' && <DayFact key={lang} lang={lang} onOpen={(title) => open(title, t(lang, 'onThisDay'))} />}
        </main>

        <aside className="side" aria-label={t(lang, 'myProgress')}>
          <h2 className="side-title">{t(lang, 'myProgress')}</h2>
          {progress.read.length ? (
            <dl className="stats">
              <div><dt>{t(lang, 'read')}</dt><dd>{progress.read.length}</dd></div>
              <div><dt>{t(lang, 'themes')}</dt><dd>{progress.themes.length}</dd></div>
              <div><dt>{t(lang, 'streak')}</dt><dd>{streak(progress.days)}</dd></div>
            </dl>
          ) : <p className="muted">{t(lang, 'progressEmpty')}</p>}

          <div className="quiz-box">
            {readHere >= 4
              ? <button className="primary" onClick={() => { go({ quiz: true }); setQuizzing(true) }}>{t(lang, 'quiz')}</button>
              : <p className="muted">{t(lang, 'quizLocked')} <span className="count">{readHere} / 4</span></p>}
            {due > 0 && <p className="muted">{due} {t(lang, 'toReview')}</p>}
          </div>

          {themes.length > 0 && (
            <section>
              <h2 className="side-title">{t(lang, 'myThemes')}</h2>
              <ul className="levels">
                {themes.map(([name, n]) => {
                  const lv = level(n)
                  const prev = [0, ...LEVELS].filter((m) => m <= n).pop()!
                  const next = LEVELS.find((m) => m > n)
                  return (
                    <li key={name}>
                      <button onClick={() => explore(name)}>
                        <Ring value={next ? (n - prev) / (next - prev) : 1} />
                        <span className="lv-text">
                          <strong>{name}</strong>
                          <span>{lv ? t(lang, lv) : t(lang, 'beginner')}, {n} {t(lang, 'articles')}{next ? ` / ${next}` : ''}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          <AiSettings lang={lang} />

          <div className="backup">
            <button className="link" onClick={download}>{t(lang, 'export')}</button>
            <button className="link" onClick={() => fileInput.current?.click()}>{t(lang, 'import')}</button>
            <input ref={fileInput} type="file" accept="application/json,.json" onChange={upload} hidden />
            {backupMsg && <p className="muted" aria-live="polite">{backupMsg}</p>}
          </div>
        </aside>
      </div>

      <footer className="foot">{t(lang, 'license')}</footer>
    </div>
  )
}

/** Les incontournables : le premier, le plus pertinent, en grand. */
function Essentials({ title, items, read, readLabel, onOpen }: { title: string; items: Suggestion[]; read: Set<string>; readLabel: string; onOpen: (t: string) => void }) {
  if (!items.length) return null
  return (
    <section className="block">
      <h2>{title}</h2>
      <ul className="grid">
        {items.map((s) => (
          <li key={s.title}>
            <button className="tile" onClick={() => onOpen(s.title)}>
              {s.thumbnail ? <img src={s.thumbnail} alt="" loading="lazy" /> : <span className="ph" aria-hidden><Mark size={40} /></span>}
              <span className="tile-title">{s.title}{read.has(s.title) && <span className="badge">{readLabel}</span>}</span>
              {s.description && <span className="tile-desc">{s.description}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Les surprises : une liste, chaque image vue à travers un hublot rond. */
function Surprises({ title, hint, items, read, readLabel, onOpen }: { title: string; hint: string; items: Suggestion[]; read: Set<string>; readLabel: string; onOpen: (t: string) => void }) {
  if (!items.length) return null
  return (
    <section className="block">
      <h2>{title}</h2>
      <p className="muted">{hint}</p>
      <ul className="peeks">
        {items.map((s) => (
          <li key={s.title}>
            <button className="peek" onClick={() => onOpen(s.title)}>
              {s.thumbnail ? <img src={s.thumbnail} alt="" loading="lazy" /> : <span className="ph" aria-hidden><Mark size={22} /></span>}
              <span>
                <span className="peek-title">{s.title}{read.has(s.title) && <span className="badge">{readLabel}</span>}</span>
                {s.description && <span className="peek-desc">{s.description}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

const IDEAS: Record<Lang, string[]> = {
  fr: ['Dinosaures', 'Volcans', 'Rome antique', 'Jazz', 'Échecs', 'Trous noirs', 'Impressionnisme', 'Égypte antique', 'Pieuvres', 'Vikings'],
  en: ['Dinosaurs', 'Volcanoes', 'Ancient Rome', 'Jazz', 'Chess', 'Black holes', 'Impressionism', 'Ancient Egypt', 'Octopuses', 'Vikings'],
}

/** Un événement du jour, le même toute la journée. Silencieux si Wikipédia ne répond pas. */
function DayFact({ lang, onOpen }: { lang: Lang; onOpen: (title: string) => void }) {
  const [e, setE] = useState<(DayEvent & { date: string }) | null>(null)
  useEffect(() => {
    let alive = true
    const now = new Date()
    const date = now.toLocaleDateString(lang, { day: 'numeric', month: 'long' })
    onThisDay(lang, now).then((evs) => alive && evs.length && setE({ ...evs[now.getFullYear() % evs.length], date })).catch(() => {})
    return () => { alive = false }
  }, [lang])
  if (!e) return null
  return (
    <section className="day">
      <h2>{t(lang, 'onThisDay')}</h2>
      <p className="day-year">{e.date} {e.year}</p>
      <p className="day-text">{e.text}</p>
      <ul className="ideas">
        {e.titles.map((title) => <li key={title}><button onClick={() => onOpen(title)}>{title}</button></li>)}
      </ul>
    </section>
  )
}

/** Réglage de l'IA : une clé Gemini gratuite, vérifiée avant d'être gardée. */
function AiSettings({ lang }: { lang: Lang }) {
  const [on, setOn] = useState(() => !!aiKey())
  const [draft, setDraft] = useState('')
  const [state, setState] = useState<'idle' | 'testing' | 'bad'>('idle')
  async function save(e: React.FormEvent) {
    e.preventDefault()
    setState('testing')
    setAiKey(draft)
    if (await testKey()) { setOn(true); setDraft(''); setState('idle') } else { setAiKey(''); setState('bad') }
  }
  return (
    <section className="ai">
      <h2 className="side-title">{t(lang, 'aiTitle')}</h2>
      {on ? (
        <p className="muted">{t(lang, 'aiOn')} <button className="link" onClick={() => { setAiKey(''); setOn(false) }}>{t(lang, 'aiRemove')}</button></p>
      ) : (
        <form onSubmit={save}>
          <p className="muted">{t(lang, 'aiOff')} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">{t(lang, 'aiGetKey')}</a></p>
          <label className="field">
            <span>{t(lang, 'aiKeyLabel')}</span>
            <input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} autoComplete="off" spellCheck={false} />
          </label>
          <button className="ghost" disabled={!draft.trim() || state === 'testing'}>{state === 'testing' ? <Mark size={16} spin /> : null}{t(lang, 'aiSave')}</button>
          {state === 'bad' && <p className="muted" role="alert">{t(lang, 'aiBadKey')}</p>}
        </form>
      )}
    </section>
  )
}