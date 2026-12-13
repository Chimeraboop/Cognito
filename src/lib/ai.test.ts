import { describe, expect, it, vi } from 'vitest'
import { notesMarkdown, offTopic, quizQuestions, segments } from './ai'

describe('liens des résumés IA', () => {
  const links = ['Marie Curie', 'Paris']
  it('garde les liens vers les articles cités, en texte simple sinon', () => {
    expect(segments('Née à [[paris|la capitale]], élève de [[Inconnu]] et [[Marie Curie]].', links)).toEqual([
      { text: 'Née à ' }, { text: 'la capitale', link: 'Paris' }, { text: ', élève de ' }, { text: 'Inconnu' },
      { text: ' et ' }, { text: 'Marie Curie', link: 'Marie Curie' }, { text: '.' },
    ])
  })
  it('exporte des liens Markdown vers Wikipédia', () => {
    expect(notesMarkdown('fr', 'X', 'u', [{ title: 'T', body: 'Voir [[Marie Curie]].' }], links))
      .toContain('Voir [Marie Curie](https://fr.wikipedia.org/wiki/Marie_Curie).')
  })
})

globalThis.localStorage = { getItem: () => 'cle' } as unknown as Storage
// Gemini simulé : renvoie `reply` comme texte JSON de la réponse.
const gemini = (reply: unknown) => vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }] })))

describe('réponses de Gemini vérifiées', () => {
  it('quiz : garde seulement les questions bien formées sur un article lu', async () => {
    const ok = { article: 'Volcan', question: 'Q ?', choices: ['a', 'b', 'c', 'd'], answer: 'b' }
    gemini([ok, { ...ok, article: 'Inventé' }, { ...ok, answer: 'z' }, { ...ok, choices: ['a', 'b'] }])
    expect(await quizQuestions('fr', [{ title: 'Volcan', extract: '…' }])).toEqual([ok])
  })

  it('hors sujet : titres connus seulement, jamais plus de la moitié', async () => {
    gemini(['A', 'B', 'C', 'Inventé'])
    const items = ['A', 'B', 'C', 'D'].map((title) => ({ title }))
    expect([...await offTopic('Thème', items)]).toEqual(['A', 'B'])
  })
})
