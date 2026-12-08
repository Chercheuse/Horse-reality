import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// A drop-in for <Select>: same <option> children, same onChange(e.target.value),
// but styled like the app. Keyboard: ↑ ↓ Enter Esc, and type to jump.
function readOptions(children, out = []) {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return
    if (c.type === 'option') {
      const label = Children.toArray(c.props.children).join('')
      out.push({ value: c.props.value !== undefined ? String(c.props.value) : label, label, disabled: c.props.disabled })
    } else if (c.props?.children) readOptions(c.props.children, out)
  })
  return out
}

export default function Select({ value, onChange, children, className = '', style, disabled, title, 'aria-label': ariaLabel }) {
  const opts = readOptions(children)
  const cur = opts.find((o) => o.value === String(value ?? '')) || opts[0]
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const [pos, setPos] = useState(null)
  const btn = useRef(null), menu = useRef(null), typed = useRef({ s: '', t: 0 })

  const place = () => {
    const r = btn.current.getBoundingClientRect()
    const h = Math.min(320, opts.length * 34 + 10)
    const below = window.innerHeight - r.bottom > h + 8 || r.top < h
    setPos({ left: r.left, top: below ? r.bottom + 4 : r.top - h - 4, minWidth: r.width })
  }
  useLayoutEffect(() => { if (open) place() }, [open])
  useEffect(() => {
    if (!open) return
    const off = (e) => { if (!btn.current?.contains(e.target) && !menu.current?.contains(e.target)) setOpen(false) }
    const move = () => place()
    document.addEventListener('mousedown', off)
    window.addEventListener('scroll', move, true); window.addEventListener('resize', move)
    menu.current?.querySelector('.sel-opt.hi')?.scrollIntoView({ block: 'nearest' })
    return () => { document.removeEventListener('mousedown', off); window.removeEventListener('scroll', move, true); window.removeEventListener('resize', move) }
  }, [open])
  useEffect(() => { menu.current?.querySelector('.sel-opt.hi')?.scrollIntoView({ block: 'nearest' }) }, [hi])

  const pick = (o) => { if (o.disabled) return; setOpen(false); if (o.value !== String(value ?? '')) onChange?.({ target: { value: o.value } }); btn.current?.focus() }
  const openMenu = () => { if (disabled) return; setHi(Math.max(0, opts.indexOf(cur))); setOpen(true) }
  const key = (e) => {
    if (disabled) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return openMenu()
      setHi((i) => Math.max(0, Math.min(opts.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))))
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); open ? pick(opts[hi]) : openMenu()
    } else if (e.key === 'Escape') setOpen(false)
    else if (e.key.length === 1) {
      const now = Date.now(); typed.current = { s: (now - typed.current.t < 700 ? typed.current.s : '') + e.key.toLowerCase(), t: now }
      const i = opts.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.s))
      if (i >= 0) { setHi(i); if (!open) pick(opts[i]) }
    }
  }

  return (
    <>
      <button type="button" ref={btn} className={`sel ${className} ${open ? 'open' : ''}`} style={style} disabled={disabled} title={title}
        aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel} onClick={() => (open ? setOpen(false) : openMenu())} onKeyDown={key}>
        <span className="sel-val">{cur?.label ?? ''}</span>
        <svg className="sel-caret" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && pos && createPortal(
        <div ref={menu} className="sel-menu" role="listbox" style={{ left: pos.left, top: pos.top, minWidth: pos.minWidth }}>
          {opts.map((o, i) => (
            <div key={o.value + i} role="option" aria-selected={o.value === cur?.value}
              className={`sel-opt ${i === hi ? 'hi' : ''} ${o.value === cur?.value ? 'on' : ''} ${o.disabled ? 'dis' : ''}`}
              onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(o) }}>
              <span>{o.label}</span>{o.value === cur?.value && <b>✓</b>}
            </div>
          ))}
        </div>, document.body)}
    </>
  )
}
