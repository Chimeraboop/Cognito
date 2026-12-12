import { useState } from 'react'
import { suggest, type Suggestion, type SuggestionResult } from './lib/suggest'
import { defaultLang, t } from './lib/i18n'
import { load, markRead, streak } from './lib/progress'
import type { Lang } from './lib/wiki'
import Reader from './components/Reader'

type Status = 'idle' | 'loading' | 'notFound' | 'error'

export default function App() {
  const [lang, setLang] = useState<Lang>(defaultLang)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [result, setResult] = useState<SuggestionResult | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [progress, setProgress] = useState(load)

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

  if (reading) {
    return <Reader key={lang + reading} lang={lang} title={reading} onBack={() => setReading(null)} onNavigate={open} />
  }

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

      {status === 'loading' && <p className="status" aria-live="polite">{t(lang, 'loading')}</p>}
      {status === 'notFound' && <p className="status">{t(lang, 'notFound')}</p>}
      {status === 'error' && <p className="status">{t(lang, 'error')}</p>}

      {result && (
        <>
          <Section title={t(lang, 'essentials')} items={result.essentials} onOpen={open} />
          <Section title={t(lang, 'surprises')} items={result.surprises} onOpen={open} />
        </>
      )}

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
