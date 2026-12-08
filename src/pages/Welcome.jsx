import { useState } from 'react'
import { Link } from 'react-router-dom'
import { readBackupFile, restoreBackup, validateBackup, askPersistentStorage } from '../lib/backup.js'

// First thing a new browser sees: the herd book is empty until she loads her herd.
const INSIDE = [
  ['◉', 'Dashboard', 'Your herd at a glance: GP, goals, what needs you today'],
  ['◐', 'Colours & genes', 'Every coat and genotype, grouped and clickable'],
  ['✚', 'Breeding calculator', 'Foal colour odds, COI and best partners'],
  ['⤵', 'Bloodlines & GP ladder', 'Did each foal beat its parents?'],
  ['★', 'Goals & progress', 'How close each breed is to the ultimate horse'],
  ['✉', 'Sales card', 'A pretty picture of any horse, ready to post'],
]

export default function Welcome() {
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  async function onFile(e) {
    const f = e.target.files?.[0]
    if (!f) return
    setBusy(true); setMsg(null)
    try {
      const b = await readBackupFile(f)
      const info = validateBackup(b)
      await restoreBackup(b)
      await askPersistentStorage()
      setMsg({ ok: true, text: `Loaded ${info.horses} horses and ${info.photos} photos.` })
    } catch (err) { setMsg({ ok: false, text: err.message }) } finally { setBusy(false) }
  }
  return (
    <div className="wl">
      <section className="wl-hero">
        <img src="/icon-192.png" alt="" className="wl-icon" />
        <div>
          <div className="wl-kicker">✦ Starspyro’s herd book</div>
          <h1>Welcome to Acrylic Paints Ranch</h1>
          <p>Every horse, every gene, every foal — in one calm place that fills itself in from the game.</p>
        </div>
      </section>

      <h2 className="wl-h">Start here</h2>
      <div className="wl-start">
        <div className="wl-card main">
          <span className="wl-n">1</span>
          <h3>Load your herd</h3>
          <p>Choose the herd file made from your Google Sheet (or any Herd Book backup). All your horses, parents, genes and goals come across.</p>
          <label className="btn primary">
            {busy ? 'Loading…' : 'Choose herd file…'}
            <input type="file" accept=".json,application/json" hidden onChange={onFile} disabled={busy} />
          </label>
          {msg && <p className={msg.ok ? 'okbox' : 'warnbox'} style={{ margin: '10px 0 0' }}>{msg.text}</p>}
        </div>
        <div className="wl-card">
          <span className="wl-n">2</span>
          <h3>Keep it fresh from the game</h3>
          <p>Add the Herd Book Sync extension, open any horse in Horse Reality, and its stats, genes, scores and photo wait here for you to approve.</p>
          <Link className="btn" to="/import">How the extension works</Link>
        </div>
        <div className="wl-card">
          <span className="wl-n">3</span>
          <h3>Or start from scratch</h3>
          <p>No file? Add your first horse by hand — the rest of the book grows around it.</p>
          <Link className="btn" to="/new">+ Add a horse</Link>
        </div>
      </div>

      <h2 className="wl-h">What’s inside</h2>
      <div className="wl-inside">
        {INSIDE.map(([i, t, d]) => (
          <div key={t} className="wl-feat"><span>{i}</span><div><b>{t}</b><small>{d}</small></div></div>
        ))}
      </div>

      <p className="wl-foot">🔒 Your herd stays in this browser — nothing is uploaded anywhere. Make a backup from <Link to="/backup">Backup &amp; settings</Link> now and then.</p>
    </div>
  )
}
