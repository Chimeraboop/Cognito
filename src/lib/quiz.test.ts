import { describe, expect, it } from 'vitest'
import { buildQuiz, makeQuestion, type Fact } from './quiz'
import { level, nextReview, dueIds } from './progress'
import { yearOf } from './wiki'

const facts: Fact[] = [
  { title: 'Tyrannosaurus', theme: 'Dinosaure', description: 'genre de dinosaures théropodes', thumbnail: 't.jpg', year: -68000000 },
  { title: 'Diplodocus', theme: 'Dinosaure', description: 'genre de sauropodes', year: -154000000 },
  { title: 'Triceratops', theme: 'Dinosaure', description: 'genre de cératopsiens', year: -68000000 },
  { title: 'Stegosaurus', theme: 'Dinosaure', description: 'Stegosaurus est un genre', year: -155000000 },
  { title: 'Jazz', theme: 'Musique', description: 'genre musical', year: 1910 },
]
const rand = () => 0.42

describe('makeQuestion', () => {
  it('description : 4 choix dont la bonne réponse, leurres du même thème', () => {
    const q = makeQuestion('desc', facts[0], facts, 'fr', rand)!
    expect(q.prompt).toBe('genre de dinosaures théropodes')
    expect(q.choices).toHaveLength(4)
    expect(q.choices).toContain('Tyrannosaurus')
    expect(q.choices).not.toContain('Jazz')
  })
  it('refuse une description qui donne la réponse', () => {
    expect(makeQuestion('desc', facts[3], facts, 'fr', rand)).toBeNull()
  })
  it('plus ancien : les leurres sont tous plus récents', () => {
    const q = makeQuestion('oldest', facts[3], facts, 'fr', rand)!
    expect(q.choices).toContain('Stegosaurus')
    for (const c of q.choices.filter((c) => c !== 'Stegosaurus')) expect(facts.find((f) => f.title === c)!.year!).toBeGreaterThan(-155000000)
    expect(makeQuestion('oldest', facts[4], facts, 'fr', rand)).toBeNull()
  })
  it('image : seulement si l’article a une image', () => {
    expect(makeQuestion('image', facts[0], facts, 'fr', rand)?.image).toBe('t.jpg')
    expect(makeQuestion('image', facts[1], facts, 'fr', rand)).toBeNull()
  })
})

describe('buildQuiz', () => {
  it('met les révisions dues en premier et ne répète pas un article', () => {
    const qs = buildQuiz(facts, 'fr', ['fr|desc|Diplodocus', 'en|desc|Jazz'], rand)
    expect(qs[0].id).toBe('fr|desc|Diplodocus')
    expect(new Set(qs.map((q) => q.title)).size).toBe(qs.length)
  })
})

describe('progression', () => {
  it('niveaux par thème', () => {
    expect([2, 3, 10, 25].map(level)).toEqual([undefined, 'curious', 'connoisseur', 'expert'])
  })
  it('révision espacée : faux revient demain, juste espace de plus en plus', () => {
    const now = new Date('2026-12-12T12:00:00Z')
    expect(nextReview(undefined, false, now)).toEqual({ box: 0, due: '2026-12-13' })
    expect(nextReview(undefined, true, now)).toEqual({ box: 1, due: '2026-12-13' })
    expect(nextReview({ box: 2, due: '' }, true, now)).toEqual({ box: 3, due: '2026-12-16' })
    expect(dueIds({ a: { box: 0, due: '2026-12-12' }, b: { box: 1, due: '2026-12-14' } }, now)).toEqual(['a'])
  })
  it('année Wikidata', () => {
    expect(yearOf({ P571: [{ mainsnak: { datavalue: { value: { time: '-0753-04-21T00:00:00Z' } } } }] })).toBe(-753)
    expect(yearOf({})).toBeUndefined()
  })
})
