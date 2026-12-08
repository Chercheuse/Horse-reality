import { useRef, useState } from 'react'
import { ask, tell } from '../components/Dialog.jsx'
import { Link, useSearchParams } from 'react-router-dom'
import { toPng } from 'html-to-image'
import HorsePicker from '../components/HorsePicker.jsx'
import { Photo } from '../components/bits.jsx'
import { CONFO, HEALTH, GP_STATS } from '../lib/model.js'
import { patchSettings } from '../lib/db.js'

const THEMES = {
  navy: { name: 'Starry night', bg: '#241a3d', band: '#3a2c62', ink: '#fff', soft: '#c2b6e3', acc: '#f39ac7' },
  cream: { name: 'Cream', bg: '#fbf6ee', band: '#efe3cf', ink: '#2a2118', soft: '#7c6a55', acc: '#c27a2c' },
  sage: { name: 'Sage', bg: '#eef3ee', band: '#d6e4d6', ink: '#1f2d22', soft: '#5d7462', acc: '#2f8a4c' },
  rose: { name: 'Rose', bg: '#fbf1f3', band: '#f3d9df', ink: '#2e1a20', soft: '#8a5a66', acc: '#c24d6e' },
}
const GRADE_TONE = { 'Very good': 4, 'G+': 3.5, Good: 3, Average: 2, 'Below average': 1, Poor: 0, Excellent: 4, Fair: 1 }

export default function Sales({ herd }) {
  const [params, setParams] = useSearchParams()
  const horse = herd.byId.get(params.get('h'))
  const s = herd.settings
  const [price, setPrice] = useState('')
  const [note, setNote] = useState('')
  const [showFoals, setShowFoals] = useState(true)
  const [theme, setTheme] = useState('navy')
  const [busy, setBusy] = useState(false)
  const card = useRef(null)
  const t = THEMES[theme]

  const save = async () => {
    if (!card.current) return
    setBusy(true)
    try {
      const url = await toPng(card.current, { pixelRatio: 2, cacheBust: true })
      const a = document.createElement('a')
      a.href = url; a.download = `${horse.name.replace(/[^\w ]+/g, '').trim() || 'horse'} - sales card.png`; a.click()
    } catch (e) {
      tell({ title: 'Could not save the picture', message: `${e.message}. Tip: horses with a photo stored in the herd book save best.` })
    } finally { setBusy(false) }
  }

  const sire = horse && (herd.byId.get(horse.sireId)?.name || horse.sireName)
  const dam = horse && (herd.byId.get(horse.damId)?.name || horse.damName)
  const kids = horse ? (herd.kids.get(horse.id) || []).map((k) => herd.byId.get(k)).filter(Boolean) : []
  const kidGps = kids.map((k) => k.d.gp).filter((v) => v !== null)
  const bestKid = kids.reduce((b, k) => (k.d.gp !== null && (!b || k.d.gp > b.d.gp) ? k : b), null)

  return (
    <div>
      <div className="page-head"><div><h1>Sales card</h1><p className="muted">Pick a horse, add a price and a note, save it as a picture to post in the game forum or Discord.</p></div></div>
      <div className="sales-wrap">
        <div className="card sales-form">
          <div className="step"><span>1</span>Choose the horse</div>
          <HorsePicker horses={herd.list.filter((h) => h.stable !== 'Pedigree Only')} value={horse?.id} onChange={(id) => setParams(id ? { h: id } : {}, { replace: true })} />
          <div className="step"><span>2</span>Your details</div>
          <label className="ctl">Ranch name<input value={s.ranch || ''} onChange={(e) => patchSettings({ ranch: e.target.value })} placeholder="Acrylic Paints Ranch" /></label>
          <label className="ctl">Price<input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 25 000 HRD or offers" /></label>
          <label className="ctl">Note<textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why she's special, what she's good for…" rows={3} /></label>
          <label className="check"><input type="checkbox" checked={showFoals} onChange={(e) => setShowFoals(e.target.checked)} /> Show how its foals turned out</label>
          <div className="step"><span>3</span>Colour</div>
          <div className="swatches">
            {Object.entries(THEMES).map(([k, v]) => (
              <button key={k} className={theme === k ? 'on' : ''} onClick={() => setTheme(k)} title={v.name}><i style={{ background: v.bg, borderColor: v.acc }} />{v.name}</button>
            ))}
          </div>
          <div className="step"><span>4</span>Save it</div>
          <button className="btn primary big" disabled={!horse || busy} onClick={save}>{busy ? 'Saving…' : '⤓ Save as picture'}</button>
        </div>

        <div className="sales-preview">
          {!horse ? <div className="emptybox" style={{ minHeight: 360, justifyContent: 'center' }}><span>✉</span>Choose a horse on the left — the card appears here.</div> : (
            <div ref={card} className="salescard" style={{ background: t.bg, color: t.ink }}>
              <div className="sc-banner" style={{ background: t.acc, color: theme === 'navy' ? '#241a3d' : '#fff' }}>
                <span>FOR SALE</span>{price && <b>{price}</b>}
              </div>
              <div className="sc-photo"><Photo horse={horse} className="sc-img" /></div>
              <div className="sc-body">
                <div className="sc-name">{horse.name} <span style={{ color: t.acc }}>{horse.gender === 'Mare' ? '♀' : '♂'}</span></div>
                <div className="sc-coat" style={{ color: t.acc }}>{horse.d.coat !== 'Not tested' ? horse.d.coat : 'Colour not tested'}</div>
                <div className="sc-line" style={{ color: t.soft }}>{horse.breed} · {horse.d.age ?? '?'} years{sire || dam ? <> · by <b style={{ color: t.ink }}>{sire || '?'}</b> out of <b style={{ color: t.ink }}>{dam || '?'}</b></> : null}</div>
                {s.ranch && horse.bredBy === 'Bred By Me' && <div className="sc-line" style={{ color: t.soft }}>Bred by {s.ranch}</div>}

                <div className="sc-tiles">
                  {[['GP', horse.d.gp ?? '—', horse.d.rank >= 0.5 ? `top ${Math.max(1, Math.round((1 - horse.d.rank) * 100))}% of ${horse.breed}` : 'genetic potential'], ['Very good', `${horse.d.vg}/12`, 'conformation'], ['Excellent', `${horse.d.exc}/6`, 'health']].map(([l, v, sub]) => (
                    <div key={l} style={{ background: t.band }}><small style={{ color: t.soft }}>{l}</small><b>{v}</b><small style={{ color: t.soft }}>{sub}</small></div>
                  ))}
                </div>

                {(horse.showConfoBest != null || horse.showCompBest != null) && (
                  <div className="sc-shows">
                    {horse.showConfoBest != null && <div style={{ borderColor: t.acc }}><span style={{ color: t.acc }}>🏅</span><b>{horse.showConfoBest}</b><small style={{ color: t.soft }}>best conformation show</small></div>}
                    {horse.showCompBest != null && <div style={{ borderColor: t.acc }}><span style={{ color: t.acc }}>🏆</span><b>{horse.showCompBest}</b><small style={{ color: t.soft }}>best competition score</small></div>}
                  </div>
                )}

                {horse.d.genotype && <div className="sc-genes" style={{ background: t.band }}><small style={{ color: t.soft }}>GENES</small> {horse.d.genotype}{horse.d.carries && <><br /><small style={{ color: t.soft }}>CARRIES</small> {horse.d.carries}</>}</div>}

                <div className="sc-cols">
                  <div>
                    <h4 style={{ color: t.acc }}>Genetic potential</h4>
                    {GP_STATS.map(([k, l]) => (horse.gpStats?.[k] !== undefined && horse.gpStats?.[k] !== null ? (
                      <div key={k} className="sc-stat"><span>{l}</span><i style={{ background: t.band }}><em style={{ width: `${horse.gpStats[k]}%`, background: t.acc }} /></i><b>{horse.gpStats[k]}</b></div>
                    ) : null))}
                  </div>
                  <div>
                    <h4 style={{ color: t.acc }}>Conformation <small style={{ color: t.soft }}>· {horse.d.vg} of 12 very good</small></h4>
                    {CONFO.map(([k, l]) => <Grade key={k} label={l} v={horse.conformation?.[k]} t={t} />)}
                  </div>
                </div>
                <div className="sc-cols">
                  <div>
                    <h4 style={{ color: t.acc }}>Health <small style={{ color: t.soft }}>· {horse.d.exc} of 6 excellent</small></h4>
                    {HEALTH.map(([k, l]) => <Grade key={k} label={l} v={horse.health?.[k]} t={t} />)}
                  </div>
                  <div>
                    {showFoals && kids.length > 0 && (
                      <>
                        <h4 style={{ color: t.acc }}>As a parent</h4>
                        <div className="sc-line">{kids.length} foal{kids.length > 1 ? 's' : ''} · average {kidGps.length ? Math.round(kidGps.reduce((a, b) => a + b, 0) / kidGps.length) : '—'} GP</div>
                        {bestKid && <div className="sc-line">Best: {bestKid.name} ({bestKid.d.gp} GP)</div>}
                      </>
                    )}
                  </div>
                </div>
                {note && <div className="sc-note" style={{ borderColor: t.acc }}>{note}</div>}
              </div>
              <div className="sc-foot" style={{ background: t.band, color: t.soft }}>{s.ranch || 'Acrylic Paints Ranch'} · Horse Reality</div>
            </div>
          )}
          {horse && <p className="muted" style={{ fontSize: 12, textAlign: 'center' }}>Open <Link to={`/horse/${horse.id}`}>{horse.name}</Link> to fix anything on the card.</p>}
        </div>
      </div>
    </div>
  )
}

// one trait per row: its name, a 5-step meter, and the grade in words
const SHORT = { 'Below average': 'Below avg', 'Resistance to lameness': 'Lameness resist.', 'Respiratory disease': 'Respiratory' }
function Grade({ label, v, t }) {
  const n = v ? Math.round(GRADE_TONE[v] ?? 2) + 1 : 0
  return (
    <div className="sc-grade">
      <span>{SHORT[label] || label}</span>
      <i>{[1, 2, 3, 4, 5].map((k) => <em key={k} style={{ background: k <= n ? t.acc : t.band }} />)}</i>
      <b style={{ color: v ? t.ink : t.soft }}>{v ? SHORT[v] || v : '—'}</b>
    </div>
  )
}
