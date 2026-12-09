import { useMemo, useState } from 'react'
import Select from '../components/Select.jsx'
import { useRemembered } from '../lib/remember.js'
import { Link, useSearchParams } from 'react-router-dom'
import { Photo, Coi, Bar } from '../components/bits.jsx'
import { fmtPct } from '../lib/model.js'
import { breedColor } from '../components/charts.jsx'

const COLS = [
  ['name', 'Horse'], ['breed', 'Breed'], ['gender', 'Gender'], ['age', 'Age', 'r'], ['gp', 'GP', 'r'],
  ['vg', 'VG', 'r'], ['exc', 'Health', 'r'], ['progress', 'To goal'], ['coi', 'COI'],
  ['showConfoBest', 'Confo show', 'r'], ['showCompBest', 'Comp show', 'r'], ['stable', 'Stable'],
]
const num = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v))
const val = (h, k) => {
  if (['age', 'gp', 'vg', 'exc', 'progress'].includes(k)) return h.d[k]
  if (k === 'coi' || k === 'showConfoBest' || k === 'showCompBest') return num(h[k])
  if (k === 'confoNow') return num(h.scores?.confo?.high)
  if (k === 'btNow') return num(h.scores?.bt?.high)
  if (k === 'discBest') { const v = Object.values(h.disciplines || {}).map((x) => x.score).filter((x) => x != null); return v.length ? Math.max(...v) : null }
  return h[k]
}

// sort fields shown above the cards: [key, label, default direction]
const SORTS = [
  ['name', 'Name', 1], ['gp', 'GP', -1], ['vg', 'VG traits', -1], ['exc', 'EXC health', -1],
  ['showConfoBest', '🏅 Best confo show', -1], ['showCompBest', '🏆 Best competition', -1],
  ['confoNow', 'Confo score (game)', -1], ['btNow', 'BT score (game)', -1], ['discBest', 'Best discipline', -1],
  ['coi', 'COI', 1], ['progress', 'To the goal', -1], ['age', 'Age', 1],
]

export default function HorseList({ herd }) {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || '')
  const stable = params.get('stable') ?? 'In My Stable'
  const breed = params.get('breed') || ''
  const gender = params.get('gender') || ''
  const view = params.get('view') || 'cards'
  const stage = params.get('stage') || ''
  const purpose = params.get('purpose') || ''
  const bredBy = params.get('bredBy') || ''
  const coat = params.get('coat') || ''
  const minGp = Number(params.get('gp')) || 0
  const [more, setMore] = useRemembered('horses.more', Boolean(stage || purpose || bredBy || coat || minGp))
  const [sort, setSort] = useRemembered('horses.sort', ['name', 1])
  const setP = (k, v) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); if (k === 'stable' && !v) p.set('stable', ''); setParams(p, { replace: true }) }

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const out = herd.list.filter((h) =>
      (!stable || (stable === 'owned' ? h.stable !== 'Pedigree Only' : h.stable === stable)) && (!breed || h.breed === breed) && (!gender || h.gender === gender) &&
      (!stage || h.d.stage === stage) && (!purpose || h.purpose === purpose) && (!bredBy || h.bredBy === bredBy) &&
      (!coat || h.d.coat.toLowerCase().includes(coat.toLowerCase())) && (!minGp || (h.d.gp ?? 0) >= minGp) &&
      (!needle || h.name.toLowerCase().includes(needle) || (h.notes || '').toLowerCase().includes(needle) || (h.hrId || '').includes(needle)))
    const [k, dir] = sort
    return out.sort((a, b) => {
      const va = val(a, k), vb = val(b, k)
      if (va === vb) return 0
      if (va === null || va === undefined || va === '') return 1
      if (vb === null || vb === undefined || vb === '') return -1
      return (typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), undefined, { sensitivity: 'base' })) * dir
    })
  }, [herd.list, q, stable, breed, gender, sort, stage, purpose, bredBy, coat, minGp])

  return (
    <div>
      <div className="page-head">
        <div><h1>Horses</h1><p className="muted">{rows.length} shown · {herd.list.length} in your herd book</p></div>
        <Link className="btn primary" to="/new">+ Add a horse</Link>
      </div>
      <div className="filters">
        <input type="search" placeholder="Search name, notes or game ID…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={stable} onChange={(e) => setP('stable', e.target.value)}>
          <option value="">Every stable</option>
          <option value="owned">Everything I own or owned</option>
          {herd.lists.stables.map((s) => <option key={s}>{s}</option>)}
        </Select>
        <Select value={breed} onChange={(e) => setP('breed', e.target.value)}>
          <option value="">All breeds</option>
          {herd.lists.breeds.map((s) => <option key={s}>{s}</option>)}
        </Select>
        <Select value={gender} onChange={(e) => setP('gender', e.target.value)}>
          <option value="">Mares & stallions</option>
          {herd.lists.genders.map((s) => <option key={s}>{s}</option>)}
        </Select>
        <span className="sortby">
          <Select value={sort[0]} onChange={(e) => { const f = SORTS.find(([k]) => k === e.target.value) || SORTS[0]; setSort([f[0], f[2]]) }} aria-label="Sort by">
            {SORTS.map(([k, l]) => <option key={k} value={k}>Sort: {l}</option>)}
          </Select>
          <button type="button" className="btn small sortdir" onClick={() => setSort(([k, d]) => [k, -d])} title={sort[1] === 1 ? 'Lowest / A first — click for highest first' : 'Highest / Z first — click for lowest first'}>{sort[1] === 1 ? '↑' : '↓'}</button>
        </span>
        <button className={`btn small ${more ? 'on' : ''}`} onClick={() => setMore(!more)}>{more ? '− Fewer filters' : '+ More filters'}</button>
        <div className="seg" style={{ marginLeft: 'auto' }}>
          {[['cards', '▦ Cards'], ['table', '☰ Table'], ['colours', '◐ By colour']].map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setP('view', k === 'cards' ? '' : k)}>{l}</button>)}
        </div>
      </div>
      {more && (
        <div className="filters morefilters">
          <Select value={stage} onChange={(e) => setP('stage', e.target.value)}><option value="">Any life stage</option>{[['Foal', 'Foal (under 3)'], ['Adult', 'Adult (3–17)'], ['Approaching', 'Approaching (18–24)'], ['In the death window', 'In the death window (25–30)'], ['Overdue', 'Past 30 — check the age']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          <label className="row" style={{ gap: 6, fontSize: 13 }}>GP at least <input type="number" value={minGp || ''} onChange={(e) => setP('gp', e.target.value)} style={{ width: 90 }} /></label>
          <input placeholder="Coat colour contains…" value={coat} onChange={(e) => setP('coat', e.target.value)} />
          <Select value={purpose} onChange={(e) => setP('purpose', e.target.value)}><option value="">Any purpose</option>{herd.lists.purposes.map((x) => <option key={x}>{x}</option>)}</Select>
          <Select value={bredBy} onChange={(e) => setP('bredBy', e.target.value)}><option value="">Bred by anyone</option>{herd.lists.bredBy.map((x) => <option key={x}>{x}</option>)}</Select>
          <button className="btn small" onClick={() => setParams(view === 'cards' ? {} : { view }, { replace: true })}>Clear</button>
        </div>
      )}
      {rows.length === 0 && <div className="emptybox"><span>♞</span>No horses match. Try clearing a filter.</div>}
      {view === 'cards' && <HorseCards rows={rows} breeds={herd.lists.breeds} />}
      {view === 'colours' && <ColourGroups rows={rows} />}
      {view === 'table' && rows.length > 0 && <div className="card" style={{ padding: 0 }}>
        <table className="list">
          <thead>
            <tr>
              <th />
              {COLS.map(([k, label, cls]) => (
                <th key={k} className={cls} onClick={() => setSort(([sk, d]) => [k, sk === k ? -d : (cls === 'r' || k === 'progress' ? -1 : 1)])}>
                  {label}{sort[0] === k ? (sort[1] === 1 ? ' ▲' : ' ▼') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((h) => (
              <tr key={h.id}>
                <td><Link to={`/horse/${h.id}`}><Photo horse={h} /></Link></td>
                <td className="namecell"><Link to={`/horse/${h.id}`}>{h.name}</Link><div className="muted" style={{ fontSize: 12 }}>{h.d.coat}</div></td>
                <td>{h.breed}</td>
                <td>{h.gender}</td>
                <td className="r">{h.d.age ?? '—'}</td>
                <td className="r">{h.d.gp ?? '—'}</td>
                <td className="r">{h.d.vg}/12</td>
                <td className="r">{h.d.exc}/6</td>
                <td title={h.d.needs}><Bar value={h.d.progress} /> <span className="num muted" style={{ fontSize: 12 }}>{fmtPct(h.d.progress)}</span></td>
                <td><Coi value={h.coi} settings={herd.settings} /></td>
                <td className="r">{h.showConfoBest ?? '—'}</td>
                <td className="r">{h.showCompBest ?? '—'}</td>
                <td>{h.stable}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="empty">No horses match these filters.</p>}
      </div>}
    </div>
  )
}

function HorseCards({ rows, breeds }) {
  return (
    <div className="hcards">
      {rows.map((h) => (
        <Link key={h.id} to={`/horse/${h.id}`} className="hcard">
          <div className="hc-photo"><Photo horse={h} className="hc-img" />
            <span className="hc-breed" style={{ background: breedColor(breeds, h.breed) }}>{h.breed}</span>
            {h.d.stage && h.d.stage !== 'Adult' && <span className={`hc-stage s-${h.d.stage.split(' ')[0].toLowerCase()}`}>{h.d.stage}</span>}
          </div>
          <div className="hc-body">
            <b className="hc-name" title={h.name}><span className="hc-nm">{h.name}</span> <span className={h.gender === 'Mare' ? 'sx-f' : 'sx-m'}>{h.gender === 'Mare' ? '♀' : '♂'}</span></b>
            <span className="hc-coat" title={h.d.coat}>{h.d.coat || 'Not tested'}</span>
            <span className="hc-meta" title={h.purpose || ''}>{h.d.age !== null ? `${h.d.age} years` : 'age unknown'}{h.purpose ? ` · ${h.purpose}` : ''}</span>
            <div className="hc-stats">
              <span title="Genetic potential"><small>GP</small>{h.d.gp ?? '—'}</span>
              <span title="Very good conformation traits"><small>VG</small>{h.d.vg}<i>/12</i></span>
              <span title="Excellent health traits"><small>EXC</small>{h.d.exc}<i>/6</i></span>
            </div>
            <div className="hc-extra">
              <span className={h.showConfoBest == null ? 'off' : ''} title="Best conformation show score">🏅 {h.showConfoBest ?? '—'}</span>
              <span className={h.showCompBest == null ? 'off' : ''} title="Best competition score">🏆 {h.showCompBest ?? '—'}</span>
              <span className={h.coi == null || h.coi === '' ? 'off' : ''} title="COI (inbreeding %) from the game">COI {h.coi == null || h.coi === '' ? '—' : `${Number(h.coi).toFixed(2)}%`}</span>
            </div>
            <div className="hc-progrow" title={h.d.progress !== null ? `${Math.round(h.d.progress * 100)}% of the way to the ultimate goal` : 'No goal score yet — needs a GP'}>
              <div className="hc-prog">{h.d.progress !== null && <span style={{ width: `${h.d.progress * 100}%` }} />}</div>
              <em>{h.d.progress !== null ? `${Math.round(h.d.progress * 100)}%` : '—'}</em>
            </div>
          </div>
        </Link>
      ))}
    </div>
  )
}

function ColourGroups({ rows }) {
  const groups = new Map()
  for (const h of rows) { const k = h.d.coat || 'Not tested'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(h) }
  const list = [...groups].sort((a, b) => (a[0] === 'Not tested') - (b[0] === 'Not tested') || b[1].length - a[1].length)
  return (
    <div className="colgroups">
      {list.map(([coat, hs]) => (
        <div key={coat} className="card colgroup">
          <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>{coat}</h3><span className="pill">{hs.length}</span></div>
          <div className="colfaces">
            {hs.map((h) => (
              <Link key={h.id} to={`/horse/${h.id}`} className="colface" title={`${h.name}\n${h.d.genotype || 'not tested'}${h.d.carries ? `\ncarries ${h.d.carries}` : ''}`}>
                <Photo horse={h} /><span>{h.name}</span>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
