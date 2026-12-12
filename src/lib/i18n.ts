import type { Lang } from './wiki'

const strings = {
  fr: {
    tagline: 'Choisis un thème, on te guide vers des sujets à découvrir.',
    placeholder: 'Dinosaures, Rome antique, volcans, jazz…',
    explore: 'Explorer',
    essentials: 'Incontournables',
    surprises: 'Surprises',
    loading: 'Recherche en cours…',
    notFound: 'Aucun article trouvé pour ce thème.',
    error: 'Impossible de joindre Wikipédia.',
    back: '← Retour',
    source: 'Lire sur Wikipédia',
    read: 'articles lus',
    themes: 'thèmes explorés',
    streak: 'jours d’affilée',
    license: 'Contenu issu de Wikipédia, sous licence CC BY-SA 4.0.',
  },
  en: {
    tagline: 'Pick a topic and we’ll guide you to things worth discovering.',
    placeholder: 'Dinosaurs, Ancient Rome, volcanoes, jazz…',
    explore: 'Explore',
    essentials: 'Must-reads',
    surprises: 'Surprises',
    loading: 'Searching…',
    notFound: 'No article found for this topic.',
    error: 'Could not reach Wikipedia.',
    back: '← Back',
    source: 'Read on Wikipedia',
    read: 'articles read',
    themes: 'topics explored',
    streak: 'day streak',
    license: 'Content from Wikipedia, licensed CC BY-SA 4.0.',
  },
} satisfies Record<Lang, Record<string, string>>

export type StringKey = keyof typeof strings.fr
export const t = (lang: Lang, key: StringKey) => strings[lang][key]
export const defaultLang = (): Lang => (navigator.language?.startsWith('fr') ? 'fr' : 'en')
