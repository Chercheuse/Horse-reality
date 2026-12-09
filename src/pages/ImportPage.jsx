import { useState } from 'react'
import { Link } from 'react-router-dom'
import { db, setKv, newId, markDirty } from '../lib/db.js'
import { parseCsv, planImport, applyChanges, newHorseFromRow } from '../lib/hrtoolkit.js'
import { downloadBackup } from '../lib/backup.js'
import { planGame, applyGame, newHorseFromGame } from '../lib/gameSync.js'
import { removeFromInbox } from '../lib/inbox.js'
import { ask } from '../components/Dialog.jsx'

// HRToolkit CSV → preview every change → apply only what she ticks.
export default function ImportPage({ herd }) {
  const [plan, setPlan] = useState(null)
  const [file, setFile] = useState(null)
  const [skip, setSkip] = useState(new Set()) // "horseId|field" or "new|name"
  const [addNew, setAddNew] = useState(true)
  const [done, setDone] = useState(null)
  const [drag, setDrag] = useState(false)
  const [open, setOpen] = useState(null)

  const read = async (f) => {
    if (!f) return
    setDone(null); setFile(f.name)
    const rows = parseCsv(await f.text())
    setPlan(planImport(rows, herd.horses, herd.lists))
    setSkip(new Set())
  }
  const reviewGame = () => {
    setDone(null); setFile(`${herd.inbox.length} horse${herd.inbox.length > 1 ? 's' : ''} from the game`)
    setPlan(planGame(herd.inbox, herd.horses, herd.lists, herd.settings.playerName))
    setSkip(new Set())
  }
  const discardInbox = async () => {
    if (await ask({ title: `Discard ${herd.inbox.length} waiting horse${herd.inbox.length > 1 ? 's' : ''}?`, message: 'They came from the extension and have not been applied. You can send them again from the game.', ok: 'Discard', danger: true })) await removeFromInbox(herd.inbox.map((r) => r.hrId))
  }
  const toggle = (k) => setSkip((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n })

  const changed = plan ? plan.matched.filter((m) => m.changes.length) : []
  const same = plan ? plan.matched.filter((m) => !m.changes.length) : []
  const nChanges = changed.reduce((s, m) => s + m.changes.filter((c) => !skip.has(`${m.id}|${c.field}`)).length, 0)
  const newOnes = plan ? plan.added.filter((r) => !skip.has(`new|${r.name}`)) : []

  const apply = async () => {
    await downloadBackup() // safety copy first
    const now = new Date().toISOString()
    const byId = new Map(herd.horses.map((h) => [h.id, h]))
    const game = plan.source === 'game'
    await db.transaction('rw', db.horses, db.kv, async () => {
      for (const m of plan.matched) {
        const ch = m.changes.filter((c) => !skip.has(`${m.id}|${c.field}`))
        await db.horses.put((game ? applyGame : applyChanges)(byId.get(m.id), ch, m.row, now))
      }
      if (addNew) {
        const all = [...herd.horses]
        for (const r of newOnes) { const h = (game ? newHorseFromGame : newHorseFromRow)(r, all, newId, now); all.push(h); await db.horses.put(h) }
      }
      if (!game) await setKv('toolkitOwned', { at: now, names: plan.ownedNames })
    })
    if (game) await removeFromInbox([...plan.matched.map((m) => m.row.hrId), ...plan.added.map((r) => r.hrId), "photos"])
    markDirty()
    setDone({ updated: changed.length, changes: nChanges, added: addNew ? newOnes.length : 0 })
    setPlan(null)
  }

  return (
    <div>
      <div className="page-head"><div><h1>Import from the game</h1><p className="muted">Bring horses in from Horse Reality instead of typing them. You see every change before anything is saved.</p></div></div>

      <div className="ways">
        <div className={`card way ${herd.inbox.length ? 'hot' : ''}`}>
          <div className="way-top"><span className="way-ico">♞</span><div><h3>Herd book extension</h3><p>One click on a horse page in the game. Reads GP stats, conformation, health, genes, COI, birth date and both parents.</p></div></div>
          {herd.inbox.length > 0 ? (
            <div className="way-inbox">
              {(() => {
                const horses = herd.inbox.filter((r) => r.kind !== 'photos')
                const pics = herd.inbox.find((r) => r.kind === 'photos')
                return (
                  <>
                    <b>{[horses.length ? `${horses.length} horse${horses.length > 1 ? 's' : ''}` : null, pics ? `📷 ${pics.ancestorImages?.length || 0} game photos` : null].filter(Boolean).join(' + ')} waiting from the game</b>
                    {horses.length > 0 && <span className="muted">{horses.slice(0, 4).map((r) => r.name).join(', ')}{horses.length > 4 ? ` and ${horses.length - 4} more` : ''}</span>}
                    {pics && <span className="muted">Pictures for horses that have none: review, then Apply to add them.</span>}
                  </>
                )
              })()}
              <div className="row" style={{ gap: 8, marginTop: 10 }}>
                <button className="btn primary" onClick={reviewGame}>Review the changes</button>
                <button className="btn" onClick={discardInbox}>Discard</button>
              </div>
            </div>
          ) : (
            <ol className="way-steps">
              <li>Install the <b>herd book</b> extension once (see below).</li>
              <li>Open a horse in the game and press <b>Send to my herd book</b> — or tick <i>Save every horse I open</i>.</li>
              <li>Come back here: the horses wait for you to review.</li>
            </ol>
          )}
          <details className="way-install"><summary>How to install the extension</summary>
            <ol><li>Open <code>chrome://extensions</code> and switch on <b>Developer mode</b>.</li><li>Click <b>Load unpacked</b> and choose the <code>extension</code> folder of Starspyro’s herd book.</li><li>Reload the game page. A small Starspyro’s herd book panel appears bottom-right on every horse.</li></ol>
            <p className="muted">It only reads the horse page you are looking at. It never logs in, never clicks anything else in the game, and never sends anything to the game.</p>
          </details>
        </div>
        <div className="card way">
          <div className="way-top"><span className="way-ico">⤓</span><div><h3>HRToolkit file</h3><p>For many horses at once: the HRToolkit extension's Estate Database export.</p></div></div>
          <ol className="way-steps">
            <li>Open each horse's page once in the game — HRToolkit saves it.</li>
            <li>In HRToolkit open the Estate Database and click <i>Export CSV</i>.</li>
            <li>Drop the file below.</li>
          </ol>
        </div>
      </div>

      {done && (
        <div className="okbox big-ok">
          <b>✓ Imported.</b> {done.changes} changes on {done.updated} horses{done.added ? `, ${done.added} new horses added` : ''}. A backup of how things were before was downloaded first.
          <div style={{ marginTop: 8 }}><Link to="/stable-check">Next: check your stable against the game →</Link></div>
        </div>
      )}

      <label className={`dropzone ${drag ? 'drag' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); read(e.dataTransfer.files[0]) }}>
        <input type="file" accept=".csv,text/csv" hidden onChange={(e) => read(e.target.files[0])} />
        <span className="dz-ico">⤓</span>
        <b>{file ? `Loaded: ${file}` : 'Drop the HRToolkit CSV here'}</b>
        <span className="muted">or click to choose the file</span>
      </label>

      {plan && (
        <>
          <div className="tiles" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginTop: 16 }}>
            <div className="tile"><div className="label">{plan.source === 'game' ? 'From the game' : 'In the file'}</div><div className="value">{plan.matched.length + plan.added.length}</div><div className="sub">horses</div></div>
            <div className="tile"><div className="label">Already up to date</div><div className="value" style={{ color: 'var(--good-ink)' }}>{same.length}</div><div className="sub">nothing to change</div></div>
            <div className="tile"><div className="label">With updates</div><div className="value" style={{ color: 'var(--steel)' }}>{changed.length}</div><div className="sub">{nChanges} changes ticked</div></div>
            <div className="tile"><div className="label">New horses</div><div className="value" style={{ color: '#8a5a00' }}>{plan.added.length}</div><div className="sub">not in your herd book</div></div>
          </div>

          {plan.warnings.length > 0 && <div className="warnbox" style={{ marginBottom: 12 }}>{plan.warnings.map((w) => <div key={w}>⚠ {w}</div>)}</div>}

          <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)' }}>
            <div className="card">
              <h3>Updates ({changed.length} horse{changed.length === 1 ? '' : 's'})</h3>
              <p className="muted" style={{ fontSize: 13, marginTop: -4 }}>Untick anything you don't want. Best show scores only ever go up.</p>
              {changed.length === 0 && <div className="okbox">Everything in the file already matches your herd book.</div>}
              {changed.map((m) => {
                const on = m.changes.filter((c) => !skip.has(`${m.id}|${c.field}`)).length
                return (
                  <div key={m.id} className={`imp-horse ${open === m.id ? 'open' : ''}`}>
                    <button className="imp-head" onClick={() => setOpen(open === m.id ? null : m.id)}>
                      <b>{m.name}</b><span className="pill">{on} of {m.changes.length}</span><span className="muted">{open === m.id ? '▾' : '▸'}</span>
                    </button>
                    {open === m.id && m.changes.map((c) => {
                      const k = `${m.id}|${c.field}`
                      return (
                        <label key={k} className={`imp-change ${skip.has(k) ? 'off' : ''}`}>
                          <input type="checkbox" checked={!skip.has(k)} onChange={() => toggle(k)} />
                          <span className="imp-label">{c.label}</span>
                          <span className="imp-from">{c.from ?? 'empty'}</span><span className="imp-arrow">→</span><span className="imp-to">{c.show ?? String(c.to)}</span>
                        </label>
                      )
                    })}
                  </div>
                )
              })}
            </div>
            <div className="card">
              <h3>New horses ({plan.added.length})</h3>
              <label className="check" style={{ marginBottom: 8 }}><input type="checkbox" checked={addNew} onChange={(e) => setAddNew(e.target.checked)} /> Add new horses to the herd book</label>
              {plan.added.map((r) => {
                const k = `new|${r.name}`
                return (
                  <label key={k} className={`imp-change ${skip.has(k) || !addNew ? 'off' : ''}`}>
                    <input type="checkbox" disabled={!addNew} checked={!skip.has(k)} onChange={() => toggle(k)} />
                    <span className="imp-label"><b>{r.name}</b><br /><span className="muted">{r.breed || '?'} · {r.gender || '?'} · {r.owned ? 'yours → In My Stable' : 'not yours → Pedigree Only'}</span></span>
                  </label>
                )
              })}
              {plan.added.length === 0 && <p className="muted">None — every horse in the file is already in your herd book.</p>}
            </div>
          </div>

          <div className="stickybar">
            <span><b>{nChanges}</b> changes on {changed.length} horse{changed.length === 1 ? '' : 's'}{addNew && newOnes.length ? <> · <b>{newOnes.length}</b> new horses</> : null}</span>
            <span className="row">
              <button className="btn" onClick={() => { setPlan(null); setFile(null) }}>Cancel</button>
              <button className="btn primary" disabled={!nChanges && !(addNew && newOnes.length)} onClick={apply}>Apply (a backup downloads first)</button>
            </span>
          </div>
        </>
      )}
    </div>
  )
}
