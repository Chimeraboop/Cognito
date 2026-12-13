import { useEffect, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import { articleHtml, summary, type Lang } from '../lib/wiki'
import { aiKey, atomicNotes, keyPoints, notesMarkdown, segments, type Note } from '../lib/ai'
import { t } from '../lib/i18n'
import { Mark } from './Mark'

interface Props { lang: Lang; title: string; next?: string; onBack: () => void; onNavigate: (title: string) => void; onExplore: (theme: string) => void }

/** Monté avec key={lang+title} : l'état repart à zéro à chaque article.
 * Affiche l'article Wikipédia dans l'app, nettoyé, avec les liens internes gardés dans l'app. */
// Sections de fin (références, liens…) : repliées, pour que la lecture finisse sur le texte.
const EXTRA = /^(notes|références|sources|bibliographie|voir aussi|liens externes|articles connexes|annexes|references|see also|external links|further reading|bibliography|works cited|citations)\b/i

export default function Reader({ lang, title, next, onBack, onNavigate, onExplore }: Props) {
  const [html, setHtml] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  // Sommaire (sections principales) et temps de lecture estimé.
  const [toc, setToc] = useState<{ id: string; text: string }[]>([])
  const [minutes, setMinutes] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  // Articles Wikipédia cités dans l'article : l'IA peut s'en servir comme liens dans ses résumés.
  const [links, setLinks] = useState<string[]>([])
  const [points, setPoints] = useState<string[] | 'loading' | 'error' | null>(null)
  async function essentials() {
    setPoints('loading')
    try {
      const p = await keyPoints(lang, title, (await summary(lang, title)).extract, links)
      setPoints(p.length ? p : 'error')
    } catch {
      setPoints('error')
    }
  }
  const [notes, setNotes] = useState<Note[] | 'loading' | 'error' | null>(null)
  const [copied, setCopied] = useState(false)
  async function synthesize() {
    setNotes('loading')
    try {
      const n = await atomicNotes(lang, title, ref.current?.innerText ?? '', links)
      setNotes(n.length ? n : 'error')
    } catch {
      setNotes('error')
    }
  }
  const [read, setRead] = useState(0)
  useEffect(() => {
    const onScroll = () => setRead(Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)))
    addEventListener('scroll', onScroll, { passive: true })
    return () => removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    let alive = true
    articleHtml(lang, title)
      .then((raw) => {
        if (!alive) return
        const doc = new DOMParser().parseFromString(raw, 'text/html')
        doc.querySelectorAll('style, link, .mw-editsection, .navbox, .metadata, .noprint').forEach((n) => n.remove())
        // Liens rouges (article inexistant) : simple texte, sinon ils ouvraient une page vide.
        doc.querySelectorAll('a.new').forEach((a) => a.replaceWith(...a.childNodes))
        doc.querySelectorAll('img').forEach((img) => {
          const src = img.getAttribute('src')
          if (src?.startsWith('//')) img.setAttribute('src', `https:${src}`)
          img.removeAttribute('srcset')
        })
        doc.querySelectorAll('section').forEach((sec) => {
          const h = sec.querySelector(':scope > h2')
          if (!h || !EXTRA.test(h.textContent!.trim())) return
          const details = doc.createElement('details')
          const summary = doc.createElement('summary')
          details.className = 'extra'
          summary.append(h)
          details.append(summary, ...sec.childNodes)
          sec.append(details)
        })
        // Sur petit écran, le premier paragraphe passe avant les images d'introduction (CSS).
        ;[...doc.querySelectorAll('body > section:first-child > p')].find((p) => p.textContent!.trim().length > 40)?.classList.add('lead')
        setToc([...doc.querySelectorAll('section > h2[id]')].map((h) => ({ id: h.id, text: h.textContent!.trim() })))
        const words = [...doc.body.children].map((c) => c.querySelector('details.extra') ? '' : c.textContent).join(' ').split(/\s+/).length
        setMinutes(Math.max(1, Math.round(words / 230)))
        setLinks([...new Set([...doc.querySelectorAll('a[href^="./"]:not(.new)')]
          .map((a) => a.getAttribute('href')!.slice(2).split(/[#?]/)[0])
          .filter((h) => h && !h.includes(':'))
          .map((h) => decodeURIComponent(h).replace(/_/g, ' ')))])
        setHtml(DOMPurify.sanitize(doc.body.innerHTML))
      })
      .catch(() => alive && setError(true))
    return () => { alive = false }
  }, [lang, title, attempt])

  // Article affiché : en haut, ou là où on s'était arrêté si on y revient par Retour.
  useEffect(() => { if (html) window.scrollTo(0, history.state?.y ?? 0) }, [html])

  function onClick(e: React.MouseEvent) {
    const a = (e.target as HTMLElement).closest('a')
    const href = a?.getAttribute('href')
    if (!href) return
    // Note ou section de cet article (« ./Titre#cite_note-1 ») : on défile, sans étape d'historique.
    let [page, hash] = href.replace(/^\.\//, '').split('#')
    try { [page, hash] = [decodeURIComponent(page), hash && decodeURIComponent(hash)] } catch { /* lien mal encodé : tel quel */ }
    if (hash && (!page || page.replace(/_/g, ' ') === title || hash.startsWith('cite_'))) {
      e.preventDefault()
      jump(hash)
    } else if (href.startsWith('./') && !href.includes(':')) {
      e.preventDefault()
      onNavigate(decodeURIComponent(href.slice(2).split(/[#?]/)[0]).replace(/_/g, ' '))
    } else if (!href.startsWith('#')) {
      // Fichiers, catégories… : lien relatif à Wikipédia, à rendre absolu.
      if (href.startsWith('./')) a!.setAttribute('href', `https://${lang}.wikipedia.org/wiki/${href.slice(2)}`)
      a!.setAttribute('target', '_blank')
      a!.setAttribute('rel', 'noopener')
    }
  }

  function jump(id: string) {
    const target = document.getElementById(id)
    target?.closest('details')?.setAttribute('open', '')
    target?.scrollIntoView({ block: 'start' })
  }

  const url = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`
  // Texte de l'IA avec ses [[liens]] vers d'autres articles, ouverts dans l'app.
  const linked = (text: string) => segments(text, links).map((s, i) => s.link
    ? <a key={i} href={`https://${lang}.wikipedia.org/wiki/${encodeURIComponent(s.link.replace(/ /g, '_'))}`}
        onClick={(e) => { e.preventDefault(); onNavigate(s.link!) }}>{s.text}</a>
    : s.text)
  return (
    <article className="reader">
      <nav className="reader-nav">
        <button onClick={onBack}><Mark size={20} /> {t(lang, 'back')}</button>
        <a href={url} target="_blank" rel="noopener">{t(lang, 'source')}</a>
        <span className="read-progress" style={{ width: `${read * 100}%` }} aria-hidden />
      </nav>
      <h1>{title}</h1>
      {html && <p className="reading-time muted">{t(lang, 'readingTime').replace('{n}', String(minutes))}</p>}
      {toc.length > 2 && (
        <nav className="toc" aria-label={t(lang, 'contents')}>
          <p className="toc-title">{t(lang, 'contents')}</p>
          <ol>{toc.map((s) => <li key={s.id}><a href={`#${s.id}`} onClick={(e) => { e.preventDefault(); jump(s.id) }}>{s.text}</a></li>)}</ol>
        </nav>
      )}
      {html && aiKey() && (
        <section className="points" aria-live="polite">
          {points === null && <button className="ghost" onClick={essentials}>{t(lang, 'keyPoints')}</button>}
          {points === 'loading' && <p className="loading"><Mark size={18} spin /> {t(lang, 'thinking')}</p>}
          {points === 'error' && <p className="muted">{t(lang, 'aiError')}</p>}
          {Array.isArray(points) && (
            <>
              <h2>{t(lang, 'keyPointsTitle')}</h2>
              <ul>{points.map((p) => <li key={p}>{linked(p)}</li>)}</ul>
            </>
          )}
          {notes === null && <button className="ghost" onClick={synthesize}>{t(lang, 'notes')}</button>}
          {notes === 'loading' && <p className="loading"><Mark size={18} spin /> {t(lang, 'thinking')}</p>}
          {notes === 'error' && <p className="muted">{t(lang, 'aiError')}</p>}
          {Array.isArray(notes) && (
            <div className="notes">
              <div className="notes-head">
                <h2>{t(lang, 'notesTitle')}</h2>
                <button className="ghost" onClick={() => navigator.clipboard.writeText(notesMarkdown(lang, title, url, notes, links)).then(() => setCopied(true))}>
                  {t(lang, copied ? 'copied' : 'copyMarkdown')}
                </button>
              </div>
              {notes.map((n) => <section key={n.title} className="note"><h3>{linked(n.title)}</h3><p>{linked(n.body)}</p></section>)}
            </div>
          )}
        </section>
      )}
      {error && <p className="status">{t(lang, 'error')} <button className="link" onClick={() => { setError(false); setAttempt((n) => n + 1) }}>{t(lang, 'retry')}</button></p>}
      {!html && !error && <p className="loading" aria-live="polite"><Mark size={22} spin /> {t(lang, 'loading')}</p>}
      {html && <div ref={ref} className="wiki" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />}
      {html && (
        <div className="after">
          {next && <button className="next" onClick={() => onNavigate(next)}><span className="muted">{t(lang, 'nextArticle')}</span> <strong>{next}</strong></button>}
          <p className="muted">{t(lang, 'afterReading')}</p>
          <button className="primary" onClick={() => onExplore(title)}>{t(lang, 'exploreThis')}</button>
        </div>
      )}
      <footer>{t(lang, 'license')}</footer>
    </article>
  )
}
