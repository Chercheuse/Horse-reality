import { useState } from 'react'
import { GP_STATS } from '../lib/model.js'
import { FloatTip } from './viz.jsx'

// Ten GP sub-stats on a radar. Series colours: fixed categorical order.
export const SERIES = ['#257de0', '#f47230', '#00b894', '#6a4ce2']

export default function Radar({ series, size = 360, min = 0, max = 100, legend = false }) {
  const [tip, setTip] = useState(null)
  // click a horse (its shape, a dot or its legend chip) to show only that horse; click again to show all
  const [only, setOnly] = useState(null)
  const pick = (name) => setOnly((o) => (o === name ? null : name))
  const c = size / 2, r = c - 54
  const n = GP_STATS.length
  const ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n
  const pt = (i, v) => {
    const k = Math.max(0, Math.min(1, (v - min) / (max - min)))
    return [c + Math.cos(ang(i)) * r * k, c + Math.sin(ang(i)) * r * k]
  }
  const rings = [0.25, 0.5, 0.75, 1]
  return (
    <div style={{ position: 'relative' }}>
      {legend && (
        <div className="radar-legend">
          {series.map((s, si) => (
            <button key={s.name + si} type="button" className={`${only === s.name ? 'on' : ''} ${only && only !== s.name ? 'off' : ''}`} onClick={() => pick(s.name)} title={only === s.name ? 'Show all horses again' : 'Show only this horse'}>
              <i style={{ background: s.color }} />{s.name}
            </button>
          ))}
          {only && <button type="button" className="radar-all" onClick={() => setOnly(null)}>Show all</button>}
        </div>
      )}
      <svg viewBox={`0 0 ${size} ${size}`} width="100%" style={{ maxWidth: size }} role="img" aria-label="Genetic potential sub-stats" onMouseLeave={() => setTip(null)}>
        {rings.map((k) => (
          <polygon key={k} points={GP_STATS.map((_, i) => pt(i, min + k * (max - min)).join(',')).join(' ')} fill="none" stroke="#e7e7e7" />
        ))}
        {GP_STATS.map(([, label], i) => {
          const [x, y] = pt(i, max)
          const [lx, ly] = [c + Math.cos(ang(i)) * (r + 26), c + Math.sin(ang(i)) * (r + 18)]
          return (
            <g key={label}>
              <line x1={c} y1={c} x2={x} y2={y} stroke="#eee" />
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="10.5" fill="#666">{label}</text>
            </g>
          )
        })}
        {series.map((s, si) => {
          const vals = GP_STATS.map(([k]) => s.values[k])
          if (vals.every((v) => v === null || v === undefined)) return null
          if (only && only !== s.name) return null
          const pts = vals.map((v, i) => pt(i, v ?? min))
          return (
            <g key={s.name + si} style={{ cursor: 'pointer' }} onClick={() => pick(s.name)}>
              <polygon points={pts.map((p) => p.join(',')).join(' ')} fill={s.color} fillOpacity={only ? 0.22 : 0.12} stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '5 4' : undefined} />
              {pts.map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="4" fill={s.color} stroke="#fff" strokeWidth="1.5"
                  onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, text: `${s.name} · ${GP_STATS[i][1]}: ${vals[i] ?? '—'}` })} />
              ))}
              {only && pts.map(([x, y], i) => vals[i] != null && <text key={'v' + i} x={x} y={y - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill={s.color}>{vals[i]}</text>)}
            </g>
          )
        })}
        <text x={c + 3} y={c - r * 0.5 - 2} fontSize="9" fill="#aaa">{Math.round(min + 0.5 * (max - min))}</text>
        <text x={c + 3} y={c - r - 2} fontSize="9" fill="#aaa">{max}</text>
      </svg>
      {tip && <FloatTip x={tip.x} y={tip.y}>{tip.text}</FloatTip>}
    </div>
  )
}
