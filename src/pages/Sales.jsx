import { useEffect, useMemo, useRef, useState } from 'react'
import { ask, tell } from '../components/Dialog.jsx'
import { useRemembered } from '../lib/remember.js'
import { Link, useSearchParams } from 'react-router-dom'
import { toPng } from 'html-to-image'
import HorsePicker from '../components/HorsePicker.jsx'
import { Photo } from '../components/bits.jsx'
import { CONFO, HEALTH, GP_STATS } from '../lib/model.js'
import { patchSettings } from '../lib/db.js'

const THEMES = {
  navy: { name: 'Starry night', bg: '#241a3d', band: '#3a2c62', ink: '#fff', soft: '#c2b6e3', acc: '#f39ac7', glow: '#5fe0ea' },
  cream: { name: 'Cream', bg: '#fbf6ee', band: '#efe3cf', ink: '#2a2118', soft: '#7c6a55', acc: '#c27a2c', glow: '#f0bf6e' },
  sage: { name: 'Sage', bg: '#eef3ee', band: '#d6e4d6', ink: '#1f2d22', soft: '#5d7462', acc: '#2f8a4c', glow: '#7fe0a2' },
  rose: { name: 'Rose', bg: '#fbf1f3', band: '#f3d9df', ink: '#2e1a20', soft: '#8a5a66', acc: '#c24d6e', glow: '#f59ac6' },
}
const CARD_W = { classic: 520, scan: 760, trading: 480, banner: 1040 } // card widths in styles.css, for fitting the preview
const LAYOUTS = [
  ['classic', 'Classic', 'Photo on top, every stat below'],
  ['scan', 'Scan panel', 'Dark stud card: VG ring, GP gauge, radar'],
  ['trading', 'Trading card', 'Framed collectible card with every stat'],
  ['banner', 'Wide banner', 'A wide strip for a forum post, every stat'],
]
const GRADE_TONE = { 'Very good': 4, 'G+': 3.5, Good: 3, Average: 2, 'Below average': 1, Poor: 0, Excellent: 4, Fair: 1 }

export default function Sales({ herd }) {
  const [params, setParams] = useSearchParams()
  const chosen = herd.byId.get(params.get('h'))
  // before a horse is picked, show the top-GP horse as a sample so every layout and colour can be seen
  const sample = useMemo(() => herd.list.filter((h) => h.stable !== 'Pedigree Only' && h.d.gp !== null).sort((a, b) => Boolean(b.imageUrl) - Boolean(a.imageUrl) || b.d.gp - a.d.gp)[0] || null, [herd.list])
  const horse = chosen || sample
  const s = herd.settings
  const [price, setPrice] = useRemembered('sales.price', '')
  const [note, setNote] = useRemembered('sales.note', '')
  const [showFoals, setShowFoals] = useRemembered('sales.showFoals', true)
  const [theme, setTheme] = useRemembered('sales.theme', 'navy')
  const [layout, setLayout] = useState(() => localStorage.getItem('hb-sales-layout') || 'classic')
  const pickLayout = (k) => { setLayout(k); localStorage.setItem('hb-sales-layout', k) }
  const [busy, setBusy] = useState(false)
  const card = useRef(null)
  const t = THEMES[theme]
  // shrink the preview to fit the page; the saved picture is always full size
  const box = useRef(null)
  const [fit, setFit] = useState(1)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setFit(Math.min(1, (el.clientWidth - 4) / (CARD_W[layout] || 520))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [layout])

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
          <HorsePicker horses={herd.list.filter((h) => h.stable !== 'Pedigree Only')} value={chosen?.id} onChange={(id) => setParams(id ? { h: id } : {}, { replace: true })} />
          <div className="step"><span>2</span>Your details</div>
          <label className="ctl">Ranch name<input value={s.ranch || ''} onChange={(e) => patchSettings({ ranch: e.target.value })} placeholder="Acrylic Paints Ranch" /></label>
          <label className="ctl">Price<input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 25 000 HRD or offers" /></label>
          <label className="ctl">Note<textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why she's special, what she's good for…" rows={3} /></label>
          <label className="check"><input type="checkbox" checked={showFoals} onChange={(e) => setShowFoals(e.target.checked)} /> Show how its foals turned out</label>
          <div className="step"><span>3</span>Layout</div>
          <div className="layouts">
            {LAYOUTS.map(([k, name, sub]) => (
              <button key={k} className={layout === k ? 'on' : ''} onClick={() => pickLayout(k)}>
                <i className={`lo-ico lo-${k}`}><u /><u /><u /></i><b>{name}</b><small>{sub}</small>
              </button>
            ))}
          </div>
          <div className="step"><span>4</span>Colour</div>
          <div className="swatches">
            {Object.entries(THEMES).map(([k, v]) => (
              <button key={k} className={theme === k ? 'on' : ''} onClick={() => setTheme(k)} title={v.name}><i style={{ background: v.bg, borderColor: v.acc }} />{v.name}</button>
            ))}
          </div>
          <div className="step"><span>5</span>Save it</div>
          <button className="btn primary big" disabled={!chosen || busy} onClick={save}>{busy ? 'Saving…' : '⤓ Save as picture'}</button>
        </div>

        <div className="sales-preview" ref={box}>
          {!chosen && sample && <div className="sc-sample">Example with <b>{sample.name}</b>: pick your horse on the left to make its card.</div>}
          {!horse ? <div className="emptybox" style={{ minHeight: 360, justifyContent: 'center' }}><span>✉</span>Choose a horse on the left — the card appears here.</div> : (
            <div style={{ zoom: fit }}><div ref={card} className={`sc-frame ${chosen ? '' : 'is-sample'}`}>
              {layout === 'scan' ? <ScanCard {...{ horse, herd, t, s, price, note }} />
                : layout === 'trading' ? <TradingCard {...{ horse, t, theme, s, price, note, sire, dam }} />
                : layout === 'banner' ? <BannerCard {...{ horse, t, theme, s, price, note, sire, dam }} />
                : <ClassicCard {...{ horse, herd, t, theme, s, price, note, showFoals, sire, dam, kids, kidGps, bestKid }} />}
            </div></div>
          )}
          {chosen && <p className="muted" style={{ fontSize: 12, textAlign: 'center' }}>Open <Link to={`/horse/${chosen.id}`}>{chosen.name}</Link> to fix anything on the card.</p>}
        </div>
      </div>
    </div>
  )
}

function ClassicCard({ horse, herd, t, theme, s, price, note, showFoals, sire, dam, kids, kidGps, bestKid }) {
  return (
            <div className="salescard" style={{ background: t.bg, color: t.ink }}>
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

// ---------- shared bits for the extra layouts
const gradeShort = (v) => ({ 'Very good': 'VG', 'G+': 'G+', Good: 'G', Average: 'Avg', 'Below average': 'BA', Poor: 'P', Excellent: 'EXC', Fair: 'F' }[v] || '—')
const gradeLen = (v) => (v ? ((GRADE_TONE[v] ?? 2) + 1) / 5 : 0)
const sex = (h) => (h.gender === 'Mare' ? '♀' : '♂')
const coatOf = (h) => (h.d.coat !== 'Not tested' ? h.d.coat : 'Colour not tested')
const coiText = (h) => (h.coi !== null && h.coi !== undefined && h.coi !== '' ? `${Number(h.coi).toFixed(2)}%` : 'N/A')

/** a 10-spoke radar of the GP stats, drawn as plain SVG so it saves into the picture */
function MiniRadar({ horse, col, grid, ink, size = 190 }) {
  const stats = GP_STATS.filter(([k]) => horse.gpStats?.[k] !== undefined && horse.gpStats?.[k] !== null)
  if (stats.length < 3) return <div style={{ height: size, display: 'grid', placeItems: 'center', fontSize: 11, opacity: 0.6 }}>No GP stats yet</div>
  const c = size / 2, r = size / 2 - 34, n = stats.length
  const pt = (i, v) => { const a = (Math.PI * 2 * i) / n - Math.PI / 2; return [c + Math.cos(a) * r * v, c + Math.sin(a) * r * v] }
  const ring = (v) => stats.map((_, i) => pt(i, v).join(',')).join(' ')
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {[0.25, 0.5, 0.75, 1].map((v) => <polygon key={v} points={ring(v)} fill="none" stroke={grid} strokeWidth="1" />)}
      {stats.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke={grid} strokeWidth="1" /> })}
      <polygon points={stats.map(([k], i) => pt(i, Math.min(1, horse.gpStats[k] / 100)).join(',')).join(' ')} fill={col} fillOpacity=".25" stroke={col} strokeWidth="2" />
      {stats.map(([, l], i) => { const [x, y] = pt(i, 1.28); return <text key={l} x={x} y={y + 3} fontSize="8.5" fill={ink} textAnchor="middle">{l.replace('Pulling power', 'Pulling')}</text> })}
    </svg>
  )
}

// ---------- Scan panel: a dark "lab readout" stud card
function ScanCard({ horse, herd, t, s, price, note }) {
  const g = t.glow
  const same = herd.list.filter((h) => h.breed === horse.breed && h.d.gp !== null).map((h) => h.d.gp)
  const lo = Math.min(...same, horse.d.gp ?? 0), hi = Math.max(...same, horse.d.gp ?? 0)
  const pos = hi > lo && horse.d.gp !== null ? (horse.d.gp - lo) / (hi - lo) : 1
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => Math.round(lo + (hi - lo) * f))
  const vg = horse.d.vg || 0
  const node = (i) => { const a = (Math.PI * 2 * i) / 12 - Math.PI / 2; return [90 + Math.cos(a) * 70, 90 + Math.sin(a) * 70] }
  const hex = (x, y, r) => Array.from({ length: 6 }, (_, k) => { const a = (Math.PI / 3) * k + Math.PI / 6; return `${x + Math.cos(a) * r},${y + Math.sin(a) * r}` }).join(' ')
  const rank = horse.d.rank >= 0.5 ? `Top ${Math.max(1, Math.round((1 - horse.d.rank) * 100))}%` : 'Rising'
  return (
    <div className="scan" style={{ '--g': g }}>
      <div className="scan-head">
        <div><b>♥ HORSE SCAN PANEL</b><small>GENETICS · CONFORMATION · HEALTH</small></div>
        <span>{s.ranch || 'Acrylic Paints Ranch'}</span>
      </div>
      <div className="scan-grid">
        <div className="scan-col">
          <div className="scan-box">
            <h5>Very good stats <small>{vg} / 12</small></h5>
            <svg width="180" height="180" viewBox="0 0 180 180" className="scan-ring">
              <circle cx="90" cy="90" r="46" fill="none" stroke={g} strokeOpacity=".35" />
              {Array.from({ length: 12 }, (_, i) => { const [x, y] = node(i); const on = i < vg; return (
                <g key={i}><polygon points={hex(x, y, 13)} fill={on ? g : 'none'} fillOpacity={on ? 0.18 : 0} stroke={g} strokeOpacity={on ? 1 : 0.3} strokeWidth="1.5" />
                  <text x={x} y={y + 4} fontSize="11" fontWeight="700" textAnchor="middle" fill={on ? '#fff' : g} fillOpacity={on ? 1 : 0.45}>{i + 1}</text></g>) })}
              <text x="90" y="96" fontSize="34" fontWeight="800" textAnchor="middle" fill="#fff">{vg}</text>
              <text x="90" y="112" fontSize="9" textAnchor="middle" fill={g} letterSpacing="1">VERY GOOD</text>
            </svg>
            <div className="scan-status">STATUS: {vg === 12 ? 'MAXIMUM ✓' : `${12 - vg} TO GO`}</div>
          </div>
          <div className="scan-box">
            <h5>Stat overview</h5>
            {CONFO.map(([k, l]) => (
              <div key={k} className="scan-bar"><span>{l}</span><em>{gradeShort(horse.conformation?.[k])}</em><i><u style={{ width: `${gradeLen(horse.conformation?.[k]) * 100}%` }} /></i></div>
            ))}
          </div>
        </div>

        <div className="scan-col mid">
          <div className="scan-box photo">
            <Photo horse={horse} className="scan-img" />
            <div className="scan-plate">{horse.name} <span>{sex(horse)}</span></div>
            <div className="scan-sub">{horse.d.gp ?? '—'} · {vg}VG · {horse.d.exc}h</div>
          </div>
          <div className="scan-box">
            <h5>Genetic summary</h5>
            <dl className="scan-dl">
              <dt>Breed</dt><dd>{horse.breed}</dd>
              <dt>Coat</dt><dd>{coatOf(horse)}</dd>
              <dt>Genotype</dt><dd className="mono">{horse.d.genotype || '—'}</dd>
              {horse.d.carries && <><dt>Carries</dt><dd className="mono">{horse.d.carries}</dd></>}
              <dt>Age</dt><dd>{horse.d.age ?? '?'} years</dd>
              <dt>Inbreeding</dt><dd>{coiText(horse)}</dd>
            </dl>
          </div>
          {(price || note) && <div className="scan-box price">{price && <b>{price}</b>}{note && <p>{note}</p>}</div>}
        </div>

        <div className="scan-col">
          <div className="scan-box">
            <h5>Genetic potential</h5>
            <div className="scan-gp">
              <div className="scan-ticks">{ticks.map((v) => <span key={v}>{v}</span>)}</div>
              <div className="scan-tube"><i style={{ height: `${Math.max(6, pos * 100)}%` }} /><b style={{ bottom: `calc(${pos * 100}% - 2px)` }} /></div>
              <div className="scan-gpval"><span className="tag">{rank}</span><div><b>{horse.d.gp ?? '—'}</b><small>GENETIC POTENTIAL</small></div></div>
            </div>
            <div className="scan-status">{horse.breed.toUpperCase()} RANGE {lo}–{hi}</div>
          </div>
          <div className="scan-box radar"><h5>GP profile</h5><MiniRadar horse={horse} col={g} grid="rgba(255,255,255,.14)" ink="#b9c6d6" size={196} /></div>
        </div>
      </div>
      <div className="scan-health">
        {HEALTH.map(([k, l]) => { const v = horse.health?.[k]; return (
          <div key={k}><b>{l.replace('Resistance to lameness', 'Lameness').replace('Colic resistance', 'Colic').replace('Respiratory disease', 'Respiratory')}</b><small>{(v || 'not rated').toUpperCase()}</small><i><u style={{ width: `${gradeLen(v) * 100}%` }} /></i></div>) })}
      </div>
      <div className="scan-foot">✦ SCAN COMPLETE · {horse.d.exc === 6 && vg === 12 ? 'ALL SYSTEMS OPTIMAL' : `${horse.d.exc}/6 EXCELLENT HEALTH`} ✦</div>
    </div>
  )
}

// ---------- Trading card: framed collectible, every stat in small
const pipCol = (v) => (!v ? 'rgba(127,127,127,.18)' : ['#c94c4c', '#e08a3c', '#d9b84a', '#8cc152', '#2f9e5b'][Math.round(GRADE_TONE[v] ?? 2)])
const HEALTH_SHORT = { fertility: 'Fertility', colic: 'Colic', hoof: 'Hoof', backProblems: 'Back', respiratory: 'Breathing', lameness: 'Lameness' }
function StatBars({ horse, t }) {
  return GP_STATS.map(([k, l]) => (horse.gpStats?.[k] !== undefined && horse.gpStats?.[k] !== null ? (
    <div key={k} className="tc-stat"><span>{l}</span><i style={{ background: t.band }}><em style={{ width: `${horse.gpStats[k]}%`, background: t.acc }} /></i><b>{horse.gpStats[k]}</b></div>
  ) : null))
}
function ConfoPips({ horse, t }) {
  return CONFO.map(([k, l]) => (
    <div key={k} className="tc-pip"><i style={{ background: pipCol(horse.conformation?.[k]) }} /><span>{l}</span><b style={{ color: t.soft }}>{gradeShort(horse.conformation?.[k])}</b></div>
  ))
}
function HealthChips({ horse, t }) {
  return HEALTH.map(([k]) => { const v = horse.health?.[k]; return (
    <span key={k} style={{ background: t.band }}><i style={{ background: pipCol(v) }} />{HEALTH_SHORT[k]}<b>{v ? gradeShort(v) : '—'}</b></span>) })
}

function TradingCard({ horse, t, theme, s, price, note, sire, dam }) {
  const dark = theme === 'navy'
  return (
    <div className="tcard" style={{ background: `linear-gradient(135deg, ${t.acc}, ${t.band} 55%, ${t.acc})` }}>
      <div className="tc-in" style={{ background: t.bg, color: t.ink }}>
        <div className="tc-top">
          <div><b>{horse.name} <span style={{ color: t.acc }}>{sex(horse)}</span></b><small style={{ color: t.soft }}>{horse.breed} · {horse.d.age ?? '?'} years</small></div>
          <span className="tc-gp" style={{ background: t.acc, color: dark ? '#241a3d' : '#fff' }}>{horse.d.gp ?? '—'}<small>GP</small></span>
        </div>
        <div className="tc-photo" style={{ borderColor: t.acc, background: t.band }}><Photo horse={horse} className="tc-img" /></div>
        <div className="tc-type" style={{ background: t.acc, color: dark ? '#241a3d' : '#fff' }}>{coatOf(horse)}</div>
        <div className="tc-score">
          {[['Very good', `${horse.d.vg}/12`], ['Excellent', `${horse.d.exc}/6`], ...(horse.showConfoBest != null ? [['Best show', horse.showConfoBest]] : []), ...(horse.showCompBest != null ? [['Best comp.', horse.showCompBest]] : [])].map(([l, v]) => (
            <span key={l} style={{ background: t.band }}><b>{v}</b><small style={{ color: t.soft }}>{l}</small></span>
          ))}
        </div>
        <div className="tc-two">
          <div><h6 style={{ color: t.acc }}>Genetic potential</h6><StatBars horse={horse} t={t} /></div>
          <div><h6 style={{ color: t.acc }}>Conformation</h6><ConfoPips horse={horse} t={t} /></div>
        </div>
        <h6 style={{ color: t.acc }}>Health</h6>
        <div className="tc-health"><HealthChips horse={horse} t={t} /></div>
        {horse.d.genotype && <div className="tc-genes mono" style={{ background: t.band }}>{horse.d.genotype}{horse.d.carries ? <><br /><span style={{ color: t.soft }}>carries {horse.d.carries}</span></> : null}</div>}
        {(sire || dam) && <div className="tc-flavour" style={{ color: t.soft }}>by <b style={{ color: t.ink }}>{sire || '?'}</b> out of <b style={{ color: t.ink }}>{dam || '?'}</b> · COI {coiText(horse)}</div>}
        {note && <div className="tc-flavour" style={{ color: t.ink }}>“{note}”</div>}
        <div className="tc-foot" style={{ borderColor: t.band, color: t.soft }}><span>{s.ranch || 'Acrylic Paints Ranch'} · Horse Reality</span>{price && <b style={{ color: t.acc }}>{price}</b>}</div>
      </div>
    </div>
  )
}

// ---------- Wide banner: one wide strip for a forum post, with every stat in brief
function BannerCard({ horse, t, theme, s, price, note, sire, dam }) {
  const dark = theme === 'navy'
  const onAcc = dark ? '#241a3d' : '#fff'
  return (
    <div className="wbanner" style={{ background: t.bg, color: t.ink }}>
      <div className="wb-photo" style={{ background: t.band }}><Photo horse={horse} className="wb-img" /><span className="wb-coat" style={{ background: t.acc, color: onAcc }}>{coatOf(horse)}</span></div>
      <div className="wb-main">
        <small style={{ color: t.acc }}>{price ? 'FOR SALE' : 'STUD CARD'} · {s.ranch || 'Acrylic Paints Ranch'}</small>
        <b className="wb-name">{horse.name} <span style={{ color: t.acc }}>{sex(horse)}</span></b>
        <div style={{ color: t.soft, fontSize: 12.5 }}>{horse.breed} · {horse.d.age ?? '?'} years{sire || dam ? <> · by <b style={{ color: t.ink }}>{sire || '?'}</b> out of <b style={{ color: t.ink }}>{dam || '?'}</b></> : ''} · COI {coiText(horse)}</div>
        <div className="wb-chips">
          {[['GP', horse.d.gp ?? '—'], ['Very good', `${horse.d.vg}/12`], ['Excellent', `${horse.d.exc}/6`], ...(horse.showConfoBest != null ? [['Best show', horse.showConfoBest]] : []), ...(horse.showCompBest != null ? [['Best comp.', horse.showCompBest]] : [])].map(([l, v]) => (
            <span key={l} style={{ background: t.band }}><small style={{ color: t.soft }}>{l}</small><b>{v}</b></span>
          ))}
        </div>
        <div className="wb-three">
          <div><h6 style={{ color: t.acc }}>Genetic potential</h6><div className="wb-stats"><StatBars horse={horse} t={t} /></div></div>
          <div><h6 style={{ color: t.acc }}>Conformation</h6><div className="wb-pips"><ConfoPips horse={horse} t={t} /></div></div>
          <div><h6 style={{ color: t.acc }}>Health</h6><div className="tc-health col"><HealthChips horse={horse} t={t} /></div>
            {horse.d.genotype && <div className="tc-genes mono" style={{ background: t.band, marginTop: 6 }}>{horse.d.genotype}</div>}</div>
        </div>
      </div>
      <div className="wb-side" style={{ background: t.acc, color: onAcc }}>
        {price ? <><small>PRICE</small><b>{price}</b></> : <><small>RANCH</small><b style={{ fontSize: 15 }}>{s.ranch || 'Acrylic Paints Ranch'}</b></>}
        {note && <p>{note}</p>}
      </div>
    </div>
  )
}
