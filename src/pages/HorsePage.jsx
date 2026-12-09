import { useEffect, useMemo, useState } from 'react'
import { ask, tell } from '../components/Dialog.jsx'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Photo, Grade, Coi } from '../components/bits.jsx'
import Pedigree from '../components/Pedigree.jsx'
import HorseForm from '../components/HorseForm.jsx'
import { CONFO, HEALTH, GP_STATS, GENES, fmtPct } from '../lib/model.js'
import { makeCoi, sharedAncestors } from '../lib/coi.js'
import { deleteHorse } from '../lib/db.js'
import HorsePicker from '../components/HorsePicker.jsx'
import { descendants } from '../lib/records.js'

export default function HorsePage({ herd, isNew }) {
  const { id } = useParams()
  const nav = useNavigate()
  const horse = isNew ? null : herd.byId.get(id)
  const [editing, setEditing] = useState(Boolean(isNew))
  useEffect(() => { if (!isNew) setEditing(false) }, [id, isNew]) // moving to another horse leaves edit mode
  const coi = useMemo(() => makeCoi(herd.byId), [herd.byId])

  if (!isNew && !horse) return <div className="card"><p>That horse isn't in your herd book.</p><Link to="/horses">Back to horses</Link></div>
  if (editing) return <HorseForm herd={herd} horse={horse} onDone={(newId) => { setEditing(false); if (newId) nav(`/horse/${newId}`, { replace: true }) }} />

  const d = horse.d
  const calc = horse.sireId && horse.damId ? coi.of(horse.id) : null
  const foals = (herd.kids.get(horse.id) || []).map((k) => herd.byId.get(k)).filter(Boolean)
    .sort((a, b) => (b.d.gp ?? 0) - (a.d.gp ?? 0))
  const parent = (pid, pname) => pid ? <Link to={`/horse/${pid}`}>{herd.byId.get(pid)?.name}</Link> : (pname || <span className="muted">Unknown</span>)

  async function onDelete() {
    if (!(await ask({ title: `Delete ${horse.name}?`, message: 'It comes out of your herd book. Its foals keep its name as text.', ok: 'Delete horse', danger: true }))) return
    await deleteHorse(horse.id)
    nav('/horses')
  }

  const line = descendants(herd, horse.id, 4)
  const lineN = line.flat().length
  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="findbar">
        <span className="muted">Look up another horse</span>
        <div style={{ flex: 1, maxWidth: 420 }}><HorsePicker horses={herd.list} value={horse.id} onChange={(nid) => nid && nav(`/horse/${nid}`)} allowClear={false} /></div>
        <nav className="jump">
          <a href="#ov-pedigree">Pedigree</a><a href="#ov-traits">Traits & GP</a><a href="#ov-foals">Foals</a>{lineN > 0 && <a href="#ov-line">Bloodline</a>}
        </nav>
      </div>
      <div className="card hero">
        <div className="hero-photo">
          <Photo horse={horse} className="bigphoto" alt={horse.name} />
          {<div className="hero-nophoto"><span>♞</span>No photo yet{horse.url ? <small>Open it in the game with the herd book extension to add one</small> : <small>Add one with Edit</small>}</div>}
        </div>
        <div>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <h1>{horse.name}</h1>
              <div className="muted">{[horse.breed, horse.gender, d.age !== null ? `${d.age} years` : null, d.stage, horse.stable].filter(Boolean).join(' · ')}</div>
              <div style={{ marginTop: 6, fontWeight: 600 }}>{d.coat}{d.pattern ? ` · ${d.pattern}` : ''}{horse.markings ? ` · ${horse.markings}` : ''}</div>
            </div>
            <div className="row">
              {horse.url && <a className="btn small" href={horse.url} target="_blank" rel="noreferrer">Open in game ↗</a>}
              <button className="btn small" onClick={() => setEditing(true)}>Edit</button>
              <button className="btn small danger" onClick={onDelete}>Delete</button>
            </div>
          </div>
          <div className="hk-tiles">
            <div className="hk-tile"><span>Genetic potential</span><b className="num">{d.gp ?? '—'}</b>{d.rank !== null && d.rank !== undefined && <small>better than {fmtPct(d.rank)} of {horse.breed}s</small>}</div>
            <div className="hk-tile"><span>Conformation</span><b>{d.vg}<em>/12 VG</em></b><i className="hk-bar"><i style={{ width: `${(d.vg / 12) * 100}%` }} /></i></div>
            <div className="hk-tile"><span>Health</span><b>{d.exc}<em>/6 excellent</em></b><i className="hk-bar"><i style={{ width: `${(d.exc / 6) * 100}%` }} /></i></div>
            <div className="hk-tile"><span>To the ultimate goal</span><b>{fmtPct(d.progress)}</b><i className="hk-bar goal"><i style={{ width: `${Math.round((d.progress || 0) * 100)}%` }} /></i><small>{d.needs || 'Fully maxed!'}</small></div>
          </div>
          <div className="hk-groups">
            <div className="hk-group">
              <h4>Family</h4>
              <dl>
                <dt>Sire</dt><dd>{parent(horse.sireId, horse.sireName)}</dd>
                <dt>Dam</dt><dd>{parent(horse.damId, horse.damName)}</dd>
                <dt>Generation</dt><dd>{d.gen ?? '—'}</dd>
                <dt>Bred by</dt><dd>{horse.bredBy || '—'}{horse.breeder ? ` · ${horse.breeder}` : ''}</dd>
              </dl>
            </div>
            <div className="hk-group">
              <h4>Inbreeding</h4>
              <dl>
                <dt>COI (game)</dt><dd><Coi value={horse.coi} settings={herd.settings} /></dd>
                <dt>COI (pedigree)</dt><dd>{calc === null ? <span className="muted">parents not both recorded</span> : <Coi calc={calc} settings={herd.settings} />}</dd>
              </dl>
            </div>
            <div className="hk-group">
              <h4>Shows & plans</h4>
              <dl>
                <dt>Best confo show</dt><dd>{horse.showConfoBest ?? '—'}{horse.showsDone ? <span className="muted"> · {horse.showsDone} of 25 shows</span> : null}</dd>
                <dt>Best competition</dt><dd>{horse.showCompBest ?? '—'}</dd>
                <dt>Purpose</dt><dd>{horse.purpose || '—'}</dd>
                <dt>Roll / kept</dt><dd>{[horse.roll, horse.keptSold].filter(Boolean).join(' · ') || '—'}</dd>
              </dl>
            </div>
          </div>
          {horse.notes && <p className="note" style={{ marginTop: 14 }}>{horse.notes}</p>}
        </div>
      </div>

      <div className="card" id="ov-pedigree">
        <h2>Pedigree</h2>
        <Pedigree herd={herd} horse={horse} />
      </div>

      <div className="grid g3" id="ov-traits">
        <div className="card">
          <h2>Conformation <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>{d.vg}/12 VG</span></h2>
          <div className="traits" style={{ gridTemplateColumns: '1fr' }}>
            {CONFO.map(([k, label]) => <div key={k}><span>{label}</span><Grade value={horse.conformation?.[k]} /></div>)}
          </div>
        </div>
        <div className="card">
          <h2>Health <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>{d.exc}/6 excellent</span></h2>
          <div className="traits" style={{ gridTemplateColumns: '1fr' }}>
            {HEALTH.map(([k, label]) => <div key={k}><span>{label}</span><Grade value={horse.health?.[k]} /></div>)}
          </div>
          <h2 style={{ marginTop: 18 }}>Genetics</h2>
          <div className="traits" style={{ gridTemplateColumns: '1fr 1fr' }}>
            {GENES.filter(([k]) => horse.genetics?.[k]).map(([k, label]) => <div key={k}><span className="muted">{label}</span><b>{horse.genetics[k]}</b></div>)}
          </div>
          {!GENES.some(([k]) => horse.genetics?.[k]) && <p className="muted">Not colour-tested.</p>}
          {d.carries && <p className="muted" style={{ fontSize: 12 }}>Carries: {d.carries}</p>}
        </div>
        <div className="card">
          <h2>Genetic potential <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>{d.gp ?? '—'} total</span></h2>
          {(() => {
            const sire = herd.byId.get(horse.sireId), dam = herd.byId.get(horse.damId)
            const pav = (k) => { const a = sire?.gpStats?.[k], b = dam?.gpStats?.[k]; return a != null && b != null && a !== '' && b !== '' ? (Number(a) + Number(b)) / 2 : null }
            const anyP = GP_STATS.some(([k]) => pav(k) !== null)
            return <>
              {anyP && <p className="muted" style={{ fontSize: 12, margin: '-4px 0 8px' }}><i className="pmark-key" /> = parents' average · ▲▼ = this horse compared with it</p>}
              {GP_STATS.map(([k, label]) => {
                const v = horse.gpStats?.[k]
                const pa = pav(k)
                const dlt = v != null && v !== '' && pa !== null ? Number(v) - pa : null
                return (
                  <div className="statbar" key={k} title={pa !== null ? `${label}: ${v ?? '—'} · parents' average ${pa}` : label}>
                    <span>{label}</span>
                    <span className="track" style={{ position: 'relative' }}><span className="fill" style={{ display: 'block', width: `${Math.min(100, v || 0)}%` }} />{pa !== null && <i className="pmark" style={{ left: `${Math.min(100, pa)}%` }} />}</span>
                    <span className="num" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{v ?? '—'}{dlt !== null && dlt !== 0 && <small className={dlt > 0 ? 'up' : 'down'}> {dlt > 0 ? '▲' : '▼'}{Math.abs(dlt) % 1 ? Math.abs(dlt).toFixed(1) : Math.abs(dlt)}</small>}</span>
                  </div>
                )
              })}
            </>
          })()}
          {horse.disciplines && Object.keys(horse.disciplines).length > 0 && (
            <>
              <h2 style={{ marginTop: 18 }}>Discipline scores <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>from the game</span></h2>
              {Object.entries(horse.disciplines).sort((a, b) => b[1].pct - a[1].pct).map(([name, x]) => (
                <div className="statbar discbar" key={name} title={`${name}: ${x.score} points, ${x.pct}%${x.low != null ? ` · expected ${x.low}–${x.high}` : ''}`}>
                  <span>{name}</span>
                  <span className="track"><span className="fill" style={{ display: 'block', width: `${Math.min(100, x.pct)}%` }} /></span>
                  <span className="num" style={{ textAlign: 'right' }}>{x.score}</span>
                  <small className="muted disc-sub">{x.pct}% of best{x.low != null ? ` · expected ${x.low}–${x.high}` : ''}</small>
                </div>
              ))}
            </>
          )}
          {(horse.passport || horse.scores || horse.achievements) && (
            <>
              <h2 style={{ marginTop: 18 }}>From the game <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>passport, show scores and prizes</span></h2>
              <dl className="gamefacts">
                {[['Tagline', horse.passport?.tagline], ['Height', horse.passport?.height], ['Registry', horse.passport?.registry], ['Location', horse.passport?.location], ['Training', horse.passport?.training], ['Predicates', horse.passport?.predicates]]
                  .filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                {horse.scores?.confo && <div><dt>Confo now</dt><dd>{horse.scores.confo.high ?? '—'} high · {horse.scores.confo.low ?? '—'} low{horse.scores.confo.gap != null ? ` · gap ${horse.scores.confo.gap}` : ''}</dd></div>}
                {horse.scores?.bt && <div><dt>BT now</dt><dd>{horse.scores.bt.high ?? '—'} high · {horse.scores.bt.low ?? '—'} low</dd></div>}
                {horse.scores?.allTime && (horse.scores.allTime.confoHigh != null || horse.scores.allTime.btHigh != null) && <div><dt>All-time</dt><dd>Confo {horse.scores.allTime.confoHigh ?? '—'} / {horse.scores.allTime.confoLow ?? '—'} · BT {horse.scores.allTime.btHigh ?? '—'} / {horse.scores.allTime.btLow ?? '—'}</dd></div>}
                {horse.achievements && <div><dt>Prizes</dt><dd>{Object.entries(horse.achievements).filter(([, v]) => v).map(([k, v]) => `${v}× ${k}`).join(' · ') || 'none yet'}</dd></div>}
              </dl>
            </>
          )}
          {!horse.disciplines && horse.toolkit?.disciplines && Object.keys(horse.toolkit.disciplines).length > 0 && (
            <>
              <h2 style={{ marginTop: 18 }}>Disciplines <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>from HRToolkit</span></h2>
              {Object.values(horse.toolkit.disciplines).map((x) => (
                <div className="statbar" key={x.label}><span>{x.label}</span><span className="muted" style={{ fontSize: 12 }}>est. {x.estLow}–{x.estHigh}</span><span className="num">{x.gp}</span></div>
              ))}
            </>
          )}
        </div>
      </div>

      <PairingCheck herd={herd} horse={horse} coi={coi} />

      <div className="card">
        <h2 id="ov-foals">Foals <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>{foals.length}</span></h2>
        {foals.length === 0 ? <p className="muted">No foals recorded.</p> : (
          <table className="list">
            <thead><tr><th /><th>Foal</th><th>{horse.gender === 'Mare' ? 'Sire' : 'Dam'}</th><th className="r">GP</th><th className="r">vs this parent</th><th className="r">VG</th><th className="r">Health</th><th>Roll</th><th>Coat</th><th>Stable</th></tr></thead>
            <tbody>
              {foals.map((f) => {
                const otherId = horse.gender === 'Mare' ? f.sireId : f.damId
                const otherName = horse.gender === 'Mare' ? f.sireName : f.damName
                const diff = f.d.gp !== null && d.gp !== null ? f.d.gp - d.gp : null
                return (
                  <tr key={f.id}>
                    <td><Photo horse={f} /></td>
                    <td className="namecell"><Link to={`/horse/${f.id}`}>{f.name}</Link></td>
                    <td>{parent(otherId, otherName)}</td>
                    <td className="r">{f.d.gp ?? '—'}</td>
                    <td className="r" style={{ color: diff > 0 ? 'var(--good-ink)' : diff < 0 ? 'var(--bad)' : undefined }}>{diff === null ? '—' : `${diff > 0 ? '▲ +' : diff < 0 ? '▼ ' : ''}${diff}`}</td>
                    <td className="r">{f.d.vg}/12</td>
                    <td className="r">{f.d.exc}/6</td>
                    <td>{f.roll || '—'}</td>
                    <td>{f.d.coat}</td>
                    <td>{f.stable}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {lineN > 0 && (
        <div className="card" id="ov-line">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0 }}>Bloodline <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>{lineN} descendants over {line.filter((g) => g.length).length} generations</span></h2>
            <Link className="btn small" to={`/bloodlines?h=${horse.id}`}>Open the full bloodline →</Link>
          </div>
          <div className="linegens">
            {line.map((g, i) => {
              if (!g.length) return null
              const gps = g.map((h) => h.d.gp).filter((v) => v !== null)
              const avgGp = gps.length ? Math.round(gps.reduce((a, b) => a + b, 0) / gps.length) : null
              const diff = avgGp !== null && d.gp ? avgGp - d.gp : null
              return (
                <div key={i} className="linegen">
                  <div className="lg-head"><b>{['Foals', 'Grand-foals', 'Great-grand-foals', '3rd generation down'][i]}</b><span>{g.length} · avg {avgGp ?? '—'} GP{diff !== null && <i className={diff >= 0 ? 'up' : 'down'}> {diff >= 0 ? '▲ +' : '▼ '}{diff} vs {horse.name.length > 14 ? 'this horse' : horse.name}</i>}</span></div>
                  <div className="lg-faces">{g.slice(0, 14).map((h) => <Link key={h.id} to={`/horse/${h.id}`} title={`${h.name} · ${h.d.gp ?? '—'} GP`}><Photo horse={h} className="lg-face" /></Link>)}{g.length > 14 && <span className="muted">+{g.length - 14}</span>}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function PairingCheck({ herd, horse, coi }) {
  const [otherId, setOtherId] = useState(null)
  const wantGender = horse.gender === 'Mare' ? 'Stallion' : 'Mare'
  const options = herd.list.filter((h) => h.gender === wantGender && h.breed === horse.breed && ['In My Stable', 'Outside stud', 'Vials in freezer'].includes(h.stable))
    .sort((a, b) => a.name.localeCompare(b.name))
  const match = options.find((h) => h.id === otherId)
  const value = match ? coi.pairing(horse.id, match.id) : null
  const shared = match ? sharedAncestors(herd.byId, horse.id, match.id).map((x) => herd.byId.get(x)?.name) : []
  return (
    <div className="card">
      <h2>Test a pairing</h2>
      <p className="muted" style={{ marginTop: -6 }}>Pick a {wantGender.toLowerCase()} to see the COI a foal would have, worked out from the pedigrees you've recorded.</p>
      <div className="row">
        <div style={{ minWidth: 300 }}><HorsePicker horses={options} value={otherId} onChange={setOtherId} placeholder={`Type a ${wantGender.toLowerCase()}'s name…`} /></div>
        {match && <span>Foal COI: <Coi calc={value} settings={herd.settings} /></span>}
      </div>
      {match && <p className="muted" style={{ marginBottom: 0 }}>{shared.length ? `Shared ancestors: ${shared.join(', ')}` : 'No shared ancestors recorded — an outcross.'}</p>}
    </div>
  )
}
