// Interactive chart kit. Every chart: hover tooltip, hovered mark lifts and the
// rest dim, click opens the related horses where that makes sense.
// Colours: reference categorical order (fixed, never cycled), one-hue blue for
// magnitude, status colours only for good/bad states (always with a label).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createPortal } from 'react-dom'

export const CAT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
export const SEQ = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#257de0', '#1b64be', '#0f4a96', '#0e3d7e']
export const OTHER = '#a7a29a'
const GRID = '#ece6dc', AXIS = '#c9c1b4', TXT = '#5d6671'

// Drawn on <body>: a card that lifts with a transform would otherwise become the
// tooltip's frame and push it far from the pointer. Flips to stay in the window.
export function FloatTip({ x, y, children }) {
  const ref = useRef(null)
  const [pos, setPos] = useState({ left: x + 14, top: y + 14 })
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    const w = el.offsetWidth, h = el.offsetHeight, W = window.innerWidth, H = window.innerHeight
    setPos({
      left: x + 14 + w > W - 8 ? Math.max(8, x - 14 - w) : x + 14,
      top: y + 14 + h > H - 8 ? Math.max(8, y - 14 - h) : y + 14,
    })
  }, [x, y, children])
  return createPortal(<div ref={ref} className="tooltip" style={pos}>{children}</div>, document.body)
}

export function useTip() {
  const [tip, setTip] = useState(null)
  const show = (e, content) => setTip({ x: e.clientX, y: e.clientY, content })
  const hide = () => setTip(null)
  const el = tip && <FloatTip x={tip.x} y={tip.y}>{tip.content}</FloatTip>
  return [el, show, hide]
}

/** Measured pixel width, so SVG text stays at its real size. */
export function useWidth(fallback = 640) {
  const ref = useRef(null)
  const [w, setW] = useState(fallback)
  useLayoutEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.floor(e.contentRect.width))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

/** true one frame after mount, so marks can grow in from zero. */
export function useGrow() {
  const [on, setOn] = useState(false)
  useEffect(() => { const id = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(id) }, [])
  return on
}

const pct = (n, t) => (t ? `${Math.round((n / t) * 100)}%` : '—')

/* ---------- Donut ---------- */
function arc(cx, cy, r0, r1, a0, a1) {
  // a full circle (one slice at 100%): draw a whole ring, no seam at the top
  if (a1 - a0 >= Math.PI * 2 - 1e-4) {
    const ring = (r) => `M${cx - r},${cy} A${r},${r} 0 1 1 ${cx + r},${cy} A${r},${r} 0 1 1 ${cx - r},${cy} Z`
    return `${ring(r1)} ${ring(r0)}`
  }
  const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)]
  const large = a1 - a0 > Math.PI ? 1 : 0
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0)
  return `M${x0},${y0} A${r1},${r1} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${large} 0 ${x3},${y3} Z`
}

/** data: [{ label, n, color?, to? }] — max 8 slices, the rest fold into Other. */
export function Donut({ data, size = 190, unit = 'horses', title }) {
  const nav = useNavigate()
  const [hi, setHi] = useState(null)
  const grow = useGrow()
  let rows = data.filter((d) => d.n > 0)
  if (rows.length > 8) {
    const keep = rows.slice(0, 7)
    rows = [...keep, { label: 'Other', n: rows.slice(7).reduce((s, d) => s + d.n, 0), color: OTHER }]
  }
  rows = rows.map((d, i) => ({ ...d, color: d.color || CAT[i] }))
  const total = rows.reduce((s, d) => s + d.n, 0)
  if (!total) return <p className="muted">Nothing to show.</p>
  const c = size / 2, r1 = c - 6, r0 = r1 * 0.62
  let a = 0
  const solo = rows.length === 1 // one slice: a still, whole ring (no sweep, no seam)
  const segs = rows.map((d) => { const a0 = a; a += (d.n / total) * Math.PI * 2 * (grow || solo ? 1 : 0.0001); return { ...d, a0, a1: a } })
  const cur = hi !== null ? rows[hi] : null
  return (
    <div className="donut">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={title || rows.map((d) => `${d.label} ${d.n}`).join(', ')} onMouseLeave={() => setHi(null)}>
        {segs.map((s, i) => (
          <path key={s.label} d={arc(c, c, hi === i ? r0 - 2 : r0, hi === i ? r1 + 4 : r1, s.a0, s.a1)} fill={s.color} fillRule="evenodd"
            stroke={solo ? 'none' : 'var(--card)'} strokeWidth="2" opacity={hi === null || hi === i ? 1 : 0.35}
            style={{ transition: 'opacity .15s, d .5s', cursor: s.to ? 'pointer' : 'default' }}
            onMouseEnter={() => setHi(i)} onClick={() => s.to && nav(s.to)} />
        ))}
        <text x={c} y={c - 4} textAnchor="middle" fontSize="26" fontWeight="700" fill="var(--ink)">{cur ? cur.n : total}</text>
        <text x={c} y={c + 16} textAnchor="middle" fontSize="11.5" fill={TXT}>{cur ? `${pct(cur.n, total)} · ${cur.label}`.slice(0, 28) : unit}</text>
      </svg>
      <div className="donut-legend">
        {rows.map((d, i) => (
          <div key={d.label} className={`dl ${hi === i ? 'on' : ''} ${hi !== null && hi !== i ? 'dim' : ''}`}
            onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)} onClick={() => d.to && nav(d.to)} style={{ cursor: d.to ? 'pointer' : 'default' }}>
            <i style={{ background: d.color }} /><span>{d.label}</span><b>{d.n}</b><small>{pct(d.n, total)}</small>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Horizontal bars ---------- */
export function Bars({ data, color = '#257de0', unit = 'horses', max: maxIn, fmt = (v) => v }) {
  const nav = useNavigate()
  const [hi, setHi] = useState(null)
  const grow = useGrow()
  const [tip, show, hide] = useTip()
  const total = data.reduce((s, d) => s + d.n, 0)
  const max = maxIn || Math.max(1, ...data.map((d) => d.n))
  if (!data.length) return <p className="muted">Nothing to show.</p>
  return (
    <div className="hbars" onMouseLeave={() => { setHi(null); hide() }}>
      {data.map((d, i) => (
        <div key={d.label} className={`hb ${hi !== null && hi !== i ? 'dim' : ''} ${d.to ? 'link' : ''}`}
          onMouseEnter={() => setHi(i)} onMouseMove={(e) => show(e, <><b>{d.label}</b><br />{fmt(d.n)} {unit}{maxIn ? '' : ` · ${pct(d.n, total)} of all`}{d.note ? <><br />{d.note}</> : null}</>)}
          onClick={() => d.to && nav(d.to)}>
          <span className="hb-label">{d.label}</span>
          <span className="hb-track"><span className="hb-fill" style={{ width: grow ? `${(d.n / max) * 100}%` : 0, background: d.color || color, transitionDelay: `${i * 25}ms` }} /></span>
          <span className="hb-val">{fmt(d.n)}</span>
        </div>
      ))}
      {tip}
    </div>
  )
}

/* ---------- Vertical columns ---------- */
export function Columns({ data, height = 170, color = '#257de0', unit = 'horses', fmt = (v) => v }) {
  const nav = useNavigate()
  const [hi, setHi] = useState(null)
  const grow = useGrow()
  const [tip, show, hide] = useTip()
  const max = Math.max(1, ...data.map((d) => d.n))
  return (
    <div className="cols" style={{ height }} onMouseLeave={() => { setHi(null); hide() }}>
      {data.map((d, i) => (
        <div key={d.label} className={`col ${hi !== null && hi !== i ? 'dim' : ''}`} onMouseEnter={() => setHi(i)}
          onMouseMove={(e) => show(e, <><b>{d.label}</b><br />{fmt(d.n)} {unit}{d.note ? <><br />{d.note}</> : null}</>)} onClick={() => d.to && nav(d.to)}
          style={{ cursor: d.to ? 'pointer' : 'default' }}>
          <span className="col-val">{d.n ? fmt(d.n) : ''}</span>
          <span className="col-bar" style={{ height: grow ? `${(d.n / max) * 100}%` : 0, background: d.color || color, transitionDelay: `${i * 30}ms` }} />
          <span className="col-label">{d.label}</span>
        </div>
      ))}
      {tip}
    </div>
  )
}

/* ---------- Ring (one share) ---------- */
export function Ring({ value, total, label, color = '#00b894', size = 92 }) {
  const grow = useGrow()
  const [tip, show, hide] = useTip()
  const f = total ? value / total : 0
  const r = size / 2 - 8, C = 2 * Math.PI * r
  return (
    <div className="ring" onMouseMove={(e) => show(e, <><b>{label}</b><br />{value} of {total} horses{total - value ? <><br />{total - value} still missing</> : null}</>)} onMouseLeave={hide}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#ece6f6" strokeWidth="9" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
          strokeDasharray={`${C * (grow ? f : 0)} ${C}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dasharray .9s cubic-bezier(.2,.8,.2,1)' }} />
        <text x="50%" y="52%" textAnchor="middle" dominantBaseline="middle" fontSize="18" fontWeight="700" fill="var(--ink)">{Math.round(f * 100)}%</text>
      </svg>
      <div className="ring-label">{label}</div>
      {tip}
    </div>
  )
}

/* ---------- Gauge (semicircle) ---------- */
export function Gauge({ value, max, size = 150 }) {
  const grow = useGrow()
  const f = Math.min(1, max ? value / max : 0)
  const r = size / 2 - 10, cx = size / 2, cy = size / 2
  const L = Math.PI * r
  const col = f >= 0.95 ? '#dc3c3d' : f >= 0.85 ? '#fbb315' : '#257de0'
  return (
    <svg width={size} height={size / 2 + 6} viewBox={`0 0 ${size} ${size / 2 + 6}`} aria-label={`${value} of ${max}`}>
      <path d={`M10,${cy} A${r},${r} 0 0 1 ${size - 10},${cy}`} fill="none" stroke="#ece6f6" strokeWidth="12" strokeLinecap="round" />
      <path d={`M10,${cy} A${r},${r} 0 0 1 ${size - 10},${cy}`} fill="none" stroke={col} strokeWidth="12" strokeLinecap="round"
        strokeDasharray={`${L * (grow ? f : 0)} ${L}`} style={{ transition: 'stroke-dasharray 1s cubic-bezier(.2,.8,.2,1)' }} />
    </svg>
  )
}

/* ---------- 100% stacked bar rows ---------- */
/** rows: [{ label, parts: [{ key, n }] }], keys: [{ key, color }] */
export function StackRows({ rows, keys, unit = 'results' }) {
  const [tip, show, hide] = useTip()
  const [hk, setHk] = useState(null)
  const grow = useGrow()
  return (
    <div onMouseLeave={() => { hide(); setHk(null) }}>
      <div className="legend">{keys.map((k) => <span key={k.key} style={{ opacity: hk && hk !== k.key ? 0.4 : 1 }}><i style={{ background: k.color, borderRadius: 3 }} />{k.key}</span>)}</div>
      {rows.map((r) => {
        const total = r.parts.reduce((s, p) => s + p.n, 0)
        return (
          <div key={r.label} className="stackrow">
            <span className="hb-label">{r.label}</span>
            <span className="stack">
              {r.parts.filter((p) => p.n).map((p) => {
                const k = keys.find((x) => x.key === p.key)
                return (
                  <span key={p.key} className="seg" style={{ width: grow ? `${(p.n / total) * 100}%` : 0, background: k.color, opacity: hk && hk !== p.key ? 0.3 : 1 }}
                    onMouseEnter={() => setHk(p.key)}
                    onMouseMove={(e) => show(e, <><b>{r.label} · {p.key}</b><br />{p.n} {unit} · {pct(p.n, total)}</>)}>
                    {p.n / total > 0.09 ? <em style={{ color: ['#fbb315', '#f2a600'].includes(k.color) ? '#0b0b0b' : '#fff' }}>{pct(p.n, total)}</em> : null}
                  </span>
                )
              })}
            </span>
          </div>
        )
      })}
      {tip}
    </div>
  )
}

/* ---------- Treemap ---------- */
function squarify(items, x, y, w, h) {
  const out = []
  const rest = [...items]
  let rect = { x, y, w, h }
  const worst = (row, len) => {
    const s = row.reduce((a, b) => a + b.area, 0)
    const mx = Math.max(...row.map((r) => r.area)), mn = Math.min(...row.map((r) => r.area))
    return Math.max((len * len * mx) / (s * s), (s * s) / (len * len * mn))
  }
  const lay = (row) => {
    const s = row.reduce((a, b) => a + b.area, 0)
    if (rect.w >= rect.h) {
      const cw = s / rect.h; let cy = rect.y
      for (const r of row) { const rh = r.area / cw; out.push({ ...r, x: rect.x, y: cy, w: cw, h: rh }); cy += rh }
      rect = { x: rect.x + cw, y: rect.y, w: rect.w - cw, h: rect.h }
    } else {
      const rh = s / rect.w; let cx = rect.x
      for (const r of row) { const cw = r.area / rh; out.push({ ...r, x: cx, y: rect.y, w: cw, h: rh }); cx += cw }
      rect = { x: rect.x, y: rect.y + rh, w: rect.w, h: rect.h - rh }
    }
  }
  let row = []
  while (rest.length) {
    const len = Math.min(rect.w, rect.h)
    const next = rest[0]
    if (!row.length || worst([...row, next], len) <= worst(row, len)) { row.push(next); rest.shift() } else { lay(row); row = [] }
  }
  if (row.length) lay(row)
  return out
}

export function Treemap({ data, height = 190, unit = 'horses' }) {
  const nav = useNavigate()
  const [hi, setHi] = useState(null)
  const [tip, show, hide] = useTip()
  const [box, W] = useWidth()
  const H = height
  const rows = data.filter((d) => d.n > 0).sort((a, b) => b.n - a.n)
  const total = rows.reduce((s, d) => s + d.n, 0)
  if (!total) return <p className="muted">Nothing to show.</p>
  const max = rows[0].n
  const cells = squarify(rows.map((d) => ({ ...d, area: (d.n / total) * W * H })), 0, 0, W, H)
  const shade = (n) => SEQ[Math.min(SEQ.length - 1, 2 + Math.round((n / max) * 5))]
  return (
    <div ref={box} style={{ position: 'relative' }} onMouseLeave={() => { setHi(null); hide() }}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={rows.map((d) => `${d.label} ${d.n}`).join(', ')}>
        {cells.map((c, i) => {
          const bg = shade(c.n), dark = SEQ.indexOf(bg) >= 4
          const fits = c.w > 50 && c.h > 28
          return (
            <g key={c.label} onMouseEnter={() => setHi(i)} onMouseMove={(e) => show(e, <><b>{c.label}</b><br />{c.n} {unit} · {pct(c.n, total)}</>)}
              onClick={() => c.to && nav(c.to)} style={{ cursor: c.to ? 'pointer' : 'default' }}>
              <rect x={c.x + 1} y={c.y + 1} width={Math.max(0, c.w - 2)} height={Math.max(0, c.h - 2)} rx="5" fill={bg}
                opacity={hi === null || hi === i ? 1 : 0.45} style={{ transition: 'opacity .15s' }} />
              {fits && <text x={c.x + 8} y={c.y + 18} fontSize="12" fontWeight="600" fill={dark ? '#fff' : '#0e3d7e'}>{c.label.length * 6.6 > c.w - 12 ? c.label.slice(0, Math.max(3, Math.floor((c.w - 16) / 6.6))) + '…' : c.label}</text>}
              {fits && c.h > 44 && <text x={c.x + 8} y={c.y + 36} fontSize="15" fontWeight="700" fill={dark ? '#fff' : '#0e3d7e'}>{c.n}</text>}
            </g>
          )
        })}
      </svg>
      {tip}
    </div>
  )
}

/* ---------- Small-multiple line ---------- */
/** points: [{ x: label, y, n }]; one measure per chart (never a second axis). */
export function MiniLine({ points, title, fmt = (v) => v, color = '#257de0', height = 130, better = 'up' }) {
  const [hi, setHi] = useState(null)
  const pts = points.filter((p) => p.y !== null && p.y !== undefined)
  if (pts.length < 2) return <div className="miniline"><h3>{title}</h3><p className="muted">Needs two generations.</p></div>
  const W = 300, H = height, m = { l: 8, r: 8, t: 22, b: 24 }
  const ys = pts.map((p) => p.y), lo = Math.min(...ys), hiY = Math.max(...ys), pad = (hiY - lo) * 0.15 || 1
  const sx = (i) => m.l + (i / (pts.length - 1)) * (W - m.l - m.r)
  const sy = (v) => H - m.b - ((v - (lo - pad)) / (hiY + pad - (lo - pad))) * (H - m.t - m.b)
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(i)},${sy(p.y)}`).join(' ')
  const area = `${d} L${sx(pts.length - 1)},${H - m.b} L${sx(0)},${H - m.b} Z`
  const first = pts[0].y, last = pts[pts.length - 1].y
  const up = last > first, good = better === 'up' ? up : !up
  const cur = hi !== null ? pts[hi] : null
  const gid = 'g' + String(title).replace(/[^a-z0-9]/gi, '')
  return (
    <div className="miniline">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <span className="num" style={{ fontSize: 12, color: good ? 'var(--good-ink)' : 'var(--bad)' }}>{up ? '▲' : '▼'} {fmt(Math.abs(last - first))} since Gen {pts[0].x}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" onMouseLeave={() => setHi(null)}
        onMouseMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); const fx = ((e.clientX - b.left) / b.width) * W; setHi(Math.max(0, Math.min(pts.length - 1, Math.round(((fx - m.l) / (W - m.l - m.r)) * (pts.length - 1))))) }}>
        <defs><linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".22" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        <line x1={m.l} x2={W - m.r} y1={H - m.b} y2={H - m.b} stroke={AXIS} />
        <path d={area} fill={`url(#${gid})`} />
        <path d={d} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
        {cur && <line x1={sx(hi)} x2={sx(hi)} y1={m.t - 6} y2={H - m.b} stroke={AXIS} strokeDasharray="3 3" />}
        {pts.map((p, i) => <circle key={i} cx={sx(i)} cy={sy(p.y)} r={hi === i ? 6 : 4} fill={color} stroke="#fff" strokeWidth="2" />)}
        {pts.map((p, i) => <text key={'l' + i} x={sx(i)} y={H - 7} textAnchor="middle" fontSize="10.5" fill={TXT}>G{p.x}</text>)}
        {cur && <text x={Math.min(W - 60, Math.max(60, sx(hi)))} y={12} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--ink)">Gen {cur.x}: {fmt(cur.y)} · {cur.n} horse{cur.n > 1 ? 's' : ''}</text>}
      </svg>
    </div>
  )
}

/* ---------- Dumbbell: own value vs foals' average ---------- */
export function Dumbbell({ rows, unit = 'GP' }) {
  const nav = useNavigate()
  const [hi, setHi] = useState(null)
  const [tip, show, hide] = useTip()
  const [box, W] = useWidth()
  if (!rows.length) return <p className="muted">No parent has 2+ foals yet.</p>
  const vals = rows.flatMap((r) => [r.own, r.kids]).filter((v) => v !== null)
  const lo = Math.floor((Math.min(...vals) - 10) / 50) * 50, hiV = Math.ceil((Math.max(...vals) + 10) / 50) * 50
  const rowH = 28, m = { l: 190, r: 30, t: 22 }, H = m.t + rows.length * rowH + 6
  const sx = (v) => m.l + ((v - lo) / (hiV - lo)) * (W - m.l - m.r)
  const ticks = []; for (let v = lo; v <= hiV; v += 50) ticks.push(v)
  return (
    <div ref={box} style={{ position: 'relative' }} onMouseLeave={() => { setHi(null); hide() }}>
      <div className="legend"><span><i style={{ background: 'var(--card)', border: '2px solid #5d6671' }} />Parent's own {unit}</span><span><i style={{ background: '#257de0' }} />Foals' average</span><span><i style={{ background: '#0aac23', borderRadius: 2, height: 3 }} />foals better</span><span><i style={{ background: '#dc3c3d', borderRadius: 2, height: 3 }} />foals worse</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
        {ticks.map((t) => <g key={t}><line x1={sx(t)} x2={sx(t)} y1={m.t - 6} y2={H} stroke={GRID} /><text x={sx(t)} y={10} textAnchor="middle" fontSize="10" fill={TXT}>{t}</text></g>)}
        {rows.map((r, i) => {
          const y = m.t + i * rowH + rowH / 2
          const up = r.kids !== null && r.own !== null && r.kids >= r.own
          const col = r.kids === null || r.own === null ? AXIS : up ? '#0aac23' : '#dc3c3d'
          return (
            <g key={r.id} opacity={hi === null || hi === i ? 1 : 0.35} style={{ cursor: 'pointer', transition: 'opacity .15s' }}
              onMouseEnter={() => setHi(i)} onClick={() => nav(`/parents?p=${r.id}`)}
              onMouseMove={(e) => show(e, <><b>{r.name}</b> ({r.sex})<br />Own {unit}: {r.own ?? '—'}<br />{r.n} foals, average {r.kids === null ? '—' : r.kids.toFixed(0)} · best {r.best ?? '—'}<br />{r.kids !== null && r.own !== null ? <span style={{ color: up ? '#7be08a' : '#ff9c9c' }}>{up ? '▲ foals beat the parent by ' : '▼ foals fall short by '}{Math.abs(r.kids - r.own).toFixed(0)}</span> : null}<br /><i>Click to see the foals</i></>)}>
              <rect x="0" y={y - rowH / 2} width={W} height={rowH} fill={hi === i ? '#f5f2fb' : 'transparent'} />
              <text x={m.l - 10} y={y + 4} textAnchor="end" fontSize="12" fill="var(--ink)">{r.name.length > 24 ? r.name.slice(0, 23) + '…' : r.name} <tspan fill={TXT}>· {r.n}</tspan></text>
              {r.own !== null && r.kids !== null && <line x1={sx(r.own)} x2={sx(r.kids)} y1={y} y2={y} stroke={col} strokeWidth="3" strokeLinecap="round" />}
              {r.own !== null && <circle cx={sx(r.own)} cy={y} r="6" fill="#fff" stroke="#5d6671" strokeWidth="2" />}
              {r.kids !== null && <circle cx={sx(r.kids)} cy={y} r="6" fill="#257de0" stroke="#fff" strokeWidth="1.5" />}
            </g>
          )
        })}
      </svg>
      {tip}
    </div>
  )
}

/* ---------- Age strip (death watchlist) ---------- */
export function AgeStrip({ horses, colorOf, from = 18 }) {
  const nav = useNavigate()
  const [hi, setHi] = useState(null)
  const [tip, show, hide] = useTip()
  const [box, W] = useWidth()
  const maxAge = Math.max(32, ...horses.map((h) => Math.ceil(h.d.age + 1)))
  const r = 7, m = { l: 14, r: 14, t: 26, b: 26 }
  const sx = (a) => m.l + ((a - from) / (maxAge - from)) * (W - m.l - m.r)
  // beeswarm: put each dot in the first lane where it does not overlap
  const lanes = []
  const placed = [...horses].sort((a, b) => a.d.age - b.d.age).map((h) => {
    const x = sx(h.d.age)
    let lane = 0
    while ((lanes[lane] ?? -1e9) > x - 2 * r - 1) lane++
    lanes[lane] = x
    return { h, x, lane }
  })
  const nL = Math.max(1, lanes.length)
  const H = m.t + nL * (2 * r + 2) + m.b
  const zones = [[from, 25, 'Approaching (18–25)', '#fff3d6', '#8a5a00'], [25, 30, 'In the death window (25–30)', '#fde3d6', '#a8461b'], [30, maxAge, 'Past 30 — every horse dies by 30, check it', '#fbdada', '#a32424']]
  const ticks = []; for (let a = from; a <= maxAge; a += 2) ticks.push(a)
  return (
    <div ref={box} style={{ position: 'relative' }} onMouseLeave={() => { setHi(null); hide() }}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`${horses.length} horses aged ${from} or more`}>
        {zones.map(([a, b, label, bg, ink]) => (
          <g key={label}>
            <rect x={sx(a)} y={m.t - 18} width={sx(b) - sx(a)} height={H - m.t - m.b + 22} fill={bg} rx="6" />
            <text x={sx(a) + 8} y={m.t - 5} fontSize="11" fontWeight="700" fill={ink}>{label}</text>
          </g>
        ))}
        {ticks.map((a) => <text key={a} x={sx(a)} y={H - 8} textAnchor="middle" fontSize="10.5" fill={TXT}>{a} yrs</text>)}
        {placed.map(({ h, x, lane }, i) => (
          <circle key={h.id} cx={x} cy={m.t + 6 + lane * (2 * r + 2) + r} r={hi === i ? r + 2 : r} fill={colorOf(h)} stroke="#fff" strokeWidth="1.5"
            opacity={hi === null || hi === i ? 1 : 0.4} style={{ cursor: 'pointer', transition: 'opacity .15s' }}
            onMouseEnter={() => setHi(i)} onClick={() => nav(`/horse/${h.id}`)}
            onMouseMove={(e) => show(e, <><b>{h.name}</b><br />{h.breed} · {h.gender}<br />{h.d.age} years · {h.d.stage}<br />{h.d.gp ?? '—'} GP · {h.d.foals} foals</>)} />
        ))}
      </svg>
      {tip}
    </div>
  )
}

/* ---------- Better / worse bars (the clearest way to show "up or down") ---------- */
/** rows: [{ id, label, sub?, v, word?, tip?, onClick? }] — v > 0 green to the right, v < 0 red to the left. */
export function BetterWorse({ rows, unit = 'GP', better = 'better', worse = 'worse', selected }) {
  const [tip, show, hide] = useTip()
  const [hi, setHi] = useState(null)
  const grow = useGrow()
  if (!rows.length) return <p className="muted">Nothing to show yet.</p>
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.v)))
  return (
    <div className="bw" onMouseLeave={() => { hide(); setHi(null) }}>
      <div className="bw-head"><span /><span className="bw-side bad">◀ {worse}</span><span className="bw-side good">{better} ▶</span><span /></div>
      {rows.map((r) => {
        const w = (Math.abs(r.v) / max) * 100
        const up = r.v >= 0
        return (
          <div key={r.id} className={`bw-row ${hi !== null && hi !== r.id ? 'dim' : ''} ${selected === r.id ? 'on' : ''} ${r.onClick ? 'link' : ''}`}
            onMouseEnter={() => setHi(r.id)} onClick={r.onClick} onMouseMove={(e) => r.tip && show(e, r.tip)}>
            <span className={`bw-label ${r.pre ? 'with-pre' : ''}`}>{r.pre}<span className="bw-txt"><b>{r.label}</b>{r.sub && <small>{r.sub}</small>}</span></span>
            <span className="bw-half left">{!up && <i style={{ width: grow ? `${w}%` : 0 }} />}</span>
            <span className="bw-half right">{up && <i style={{ width: grow ? `${w}%` : 0 }} />}</span>
            <span className={`bw-val ${up ? 'good' : 'bad'}`}>{r.v === 0 ? `same ${unit}` : `${up ? '+' : '−'}${Math.abs(Math.round(r.v))} ${unit} ${r.word || (up ? better : worse)}`}</span>
          </div>
        )
      })}
      {tip}
    </div>
  )
}
