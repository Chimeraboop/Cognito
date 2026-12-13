import { describe, expect, it } from 'vitest'
import { notesMarkdown, segments } from './ai'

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
