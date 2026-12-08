import { usePhoto } from '../useHerd.js'

const GRADE_CLASS = {
  'Very good': 'g-vg', 'G+': 'g-gp', Good: 'g-good', Average: 'g-avg', 'Below average': 'g-ba',
  Poor: 'g-poor', Fair: 'g-fair', Excellent: 'g-exc',
}
export function Grade({ value }) {
  if (!value) return <span className="muted">—</span>
  return <span className={`pill ${GRADE_CLASS[value] || ''}`}>{value}</span>
}

export function Photo({ horse, className = 'thumb', alt = '' }) {
  const stored = usePhoto(horse?.id)
  const src = stored || horse?.imageUrl
  if (!src) return <div className={className} aria-hidden="true" />
  return <img className={`${className} hphoto`} src={src} alt={alt} loading="lazy" />
}

/** COI with a status dot + words, never colour alone. Value is a percentage. */
export function Coi({ value, settings, calc }) {
  const v = value ?? (calc !== undefined && calc !== null ? calc * 100 : null)
  if (v === null || v === undefined) return <span className="muted">—</span>
  const watch = settings?.coiWatch ?? 6.25, high = settings?.coiHigh ?? 12.5
  const [cls, word] = v >= high ? ['st-bad', 'high'] : v >= watch ? ['st-warn', 'watch'] : ['st-good', 'low']
  const est = value === null || value === undefined
  return (
    <span className={`status ${cls}`} title={est ? 'Worked out from the pedigree in your herd book' : 'From the game'}>
      {v.toFixed(2)}%{est ? '*' : ''} <span className="muted" style={{ fontWeight: 400 }}>{word}</span>
    </span>
  )
}

export function Bar({ value, color = 'var(--accent)' }) {
  const v = Math.max(0, Math.min(1, value || 0))
  return (
    <span style={{ display: 'inline-block', width: 80, height: 8, background: '#efe6d8', borderRadius: 4, verticalAlign: 'middle' }}>
      <span style={{ display: 'block', width: `${v * 100}%`, height: 8, background: color, borderRadius: 4 }} />
    </span>
  )
}
