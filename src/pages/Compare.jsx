import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useRemembered } from '../lib/remember.js'
import Select from '../components/Select.jsx'
import HorsePicker from '../components/HorsePicker.jsx'
import Radar, { SERIES } from '../components/Radar.jsx'
import { Photo, Grade, Coi } from '../components/bits.jsx'
import { CONFO, HEALTH, GP_STATS, GENES, fmtPct } from '../lib/model.js'

const GRADE_RANK = { 'Very good': 6, 'G+': 5, Good: 4, Average: 3, 'Below average': 2, Poor: 1, Excellent: 5, Fair: 2 }

export default function Compare({ herd }) {
  const [params, setParams] = useSearchParams()
  const ids = [0, 1, 2, 3].map((i) => params.get(`h${i}`))
  const horses = ids.map((id) => herd.byId.get(id) || null)
  const set = (i, id) => { const p = new URLSearchParams(params); id ? p.set(`h${i}`, id) : p.delete(`h${i}`); setParams(p, { replace: true }) }
  const chosen = horses.map((h, i) => h && { h, i }).filter(Boolean)
  const lows = chosen.flatMap(({ h }) => Object.values(h.gpStats || {})).filter((v) => typeof v === 'number')
  const radarMin = lows.length ? Math.max(0, Math.floor((Math.min(...lows) - 5) / 10) * 10) : 40

  const bestOf = (get, higher = true) => {
    const vals = chosen.map(({ h }) => get(h)).filter((v) => v !== null && v !== undefined)
    if (vals.length < 2) return null
    return higher ? Math.max(...vals) : Math.min(...vals)
  }
  const Row = ({ label, get, fmt = (v) => v ?? '—', higher = true, render }) => {
    const best = bestOf(get, higher)
    return (
      <tr>
        <th>{label}</th>
        {horses.map((h, i) => {
          const v = h ? get(h) : null
          return <td key={i} className={h && best !== null && v === best ? 'best' : ''}>{h ? (render ? render(h) : fmt(v)) : ''}</td>
        })}
      </tr>
    )
  }

  // which horses are in play: a breed, stallions or mares, my stable or the whole book — or anyone
  const breed = params.get('breed') || ''
  const sex = params.get('sex') || ''
  const where = params.get('where') || 'stable'
  const mode = params.get('mode') || 'pick'
  const setP = (k, v) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); setParams(p, { replace: true }) }
  const pool = herd.list.filter((h) => (!breed || h.breed === breed) && (!sex || h.gender === sex) && (where === 'all' || h.stable === 'In My Stable'))
  const anyFilter = breed || sex || where !== 'stable'
  const groupName = [where === 'all' ? 'Everyone in the book' : 'My stable', breed || 'all breeds', sex ? `${sex.toLowerCase()}s` : 'stallions & mares'].join(' · ')
  const fillTop = () => {
    const top = [...pool].sort((a, b) => (b.d.gp ?? 0) - (a.d.gp ?? 0)).slice(0, 4)
    const p = new URLSearchParams(params)
    for (let i = 0; i < 4; i++) top[i] ? p.set(`h${i}`, top[i].id) : p.delete(`h${i}`)
    p.delete('mode'); setParams(p, { replace: true })
  }

  return (
    <div>
      <div className="page-head"><div><h1>Compare</h1><p className="muted">Choose a group — a breed, stallions or mares — then put horses side by side, or rank the whole group.</p></div></div>

      <div className="card cfilters">
        <div className="cf-row">
          <label><span>Breed</span><Select value={breed} onChange={(e) => setP('breed', e.target.value)}><option value="">Any breed</option>{herd.lists.breeds.map((b) => <option key={b} value={b}>{b}</option>)}</Select></label>
          <label><span>Sex</span><Select value={sex} onChange={(e) => setP('sex', e.target.value)}><option value="">Stallions & mares</option><option value="Stallion">Stallions</option><option value="Mare">Mares</option></Select></label>
          <label><span>From</span><Select value={where} onChange={(e) => setP('where', e.target.value === 'stable' ? '' : e.target.value)}><option value="stable">My stable</option><option value="all">Everyone in the book</option></Select></label>
          {anyFilter && <button className="btn small" style={{ alignSelf: 'flex-end' }} onClick={() => { const p = new URLSearchParams(params); ['breed', 'sex', 'where'].forEach((k) => p.delete(k)); setParams(p, { replace: true }) }}>Any horse</button>}
          <div className="cmode" style={{ marginLeft: 'auto' }}>
            <button className={mode === 'pick' ? 'on' : ''} onClick={() => setP('mode', '')}>Side by side</button>
            <button className={mode === 'rank' ? 'on' : ''} onClick={() => setP('mode', 'rank')}>Rank the group</button>
          </div>
        </div>
        <p className="muted cf-hint"><b>{pool.length}</b> horse{pool.length === 1 ? '' : 's'} in this group: {groupName}.</p>
      </div>

      {mode === 'rank' ? <GroupRank herd={herd} pool={pool} ids={ids} onPick={(id) => { const free = ids.findIndex((x) => !x); const p = new URLSearchParams(params); p.set(`h${free < 0 ? 3 : free}`, id); p.delete('mode'); setParams(p, { replace: true }) }} /> : (
      <>
      <div className="cmp-grid">
        {horses.map((h, i) => (
          <div className="card" key={i} style={{ borderTop: `4px solid ${SERIES[i]}` }}>
            <HorsePicker horses={pool.concat(h && !pool.includes(h) ? [h] : [])} value={h?.id} onChange={(id) => set(i, id)} placeholder={`Horse ${i + 1}…`} />
            {h ? (
              <Link to={`/horse/${h.id}`} className="cmp-card">
                <Photo horse={h} className="cmpphoto" />
                <div className="cmp-card-txt">
                  <b>{h.name}</b>
                  <small>{h.breed} · {h.gender === 'Mare' ? '♀ Mare' : '♂ Stallion'} · {h.d.age != null ? `${h.d.age} yrs` : 'age —'}</small>
                  <small className="cmp-coat">{h.d.coat}</small>
                </div>
                <div className="cmp-kpis">
                  <span><em>GP</em><b>{h.d.gp ?? '—'}</b></span>
                  <span><em>Confo</em><b>{h.d.vg ?? 0}/12</b></span>
                  <span><em>Health</em><b>{h.d.exc ?? 0}/6</b></span>
                </div>
              </Link>
            ) : <div className="cmp-empty">Empty slot — pick a horse</div>}
          </div>
        ))}
      </div>

      {chosen.length === 0 ? (
        <div className="empty card">
          <p style={{ margin: '0 0 10px' }}>Pick up to four horses from this group above, or start with the best of it.</p>
          {pool.length > 0 && <button className="btn" onClick={fillTop}>Compare the top {Math.min(4, pool.length)} by GP</button>}
        </div>
      ) : (
        <>
          <div className="cmp-body">
          <div className="card cmp-full">
            <table className="cmp wide">
              <thead><Heads horses={horses} /></thead>
              <tbody>
                <Sec label="At a glance" />
                <Row label="GP" get={(h) => h.d.gp} />
                <Row label="Better than (in breed)" get={(h) => h.d.rank} fmt={(v) => fmtPct(v)} />
                <Row label="Conformation VG" get={(h) => h.d.vg} fmt={(v) => `${v}/12`} />
                <Row label="Health Excellent" get={(h) => h.d.exc} fmt={(v) => `${v}/6`} />
                <Row label="To the goal" get={(h) => h.d.progress} fmt={(v) => fmtPct(v)} />
                <Row label="COI" get={(h) => h.coi} higher={false} render={(h) => <Coi value={h.coi} settings={herd.settings} />} />
                <Row label="Best confo show" get={(h) => h.showConfoBest} />
                <Row label="Best competition" get={(h) => h.showCompBest} />
                <Row label="Age" get={(h) => h.d.age} higher={false} fmt={(v) => (v === null ? '—' : `${v} yrs`)} />
                <Row label="Foals" get={(h) => h.d.foals} />
                <Sec label="GP stats" />
                {GP_STATS.map(([k, l]) => <Row key={k} label={l} get={(h) => h.gpStats?.[k] ?? null} />)}
                <Sec label="Conformation" />
                {CONFO.map(([k, l]) => <Row key={k} label={l} get={(h) => GRADE_RANK[h.conformation?.[k]] ?? null} render={(h) => <Grade value={h.conformation?.[k]} />} />)}
                <Sec label="Health" />
                {HEALTH.map(([k, l]) => <Row key={k} label={l} get={(h) => GRADE_RANK[h.health?.[k]] ?? null} render={(h) => <Grade value={h.health?.[k]} />} />)}
                <Sec label="Colour" />
                <Row label="Coat" get={() => null} render={(h) => <span className="wrap">{h.d.coat}</span>} />
                <Row label="Carries" get={() => null} render={(h) => <span className="wrap">{h.d.carries || '—'}</span>} />
                {GENES.filter(([k]) => chosen.some(({ h }) => h.genetics?.[k])).map(([k, l]) => <Row key={k} label={l} get={() => null} render={(h) => <span className="mono">{h.genetics?.[k] || '—'}</span>} />)}
              </tbody>
            </table>
          </div>
          <aside className="card cmp-radar">
            <h3>GP shape</h3>
            <p className="muted" style={{ fontSize: 12, margin: '-4px 0 8px' }}>Zoomed to {radarMin}–100 so the differences show. Click a horse to see only that one.</p>
            <Radar legend series={chosen.map(({ h, i }) => ({ name: h.name, color: SERIES[i], values: h.gpStats || {} }))} min={radarMin} size={320} />
          </aside>
          </div>
        </>
      )}
      </>
      )}
    </div>
  )
}

function Heads({ horses }) {
  return <tr className="cmp-head"><th />{horses.map((h, i) => <th key={i} style={{ borderTopColor: SERIES[i] }}>{h ? <><i style={{ background: SERIES[i] }} />{h.name}</> : ''}</th>)}</tr>
}
const Sec = ({ label }) => <tr className="cmp-sec"><th colSpan={5}>{label}</th></tr>

// The whole group as one ranked table: click a heading to sort, best in each column highlighted.
const RANK_COLS = [
  ['gp', 'GP', (h) => h.d.gp, true, (v) => v],
  ['rank', 'Better than', (h) => h.d.rank, true, (v) => fmtPct(v)],
  ['vg', 'Confo VG', (h) => h.d.vg, true, (v) => `${v}/12`],
  ['exc', 'Health Exc.', (h) => h.d.exc, true, (v) => `${v}/6`],
  ['goal', 'To the goal', (h) => h.d.progress, true, (v) => fmtPct(v)],
  ['coi', 'COI', (h) => h.coi, false, (v) => `${Number(v).toFixed(2)}%`],
  ['show', 'Best confo show', (h) => h.showConfoBest, true, (v) => v],
  ['age', 'Age', (h) => h.d.age, false, (v) => `${v} yrs`],
  ['foals', 'Foals', (h) => h.d.foals, true, (v) => v],
]
function GroupRank({ pool, ids, onPick }) {
  const [by, setBy] = useRemembered('compare.by', 'gp')
  const col = RANK_COLS.find((c) => c[0] === by)
  const rows = [...pool].sort((a, b) => {
    const x = col[2](a), y = col[2](b)
    if (x == null) return 1
    if (y == null) return -1
    return col[3] ? y - x : x - y
  })
  const best = Object.fromEntries(RANK_COLS.map(([k, , get, hi]) => {
    const v = pool.map(get).filter((x) => x !== null && x !== undefined)
    return [k, v.length > 1 ? (hi ? Math.max(...v) : Math.min(...v)) : null]
  }))
  if (!pool.length) return <p className="empty card">No horse in this group. Try another breed or "Any horse".</p>
  return (
    <div className="card" style={{ padding: 0 }}>
      <div className="ctrack">
        <table className="list ranktable">
          <thead><tr><th>#</th><th>Horse</th>{RANK_COLS.map(([k, l]) => <th key={k} className={`num ${by === k ? 'on' : ''}`}><button type="button" onClick={() => setBy(k)}>{l}{by === k ? ' ▾' : ''}</button></th>)}<th /></tr></thead>
          <tbody>
            {rows.map((h, n) => (
              <tr key={h.id}>
                <td className="num muted">{n + 1}</td>
                <td><Link to={`/horse/${h.id}`} className="chorse"><Photo horse={h} /><span className="chorse-txt"><b>{h.name}</b><small>{h.breed} · <span className={h.gender === 'Mare' ? 'sx-f' : 'sx-m'}>{h.gender === 'Mare' ? '♀' : '♂'}</span> · {h.d.coat}</small></span></Link></td>
                {RANK_COLS.map(([k, , get, , fmt]) => { const v = get(h); return <td key={k} className={`num ${v != null && v === best[k] ? 'best' : ''}`}>{v == null ? <span className="muted">—</span> : fmt(v)}</td> })}
                <td>{ids.includes(h.id) ? <span className="muted" style={{ fontSize: 12 }}>picked</span> : <button className="btn small" onClick={() => onPick(h.id)}>+ Side by side</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
