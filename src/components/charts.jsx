import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fmtPct, HR_DAYS_PER_YEAR } from '../lib/model.js'
import { Photo } from './bits.jsx'
import { FloatTip } from './viz.jsx'

// Breed colours: fixed order (reference palette slots 1-3 validate all-pairs for
// scatter). Colour follows the breed, never its rank.
export const BREED_COLORS = ['#257de0', '#f47230', '#00b894']
export const breedColor = (breeds, b) => BREED_COLORS[breeds.indexOf(b)] || '#8a8a8a'

function Tip({ tip }) {
  if (!tip) return null
  return <FloatTip x={tip.x} y={tip.y}>{tip.content}</FloatTip>
}

/** One dot per horse: when it was born (x) vs how close it is to the goal (y).
 *  The goal is the line at 100%; the dashed line is the herd's trend. */
export function GoalScatter({ horses, breeds, today = new Date() }) {
  const nav = useNavigate()
  const [tip, setTip] = useState(null)
  const [hov, setHov] = useState(null)
  const pts = horses.filter((h) => h.d.progress !== null && h.d.age !== null).map((h) => ({
    h, x: today.getTime() - h.d.age * HR_DAYS_PER_YEAR * 86400000, y: h.d.progress,
  }))
  if (pts.length < 2) return <p className="empty">Not enough horses with GP and an age yet.</p>
  const W = 760, H = 320, m = { l: 44, r: 16, t: 14, b: 34 }
  const xs = pts.map((p) => p.x), x0 = Math.min(...xs), x1 = Math.max(...xs)
  const yMin = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.y)) * 10) / 10 - 0.05)
  const sx = (x) => m.l + ((x - x0) / (x1 - x0 || 1)) * (W - m.l - m.r)
  const sy = (y) => H - m.b - ((y - yMin) / (1 - yMin)) * (H - m.t - m.b)
  // least-squares trend
  const n = pts.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = pts.reduce((a, p) => a + p.y, 0) / n
  const slope = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / (pts.reduce((a, p) => a + (p.x - mx) ** 2, 0) || 1)
  const ty = (x) => my + slope * (x - mx)
  const yTicks = []
  for (let v = Math.ceil(yMin * 10) / 10; v <= 1.0001; v += 0.1) yTicks.push(Math.round(v * 10) / 10)
  const yearTicks = []
  const d0 = new Date(x0), d1 = new Date(x1)
  for (let y = d0.getFullYear(), mo = d0.getMonth() + 1; new Date(y, mo, 1) <= d1; mo += 2) { const d = new Date(y, mo, 1); if (d >= d0) yearTicks.push(d) }
  const avgGap = 1 - my
  return (
    <div>
      <div className="legend">
        {breeds.filter((b) => pts.some((p) => p.h.breed === b)).map((b) => <span key={b}><i style={{ background: breedColor(breeds, b) }} />{b}</span>)}
        <span><i style={{ background: 'var(--ink)', borderRadius: 0, height: 2 }} />Ultimate goal (100%)</span>
        <span><i style={{ background: 'none', borderTop: '2px dashed var(--accent)', borderRadius: 0, height: 0 }} />Herd trend</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${n} horses; average ${fmtPct(my)} of the way to the goal`}
        onMouseLeave={() => { setTip(null); setHov(null) }}>
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={sy(v)} y2={sy(v)} stroke="#e7e7e7" />
            <text x={m.l - 6} y={sy(v) + 4} textAnchor="end" fontSize="11" fill="#666">{Math.round(v * 100)}%</text>
          </g>
        ))}
        {yearTicks.map((d) => (
          <text key={+d} x={sx(+d)} y={H - 12} textAnchor="middle" fontSize="11" fill="#666">{d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })}</text>
        ))}
        <text x={W - m.r} y={H - 0} textAnchor="end" fontSize="10" fill="#999">born (real date) → newer</text>
        <line x1={m.l} x2={W - m.r} y1={sy(1)} y2={sy(1)} stroke="var(--ink)" strokeWidth="2" />
        <text x={W - m.r} y={sy(1) - 5} textAnchor="end" fontSize="11" fontWeight="600" fill="var(--ink)">GOAL · 1000 GP · 12 VG · 6 Excellent</text>
        <line x1={sx(x0)} x2={sx(x1)} y1={sy(ty(x0))} y2={sy(ty(x1))} stroke="var(--accent)" strokeWidth="2" strokeDasharray="6 5" />
        {hov && <g pointerEvents="none">
          <line x1={sx(hov.x)} x2={sx(hov.x)} y1={sy(hov.y) - 6} y2={sy(1)} stroke="#241a3d" strokeWidth="1.5" strokeDasharray="3 3" />
          <rect x={sx(hov.x) + 6} y={(sy(hov.y) + sy(1)) / 2 - 10} width="74" height="20" rx="10" fill="#241a3d" />
          <text x={sx(hov.x) + 43} y={(sy(hov.y) + sy(1)) / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">{Math.round((1 - hov.y) * 100)}% to go</text>
        </g>}
        {pts.map((p) => (
          <circle key={p.h.id} onMouseEnter={() => setHov(p)} cx={sx(p.x)} cy={sy(p.y)} r="5" fill={breedColor(breeds, p.h.breed)} stroke="#fff" strokeWidth="2" style={{ cursor: 'pointer' }}
            onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, content: <><b>{p.h.name}</b><br />{p.h.breed} · {fmtPct(p.y)} of the way<br />{p.h.d.gp} GP · {p.h.d.vg}/12 VG · {p.h.d.exc}/6 Exc<br /><b>{Math.round((1 - p.y) * 100)}% below the goal line</b><br /><span style={{ opacity: .8 }}>{p.h.d.needs ? `Needs ${p.h.d.needs}` : 'At the goal!'}</span></> })}
            onClick={() => nav(`/horse/${p.h.id}`)} />
        ))}
      </svg>
      <Tip tip={tip} />
      <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>
        On average your horses are <b>{fmtPct(my)}</b> of the way there — <b>{fmtPct(avgGap)}</b> below the line.{' '}
        {Math.abs(slope * 365 * 86400000) < 0.005 ? 'The trend is flat so far.' : slope > 0 ? 'Newer horses sit closer to the goal: the trend is climbing.' : 'Newer horses sit further from the goal than older ones.'}
      </p>
    </div>
  )
}

/** Average and highest COI per breed, with how many horses have a COI at all. */
export function CoiByBreed({ rows, settings }) {
  const [tip, setTip] = useState(null)
  if (!rows.length) return <p className="empty">No breeds yet.</p>
  const maxV = Math.max(settings.coiHigh * 1.2, ...rows.map((r) => r.max || 0))
  const W = 520, rowH = 54, m = { l: 110, r: 70 }
  const H = rows.length * rowH + 26
  const sx = (v) => m.l + (v / maxV) * (W - m.l - m.r)
  return (
    <div>
      <div className="legend">
        <span><i style={{ background: '#257de0', borderRadius: 2 }} />Average COI</span>
        <span><i style={{ background: 'none', border: '2px solid var(--ink)', width: 3, height: 12, borderRadius: 0 }} />Highest horse</span>
        <span><i style={{ background: 'none', borderLeft: '2px dashed #8a5a00', borderRadius: 0 }} />Your “watch” and “high” levels</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" onMouseLeave={() => setTip(null)}>
        {[settings.coiWatch, settings.coiHigh].map((v, i) => (
          <g key={v}>
            <line x1={sx(v)} x2={sx(v)} y1={4} y2={H - 20} stroke={i ? '#dc3c3d' : '#8a5a00'} strokeDasharray="4 4" />
            <text x={sx(v) + (i ? 5 : -5)} y={H - 6} textAnchor={i ? 'start' : 'end'} fontSize="10.5" style={{ fill: 'var(--ink-2)' }}>{v}% {i ? 'high' : 'watch'}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const y = i * rowH + 10
          return (
            <g key={r.breed} onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, content: <><b>{r.breed}</b><br />Average {r.avg === null ? '—' : r.avg.toFixed(2) + '%'} · highest {r.max === null ? '—' : r.max.toFixed(2) + '%'}{r.maxName ? ` (${r.maxName})` : ''}<br />{r.known} of {r.n} horses have a COI ({r.fromGame} from the game)</> })}>
              <text x={m.l - 8} y={y + 16} textAnchor="end" fontSize="13" fontWeight="600" style={{ fill: 'var(--ink)' }}>{r.breed}</text>
              <text x={m.l - 8} y={y + 31} textAnchor="end" fontSize="11" style={{ fill: 'var(--ink-2)' }}>{r.known}/{r.n} known</text>
              <rect x={m.l} y={y + 4} width={W - m.l - m.r} height="26" rx="4" style={{ fill: 'var(--tint-2, #f1edf8)' }} />
              {r.avg !== null && <rect x={m.l} y={y + 4} width={Math.max(4, sx(r.avg) - m.l)} height="26" fill="#257de0" rx="4" />}
              {r.max !== null && <line x1={sx(r.max)} x2={sx(r.max)} y1={y} y2={y + 34} strokeWidth="3" style={{ stroke: 'var(--ink)' }} />}
              <text x={W - m.r + 8} y={y + 22} fontSize="12" style={{ fill: 'var(--ink)' }} className="num">{r.avg === null ? 'no data' : `${r.avg.toFixed(2)}%`}</text>
            </g>
          )
        })}
      </svg>
      <Tip tip={tip} />
    </div>
  )
}

/** Appaloosas split by Peacock status, as one 100% bar + named lists. */
export const PEACOCK_CATS = [
  ['peacock', 'Peacock', '#6a4ce2'],
  ['lp', 'Carries LP', '#257de0'],
  ['patn', 'Carries PATN1 only', '#00b894'],
  ['none', 'Not carrying', '#c3bcd2'],
  ['untested', 'Not tested', '#e4ddef'],
]
export function peacockCategory(h) {
  const lp = h.genetics?.lp, p = h.genetics?.patn1
  if ((h.markings || '').toLowerCase().includes('peacock')) return 'peacock'
  if (lp === 'LP/LP' || lp === 'LP/lp') return 'lp'
  if (p === 'PATN1/PATN1' || p === 'PATN1/patn1') return 'patn'
  if (lp || p) return 'none'
  return 'untested'
}
export function PeacockChart({ horses }) {
  const nav = useNavigate()
  const groups = Object.fromEntries(PEACOCK_CATS.map(([k]) => [k, []]))
  for (const h of horses) groups[peacockCategory(h)].push(h)
  for (const k in groups) groups[k].sort((a, b) => (b.d.gp ?? 0) - (a.d.gp ?? 0))
  const total = horses.length
  if (!total) return <p className="empty">No Appaloosas in this view.</p>
  const STEP = { peacock: 'The goal', lp: 'Halfway: has the LP gene', patn: 'Has the pattern gene', none: 'Tested, carries neither', untested: 'Needs a colour test' }
  const shown = PEACOCK_CATS.filter(([k]) => groups[k].length)
  const empty = PEACOCK_CATS.filter(([k]) => !groups[k].length)
  return (
    <div className="pk">
      <div className="pk-bar" role="img" aria-label={PEACOCK_CATS.map(([k, l]) => `${l}: ${groups[k].length}`).join(', ')}>
        {shown.map(([k, label, c]) => <span key={k} style={{ flex: groups[k].length, background: c }} title={`${label}: ${groups[k].length}`} />)}
      </div>
      <p className="pk-sum"><b>{groups.peacock.length}</b> of {total} Appaloosas {groups.peacock.length === 1 ? 'is' : 'are'} Peacock · <b>{groups.lp.length + groups.patn.length}</b> more carry a gene to get there</p>
      {shown.map(([k, label, c]) => (
        <div key={k} className="pk-group">
          <div className="pk-head"><i style={{ background: c }} /><b>{label}</b><span className="pk-n">{groups[k].length}</span><small>{STEP[k]}</small></div>
          <div className="pk-tiles">
            {groups[k].map((h) => (
              <button key={h.id} type="button" className="pk-tile" style={{ borderColor: c }} onClick={() => nav(`/horse/${h.id}`)} title={`${h.name} · ${h.d.gp ?? '—'} GP`}>
                <Photo horse={h} className="thumb pk-pic" />
                <span>{h.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      {empty.length > 0 && <p className="muted pk-empty">None yet: {empty.map(([, l]) => l).join(' · ')}</p>}
    </div>
  )
}
