import { describe, expect, it } from 'vitest'
import { rank, shortlist, type Candidate, type Source } from './suggest'
import { streak } from './progress'
import type { PageInfo } from './wiki'

const info = (title: string, pageviews: number, extra: Partial<PageInfo> = {}): PageInfo =>
  ({ title, pageviews, length: 20000, isDisambiguation: false, ...extra })
const cand = (title: string, ...sources: Source[]): [string, Candidate] => [title, { title, sources: new Set(sources) }]

describe('rank', () => {
  const candidates = new Map([
    cand('Tyrannosaurus', 'link', 'morelike'),
    cand('Diplodocus', 'link', 'category'),
    cand('Clade', 'link', 'morelike'),
    cand('Ornithischia', 'category', 'morelike'),
    cand('Paris', 'link'),
    cand('Liste des dinosaures', 'link', 'morelike'),
    cand('Rex (homonymie)', 'link', 'morelike'),
  ])
  const infos = [
    info('Tyrannosaurus', 90000), info('Diplodocus', 40000), info('Clade', 3000),
    info('Ornithischia', 2000), info('Paris', 500000),
    info('Liste des dinosaures', 50000), info('Rex (homonymie)', 100, { isDisambiguation: true }),
  ]
  const r = rank('Dinosaure', candidates, infos)

  it('met les sujets populaires et pertinents en incontournables', () => {
    expect(r.essentials.map((s) => s.title).slice(0, 2)).toEqual(['Tyrannosaurus', 'Diplodocus'])
  })
  it('fait ressortir les sujets pertinents mais peu connus en surprises', () => {
    expect(r.surprises.map((s) => s.title)).toEqual(['Ornithischia', 'Clade'])
  })
  it('écarte un sujet populaire cité une seule fois quand il y a assez de résultats', () => {
    const many = new Map(candidates)
    const more = ['A', 'B', 'C', 'D', 'E', 'F'].map((t) => info(t, 100000))
    for (const m of more) many.set(m.title, { title: m.title, sources: new Set<Source>(['link', 'morelike']) })
    const r2 = rank('Dinosaure', many, [...infos, ...more])
    expect(r2.essentials.map((s) => s.title)).not.toContain('Paris')
  })
  it('écarte un sujet bien plus connu que le thème, relié seulement par des liens', () => {
    const c = new Map([...candidates, cand('Japon', 'link', 'backlink')])
    const r2 = rank('Dinosaure', c, [...infos, info('Dinosaure', 10000), info('Japon', 60000)])
    expect([...r2.essentials, ...r2.surprises].map((s) => s.title)).not.toContain('Japon')
  })
  it('ne montre pas deux fois la même page (redirections)', () => {
    const r2 = rank('Dinosaure', candidates, [...infos, info('Tyrannosaurus', 90000)])
    expect(r2.essentials.filter((s) => s.title === 'Tyrannosaurus')).toHaveLength(1)
  })
  it('écarte un sujet relié par un seul signal, même peu connu', () => {
    const c = new Map([...candidates, cand('Pokémon', 'morelike'), cand('Tuile', 'category')])
    const r2 = rank('Dinosaure', c, [...infos, info('Pokémon', 100), info('Tuile', 100)])
    expect(r2.surprises.map((s) => s.title)).not.toContain('Pokémon')
    expect(r2.surprises.map((s) => s.title)).not.toContain('Tuile')
  })
  it('écarte un sujet relié seulement par des liens réciproques (bandeau commun)', () => {
    const c = new Map([...candidates, cand('Botanique', 'link', 'backlink')])
    const r2 = rank('Dinosaure', c, [...infos, info('Botanique', 100)])
    expect(r2.surprises.map((s) => s.title)).not.toContain('Botanique')
  })
  it('écarte listes et pages d’homonymie', () => {
    const all = [...r.essentials, ...r.surprises].map((s) => s.title)
    expect(all).not.toContain('Liste des dinosaures')
    expect(all).not.toContain('Rex (homonymie)')
  })
})

describe('shortlist', () => {
  it('garde d’abord les candidats reliés par plusieurs signaux', () => {
    const c = new Map([cand('B', 'link'), cand('A', 'link', 'backlink'), cand('C', 'morelike')])
    expect(shortlist(c, 2)).toEqual(['A', 'C'])
  })
  it('sépare incontournables et surprises même quand des vues manquent', () => {
    const c = new Map(['A', 'B', 'C', 'D'].map((t) => cand(t, 'link', 'morelike')))
    const r2 = rank('X', c, [info('A', 500), info('B', 0), info('C', 0), info('D', 0)])
    expect(r2.surprises).toHaveLength(2)
  })
})

describe('streak', () => {
  it('compte les jours consécutifs', () => {
    expect(streak(['2026-12-10', '2026-12-11', '2026-12-12'], new Date('2026-12-12T12:00:00Z'))).toBe(3)
    expect(streak(['2026-12-10', '2026-12-11'], new Date('2026-12-12T12:00:00Z'))).toBe(2)
    expect(streak(['2026-12-09'], new Date('2026-12-12T12:00:00Z'))).toBe(0)
  })
})
