import { usePhoto } from '../useHerd.js'

const GRADE_CLASS = {
  'Very good': 'g-vg', 'G+': 'g-gp', Good: 'g-good', Average: 'g-avg', 'Below average': 'g-ba',
  Poor: 'g-poor', Fair: 'g-fair', Excellent: 'g-exc',
}
export function Grade({ value }) {
  if (!value) return <span className="muted">—</span>
  return <span className={`pill ${GRADE_CLASS[value] || ''}`}>{value}</span>
}

// The game serves every horse picture in three sizes: small 150px (~20 KB),
// medium 250px (~45 KB) and large 550px (~165 KB). Ask for the size the box needs.
const GAME_IMG = /^(https:\/\/horse-img\.horsereality\.com\/)(small|medium|large)\//
// Served through the herd book's own /gimg/ address, so the picture store
// (public/img-sw.js) can keep a copy and show it instantly next time.
export function gameImg(url, size) {
  return typeof url === 'string' && GAME_IMG.test(url) ? url.replace(GAME_IMG, `/gimg/${size}/`) : url
}
const BIG = /\b(bigphoto|cmpphoto|sc-img|scan-img|tc-img|wb-img)\b/
const TINY = /\b(thumb|pc-foal|pp-fimg)\b/
export function gameSrc(url, className = '') {
  if (!GAME_IMG.test(url || '')) return { src: url }
  if (BIG.test(className)) return { src: gameImg(url, 'large') }
  const [one, two] = TINY.test(className) ? ['small', 'medium'] : ['medium', 'large']
  return { src: gameImg(url, one), srcSet: `${gameImg(url, one)} 1x, ${gameImg(url, two)} 2x` }
}

export function Photo({ horse, className = 'thumb', alt = '' }) {
  const stored = usePhoto(horse?.id)
  const src = stored || horse?.imageUrl
  if (!src) return <div className={className} aria-hidden="true" />
  return <img className={`${className} hphoto`} {...(stored ? { src } : gameSrc(src, className))} alt={alt} loading="lazy" decoding="async" />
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
