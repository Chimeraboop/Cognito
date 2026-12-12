import { useEffect, useRef, useState } from 'react'
import { suggest, type Suggestion, type SuggestionResult } from './lib/suggest'
import { defaultLang, t } from './lib/i18n'
import { dueIds, exportProgress, importProgress, level, load, markRead, streak, themeCounts } from './lib/progress'
import { onThisDay, type DayEvent, type Lang } from './lib/wiki'
import Reader from './components/Reader'
import Quiz from './components/Quiz'

type Status = 'idle' | 'loading' | 'notFound' | 'error'

export default function App() {
  const [lang, setLang] = useState<Lang>(defaultLang)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [result, setResult] = useState<SuggestionResult | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [progress, setProgress] = useState(load)
  const [quizzing, setQuizzing] = useState(false)

  const homeScroll = useRef(0)
  // Retour d'un article : on retrouve les résultats là où on les avait laissés.
  useEffect(() => { if (!reading && !quizzing) window.scrollTo(0, homeScroll.current) }, [reading, quizzing])

  async function explore(q = query, l = lang) {
    if (!q.trim()) return
    setQuery(q)
    setReading(null)
    homeScroll.current = 0
    setStatus('loading')
    setResult(null)
    try {
      const r = await suggest(l, q.trim())
      setResult(r)
      setStatus(r ? 'idle' : 'notFound')
    } catch {
      setStatus('error')
    }
  }

  // Thème de la lecture en cours, pour les liens suivis depuis un article (ex. ouvert depuis « Un jour comme aujourd'hui »).
  const theme = useRef('')
  function open(title: string, th = result?.theme ?? theme.current) {
    if (!reading) homeScroll.current = window.scrollY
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
    return <Quiz key={lang} lang={lang} onBack={() => { setQuizzing(false); setProgress(load()) }} />
  }

  if (reading) {
    return <Reader key={lang + reading} lang={lang} title={reading} onBack={() => setReading(null)} onNavigate={(t) => open(t)} onExplore={explore} />
  }

  const due = dueIds(progress.reviews).filter((id) => id.startsWith(lang + '|')).length

  return (
    <main className="home">
      <header className="top">
        <h1>Cognito</h1>
        <div className="lang" role="group" aria-label="Langue / Language">
          {(['fr', 'en'] as const).map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => { setLang(l); if (result) explore(query, l) }}>{l.toUpperCase()}</button>
          ))}
        </div>
      </header>

      <p className="tagline">{t(lang, 'tagline')}</p>

      <form className="search" onSubmit={(e) => { e.preventDefault(); explore() }}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(lang, 'placeholder')}
          aria-label={t(lang, 'placeholder')}
        />
        <button type="submit" disabled={status === 'loading'}>{t(lang, 'explore')}</button>
      </form>

      <ul className="stats">
        <li><strong>{progress.read.length}</strong> {t(lang, 'read')}</li>
        <li><strong>{progress.themes.length}</strong> {t(lang, 'themes')}</li>
        <li><strong>{streak(progress.days)}</strong> {t(lang, 'streak')}</li>
      </ul>

      <div className="quiz-cta">
        {progress.read.filter((r) => r.lang === lang).length >= 4
          ? <button className="primary" onClick={() => { homeScroll.current = window.scrollY; setQuizzing(true) }}>{t(lang, 'quiz')}</button>
          : <span className="status">{t(lang, 'quizLocked')}</span>}
        {due > 0 && <span className="status">{due} {t(lang, 'toReview')}</span>}
      </div>

      {status === 'loading' && <p className="status" aria-live="polite">{t(lang, 'loading')}</p>}
      {status === 'notFound' && <p className="status">{t(lang, 'notFound')}</p>}
      {status === 'error' && <p className="status">{t(lang, 'error')}</p>}

      {result && (
        <>
          <Section title={t(lang, 'essentials')} items={result.essentials} onOpen={(t) => open(t)} />
          <Section title={t(lang, 'surprises')} items={result.surprises} onOpen={(t) => open(t)} />
        </>
      )}

      {!result && status !== 'loading' && (
        <>
          <section>
            <h2>{t(lang, 'ideas')}</h2>
            <ul className="chips">
              {IDEAS[lang].map((idea) => <li key={idea}><button onClick={() => explore(idea)}>{idea}</button></li>)}
            </ul>
          </section>
          <DayFact key={lang} lang={lang} onOpen={(title) => open(title, t(lang, 'onThisDay'))} />
        </>
      )}

      {progress.read.length > 0 && (
        <section>
          <h2>{t(lang, 'myThemes')}</h2>
          <ul className="levels">
            {themeCounts(progress.read).map(([theme, n]) => {
              const lv = level(n)
              const next = [3, 10, 25].find((m) => m > n)
              return (
                <li key={theme}>
                  <strong>{theme}</strong>
                  <span>
                    {n} {t(lang, 'articles')}{lv && ` · ${t(lang, lv)}`}{next && ` · ${t(lang, 'nextLevel')} ${next}`}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <div className="backup">
        <button onClick={download}>{t(lang, 'export')}</button>
        <button onClick={() => fileInput.current?.click()}>{t(lang, 'import')}</button>
        <input ref={fileInput} type="file" accept="application/json,.json" onChange={upload} hidden />
        {backupMsg && <span className="status" aria-live="polite">{backupMsg}</span>}
      </div>

      <footer>{t(lang, 'license')}</footer>
    </main>
  )
}

function Section({ title, items, onOpen }: { title: string; items: Suggestion[]; onOpen: (t: string) => void }) {
  if (!items.length) return null
  return (
    <section>
      <h2>{title}</h2>
      <ul className="cards">
        {items.map((s) => (
          <li key={s.title}>
            <button className="card" onClick={() => onOpen(s.title)}>
              {s.thumbnail ? <img src={s.thumbnail} alt="" loading="lazy" /> : <span className="ph" aria-hidden />}
              <span className="card-title">{s.title}</span>
              {s.description && <span className="card-desc">{s.description}</span>}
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
  const [e, setE] = useState<DayEvent | null>(null)
  useEffect(() => {
    let alive = true
    onThisDay(lang).then((evs) => alive && evs.length && setE(evs[new Date().getFullYear() % evs.length])).catch(() => {})
    return () => { alive = false }
  }, [lang])
  if (!e) return null
  return (
    <section className="dayfact">
      <h2>{t(lang, 'onThisDay')}</h2>
      <p><strong>{e.year}</strong> · {e.text}</p>
      <ul className="chips">
        {e.titles.map((title) => <li key={title}><button onClick={() => onOpen(title)}>{title}</button></li>)}
      </ul>
    </section>
  )
}