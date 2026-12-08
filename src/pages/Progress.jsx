import { useMemo } from 'react'
import Select from '../components/Select.jsx'
import { Link } from 'react-router-dom'
import { CONFO, HEALTH, GP_STATS, fmtPct, gpTargetFor } from '../lib/model.js'
import { Bar, Photo } from '../components/bits.jsx'
import { patchSettings } from '../lib/db.js'
import { Columns, Bars, MiniLine } from '../components/viz.jsx'
import { breedColor } from '../components/charts.jsx'

const GRADE_SCORE = { 'Very good': 5, 'G+': 4.5, Good: 4, Average: 3, 'Below average': 2, Poor: 1 }
const HEALTH_SCORE = { Excellent: 5, Good: 4, Average: 3, Fair: 2, Poor: 1 }

/** Progress with the page's options (Calc BJ:BN + CA). */
export function scoreHorse(h, { target, backwards, floor }) {
  if (h.d.gp === null) return null
  const gpPart = backwards ? (target - h.d.gp) / Math.max(1, target - floor) : Math.min(1, h.d.gp / target)
  const confo = backwards ? h.d.poor : h.d.vg
  const p = (gpPart + confo / 12 + h.d.exc / 6) / 3
  const gpGap = backwards ? h.d.gp - floor : target - h.d.gp
  const needs = [gpGap > 0 ? `${Math.round(gpGap)} GP${backwards ? ' down' : ''}` : null,
    12 - confo > 0 ? `${12 - confo} more ${backwards ? 'Poor' : 'VG'}` : null,
    6 - h.d.exc > 0 ? `${6 - h.d.exc} more Excellent` : null].filter(Boolean).join(' · ')
  return { p, needs, gpOk: gpGap <= 0, confoOk: confo === 12, healthOk: h.d.exc === 6 }
}

export default function Progress({ herd }) {
  const s = herd.settings
  const opt = {
    breed: s.progBreed ?? (herd.lists.breeds[0] || ''), scope: s.progScope || 'stable', targetMode: s.progTarget || 'game',
    backwardsWord: s.progBackwardsWord ?? 'Backwards', floor: s.progFloor ?? 0, max: s.gpTarget || 1000, maxFor: (b) => gpTargetFor(s, b),
  }
  const set = (k, v) => patchSettings({ [k]: v })

  const view = herd.list.filter((h) => (!opt.breed || h.breed === opt.breed) &&
    (opt.scope === 'all' ? h.stable !== 'Pedigree Only' : opt.scope === 'retired' ? ['In My Stable', 'Retired'].includes(h.stable) : h.stable === 'In My Stable'))
  const breedMax = useMemo(() => {
    const m = {}
    for (const h of herd.list) if (h.breed && h.d.gp) m[h.breed] = Math.max(m[h.breed] || 0, h.d.gp)
    return m
  }, [herd.list])
  const scored = view.map((h) => {
    const backwards = Boolean(opt.backwardsWord) && (h.purpose || '').toLowerCase().includes(opt.backwardsWord.toLowerCase())
    const target = opt.targetMode === 'breed' ? breedMax[h.breed] || opt.maxFor(h.breed) : opt.maxFor(h.breed)
    return { h, backwards, ...(scoreHorse(h, { target, backwards, floor: opt.floor }) || {}) }
  }).filter((x) => x.p !== undefined).sort((a, b) => b.p - a.p)

  const avg = scored.length ? scored.reduce((a, x) => a + x.p, 0) / scored.length : null
  const bands = [[0, .5, 'Under 50%'], [.5, .6, '50–60%'], [.6, .7, '60–70%'], [.7, .8, '70–80%'], [.8, .9, '80–90%'], [.9, 1.01, '90–100%']]
    .map(([lo, hi, label]) => ({ label, n: scored.filter((x) => x.p >= lo && x.p < hi).length }))
  const weakest = (fields, key, scale) => fields.map(([k, label]) => {
    const vals = view.map((h) => scale[h[key]?.[k]]).filter(Boolean)
    return { label, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, n: vals.length }
  }).filter((x) => x.avg !== null).sort((a, b) => a.avg - b.avg)
  const gpStats = GP_STATS.map(([k, label]) => {
    const vals = view.map((h) => h.gpStats?.[k]).filter((v) => v !== null && v !== undefined)
    return { label, avg: vals.length ? vals.reduce((a, b) => a + Number(b), 0) / vals.length : null }
  }).filter((x) => x.avg !== null).sort((a, b) => a.avg - b.avg)
  const byGen = {}
  for (const x of scored) (byGen[x.h.d.gen] ||= []).push(x.p)
  const byBreed = herd.lists.breeds.map((b) => {
    const xs = herd.list.filter((h) => h.breed === b && h.stable === 'In My Stable').map((h) => scoreHorse(h, { target: opt.targetMode === 'breed' ? breedMax[b] || opt.maxFor(b) : opt.maxFor(b), backwards: false, floor: opt.floor })?.p).filter((v) => v !== undefined && v !== null)
    return { b, n: xs.length, avg: xs.length ? xs.reduce((a, c) => a + c, 0) / xs.length : null }
  })

  return (
    <div>
      <div className="page-head">
        <div><h1>Progress</h1><p className="muted">How close each horse — and your whole stock — is to perfect: max GP, 12 Very good, 6 Excellent.</p></div>
      </div>
      <div className="card filters" style={{ gap: 14 }}>
        <label className="ctl">Breed<Select value={opt.breed} onChange={(e) => set('progBreed', e.target.value)}><option value="">All breeds</option>{herd.lists.breeds.map((b) => <option key={b}>{b}</option>)}</Select></label>
        <label className="ctl">Showing<Select value={opt.scope} onChange={(e) => set('progScope', e.target.value)}><option value="stable">In my stable</option><option value="retired">In my stable + retired</option><option value="all">Everything I track</option></Select></label>
        <label className="ctl">GP target<Select value={opt.targetMode} onChange={(e) => set('progTarget', e.target.value)}><option value="game">Your goal ({opt.breed ? opt.maxFor(opt.breed) : 'per breed'})</option><option value="breed">Best of the breed</option></Select></label>
        {opt.breed && <label className="ctl">Max GP · {opt.breed}<input type="number" value={opt.maxFor(opt.breed)} onChange={(e) => set('gpTargets', { ...(s.gpTargets || {}), [opt.breed]: Number(e.target.value) || null })} style={{ width: 90 }} /></label>}
        <label className="ctl">Backwards word<input value={opt.backwardsWord} onChange={(e) => set('progBackwardsWord', e.target.value)} style={{ width: 120 }} title="Horses whose Breeding purpose contains this word are scored backwards: low GP and Poor conformation are the goal" /></label>
        <label className="ctl">Lowest GP (backwards)<input type="number" value={opt.floor} onChange={(e) => set('progFloor', Number(e.target.value) || 0)} style={{ width: 90 }} /></label>
      </div>

      <div className="tiles">
        <div className="tile"><div className="label">Horses measured</div><div className="value">{scored.length}</div></div>
        <div className="tile"><div className="label">Average progress</div><div className="value">{fmtPct(avg)}</div></div>
        <div className="tile"><div className="label">GP at target</div><div className="value">{scored.filter((x) => x.gpOk).length}</div></div>
        <div className="tile"><div className="label">12 of 12 VG / Poor</div><div className="value">{scored.filter((x) => x.confoOk).length}</div></div>
        <div className="tile"><div className="label">6 of 6 Excellent</div><div className="value">{scored.filter((x) => x.healthOk).length}</div></div>
        <div className="tile"><div className="label">Fully maxed</div><div className="value">{scored.filter((x) => x.gpOk && x.confoOk && x.healthOk).length}</div></div>
      </div>

      <div className="grid g3">
        <div className="card">
          <h2>How close is everyone?</h2>
          <p className="muted" style={{ marginTop: -6, fontSize: 13 }}>Horses per progress band. Hover a column.</p>
          <Columns data={bands.map((b, i) => ({ label: b.label, n: b.n, color: ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#1b64be', '#0e3d7e'][i] }))} height={150} />
          <div style={{ marginTop: 18 }}>
            <MiniLine title="Generation on generation" points={Object.entries(byGen).sort((a, b) => a[0] - b[0]).map(([g, xs]) => ({ x: g, y: xs.reduce((a, b) => a + b, 0) / xs.length, n: xs.length }))} fmt={(v) => `${Math.round(v * 100)}%`} />
          </div>
        </div>
        <div className="card">
          <h2>What is holding your stock back</h2>
          <p className="muted" style={{ marginTop: -6, fontSize: 13 }}>Weakest first, averaged over this view.</p>
          <Weak title="Conformation" rows={weakest(CONFO, 'conformation', GRADE_SCORE).slice(0, 4)} max={5} fmt={(v) => v.toFixed(1) + ' / 5'} />
          <Weak title="Health" rows={weakest(HEALTH, 'health', HEALTH_SCORE).slice(0, 3)} max={5} fmt={(v) => v.toFixed(1) + ' / 5'} />
          <Weak title="GP stats" rows={gpStats.slice(0, 4)} max={100} fmt={(v) => v.toFixed(1)} />
        </div>
        <div className="card">
          <h2>By breed</h2>
          <p className="muted" style={{ marginTop: -6, fontSize: 13 }}>In your stable. Breeds don't share a GP range, so “Best of the breed” compares fairly.</p>
          <Bars data={byBreed.filter((x) => x.n).map((x) => ({ label: x.b, n: Math.round((x.avg || 0) * 100), color: breedColor(herd.lists.breeds, x.b), note: `${x.n} horses in your stable` }))} max={100} unit="% average progress" fmt={(v) => `${v}%`} />
        </div>
      </div>

      <div className="card" style={{ padding: 0, marginTop: 16 }}>
        <h2 style={{ padding: '16px 16px 0' }}>Every horse — closest to perfect first</h2>
        <table className="list">
          <thead><tr><th /><th>Horse</th><th>Progress</th><th className="r">GP</th><th className="r">VG / Poor</th><th className="r">Excellent</th><th>Still needs</th></tr></thead>
          <tbody>
            {scored.map((x) => (
              <tr key={x.h.id}>
                <td><Photo horse={x.h} /></td>
                <td className="namecell"><Link to={`/horse/${x.h.id}`}>{x.h.name}</Link>{x.backwards && <span className="pill" style={{ marginLeft: 6 }}>backwards</span>}</td>
                <td><Bar value={x.p} /> <span className="num">{fmtPct(x.p)}</span></td>
                <td className="r">{x.h.d.gp}</td>
                <td className="r">{x.backwards ? `${x.h.d.poor} Poor` : `${x.h.d.vg} VG`}</td>
                <td className="r">{x.h.d.exc}/6</td>
                <td className="muted">{x.needs || '✓ maxed'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Weak({ title, rows, max, fmt }) {
  if (!rows.length) return null
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 12, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--steel)', margin: '8px 0 4px' }}>{title}</div>
      <Bars data={rows.map((r) => ({ label: r.label, n: Number(r.avg.toFixed(1)), color: r.avg / max < 0.6 ? '#f18a59' : r.avg / max < 0.75 ? '#fbb315' : '#00b894' }))} max={max} unit={max === 100 ? 'average' : 'average grade (5 = best)'} fmt={(v) => fmt(v)} />
    </div>
  )
}
