import { useState } from 'react'
import { ask, tell } from '../components/Dialog.jsx'
import { useRemembered } from '../lib/remember.js'
import Select from '../components/Select.jsx'
import { Link } from 'react-router-dom'
import { setKv, markDirty, newId } from '../lib/db.js'
import { Photo } from '../components/bits.jsx'
import { Donut } from '../components/viz.jsx'

// Outside stallions she wants to use: bookmarks, vials in the freezer, leased studs.
// If the stallion is also in the herd book (same name), his stats are shown live.
const TYPES = ['Bookmark', 'Vials in freezer', 'Outside stud', 'Wish list']
const TYPE_ICON = { Bookmark: '🔖', 'Vials in freezer': '❄', 'Outside stud': '♞', 'Wish list': '★' }
const norm = (s) => (s || '').replace(/\s+/g, '').toLowerCase()

export default function Studs({ herd }) {
  const studs = herd.studs.map((x) => ({ id: x.id || newId(), ...x }))
  const [edit, setEdit] = useState(null)
  const [filter, setFilter] = useRemembered('studs.filter', '')
  const byName = new Map(herd.list.map((h) => [norm(h.name), h]))
  const save = async (next) => { await setKv('studs', next); markDirty() }
  const shown = studs.filter((s) => !filter || s.type === filter)

  return (
    <div>
      <div className="page-head">
        <div><h1>Studs & vials</h1><p className="muted">Stallions outside your herd that you want to breed to: bookmarks, frozen vials and studs you lease.</p></div>
        <button className="btn primary" onClick={() => setEdit({ id: newId(), stallion: '', type: 'Bookmark', vials: '', owner: '', link: '', why: '', isNew: true })}>+ Add a stallion</button>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,2fr)', marginBottom: 16 }}>
        <div className="card"><h3>What you have</h3><Donut data={TYPES.map((t) => ({ label: t, n: studs.filter((s) => s.type === t).length }))} unit="stallions" /></div>
        <div className="card">
          <h3>Vials in the freezer</h3>
          {studs.filter((s) => Number(s.vials) > 0).length === 0 ? <div className="emptybox"><span>❄</span>No vials recorded. Add the number of vials on a stallion to see them here.</div> : (
            <div className="vials">
              {studs.filter((s) => Number(s.vials) > 0).map((s) => (
                <div key={s.id} className="vialrow"><b>{s.stallion}</b><span>{Array.from({ length: Math.min(30, Number(s.vials)) }, (_, i) => <i key={i} />)}</span><em>{s.vials}</em></div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="filters">
        <div className="seg">
          <button className={!filter ? 'on' : ''} onClick={() => setFilter('')}>All ({studs.length})</button>
          {TYPES.map((t) => <button key={t} className={filter === t ? 'on' : ''} onClick={() => setFilter(t)}>{TYPE_ICON[t]} {t}</button>)}
        </div>
      </div>

      {edit && <StudEditor stud={edit} onCancel={() => setEdit(null)}
        onSave={async (s) => { const { isNew, ...c } = s; await save(isNew ? [...studs, c] : studs.map((x) => (x.id === c.id ? c : x))); setEdit(null) }}
        onDelete={async (s) => { if (await ask({ title: `Remove ${s.stallion}?`, message: 'He comes off your studs & vials list. Horses in your herd book are not touched.', ok: 'Remove', danger: true })) { await save(studs.filter((x) => x.id !== s.id)); setEdit(null) } }} />}

      {shown.length === 0 ? <div className="emptybox"><span>♞</span>No stallions here yet. Use “Add a stallion”.</div> : (
        <div className="studgrid">
          {shown.map((s) => {
            const h = byName.get(norm(s.stallion))
            const url = /^https?:/.test(s.link || '') ? s.link : h?.url
            return (
              <div key={s.id} className="studcard">
                <div className="stud-top">
                  {h ? <Photo horse={h} className="stud-img" /> : <div className="stud-img stud-ph">♞</div>}
                  <span className="stud-type">{TYPE_ICON[s.type] || '•'} {s.type}{Number(s.vials) > 0 ? ` · ${s.vials} vials` : ''}</span>
                </div>
                <div className="stud-body">
                  <b className="stud-name">{h ? <Link to={`/horse/${h.id}`}>{s.stallion}</Link> : s.stallion}</b>
                  <div className="muted" style={{ fontSize: 12 }}>{s.owner ? `Owner: ${s.owner}` : 'Owner not noted'}</div>
                  {h ? (
                    <>
                      <div className="stud-stats">
                        <span><small>GP</small><b>{h.d.gp ?? '—'}</b></span>
                        <span><small>VG</small><b>{h.d.vg}/12</b></span>
                        <span><small>Exc</small><b>{h.d.exc}/6</b></span>
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 600 }}>{h.breed} · {h.d.coat}</div>
                      {h.d.genotype && <div className="mono muted" style={{ fontSize: 11 }}>{h.d.genotype}</div>}
                    </>
                  ) : <div className="muted" style={{ fontSize: 12, margin: '8px 0' }}>Not in your herd book — add him as a horse (stable “Outside stud”) to see his stats and use him in the calculator.</div>}
                  {s.why && <div className="stud-why">“{s.why}”</div>}
                  <div className="row" style={{ marginTop: 'auto', paddingTop: 10, gap: 6 }}>
                    {h && <Link className="btn small" to={`/calculator?sire=${h.id}`}>Try in calculator</Link>}
                    {url && <a className="btn small" href={url} target="_blank" rel="noreferrer">Open in game ↗</a>}
                    <button className="btn small" onClick={() => setEdit(s)}>Edit</button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function StudEditor({ stud, onSave, onCancel, onDelete }) {
  const [s, setS] = useState(stud)
  const set = (k, v) => setS((x) => ({ ...x, [k]: v }))
  return (
    <div className="card" style={{ marginBottom: 16, borderColor: 'var(--accent)' }}>
      <h2>{stud.isNew ? 'Add a stallion' : `Edit ${stud.stallion}`}</h2>
      <div className="form-grid">
        <label>Stallion name<input value={s.stallion} onChange={(e) => set('stallion', e.target.value)} autoFocus /></label>
        <label>Type<Select value={s.type} onChange={(e) => set('type', e.target.value)}>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select></label>
        <label>Vials<input type="number" min="0" value={s.vials ?? ''} onChange={(e) => set('vials', e.target.value)} /></label>
        <label>Owner / ranch<input value={s.owner || ''} onChange={(e) => set('owner', e.target.value)} /></label>
        <label style={{ gridColumn: 'span 2' }}>Link (game page)<input value={s.link || ''} onChange={(e) => set('link', e.target.value)} placeholder="https://v2.horsereality.com/horses/…" /></label>
      </div>
      <label className="ctl" style={{ marginTop: 10 }}>Why him?<textarea value={s.why || ''} onChange={(e) => set('why', e.target.value)} /></label>
      <div className="row" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
        {!stud.isNew && <button className="btn danger" onClick={() => onDelete(s)}>Remove</button>}
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={!s.stallion.trim()} onClick={() => onSave(s)}>Save</button>
      </div>
    </div>
  )
}
