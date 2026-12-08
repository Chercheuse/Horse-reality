import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTip, useWidth } from '../components/viz.jsx'
import HorsePicker from '../components/HorsePicker.jsx'
import { Photo } from '../components/bits.jsx'
import { descendants, deltaVsLineParent } from '../lib/records.js'
import { colourSurprise } from '../lib/colour.js'

export default function Bloodlines({ herd }) {
  const [params, setParams] = useSearchParams()
  const withKids = herd.list.filter((h) => (herd.kids.get(h.id) || []).length)
  const founder = herd.byId.get(params.get('h')) || withKids.sort((a, b) => (herd.kids.get(b.id).length - herd.kids.get(a.id).length))[0]
  const maxDepth = 30
  const gens = useMemo(() => (founder ? descendants(herd, founder.id, maxDepth).filter((g) => g.length) : []), [herd, founder])
  if (!founder) return <p className="empty card">No horse has foals recorded yet.</p>

  const lineIds = new Set([founder.id, ...gens.flat().map((h) => h.id)])
  const all = gens.flat()
  const best = all.reduce((b, h) => (h.d.gp !== null && (!b || h.d.gp > b.d.gp) ? h : b), null)
  const surprises = all.map((h) => ({ h, why: colourSurprise(h, herd.byId, herd.list) })).filter((x) => x.why)
  const ups = all.filter((h) => h.roll === 'Roll Up').length, downs = all.filter((h) => h.roll === 'Roll Down').length
  const genStats = gens.map((g, i) => {
    const gps = g.map((h) => h.d.gp).filter((v) => v !== null)
    return { gen: i + 1, n: g.length, avg: gps.length ? gps.reduce((a, b) => a + b, 0) / gps.length : null, best: gps.length ? Math.max(...gps) : null }
  })
  const fgp = founder.d.gp

  const kidsOf = (id) => (herd.kids.get(id) || []).map((k) => herd.byId.get(k)).filter(Boolean).sort((a, b) => (b.d.gp ?? 0) - (a.d.gp ?? 0))
  const surpriseIds = new Set(surprises.map((x) => x.h.id))
  const shown = new Set()
  const sireDam = (h) => `by ${herd.byId.get(h.sireId)?.name || h.sireName || 'unknown'} out of ${herd.byId.get(h.damId)?.name || h.damName || 'unknown'}`

  // one horse and everyone below it, as a tree with connecting lines
  const Node = ({ h, depth }) => {
    const first = !shown.has(h.id)
    shown.add(h.id)
    const dlt = depth ? deltaVsLineParent(h, lineIds, herd.byId) : null
    const kids = first && depth < maxDepth ? kidsOf(h.id) : []
    return (
      <div className="ft-node">
        <Link to={`/horse/${h.id}`} className={`ft-card ${depth ? '' : 'root'} ${dlt > 0 ? 'up' : dlt < 0 ? 'down' : ''}`} title={`${h.name} · ${sireDam(h)}`}>
          <Photo horse={h} className="thumb ft-pic" />
          <span className="ft-txt">
            <b>{surpriseIds.has(h.id) ? '★ ' : ''}{h.name}</b>
            <small>{h.gender === 'Mare' ? '♀' : '♂'} {h.d.coat}</small>
            <span className="ft-gp">{h.d.gp ?? '—'} GP{dlt !== null && <em>{dlt > 0 ? '▲' : dlt < 0 ? '▼' : '='} {Math.abs(dlt)}</em>}</span>
          </span>
        </Link>
        {!first && <span className="ft-again">already shown above</span>}
        {kids.length > 0 && <div className="ft-kids">{kids.map((k) => <Node key={k.id} h={k} depth={depth + 1} />)}</div>}
      </div>
    )
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>Bloodlines</h1><p className="muted">Pick a horse to see every foal it has produced, and whether its line went up or down in GP.</p></div>
        <div style={{ width: 340 }}><HorsePicker horses={withKids} value={founder.id} onChange={(id) => id && setParams({ h: id }, { replace: true })} allowClear={false} placeholder="Pick a founder…" /></div>
      </div>

      <div className="card bl-hero">
        <Photo horse={founder} className="bl-photo" />
        <div className="bl-id">
          <small className="bl-kicker">Founder of this line</small>
          <h2><Link to={`/horse/${founder.id}`}>{founder.name}</Link></h2>
          <div className="muted">{founder.breed} · {founder.gender} · {founder.d.age ?? '?'} years · {founder.d.coat}</div>
          <div className="muted" style={{ fontSize: 13 }}>{sireDam(founder)} · bred by {founder.breeder || founder.bredBy || '—'}</div>
          <div className="bl-chips">
            <span><em>GP</em><b>{fgp ?? '—'}</b></span>
            <span><em>Confo</em><b>{founder.d.vg}/12</b></span>
            <span><em>Health</em><b>{founder.d.exc}/6</b></span>
          </div>
        </div>
        <div className="bl-stats">
          <div><em>Foals</em><b>{gens[0]?.length || 0}</b></div>
          <div><em>Descendants</em><b>{all.length}</b></div>
          <div><em>Generations</em><b>{gens.filter((g) => g.length).length}</b></div>
          <div className="good"><em>Beat their parent</em><b>{all.filter((h) => (deltaVsLineParent(h, lineIds, herd.byId) ?? 0) > 0).length}</b></div>
          <div className="bad"><em>Below their parent</em><b>{all.filter((h) => (deltaVsLineParent(h, lineIds, herd.byId) ?? 0) < 0).length}</b></div>
          <div><em>Best descendant</em><b className="small">{best ? <Link to={`/horse/${best.id}`}>{best.name} · {best.d.gp}</Link> : '—'}</b></div>
          {(ups > 0 || downs > 0) && <div><em>Roll ups / downs</em><b>{ups} / {downs}</b></div>}
          <div><em>Colour surprises</em><b>{surprises.length}</b></div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h2 style={{ margin: 0 }}>Family tree</h2>
          <span className="muted" style={{ fontSize: 12.5 }}>▲ / ▼ = GP against the parent in this line · ★ = colour surprise · click any horse to open it</span>
        </div>
        <div className="ft-scroll"><Node h={founder} depth={0} /></div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: surprises.length ? 'minmax(0,2fr) minmax(0,1fr)' : '1fr', marginTop: 16 }}>
        <div className="card">
          <h2>GP down the line</h2>
          <p className="muted" style={{ marginTop: -6, fontSize: 13 }}>Every dot is one horse. The dashed line is the founder's GP; the purple line joins each generation's average.</p>
          <GenDots gens={gens} founder={founder} />
        </div>
        {surprises.length > 0 && (
          <div className="card">
            <h2>★ Colour surprises</h2>
            <p className="muted" style={{ marginTop: -6, fontSize: 13 }}>A foal whose colour can't come from its recorded parents' genes — worth checking the parents.</p>
            {surprises.map(({ h, why }) => (
              <div key={h.id} style={{ padding: '8px 0', borderBottom: '1px solid #efeaf6', fontSize: 13 }}>
                <Link to={`/horse/${h.id}`}><b>{h.name}</b></Link>
                <div>{why}</div>
                <div className="muted">parents: {herd.byId.get(h.sireId)?.name} × {herd.byId.get(h.damId)?.name}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// One column per generation, one dot per horse (green above the founder, red below).
function GenDots({ gens, founder }) {
  const [tip, show, hide] = useTip()
  const [hover, setHover] = useState(null)
  const [box, W] = useWidth(640)
  const nav = useNavigate()
  const fgp = founder.d.gp
  const cols = [[founder], ...gens].map((g, i) => ({ i, list: g.filter((h) => h.d.gp !== null) })).filter((c) => c.i === 0 || c.list.length)
  const vals = cols.flatMap((c) => c.list.map((h) => h.d.gp))
  if (vals.length < 2 || fgp === null) return <p className="muted">Not enough GP recorded in this line yet.</p>
  const lo = Math.floor((Math.min(...vals) - 5) / 10) * 10, hi = Math.ceil((Math.max(...vals) + 5) / 10) * 10
  const H = 280, L = 44, R = 16, T = 18, B = 38
  const cw = (W - L - R) / cols.length
  const x = (i) => L + cw * i + cw / 2
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  const ticks = []
  for (let v = lo; v <= hi; v += (hi - lo) > 60 ? 20 : 10) ticks.push(v)
  const avg = cols.map((c) => ({ i: c.i, v: c.list.reduce((a, h) => a + h.d.gp, 0) / c.list.length }))
  return (
    <div ref={box} onMouseLeave={() => { hide(); setHover(null) }}>
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="GP of every horse in the line, by generation" style={{ display: 'block' }}>
      {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#eee9f6" /><text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#7a7290">{v}</text></g>)}
      <line x1={L} x2={W - R} y1={y(fgp)} y2={y(fgp)} stroke="#8b80a6" strokeDasharray="5 4" />
      <text x={W - R} y={y(fgp) - 6} textAnchor="end" fontSize="11" fill="#5b5274">founder {fgp}</text>
      <polyline points={avg.map((a, k) => `${x(k)},${y(a.v)}`).join(' ')} fill="none" stroke="#6a4ce2" strokeWidth="2" />
      {cols.map((c, k) => (
        <g key={c.i}>
          {c.list.map((h, j) => {
            const off = c.list.length > 1 ? ((j % 7) - 3) * Math.min(9, cw / 10) : 0
            const col = c.i === 0 ? '#241a3d' : h.d.gp > fgp ? '#2e9b57' : h.d.gp < fgp ? '#d9534f' : '#8b80a6'
            const on = hover === h.id
            const diff = h.d.gp - fgp
            return (
              <circle key={h.id} cx={x(k) + off} cy={y(h.d.gp)} r={on ? 10 : c.i === 0 ? 7 : 6} fill={col} stroke="#fff" strokeWidth={on ? 3 : 2}
                opacity={hover && !on ? 0.45 : 1} style={{ cursor: 'pointer', transition: 'r .12s, opacity .12s' }}
                onMouseEnter={() => setHover(h.id)}
                onMouseMove={(e) => show(e, <div className="dot-tip"><Photo horse={h} className="thumb dot-tip-pic" /><div><b>{h.name}</b><br />{c.i === 0 ? 'Founder' : `Generation ${c.i}`} · {h.d.gp} GP<br />{c.i === 0 ? '' : <span className={diff >= 0 ? 'up' : 'down'}>{diff >= 0 ? '▲ +' : '▼ '}{diff} against the founder</span>}<br /><small>Click to open</small></div></div>)}
                onClick={() => nav(`/horse/${h.id}`)} />
            )
          })}
          <text x={x(k)} y={H - 12} textAnchor="middle" fontSize="12" fill="#4d4566" fontWeight="600">{c.i === 0 ? 'Founder' : `Gen ${c.i}`}</text>
          {c.i > 0 && <text x={x(k)} y={H - 0} textAnchor="middle" fontSize="10.5" fill="#8b80a6">{c.list.length} horse{c.list.length === 1 ? '' : 's'}</text>}
        </g>
      ))}
    </svg>
    {tip}
    </div>
  )
}
