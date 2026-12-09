import { useEffect, useMemo, useRef, useState } from 'react'
import { ask, tell } from './Dialog.jsx'
import Select from './Select.jsx'
import DatePicker from './DatePicker.jsx'
import HorsePicker from './HorsePicker.jsx'
import { CONFO, HEALTH, GP_STATS, GENES, GENE_OPTS, ageNow, lifeStage, gpTotal } from '../lib/model.js'
import { coatName, lpPattern } from '../lib/colour.js'
import { db, saveHorse, newId } from '../lib/db.js'
import { usePhoto } from '../useHerd.js'

// The add / edit form: a live preview card on the left, the sections on the
// right, and click-to-pick buttons instead of dropdowns wherever the choices
// are few and fixed (grades, genes, gender, roll).

const GRADE_COL = {
  'Very good': '#0aac23', 'G+': '#4fbf62', Good: '#8fd19b', Average: '#fbb315', 'Below average': '#f18a59', Poor: '#dc3c3d',
  Excellent: '#0aac23', Fair: '#f18a59',
}
const LIGHT = new Set(['Good', 'Average', 'G+'])
const CONFO_ORDER = ['Poor', 'Below average', 'Average', 'Good', 'G+', 'Very good']
const HEALTH_ORDER = ['Poor', 'Fair', 'Average', 'Good', 'Excellent']
const ordered = (list, order) => [...order.filter((o) => list.includes(o)), ...list.filter((o) => !order.includes(o))]
const SHORT = { 'Below average': 'Below avg', 'Very good': 'Very good' }

const blank = () => ({
  id: newId(), name: '', breed: '', gender: '', status: 'Alive', stable: 'In My Stable',
  conformation: {}, health: {}, gpStats: {}, genetics: {},
})

async function shrink(file) {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 360 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.8)
}

/** Click-to-pick buttons. Click the chosen one again to clear it. */
function Pills({ value, options, onChange, color, mono, label }) {
  return (
    <div className={`pills ${mono ? 'mono' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = value === o
        const c = color?.(o)
        return (
          <button type="button" key={o} role="radio" aria-checked={on} className={on ? 'on' : ''} title={o}
            style={on && c ? { background: c, borderColor: c, color: LIGHT.has(o) ? '#1d2a10' : '#fff' } : undefined}
            onClick={() => onChange(on ? null : o)}>{SHORT[o] || o}</button>
        )
      })}
      {value && !options.includes(value) && <button type="button" className="on">{value}</button>}
    </div>
  )
}
function Field({ label, hint, children, wide }) {
  return <div className={`hf-field ${wide ? 'wide' : ''}`}><span className="hf-label">{label}</span>{children}{hint && <small className="hf-hint">{hint}</small>}</div>
}
function Num({ value, onChange, suffix, ...rest }) {
  return (
    <div className="numbox">
      <input type="number" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} {...rest} />
      {suffix && <span>{suffix}</span>}
    </div>
  )
}
function Sel({ value, options, onChange, none = '—' }) {
  return (
    <Select value={value || ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{none}</option>
      {options.map((o) => <option key={o}>{o}</option>)}
      {value && !options.includes(value) && <option>{value}</option>}
    </Select>
  )
}

const SECTIONS = [['who', 'Identity'], ['family', 'Family'], ['age', 'Age & scores'], ['confo', 'Conformation'], ['health', 'Health'], ['gp', 'Genetic potential'], ['genes', 'Colour'], ['notes', 'Notes']]

export default function HorseForm({ herd, horse, onDone }) {
  const [h, setH] = useState(() => (horse ? structuredClone(stripDerived(horse)) : { ...blank(), name: new URLSearchParams(window.location.search).get('name') || '' }))
  const start = useRef(JSON.stringify(h))
  const [photo, setPhoto] = useState(undefined) // undefined = unchanged
  const stored = usePhoto(horse?.id)
  const [err, setErr] = useState(null)
  const [active, setActive] = useState('who')
  const [ageMode, setAgeMode] = useState(() => (h.birthdate || !h.ageChecked ? 'birth' : 'checked'))
  const L = herd.lists
  const set = (k, v) => setH((x) => ({ ...x, [k]: v }))
  const setIn = (grp, k, v) => setH((x) => ({ ...x, [grp]: { ...(x[grp] || {}), [k]: v } }))
  const setAll = (grp, keys, v) => setH((x) => ({ ...x, [grp]: { ...(x[grp] || {}), ...Object.fromEntries(keys.map(([k]) => [k, v])) } }))
  const dirty = photo !== undefined || JSON.stringify(h) !== start.current

  // which section is on screen → highlight its tab
  useEffect(() => {
    const els = SECTIONS.map(([id]) => document.getElementById(`hf-${id}`)).filter(Boolean)
    const io = new IntersectionObserver((es) => { const v = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (v) setActive(v.target.id.slice(3)) }, { rootMargin: '-80px 0px -60% 0px' })
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    const warn = (e) => { if (dirty) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const others = herd.list.filter((x) => x.id !== h.id)
  const parentPick = (which) => (
    <div className="parentpick">
      <HorsePicker horses={others.filter((x) => x.gender === (which === 'sire' ? 'Stallion' : 'Mare'))} value={h[which + 'Id'] || null}
        placeholder={`Search your ${which === 'sire' ? 'stallions' : 'mares'}…`}
        onChange={(id) => setH((x) => ({ ...x, [which + 'Id']: id || null, [which + 'Name']: id ? null : x[which + 'Name'] }))} />
      {!h[which + 'Id'] && <input className="parent-out" placeholder={`…or type a ${which} that isn't in your book`} value={h[which + 'Name'] || ''} onChange={(e) => set(which + 'Name', e.target.value || null)} />}
    </div>
  )

  async function save() {
    if (!h.name?.trim()) { setErr('Give the horse a name.'); document.getElementById('hf-who')?.scrollIntoView({ behavior: 'smooth' }); return }
    const dupe = herd.list.find((x) => x.id !== h.id && x.name.replace(/\s/g, '') === h.name.replace(/\s/g, ''))
    if (dupe && !(await ask({ title: `There's already a horse called “${dupe.name}”`, message: 'Save this one as well? You may end up with the same horse twice.', ok: 'Save anyway' }))) return
    const m = /\/horses\/(\d+)/.exec(h.url || '')
    await saveHorse({ ...h, name: h.name.trim(), hrId: h.hrId || (m ? m[1] : null) })
    if (photo === null) await db.photos.delete(h.id)
    else if (photo) await db.photos.put({ horseId: h.id, dataUrl: photo })
    onDone(horse ? null : h.id)
  }
  const cancel = async () => { if (!dirty || await ask({ title: 'Leave without saving?', message: 'Your changes to this horse will be lost.', ok: 'Leave', cancel: 'Keep editing', danger: true })) onDone(null) }

  // live preview numbers
  const live = useMemo(() => {
    const age = ageNow(h)
    const gp = gpTotal(h)
    const conf = CONFO.map(([k]) => h.conformation?.[k]).filter(Boolean)
    const hl = HEALTH.map(([k]) => h.health?.[k]).filter(Boolean)
    const tested = GENES.some(([k]) => h.genetics?.[k])
    return {
      age, stage: lifeStage(age, h), gp, vg: conf.filter((v) => v === 'Very good').length, confRated: conf.length,
      exc: hl.filter((v) => v === 'Excellent').length, healthRated: hl.length,
      coat: tested ? coatName(h.genetics, h.shade, lpPattern(h)) : 'Not tested',
    }
  }, [h])
  const shownPhoto = photo === undefined ? stored || h.imageUrl : photo || h.imageUrl
  const go = (id) => document.getElementById(`hf-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const confoGrades = ordered(L.confoGrades, CONFO_ORDER), healthGrades = ordered(L.healthGrades, HEALTH_ORDER)

  return (
    <div className="hf">
      <aside className="hf-side">
        <div className="hf-preview">
          <label className={`hf-photo ${shownPhoto ? '' : 'none'}`} title="Click to upload a photo">
            {shownPhoto ? <img className="hphoto" src={shownPhoto} alt="" /> : <span>♞<small>Add a photo</small></span>}
            <input type="file" accept="image/*" hidden onChange={async (e) => e.target.files[0] && setPhoto(await shrink(e.target.files[0]))} />
          </label>
          {shownPhoto && <button type="button" className="hf-photo-x" onClick={() => { setPhoto(null); set('imageUrl', null) }}>Remove photo</button>}
          <input className="hf-imgurl" placeholder="…or paste an image link" value={h.imageUrl || ''} onChange={(e) => set('imageUrl', e.target.value || null)} />
          <div className="hf-pname">{h.name || <span className="muted">New horse</span>} {h.gender && <span className={h.gender === 'Mare' ? 'sx-f' : 'sx-m'}>{h.gender === 'Mare' ? '♀' : '♂'}</span>}</div>
          <div className="hf-pcoat">{live.coat}</div>
          <div className="muted" style={{ fontSize: 12.5, textAlign: 'center' }}>{[h.breed, live.age !== null ? `${live.age} yrs` : null, live.stage].filter(Boolean).join(' · ') || 'Breed and age appear here'}</div>
          <div className="hf-pstats">
            <span><small>GP</small><b>{live.gp ?? '—'}</b><i>/1000</i></span>
            <span><small>VG</small><b>{live.vg}</b><i>/12</i></span>
            <span><small>EXC</small><b>{live.exc}</b><i>/6</i></span>
          </div>
          <p className="hf-note">Totals, coat name and age work themselves out as you fill the form.</p>
        </div>
        <nav className="hf-nav">
          {SECTIONS.map(([id, label]) => <button type="button" key={id} className={active === id ? 'on' : ''} onClick={() => go(id)}>{label}</button>)}
        </nav>
      </aside>

      <div className="hf-main">
        <div className="hf-title">
          <h1>{horse ? `Edit ${horse.name}` : 'Add a horse'}</h1>
          {h.url && <a className="btn small" href={h.url} target="_blank" rel="noreferrer">Open in the game ↗</a>}
        </div>

        <section id="hf-who" className="card hf-sec">
          <h2>Identity</h2>
          <div className="hf-grid">
            <Field label="Name" wide><input className="hf-big" value={h.name || ''} onChange={(e) => set('name', e.target.value)} autoFocus={!horse} placeholder="Exactly as in the game" /></Field>
            <Field label="Breed"><Pills label="Breed" value={h.breed} options={L.breeds} onChange={(v) => set('breed', v)} color={() => 'var(--navy)'} /></Field>
            <Field label="Gender"><Pills label="Gender" value={h.gender} options={L.genders} onChange={(v) => set('gender', v)} color={(o) => (o === 'Mare' ? '#d0587e' : '#257de0')} /></Field>
            <Field label="Status"><Sel value={h.status} options={L.statuses} onChange={(v) => set('status', v)} /></Field>
            <Field label="Stable" hint="Only “In My Stable” counts towards the 250 stalls."><Sel value={h.stable} options={L.stables} onChange={(v) => set('stable', v)} /></Field>
            <Field label="Link to the horse in the game" wide><input value={h.url || ''} onChange={(e) => set('url', e.target.value || null)} placeholder="https://v2.horsereality.com/horses/…" /></Field>
          </div>
        </section>

        <section id="hf-family" className="card hf-sec">
          <h2>Family</h2>
          <div className="hf-grid two">
            <Field label="Sire ♂">{parentPick('sire')}</Field>
            <Field label="Dam ♀">{parentPick('dam')}</Field>
          </div>
          <div className="hf-grid">
            <Field label="Bred by" wide><Pills label="Bred by" value={h.bredBy} options={L.bredBy} onChange={(v) => set('bredBy', v)} color={() => 'var(--navy)'} /></Field>
            <Field label="Breeder"><input value={h.breeder || ''} onChange={(e) => set('breeder', e.target.value || null)} placeholder="Player name" /></Field>
            <Field label="Breeding purpose"><Sel value={h.purpose} options={L.purposes} onChange={(v) => set('purpose', v)} /></Field>
            <Field label="Roll" hint="Did the foal roll up or down from its parents?"><Pills label="Roll" value={h.roll} options={L.rolls} onChange={(v) => set('roll', v)} color={(o) => (o === 'Roll Up' ? '#0aac23' : o === 'Roll Down' ? '#dc3c3d' : '#8a96a3')} /></Field>
            <Field label="Kept / sold"><Sel value={h.keptSold} options={L.keptSold} onChange={(v) => set('keptSold', v)} /></Field>
          </div>
        </section>

        <section id="hf-age" className="card hf-sec">
          <h2>Age, COI & show scores</h2>
          <div className="hf-agebox">
            <div className="seg small">
              <button type="button" className={ageMode === 'birth' ? 'on' : ''} onClick={() => setAgeMode('birth')}>I know the birth date</button>
              <button type="button" className={ageMode === 'checked' ? 'on' : ''} onClick={() => setAgeMode('checked')}>I checked its age</button>
            </div>
            {ageMode === 'birth' ? (
              <div className="hf-grid"><Field label="Birth date" hint="HRToolkit's export has it."><DatePicker value={h.birthdate} onChange={(v) => set('birthdate', v)} max={new Date().toISOString().slice(0, 10)} /></Field></div>
            ) : (
              <div className="hf-grid">
                <Field label="Age it showed (years)"><Num value={h.ageChecked} onChange={(v) => set('ageChecked', v)} step="0.1" min="0" placeholder="e.g. 7.5" suffix="yrs" /></Field>
                <Field label="On this day"><DatePicker value={h.dateChecked} onChange={(v) => set('dateChecked', v)} max={new Date().toISOString().slice(0, 10)} /></Field>
              </div>
            )}
            <div className="hf-agenow">{live.age !== null ? <>Today: <b>{live.age} years</b>{live.stage ? ` · ${live.stage}` : ''}</> : 'Age appears here once a date is set.'}</div>
          </div>
          <div className="hf-grid">
            <Field label="COI (from the game)" hint="The inbreeding % on its pedigree."><Num value={h.coi} onChange={(v) => set('coi', v)} step="0.01" min="0" placeholder="0.00" suffix="%" /></Field>
            <Field label="🏅 Best conformation show" hint="Keep the highest of the 25 shows."><Num value={h.showConfoBest} onChange={(v) => set('showConfoBest', v)} step="0.001" placeholder="e.g. 96.879" /></Field>
            <Field label="🏆 Best competition score" hint="Keep the highest."><Num value={h.showCompBest} onChange={(v) => set('showCompBest', v)} step="0.001" placeholder="e.g. 98.160" /></Field>
            <Field label="Shows done" hint="After 25 the range repeats.">
              <div className="showsdone">
                <Num value={h.showsDone} onChange={(v) => set('showsDone', v == null ? null : Math.max(0, Math.min(25, v)))} min="0" max="25" placeholder="0" suffix="/ 25" />
                <span className="sd-bar"><i style={{ width: `${Math.min(100, ((h.showsDone || 0) / 25) * 100)}%` }} /></span>
              </div>
            </Field>
          </div>
        </section>

        <section id="hf-confo" className="card hf-sec">
          <div className="hf-sechead">
            <h2>Conformation <span className="hf-count">{live.vg}/12 Very good · {live.confRated} rated</span></h2>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="btn small" onClick={() => setAll('conformation', CONFO, 'Very good')}>All Very good</button>
              <button type="button" className="btn small" onClick={() => setAll('conformation', CONFO, null)}>Clear</button>
            </div>
          </div>
          <div className="traitrows">
            {CONFO.map(([k, label], i) => (
              <div key={k} className="traitrow">
                <span>{label}{i === 3 && <small className="muted"> · last gait</small>}</span>
                <Pills label={label} value={h.conformation?.[k]} options={confoGrades} onChange={(v) => setIn('conformation', k, v)} color={(o) => GRADE_COL[o]} />
              </div>
            ))}
          </div>
        </section>

        <section id="hf-health" className="card hf-sec">
          <div className="hf-sechead">
            <h2>Health <span className="hf-count">{live.exc}/6 Excellent · {live.healthRated} rated</span></h2>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="btn small" onClick={() => setAll('health', HEALTH, 'Excellent')}>All Excellent</button>
              <button type="button" className="btn small" onClick={() => setAll('health', HEALTH, null)}>Clear</button>
            </div>
          </div>
          <div className="traitrows">
            {HEALTH.map(([k, label]) => (
              <div key={k} className="traitrow">
                <span>{label}{k === 'fertility' && <small className="muted"> · needs a test at 3+</small>}</span>
                <Pills label={label} value={h.health?.[k]} options={healthGrades} onChange={(v) => setIn('health', k, v)} color={(o) => GRADE_COL[o]} />
              </div>
            ))}
          </div>
        </section>

        <section id="hf-gp" className="card hf-sec">
          <div className="hf-sechead">
            <h2>Genetic potential <span className="hf-count">total {live.gp ?? '—'} / 1000</span></h2>
          </div>
          <div className="gpgrid">
            {GP_STATS.map(([k, label]) => {
              const v = h.gpStats?.[k]
              return (
                <div key={k} className="gpcell">
                  <span>{label}</span>
                  <input type="number" min="0" max="100" value={v ?? ''} placeholder="0–100" onChange={(e) => setIn('gpStats', k, e.target.value === '' ? null : Math.max(0, Math.min(100, Number(e.target.value))))} />
                  <i className="gpbar"><b style={{ width: `${v || 0}%` }} /></i>
                </div>
              )
            })}
          </div>
          {!GP_STATS.some(([k]) => h.gpStats?.[k] != null) && (
            <div className="hf-grid" style={{ marginTop: 12 }}>
              <Field label="Only know the total?" hint="Used when the ten stats are empty."><Num value={h.gpTyped} onChange={(v) => set('gpTyped', v)} min="0" max="1000" placeholder="e.g. 850" suffix="GP" /></Field>
            </div>
          )}
        </section>

        <section id="hf-genes" className="card hf-sec">
          <div className="hf-sechead">
            <h2>Colour <span className="hf-count">{live.coat}</span></h2>
            <button type="button" className="btn small" onClick={() => setH((x) => ({ ...x, genetics: {} }))}>Clear genes</button>
          </div>
          <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>Copy the lab result. Click a chosen result again to clear it. Leave a gene empty if it wasn't tested.</p>
          <div className="traitrows genes">
            {GENES.map(([k, label]) => (
              <div key={k} className="traitrow">
                <span>{label}</span>
                <Pills mono label={label} value={h.genetics?.[k]} options={h.genetics?.[k] && !GENE_OPTS[k].includes(h.genetics[k]) ? [...GENE_OPTS[k], h.genetics[k]] : GENE_OPTS[k]} onChange={(v) => setIn('genetics', k, v)} color={() => 'var(--navy)'} />
              </div>
            ))}
          </div>
          <div className="hf-grid" style={{ marginTop: 14 }}>
            <Field label="Shade (by eye)" hint="Sooty, liver, pangaré — the lab can't test these."><Sel value={h.shade} options={L.shades} onChange={(v) => set('shade', v)} /></Field>
            <Field label="Pattern seen" hint="Only if the artwork disagrees with LP/PATN1."><Sel value={h.patternSeen} options={L.patternsSeen} onChange={(v) => set('patternSeen', v)} /></Field>
            <Field label="Markings"><Sel value={h.markings} options={L.markings} onChange={(v) => set('markings', v)} /></Field>
          </div>
        </section>

        <section id="hf-notes" className="card hf-sec">
          <h2>Notes</h2>
          <textarea value={h.notes || ''} onChange={(e) => set('notes', e.target.value || null)} placeholder="Anything worth remembering — plans, who it's promised to, quirks…" rows={4} />
        </section>

        {err && <p className="warnbox">{err}</p>}
        <div className="hf-save">
          <button className="btn" onClick={cancel}>Cancel</button>
          <span className={`hf-dirty ${dirty ? 'on' : ''}`}>{dirty ? '● Unsaved changes' : 'No changes yet'}</span>
          <button className="btn primary" onClick={save}>{horse ? 'Save changes' : 'Add horse'}</button>
        </div>
      </div>
    </div>
  )
}

function stripDerived(h) {
  const { d, ...rest } = h
  return rest
}
