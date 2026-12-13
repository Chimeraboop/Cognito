import { useEffect, useState } from 'react'
import { completions, type Lang } from '../lib/wiki'

interface Props { lang: Lang; value: string; placeholder: string; onChange: (v: string) => void; onPick: (title: string) => void }

/** Champ du thème avec saisie semi-automatique (titres Wikipédia, fautes de frappe tolérées).
 * Flèches pour choisir, Entrée pour valider, Échap pour fermer. Sans choix, Entrée envoie le texte tel quel. */
export default function ThemeSearch({ lang, value, placeholder, onChange, onPick }: Props) {
  const [items, setItems] = useState<string[]>([])
  const [active, setActive] = useState(-1)
  const [typed, setTyped] = useState(false) // la liste ne s'ouvre que si l'on tape, pas quand une idée remplit le champ

  useEffect(() => {
    if (!typed || value.trim().length < 2) return
    let alive = true
    const timer = setTimeout(() => completions(lang, value.trim()).then((r) => alive && (setItems(r), setActive(-1))).catch(() => {}), 200)
    return () => { alive = false; clearTimeout(timer) }
  }, [lang, value, typed])

  const open = typed && value.trim().length >= 2 && items.length > 0
  function pick(title: string) {
    setTyped(false)
    setItems([])
    onPick(title)
  }
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') {
      // Avec un titre choisi : on l'explore tel quel. Sinon le formulaire envoie le texte tapé.
      if (active >= 0 && open) { e.preventDefault(); pick(items[active]) } else setTyped(false)
      return
    }
    if (!open) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      // De -1 (le texte tapé) au dernier titre, en boucle.
      const d = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => i + d >= items.length ? -1 : i + d < -1 ? items.length - 1 : i + d)
    } else if (e.key === 'Escape') {
      setItems([])
    }
  }

  return (
    <div className="combo">
      <input
        id="q"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls="q-list"
        aria-activedescendant={active >= 0 ? `q-opt-${active}` : undefined}
        value={value}
        onChange={(e) => { setTyped(true); onChange(e.target.value) }}
        onKeyDown={onKeyDown}
        onBlur={() => setItems([])}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
      />
      {open && (
        <ul id="q-list" role="listbox" className="combo-list">
          {items.map((title, i) => (
            <li
              key={title}
              id={`q-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(title) }}
              onMouseEnter={() => setActive(i)}
            >{title}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
