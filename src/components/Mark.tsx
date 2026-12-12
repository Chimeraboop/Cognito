/** Le logo « Fente » : un disque fendu jusqu'au centre. Prend la couleur du texte. */
export function Mark({ size = 28, spin = false }: { size?: number; spin?: boolean }) {
  return (
    <svg className={spin ? 'mark spin' : 'mark'} width={size} height={size} viewBox="96 96 320 320" aria-hidden>
      <path d="M402.97 226 A150 150 0 1 0 402.97 286 L256 286 A30 30 0 0 1 256 226Z" fill="currentColor" />
    </svg>
  )
}

/** Progression vers le prochain niveau : un anneau qui se referme, ouvert là où le logo est fendu. */
export function Ring({ value, size = 44 }: { value: number; size?: number }) {
  const r = 18, c = 2 * Math.PI * r, gap = 0.06
  const arc = (from: number, len: number) => ({ strokeDasharray: `${len * c} ${c}`, strokeDashoffset: -from * c })
  return (
    <svg className="ring" width={size} height={size} viewBox="0 0 44 44" aria-hidden>
      <circle cx="22" cy="22" r={r} style={arc(gap / 2, 1 - gap)} className="ring-track" />
      {value > 0 && <circle cx="22" cy="22" r={r} style={arc(gap / 2, (1 - gap) * Math.min(value, 1))} className="ring-fill" />}
    </svg>
  )
}
