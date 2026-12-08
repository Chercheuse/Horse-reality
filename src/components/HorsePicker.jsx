import { useEffect, useMemo, useRef, useState } from 'react'

/** Type-to-filter horse picker (replaces the sheet's dropdown + "start typing"). */
export default function HorsePicker({ horses, value, onChange, placeholder = 'Choose a horse…', allowClear = true }) {
  const current = horses.find((h) => h.id === value)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const box = useRef(null)
  useEffect(() => {
    const off = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', off)
    return () => document.removeEventListener('mousedown', off)
  }, [])
  const list = useMemo(() => {
    const n = q.trim().toLowerCase()
    return horses.filter((h) => !n || h.name.toLowerCase().includes(n)).sort((a, b) => a.name.localeCompare(b.name))
  }, [horses, q])
  const pick = (h) => { onChange(h?.id || null); setQ(''); setOpen(false) }
  return (
    <div className="picker" ref={box}>
      <input
        value={open ? q : current?.name || ''}
        placeholder={placeholder}
        onFocus={() => { setOpen(true); setQ(''); setHi(0) }}
        onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { setHi((i) => Math.min(i + 1, list.length - 1)); e.preventDefault() }
          if (e.key === 'ArrowUp') { setHi((i) => Math.max(i - 1, 0)); e.preventDefault() }
          if (e.key === 'Enter' && list[hi]) pick(list[hi])
          if (e.key === 'Escape') setOpen(false)
        }}
      />
      {allowClear && current && !open && <button className="picker-x" onClick={() => pick(null)} aria-label="Clear">×</button>}
      {open && (
        <div className="picker-menu">
          {list.length === 0 && <div className="muted" style={{ padding: 10 }}>No match</div>}
          {list.map((h, i) => (
            <div key={h.id} className={`picker-item ${i === hi ? 'hi' : ''}`} onMouseDown={() => pick(h)} onMouseEnter={() => setHi(i)}>
              <b>{h.name}</b> <span className="muted">{h.breed} · {h.gender} · {h.d?.gp ?? '—'} GP</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
