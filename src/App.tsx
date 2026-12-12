import { useRef, useState } from 'react'
import { suggest, type Suggestion, type SuggestionResult } from './lib/suggest'
import { defaultLang, t } from './lib/i18n'
import { dueIds, exportProgress, importProgress, level, load, markRead, streak, themeCounts } from './lib/progress'
import type { Lang } from './lib/wiki'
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

  async function explore(e: React.FormEvent) {
    e.preventDefault()
    if (!query.trim()) return
    setStatus('loading')
    setResult(null)
    try {
      const r = await suggest(lang, query.trim())
      setResult(r)
      setStatus(r ? 'idle' : 'notFound')
    } catch {
      setStatus('error')
    }
  }

  function open(title: string) {
    setReading(title)
    setProgress(markRead(title, lang, result?.theme ?? query))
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
    return <Reader key={lang + reading} lang={lang} title={reading} onBack={() => setReading(null)} onNavigate={open} />
  }

  const due = dueIds(progress.reviews).filter((id) => id.startsWith(lang + '|')).length

  return (
    <main className="home">
      <header className="top">
        <h1>Cognito</h1>
        <div className="lang" role="group" aria-label="Langue / Language">
          {(['fr', 'en'] as const).map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>
          ))}
        </div>
      </header>

      <p className="tagline">{t(lang, 'tagline')}</p>

      <form className="search" onSubmit={explore}>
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
          ? <button className="primary" onClick={() => setQuizzing(true)}>{t(lang, 'quiz')}</button>
          : <span className="status">{t(lang, 'quizLocked')}</span>}
        {due > 0 && <span className="status">{due} {t(lang, 'toReview')}</span>}
      </div>

      {status === 'loading' && <p className="status" aria-live="polite">{t(lang, 'loading')}</p>}
      {status === 'notFound' && <p className="status">{t(lang, 'notFound')}</p>}
      {status === 'error' && <p className="status">{t(lang, 'error')}</p>}

      {result && (
        <>
          <Section title={t(lang, 'essentials')} items={result.essentials} onOpen={open} />
          <Section title={t(lang, 'surprises')} items={result.surprises} onOpen={open} />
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
