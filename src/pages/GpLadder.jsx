import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useRemembered } from '../lib/remember.js'
import Select from '../components/Select.jsx'
import { Photo } from '../components/bits.jsx'
import { Columns, BetterWorse, useTip } from '../components/viz.jsx'

// Every horse by GP inside a breed: the podium, the full ladder, how GP
// spreads, and whether each foal beat its parents.
export default function GpLadder({ herd }) {
  const nav = useNavigate()
  const [breed, setBreed] = useRemembered('ladder.breed', herd.lists.breeds[0] || '')
  const [scope, setScope] = useRemembered('ladder.scope', 'all')
  const [showAll, setShowAll] = useRemembered('ladder.showAll', false)
  const [tip, show, hide] = useTip()
  const horses = herd.list.filter((h) => h.d.gp !== null && h.d.gp > 0 && (!breed || h.breed === breed) && (scope === 'all' || h.stable === 'In My Stable'))
    .sort((a, b) => b.d.gp - a.d.gp)
  const foals = horses.map((h) => {
    const s = herd.byId.get(h.sireId), d = herd.byId.get(h.damId)
    if (!s?.d.gp || !d?.d.gp) return null
    const avg = (s.d.gp + d.d.gp) / 2
    return { h, s, d, avg, diff: h.d.gp - avg }
  }).filter(Boolean).sort((a, b) => b.diff - a.diff)
  const bands = []
  for (let lo = 0; lo < 1000; lo += 50) bands.push([lo, horses.filter((h) => h.d.gp >= lo && h.d.gp < lo + 50).length])
  const first = bands.findIndex(([, n]) => n)
  const shown = first >= 0 ? bands.slice(first, bands.length - [...bands].reverse().findIndex(([, n]) => n)) : []
  const top = horses[0]?.d.gp || 1, bottom = horses[horses.length - 1]?.d.gp || 0
  const avg = horses.length ? horses.reduce((a, h) => a + h.d.gp, 0) / horses.length : null
  const ladder = showAll ? horses : horses.slice(0, 30)
  const podium = [horses[1], horses[0], horses[2]]

  return (
    <div>
      <div className="page-head">
        <div><h1>GP ladder</h1><p className="muted">Who has the best genetic potential in each breed, and is every new generation climbing?</p></div>
        <div className="row">
          <Select value={breed} onChange={(e) => setBreed(e.target.value)}><option value="">All breeds</option>{herd.lists.breeds.map((b) => <option key={b}>{b}</option>)}</Select>
          <Select value={scope} onChange={(e) => setScope(e.target.value)}><option value="all">Every horse with a GP</option><option value="stable">Only my stable</option></Select>
        </div>
      </div>

      {horses.length === 0 ? <div className="emptybox"><span>≣</span>No horses with a GP here.</div> : (
        <>
          <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.3fr)', alignItems: 'stretch' }}>
            <div className="card podiumcard">
              <h3>Top of the {breed || 'herd'}</h3>
              <div className="podium">
                {podium.map((h, i) => h && (
                  <Link key={h.id} to={`/horse/${h.id}`} className={`pod pod-${[2, 1, 3][i]}`}>
                    <Photo horse={h} className="pod-img" />
                    <b>{h.name}</b>
                    <span className="pod-gp">{h.d.gp} GP</span>
                    <div className="pod-block">{['🥈', '🥇', '🥉'][i]}<span>{[2, 1, 3][i]}</span></div>
                  </Link>
                ))}
              </div>
            </div>
            <div className="card">
              <h3>How the GP spreads</h3>
              <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>How many horses fall in each 50-GP band. Average {Math.round(avg)} · best {top} · lowest {bottom}.</p>
              <Columns data={shown.map(([lo, n]) => ({ label: String(lo), n, note: `GP ${lo}–${lo + 49}`, color: lo >= 900 ? '#1b64be' : lo >= 800 ? '#338ced' : lo >= 700 ? '#6aabf1' : '#9dc8f7' }))} height={190} />
            </div>
          </div>

          <div className="grid g2" style={{ marginTop: 16, alignItems: 'stretch' }}>
            <div className="card">
              <h3>The ladder · {horses.length} horses</h3>
              <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>Longer bar = higher GP. “Beats” = the share of this breed it is better than.</p>
              <div className="ladder2" onMouseLeave={hide}>
                {ladder.map((h, i) => (
                  <div key={h.id} className="lad" onClick={() => nav(`/horse/${h.id}`)}
                    onMouseMove={(e) => show(e, <><b>#{i + 1} {h.name}</b><br />{h.d.gp} GP · better than {Math.round((h.d.rank || 0) * 100)}% of {h.breed}<br />{h.d.vg}/12 VG · {h.d.exc}/6 Excellent{h.roll ? <><br />{h.roll}</> : null}</>)}>
                    <span className={`lad-rank ${i < 3 ? 'top' : ''}`}>{i + 1}</span>
                    <Photo horse={h} />
                    <div className="lad-main">
                      <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
                        <b>{h.name}</b>
                        <span className="row" style={{ gap: 6 }}>
                          {h.roll === 'Roll Up' && <span className="roll up">▲ roll up</span>}
                          {h.roll === 'Roll Down' && <span className="roll down">▼ roll down</span>}
                          <b className="num">{h.d.gp}</b>
                        </span>
                      </div>
                      <div className="lad-barrow"><div className="lad-bar"><span style={{ width: `${Math.max(3, ((h.d.gp - bottom * 0.95) / (top - bottom * 0.95)) * 100)}%` }} /></div><em>beats {Math.round((h.d.rank || 0) * 100)}%</em></div>
                    </div>
                  </div>
                ))}
              </div>
              {horses.length > 30 && <button className="btn small" style={{ marginTop: 10 }} onClick={() => setShowAll(!showAll)}>{showAll ? 'Show top 30' : `Show all ${horses.length}`}</button>}
              {tip}
            </div>
            <div className="card match-height">
              <h3>Did each foal beat its parents?</h3>
              <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>Foal's GP compared with the average of its sire and dam. {foals.filter((f) => f.diff > 0).length} of {foals.length} foals beat their parents.</p>
              <div className="fill-scroll"><div><BetterWorse rows={foals.map(({ h, s, d, avg: pa, diff }) => ({
                id: h.id, label: h.name, sub: `parents avg ${Math.round(pa)}`, v: diff, onClick: () => nav(`/horse/${h.id}`),
                tip: <><b>{h.name}</b> · {h.d.gp} GP<br />Sire {s.name}: {s.d.gp}<br />Dam {d.name}: {d.d.gp}<br />Parents' average {pa.toFixed(1)}</>,
              }))} /></div></div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
