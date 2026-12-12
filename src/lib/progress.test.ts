import { beforeEach, describe, expect, it } from 'vitest'
import { exportProgress, importProgress, load, markRead } from './progress'

const store = new Map<string, string>()
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
} as Storage

describe('export / import', () => {
  beforeEach(() => store.clear())

  it('fusionne sans perdre ni doubler', () => {
    markRead('Volcan', 'fr', 'Volcans')
    const other = { read: [{ title: 'Volcan', lang: 'fr', theme: 'Volcans', at: '' }, { title: 'Jazz', lang: 'fr', theme: 'Jazz', at: '' }], themes: ['Jazz'], days: ['2026-01-01'], reviews: { 'fr|desc|Jazz': { box: 2, due: '2026-01-05' } } }
    const p = importProgress(JSON.stringify(other))
    expect(p.read.map((r) => r.title)).toEqual(['Volcan', 'Jazz'])
    expect(p.themes).toEqual(['Volcans', 'Jazz'])
    expect(p.days[0]).toBe('2026-01-01')
    expect(p.reviews['fr|desc|Jazz'].box).toBe(2)
    expect(JSON.parse(exportProgress())).toEqual(load())
  })

  it('refuse un fichier qui n’est pas une progression', () => {
    expect(() => importProgress('{"foo": 1}')).toThrow()
    expect(() => importProgress('pas du json')).toThrow()
  })
})
