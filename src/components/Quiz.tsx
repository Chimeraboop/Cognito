import { useEffect, useState } from 'react'
import { pageInfos, summary, wikidataYears, type Lang } from '../lib/wiki'
import { buildQuiz, shuffle, type Question } from '../lib/quiz'
import { aiKey, quizQuestions } from '../lib/ai'
import { dueIds, load, recordAnswer } from '../lib/progress'
import { t } from '../lib/i18n'
import { Mark } from './Mark'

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
      const base = buildQuiz(facts, lang, dueIds(p.reviews))
      // Avec l'IA : des questions de compréhension, d'abord sur les articles à réviser, puis au hasard parmi les lus.
      // Sinon, ou en cas d'échec : le quiz sans IA.
      const titles = [...new Set([...base.map((q) => q.id.split('|')[2]), ...shuffle(read.map((r) => r.title), Math.random)])].slice(0, 5)
      const ai = aiKey()
        ? await Promise.all(titles.map((title) => summary(lang, title)))
            .then((s) => quizQuestions(lang, s.map((x, k) => ({ title: titles[k], extract: x.extract }))))
            .catch(() => [])
        : []
      const qs: Question[] = ai.map((q) => ({ id: `${lang}|desc|${q.article}`, kind: 'ai', title: q.answer, prompt: q.question, choices: shuffle(q.choices, Math.random) }))
      if (alive) setQuestions(qs.length ? qs : base)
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
        <button onClick={onBack}><Mark size={20} /> {t(lang, 'back')}</button>
        {questions?.length ? (
          <ol className="quiz-steps" aria-label={`${Math.min(i + 1, questions.length)} / ${questions.length}`}>
            {questions.map((x, k) => <li key={x.id} className={k < i || (k === i && picked) ? 'done' : undefined} />)}
          </ol>
        ) : null}
      </nav>
      {error && <p className="notice">{t(lang, 'error')}</p>}
      {!questions && !error && <p className="loading" aria-live="polite"><Mark size={22} spin /> {t(lang, 'loading')}</p>}
      {questions?.length === 0 && <p className="notice">{t(lang, 'noQuestions')}</p>}
      {q && (
        <>
          <h1>{q.kind === 'ai' ? q.prompt : t(lang, promptKey[q.kind])}</h1>
          {q.prompt && q.kind !== 'ai' && <p className="quiz-prompt">« {q.prompt} »</p>}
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
            <div className="quiz-feedback" aria-live="polite">
              <p>{picked === q.title ? t(lang, 'correct') : `${t(lang, 'wrong')} ${q.title}`}</p>
              <button className="primary" autoFocus onClick={() => { setI(i + 1); setPicked(null) }}>{t(lang, 'next')}</button>
            </div>
          )}
        </>
      )}
      {questions && questions.length > 0 && i >= questions.length && (
        <>
          <p className="score">{score} / {questions.length}</p>
          <p className="muted">{score < questions.length ? t(lang, 'reviewNote') : t(lang, 'perfect')}</p>
          <div className="after"><button className="primary" onClick={onBack}>{t(lang, 'back')}</button></div>
        </>
      )}
    </article>
  )
}