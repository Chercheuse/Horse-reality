import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// A date field styled like the rest of the app. Value is an ISO date string
// (YYYY-MM-DD) or null. Older values like "3 Sep 2026" are read too.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
const pad = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function parseDate(v) {
  if (!v) return null
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) { const [y, m, d] = v.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d) }
  const t = Date.parse(v)
  return isNaN(t) ? null : new Date(t)
}
const nice = (d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export default function DatePicker({ value, onChange, placeholder = 'Pick a date', max }) {
  const cur = parseDate(value)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(() => cur || new Date())
  const [mode, setMode] = useState('days') // days | years
  const [pos, setPos] = useState(null)
  const btn = useRef(null), pop = useRef(null)

  const place = () => {
    const r = btn.current.getBoundingClientRect()
    const h = 340
    const below = window.innerHeight - r.bottom > h + 8 || r.top < h
    setPos({ left: Math.min(r.left, window.innerWidth - 300), top: below ? r.bottom + 6 : r.top - h - 6 })
  }
  useLayoutEffect(() => { if (open) place() }, [open])
  useEffect(() => {
    if (!open) return
    const off = (e) => { if (!btn.current?.contains(e.target) && !pop.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', off); document.addEventListener('keydown', esc)
    window.addEventListener('scroll', place, true); window.addEventListener('resize', place)
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc); window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place) }
  }, [open])

  const pick = (d) => { onChange(d ? iso(d) : null); setOpen(false) }
  const y = view.getFullYear(), m = view.getMonth()
  const first = (new Date(y, m, 1).getDay() + 6) % 7
  const days = new Date(y, m + 1, 0).getDate()
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => new Date(y, m, i + 1))]
  const today = iso(new Date())
  const maxIso = max || null

  return (
    <>
      <button type="button" ref={btn} className={`datefield ${open ? 'open' : ''} ${cur ? '' : 'empty'}`}
        onClick={() => { setView(cur || new Date()); setMode('days'); setOpen(!open) }}>
        <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M1.5 6.5h13M5 1v3M11 1v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
        <span>{cur ? nice(cur) : placeholder}</span>
        {cur && <i role="button" aria-label="Clear date" onClick={(e) => { e.stopPropagation(); onChange(null) }}>×</i>}
      </button>
      {open && pos && createPortal(
        <div ref={pop} className="datepop" style={{ left: pos.left, top: pos.top }}>
          <div className="dp-head">
            <button type="button" onClick={() => setView(mode === 'years' ? new Date(y - 12, m, 1) : new Date(y, m - 1, 1))} aria-label="Previous">‹</button>
            <button type="button" className="dp-title" onClick={() => setMode(mode === 'days' ? 'years' : 'days')}>{mode === 'days' ? `${MONTHS[m]} ${y}` : `${y - 6} – ${y + 5}`} <small>▾</small></button>
            <button type="button" onClick={() => setView(mode === 'years' ? new Date(y + 12, m, 1) : new Date(y, m + 1, 1))} aria-label="Next">›</button>
          </div>
          {mode === 'days' ? (
            <>
              <div className="dp-grid dp-dow">{DAYS.map((d) => <span key={d}>{d}</span>)}</div>
              <div className="dp-grid">
                {cells.map((d, i) => {
                  if (!d) return <span key={`b${i}`} />
                  const k = iso(d)
                  const dis = maxIso && k > maxIso
                  return <button type="button" key={k} disabled={dis} className={`${k === (cur && iso(cur)) ? 'on' : ''} ${k === today ? 'today' : ''}`} onClick={() => pick(d)}>{d.getDate()}</button>
                })}
              </div>
            </>
          ) : (
            <div className="dp-years">
              {Array.from({ length: 12 }, (_, i) => y - 6 + i).map((yy) => (
                <button type="button" key={yy} className={cur && cur.getFullYear() === yy ? 'on' : ''} onClick={() => { setView(new Date(yy, m, 1)); setMode('days') }}>{yy}</button>
              ))}
            </div>
          )}
          <div className="dp-foot">
            <button type="button" onClick={() => pick(new Date())}>Today</button>
            {cur && <button type="button" onClick={() => pick(null)}>Clear</button>}
          </div>
        </div>, document.body)}
    </>
  )
}
