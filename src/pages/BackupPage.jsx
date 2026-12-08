import { useEffect, useState } from 'react'
import { ask, tell } from '../components/Dialog.jsx'
import { patchSettings, setKv, markDirty } from '../lib/db.js'
import { THEMES, shrinkBanner } from '../lib/theme.js'
import { downloadBackup, readBackupFile, restoreBackup, validateBackup, buildBackup, askPersistentStorage } from '../lib/backup.js'
import { driveConfigured, driveReady, connectDrive, backupToDrive, listDriveBackups, readDriveBackup } from '../lib/drive.js'

const ago = (iso) => {
  if (!iso) return null
  const d = (Date.now() - new Date(iso)) / 86400000
  return d < 1 / 24 ? 'just now' : d < 1 ? `${Math.round(d * 24)} hours ago` : `${Math.round(d)} day${Math.round(d) === 1 ? '' : 's'} ago`
}
const tone = (iso) => { if (!iso) return 'bad'; const d = (Date.now() - new Date(iso)) / 86400000; return d <= 2 ? 'good' : d <= 7 ? 'warn' : 'bad' }

const LIST_LABELS = {
  breeds: 'Breeds', genders: 'Genders', stables: 'Stables', statuses: 'Statuses', bredBy: 'Bred by', purposes: 'Breeding purposes',
  rolls: 'Rolls', keptSold: 'Kept / sold', confoGrades: 'Conformation grades', healthGrades: 'Health grades',
  shades: 'Shades (sooty, liver…)', markings: 'Markings', patternsSeen: 'Patterns seen',
}
const LOCKED = new Set(['genders', 'confoGrades', 'healthGrades', 'stables']) // the app's maths depends on these words

export default function BackupPage({ herd }) {
  const s = herd.settings
  const [msg, setMsg] = useState(null)
  const [restore, setRestore] = useState(null)
  const [drive, setDrive] = useState({ busy: false, files: null })
  const [persisted, setPersisted] = useState(null)
  const [usage, setUsage] = useState(null)
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted)
    navigator.storage?.estimate?.().then((e) => setUsage(e.usage))
  }, [])

  const say = (kind, text) => setMsg({ kind, text })
  const pickFile = async (f) => {
    if (!f) return
    try { const b = await readBackupFile(f); setRestore({ b, info: validateBackup(b), from: f.name }) } catch (e) { say('bad', e.message) }
  }
  const doRestore = async () => {
    await downloadBackup() // keep what's here now, just in case
    await restoreBackup(restore.b); markDirty()
    say('good', `Restored ${restore.info.horses} horses from ${restore.from}. What you had before was downloaded first.`); setRestore(null)
  }
  const driveNow = async () => {
    setDrive((d) => ({ ...d, busy: true }))
    try {
      if (!driveReady()) await connectDrive()
      await backupToDrive(await buildBackup())
      await patchSettings({ driveConnected: true, lastDriveBackupAt: new Date().toISOString() })
      setDrive({ busy: false, files: await listDriveBackups() })
      say('good', 'Saved to Google Drive.')
    } catch (e) { setDrive((d) => ({ ...d, busy: false })); say('bad', e.message) }
  }
  const driveList = async () => {
    try { if (!driveReady()) await connectDrive({ silent: true }); setDrive({ busy: false, files: await listDriveBackups() }) } catch (e) { say('bad', e.message) }
  }

  const lastAny = [s.lastBackupAt, s.lastDriveBackupAt].filter(Boolean).sort().pop()
  const t = tone(lastAny)

  return (
    <div>
      <div className="page-head"><div><h1>Backup & settings</h1><p className="muted">Your herd lives in this browser. Backups keep it safe if the browser is cleared or you change computer.</p></div></div>
      {msg && <div className={msg.kind === 'good' ? 'okbox' : 'warnbox'} style={{ marginBottom: 14 }}>{msg.text} <button className="mini" onClick={() => setMsg(null)}>✕</button></div>}

      <div className={`safety safety-${t}`}>
        <div className="safety-ico">{t === 'good' ? '✓' : t === 'warn' ? '!' : '✗'}</div>
        <div>
          <b>{t === 'good' ? 'Your herd is backed up' : t === 'warn' ? 'Time for a fresh backup' : lastAny ? 'Your last backup is old' : 'Never backed up'}</b>
          <div>{lastAny ? `Last backup ${ago(lastAny)}.` : 'Download a backup now — it takes one click.'} {herd.horses.length} horses{usage ? ` · ${(usage / 1048576).toFixed(1)} MB in this browser` : ''}.</div>
        </div>
        <button className="btn primary big" onClick={async () => { await downloadBackup(); say('good', 'Backup downloaded. Keep it somewhere safe, like Google Drive or Dropbox.') }}>⤓ Download a backup</button>
      </div>

      <div className="grid g3" style={{ marginTop: 16 }}>
        <div className="card optcard">
          <div className="opt-ico">💾</div>
          <h2>Backup file</h2>
          <p className="muted">One file with every horse, photo, goal and setting.</p>
          <div className="opt-status"><span className={`dotc ${tone(s.lastBackupAt)}`} />{s.lastBackupAt ? `Last: ${ago(s.lastBackupAt)}` : 'Not yet'}</div>
          <button className="btn" onClick={downloadBackup}>Download now</button>
        </div>
        <div className="card optcard">
          <div className="opt-ico">☁</div>
          <h2>Google Drive</h2>
          <p className="muted">Saves a copy to your Drive, plus one per day for 14 days. The app only sees its own files.</p>
          {driveConfigured() ? (
            <>
              <div className="opt-status"><span className={`dotc ${tone(s.lastDriveBackupAt)}`} />{s.lastDriveBackupAt ? `Last: ${ago(s.lastDriveBackupAt)}` : 'Not connected yet'}</div>
              <div className="row"><button className="btn" disabled={drive.busy} onClick={driveNow}>{drive.busy ? 'Saving…' : s.driveConnected ? 'Back up to Drive' : 'Connect & back up'}</button>
                {s.driveConnected && <button className="btn" onClick={driveList}>See Drive backups</button>}</div>
              {drive.files && <div className="drivelist">{drive.files.map((f) => (
                <div key={f.id}><span>{f.name.replace('Herd Book backup ', '').replace('.json', '')}</span><small className="muted">{ago(f.modifiedTime)}</small>
                  <button className="mini" onClick={async () => { const b = await readDriveBackup(f.id); setRestore({ b, info: validateBackup(b), from: `Drive: ${f.name}` }) }}>Restore</button></div>
              ))}</div>}
            </>
          ) : <div className="opt-status"><span className="dotc warn" />Being switched on for this site — use the backup file meanwhile.</div>}
        </div>
        <div className="card optcard">
          <div className="opt-ico">↺</div>
          <h2>Restore</h2>
          <p className="muted">Load a backup file. It replaces what's in this browser — what you have now is downloaded first.</p>
          <label className="btn" style={{ alignSelf: 'flex-start' }}>Choose a backup file<input type="file" accept=".json,application/json" hidden onChange={(e) => pickFile(e.target.files[0])} /></label>
          <div className="opt-status" style={{ marginTop: 10 }}><span className={`dotc ${persisted ? 'good' : 'warn'}`} />{persisted ? 'Browser will keep your data' : 'Browser may clear data when space is low'}
            {!persisted && <button className="mini" style={{ marginLeft: 6 }} onClick={async () => setPersisted(await askPersistentStorage())}>Ask to keep it</button>}</div>
        </div>
      </div>

      {restore && (
        <div className="card" style={{ marginTop: 16, borderColor: 'var(--bad)' }}>
          <h2>Replace your herd with this backup?</h2>
          <p>{restore.from}: <b>{restore.info.horses} horses</b>, {restore.info.photos} photos, saved {restore.info.exportedAt ? new Date(restore.info.exportedAt).toLocaleString() : 'unknown date'}.</p>
          <p className="muted">You have {herd.horses.length} horses now. They'll be downloaded as a backup before anything is replaced.</p>
          <div className="row"><button className="btn" onClick={() => setRestore(null)}>Cancel</button><button className="btn danger" onClick={doRestore}>Replace my herd</button></div>
        </div>
      )}

      <h2 className="section-title">Look</h2>
      <div className="card">
        <h3>Theme</h3>
        <div className="themes">
          {THEMES.map((t) => (
            <button key={t.id} type="button" className={`theme-opt ${(s.theme || 'lavender') === t.id ? 'on' : ''}`} onClick={() => patchSettings({ theme: t.id })}>
              <span className="sw" style={{ background: t.page }}>
                <i style={{ background: t.side }} />
                <div><span style={{ background: t.card, width: '80%' }} /><span style={{ background: t.acc, width: '45%' }} /><span style={{ background: t.card, width: '65%' }} /></div>
              </span>
              <b>{t.name}</b><small>{t.note}</small>
            </button>
          ))}
        </div>
        <h3 style={{ marginTop: 20 }}>Dashboard banner</h3>
        <div className="banner-set">
          <div className="banner-prev" style={s.banner ? { backgroundImage: `linear-gradient(90deg, rgba(20,12,35,.55), rgba(20,12,35,.1)), url(${s.banner})` } : { background: 'linear-gradient(135deg, var(--hero-1), var(--hero-2) 60%, var(--hero-3))' }}>{s.ranch || 'Acrylic Paints Ranch'}</div>
          <div>
            <p className="muted" style={{ marginTop: 0 }}>Use any picture you like behind the ranch name on the Dashboard: a favourite horse, a screenshot from the game, a landscape. Wide pictures work best. It stays in your Herd Book and in your backups.</p>
            <div className="row" style={{ gap: 8 }}>
              <label className="btn">
                {s.banner ? 'Change picture' : 'Upload a picture'}
                <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) await patchSettings({ banner: await shrinkBanner(f) }) }} />
              </label>
              {s.banner && <button type="button" className="btn" onClick={() => patchSettings({ banner: null })}>Back to the starry banner</button>}
            </div>
          </div>
        </div>
      </div>

      <h2 className="section-title">Settings</h2>
      <div className="card">
        <div className="settings-grid">
          <Setting label="Ranch name" hint="Shown on sales cards.">
            <input value={s.ranch || ''} onChange={(e) => patchSettings({ ranch: e.target.value })} />
          </Setting>
          <Setting label="Stalls you own" hint="For the stalls gauge on the dashboard.">
            <input type="number" value={s.stallCap} onChange={(e) => patchSettings({ stallCap: Number(e.target.value) || 0 })} />
          </Setting>
          <Setting label="Max GP (the goal)" hint="The game's max is 1000 for every breed: 10 GP stats, each 0–100, with no breed limit. Set a lower goal per breed if her lines are further away; empty = the default. Progress = GP ÷ the breed's goal + VG ÷ 12 + Excellent ÷ 6.">
            <div className="gp-goals">
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn small" onClick={() => patchSettings({ gpTarget: 1000, gpTargets: {} })}>Game max: 1000 for all</button>
                <button type="button" className="btn small" onClick={() => patchSettings({ gpTargets: Object.fromEntries(herd.lists.breeds.map((b) => [b, bestGp(herd, b)]).filter(([, v]) => v)) })}>Use my best per breed</button>
              </div>
              <label><span>Default</span><input type="number" value={s.gpTarget} onChange={(e) => patchSettings({ gpTarget: Number(e.target.value) || 1000 })} /></label>
              {herd.lists.breeds.map((b) => (
                <label key={b}><span>{b} <small className="muted">best now {bestGp(herd, b) ?? '—'}</small></span>
                  <input type="number" placeholder={String(s.gpTarget || 1000)} value={s.gpTargets?.[b] ?? ''} onChange={(e) => patchSettings({ gpTargets: { ...(s.gpTargets || {}), [b]: e.target.value === '' ? null : Number(e.target.value) } })} /></label>
              ))}
            </div>
          </Setting>
          <Setting label="Show as getting old from" hint="Age (years) when a horse moves to the dashboard's old-age list. Horses die between 25 and 30.">
            <input type="number" min="1" max="30" step="0.5" value={s.oldAge ?? 25} onChange={(e) => patchSettings({ oldAge: Number(e.target.value) || 25 })} />
          </Setting>
          <Setting label="COI — watch from" hint="Amber from this %.">
            <input type="number" step="0.25" value={s.coiWatch} onChange={(e) => patchSettings({ coiWatch: Number(e.target.value) })} />
          </Setting>
          <Setting label="COI — high from" hint="Red from this %.">
            <input type="number" step="0.25" value={s.coiHigh} onChange={(e) => patchSettings({ coiHigh: Number(e.target.value) })} />
          </Setting>
        </div>
        <CoiScale watch={s.coiWatch} high={s.coiHigh} />
      </div>

      <h2 className="section-title">Your dropdown lists</h2>
      <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>The choices you see when editing a horse. Click × to remove, type and press Enter to add. Lists with 🔒 are used in calculations and can't be changed.</p>
      <div className="listgrid">
        {Object.entries(LIST_LABELS).map(([k, label]) => (
          <ListEditor key={k} label={label} locked={LOCKED.has(k)} items={herd.lists[k] || []}
            used={(v) => herd.horses.filter((h) => Object.values(h).includes(v)).length}
            onChange={async (items) => { await setKv('lists', { ...herd.lists, [k]: items }); markDirty() }} />
        ))}
      </div>
      <GameRules />
    </div>
  )
}

const GENE_OPTS = [
  ['Extension', 'E/E · E/e · e/e'], ['Agouti', 'A+/A+ · A+/A · A+/At · A+/a · A/A · A/At · A/a · At/At · At/a · a/a'],
  ['Cream / Pearl', 'n/n · CR/n · CR/CR · CR/prl · prl/n · prl/prl'], ['Dun', 'D/D · D/nd1 · D/nd2 · nd1/nd1 · nd1/nd2 · nd2/nd2'],
  ['Champagne', 'CH/CH · CH/ch · ch/ch'], ['Silver', 'Z/Z · Z/z · z/z'], ['Grey', 'G/G · G/g · g/g'], ['Frame (OLW)', 'OLW/OLW (lethal) · OLW/n · n/n'],
  ['Splash (SW1)', 'SW1/SW1 · SW1/n · n/n'], ['Flaxen', 'F/F · F/f · f/f (hidden — lab cannot test)'], ['Rabicano', 'N/N · N/rab · rab/rab'],
  ['Appaloosa (LP)', 'LP/LP · LP/lp · lp/lp'], ['PATN1', 'PATN1/PATN1 · PATN1/patn1 · patn1/patn1'],
]
const DISCIPLINES = [
  ['Dressage', 'Walk, trot, canter, posture'], ['Driving', 'Trot, back, shoulders, hindquarters'], ['Endurance', 'Walk, trot, canter, head, neck, back'],
  ['Eventing', 'Walk, trot, canter, posture, head, neck'], ['Flat racing', 'Gallop, posture, neck, back, shoulders, front legs, hindquarters'],
  ['Show jumping', 'Canter, back, shoulders, front legs, hindquarters'], ['Western reining', 'Head, neck, shoulders, front legs, hindquarters'],
]
const LIFE = [['Foal', 'birth – 3 yrs', 'shares mum’s stall until weaned at 6 months (8 real days)'], ['Adult', '3 yrs', 'adult artwork; can breed and pick a discipline. Sooty, roan and grey show from now'], ['Death window', '25 – 30 yrs', 'dies of old age on a random day in this range'], ['Time', '1 game year = 16 real days', 'pregnancy 13.5–17 real days']]

function GameRules() {
  return (
    <>
      <h2 className="section-title">Game rules the app follows</h2>
      <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>Fixed by Horse Reality, from horsereality.wiki. Shown for reference — the colour and age maths depend on them.</p>
      <div className="grid g3" style={{ alignItems: 'start' }}>
        <div className="card">
          <h3>Colour genes the lab reports</h3>
          <div className="rules">{GENE_OPTS.map(([k, v]) => <div key={k}><b>{k}</b><span>{v}</span></div>)}</div>
          <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>A+ (wild bay) and At (seal brown) are hidden: the lab prints both as plain A. Sooty, liver, pangaré and flaxen can’t be tested — set them by eye.</p>
        </div>
        <div className="card">
          <h3>What each discipline scores on</h3>
          <div className="rules">{DISCIPLINES.map(([k, v]) => <div key={k}><b>{k}</b><span>{v}</span></div>)}</div>
          <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>Twelve traits in all: four gaits and eight body traits. A “12 VG” horse is Very good in every one.</p>
        </div>
        <div className="card">
          <h3>Life & time</h3>
          <div className="rules">{LIFE.map(([k, a, v]) => <div key={k}><b>{k} <small className="muted">{a}</small></b><span>{v}</span></div>)}</div>
          <h3 style={{ marginTop: 14 }}>Grades</h3>
          <div className="rules">
            <div><b>Conformation</b><span>Poor 0–39 · Below average 40–59 · Average 60–69 · Good 70–84 · Very good 85–100 (G+ is a player label)</span></div>
            <div><b>Health</b><span>Poor 0–20 · Fair 21–40 · Average 41–60 · Good 61–80 · Excellent 81–100</span></div>
            <div><b>GP</b><span>10 stats, each 0–100, total up to 1,000 in every breed</span></div>
          </div>
        </div>
      </div>
    </>
  )
}

const Setting = ({ label, hint, children }) => <label className="setting"><b>{label}</b>{children}<small className="muted">{hint}</small></label>

function CoiScale({ watch, high }) {
  const max = Math.max(25, high * 1.6), p = (v) => `${(v / max) * 100}%`
  return (
    <div className="coiscale">
      <div className="cs-bar">
        <span style={{ left: 0, width: p(watch), background: '#0aac23' }} />
        <span style={{ left: p(watch), width: `calc(${p(high)} - ${p(watch)})`, background: '#fbb315' }} />
        <span style={{ left: p(high), right: 0, background: '#dc3c3d' }} />
      </div>
      <div className="cs-labels"><span>✓ low</span><span style={{ left: p(watch) }}>! watch {watch}%</span><span style={{ left: p(high) }}>✗ high {high}%</span></div>
      <p className="muted" style={{ fontSize: 12 }}>For scale: half siblings 12.5%, first cousins 6.25%, full siblings or parent × foal 25%.</p>
    </div>
  )
}

function ListEditor({ label, items, onChange, locked, used }) {
  const [v, setV] = useState('')
  return (
    <div className="card listcard">
      <h3>{label} {locked && '🔒'} <span className="muted" style={{ fontWeight: 400 }}>· {items.length}</span></h3>
      <div className="chips">
        {items.map((it) => (
          <span key={it} className="lchip">{it}{!locked && <button title="Remove" onClick={async () => {
            const n = used(it)
            if (n && !(await ask({ title: `Remove “${it}” from the list?`, message: `${n} horse${n > 1 ? 's use' : ' uses'} it. Their records keep it — it just won't be offered as a choice any more.`, ok: 'Remove', danger: true }))) return
            onChange(items.filter((x) => x !== it))
          }}>×</button>}</span>
        ))}
      </div>
      {!locked && <input value={v} placeholder="Add…" onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && v.trim() && !items.includes(v.trim())) { onChange([...items, v.trim()]); setV('') } }} />}
    </div>
  )
}

function bestGp(herd, breed) {
  const xs = herd.list.filter((h) => h.breed === breed && h.d.gp).map((h) => h.d.gp)
  return xs.length ? Math.max(...xs) : null
}
