import { useState, useEffect } from 'react'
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
  // is the extension installed? it answers "hello" from this page within a moment
  const [ext, setExt] = useState(null) // null = checking, false = not found, { version } = connected
  useEffect(() => {
    const on = (e) => { if (e.source === window && e.data?.source === 'herd-book-ext') setExt({ version: e.data.version || '' }) }
    window.addEventListener('message', on)
    window.postMessage({ source: 'herd-book-app', type: 'hello' }, location.origin)
    const t = setTimeout(() => setExt((x) => x || false), 2000)
    return () => { window.removeEventListener('message', on); clearTimeout(t) }
  }, [])

  const read = async (f) => {
    if (!f) return
    setDone(null); setFile(f.name)
    const rows = parseCsv(await f.text())
    setPlan(planImport(rows, herd.horses, herd.lists))
    setSkip(new Set())
  }
  const reviewGame = () => {
    setDone(null); setFile(`${herd.inbox.length} horse${herd.inbox.length > 1 ? 's' : ''} from the game`)
    const pl = planGame(herd.inbox, herd.horses, herd.lists, herd.settings.playerName)
    setPlan(pl)
    // horses she only looked at (no link to the herd) start unticked
    setSkip(new Set(pl.added.filter((r) => !r.related).map((r) => `new|${r.name}`)))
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

      <div className="ways one">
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
            <>
              {ext ? (
                <div className="ext-ok"><span>✓</span><div><b>The extension is installed and working</b><small>Nothing to install. Nothing is waiting right now, which is normal. Horses appear here after you send them from the game.</small></div></div>
              ) : ext === false ? (
                <div className="ext-missing"><span>!</span><div><b>The extension isn’t showing up in this browser</b><small>If you already installed it, open <code>chrome://extensions</code> and check it is switched on, then reload this page. If not, see the steps below.</small></div></div>
              ) : null}
              <div className="ext-how">
                <h4>How to bring a horse in</h4>
                <ol className="way-steps">
                  <li>Open any horse in Horse Reality.</li>
                  <li>Press <b>Send to my herd book</b> in the small panel at the bottom right, or tick <i>Save every horse I open</i>.</li>
                  <li>Come back to this page and press <b>Review the changes</b>.</li>
                </ol>
              </div>
            </>
          )}
          {ext === false ? (
            <div className="ext-install">
              <h4>Install the extension (once)</h4>
              <ol className="way-steps">
                <li><a href="/herd-book-extension.zip" download>Download the extension</a> and unzip it into a folder you keep.</li>
                <li>Open <code>chrome://extensions</code> and switch on <b>Developer mode</b> (top right).</li>
                <li>Click <b>Load unpacked</b> and choose that folder.</li>
                <li>Reload the game. The herd book panel appears at the bottom right of every horse.</li>
              </ol>
            </div>
          ) : (
            <details className="way-install"><summary>Got a new version of the extension?</summary>
              <p>No need to install it again. Unzip the new download over your old extension folder, then open <code>chrome://extensions</code> and press the <b>↻ reload</b> arrow on the herd book extension.{ext?.version ? ` You have version ${ext.version}.` : ''}</p>
            </details>
          )}
          <p className="muted ext-privacy">It only reads the game pages you open. It never logs in and never changes anything in the game.</p>
        </div>
      </div>

      {done && (
        <div className="okbox big-ok">
          <b>✓ Imported.</b> {done.changes} changes on {done.updated} horses{done.added ? `, ${done.added} new horses added` : ''}. A backup of how things were before was downloaded first.
          <div style={{ marginTop: 8 }}><Link to="/stable-check">Next: check your stable against the game →</Link></div>
        </div>
      )}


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
              {plan.source === 'game' && plan.added.some((r) => !r.related) && <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Horses with no link to your herd (not yours, not bred by you, not a parent, foal or ancestor of your horses) start unticked. They leave the waiting list when you press Apply.</p>}
              {plan.added.map((r) => {
                const k = `new|${r.name}`
                return (
                  <label key={k} className={`imp-change ${skip.has(k) || !addNew ? 'off' : ''}`}>
                    <input type="checkbox" disabled={!addNew} checked={!skip.has(k)} onChange={() => toggle(k)} />
                    <span className="imp-label"><b>{r.name}</b><br /><span className="muted">{r.breed || '?'} · {r.gender || '?'} · {r.owned ? 'yours → In My Stable' : 'not yours → Pedigree Only'}</span>
                      {plan.source === 'game' && <><br />{r.related ? <span className="rel-yes">✓ {r.related}</span> : <span className="rel-no">Not related to your herd — you only looked at it. Left out unless you tick it.</span>}</>}</span>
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
