import { useEffect, useRef, useState } from 'react'

// App-styled replacements for window.confirm / window.alert.
//   if (!(await ask({ title: 'Remove Star?', message: '…', ok: 'Remove', danger: true }))) return
//   await tell({ title: 'Could not save', message: '…' })
let push = null
const queue = []
function open(d) {
  return new Promise((resolve) => {
    const item = { ...d, resolve }
    if (push) push(item); else queue.push(item)
  })
}
export const ask = (d) => open({ kind: 'confirm', ok: 'OK', cancel: 'Cancel', ...(typeof d === 'string' ? { title: d } : d) })
export const tell = (d) => open({ kind: 'alert', ok: 'OK', ...(typeof d === 'string' ? { title: d } : d) })

export function DialogHost() {
  const [items, setItems] = useState([])
  const okRef = useRef(null)
  useEffect(() => {
    push = (it) => setItems((xs) => [...xs, it])
    if (queue.length) setItems(queue.splice(0))
    return () => { push = null }
  }, [])
  const cur = items[0]
  const close = (v) => { cur.resolve(v); setItems((xs) => xs.slice(1)) }
  useEffect(() => {
    if (!cur) return
    okRef.current?.focus()
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(cur.kind === 'alert') } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [cur])
  if (!cur) return null
  return (
    <div className="dlg-back" onMouseDown={(e) => e.target === e.currentTarget && close(cur.kind === 'alert')}>
      <div className={`dlg ${cur.danger ? 'danger' : ''}`} role="alertdialog" aria-modal="true" aria-labelledby="dlg-t">
        <div className="dlg-icon">{cur.icon || (cur.danger ? '!' : cur.kind === 'alert' ? 'i' : '?')}</div>
        <div className="dlg-body">
          <h3 id="dlg-t">{cur.title}</h3>
          {cur.message && <p>{cur.message}</p>}
        </div>
        <div className="dlg-actions">
          {cur.kind === 'confirm' && <button className="btn" onClick={() => close(false)}>{cur.cancel}</button>}
          <button ref={okRef} className={`btn ${cur.danger ? 'danger' : 'primary'}`} onClick={() => close(true)}>{cur.ok}</button>
        </div>
      </div>
    </div>
  )
}
