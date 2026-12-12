import { useEffect, useState } from 'react'
import { pageInfos, wikidataYears, type Lang } from '../lib/wiki'
import { buildQuiz, type Question } from '../lib/quiz'
import { dueIds, load, recordAnswer } from '../lib/progress'
import { t } from '../lib/i18n'

interface Props { lang: Lang; onBack: () => void }

const promptKey = { desc: 'qDesc', image: 'qImage', oldest: 'qOldest' } as const

/** Monté avec key={lang} : prépare 5 questions sur les articles lus, une à la fois. */
export default function Quiz({ lang, onBack }: Props) {
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const [error, setError] = useState(false)
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [score, setScore] = useState(0)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const p = load()
      const read = p.read.filter((r) => r.lang === lang)
      const infos = await pageInfos(lang, read.map((r) => r.title))
      const ids = infos.flatMap((x) => x.wikidataId ?? [])
      const years = await wikidataYears(ids).catch(() => ({} as Record<string, number>))
      const theme = new Map(read.map((r) => [r.title, r.theme]))
      const facts = infos.map((x) => ({
        title: x.title, theme: theme.get(x.title) ?? '', description: x.description, thumbnail: x.thumbnail,
        year: x.wikidataId ? years[x.wikidataId] : undefined,
      }))
      if (alive) setQuestions(buildQuiz(facts, lang, dueIds(p.reviews)))
    })().catch(() => alive && setError(true))
    return () => { alive = false }
  }, [lang])

  const q = questions?.[i]
  function choose(c: string) {
    if (!q || picked) return
    setPicked(c)
    const ok = c === q.title
    if (ok) setScore((s) => s + 1)
    recordAnswer(q.id, ok)
  }

  return (
    <article className="reader quiz">
      <nav className="reader-nav">
        <button onClick={onBack}>{t(lang, 'back')}</button>
        {questions?.length ? <span>{Math.min(i + 1, questions.length)} / {questions.length}</span> : null}
      </nav>
      {error && <p className="status">{t(lang, 'error')}</p>}
      {!questions && !error && <p className="status" aria-live="polite">{t(lang, 'loading')}</p>}
      {questions?.length === 0 && <p className="status">{t(lang, 'noQuestions')}</p>}
      {q && (
        <>
          <h1>{t(lang, promptKey[q.kind])}</h1>
          {q.prompt && <p className="quiz-prompt">« {q.prompt} »</p>}
          {q.image && <img className="quiz-image" src={q.image} alt="" />}
          <ul className="choices">
            {q.choices.map((c) => (
              <li key={c}>
                <button
                  onClick={() => choose(c)}
                  disabled={!!picked}
                  className={picked && c === q.title ? 'right' : picked === c ? 'wrong' : undefined}
                >{c}</button>
              </li>
            ))}
          </ul>
          {picked && (
            <div aria-live="polite">
              <p>{picked === q.title ? t(lang, 'correct') : `${t(lang, 'wrong')} ${q.title}`}</p>
              <button className="primary" onClick={() => { setI(i + 1); setPicked(null) }}>{t(lang, 'next')}</button>
            </div>
          )}
        </>
      )}
      {questions && questions.length > 0 && i >= questions.length && (
        <>
          <h1>{t(lang, 'score')} : {score} / {questions.length}</h1>
          {score < questions.length && <p className="status">{t(lang, 'reviewNote')}</p>}
          <button className="primary" onClick={onBack}>{t(lang, 'back')}</button>
        </>
      )}
    </article>
  )
}
