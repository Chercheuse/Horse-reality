import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useRemembered } from '../lib/remember.js'
import { GoalScatter, CoiByBreed, PeacockChart, breedColor } from '../components/charts.jsx'
import { isInStable, usesStall, fmtNum, HR_DAYS_PER_YEAR, HEALTH, gpTargetFor } from '../lib/model.js'
import { makeCoi } from '../lib/coi.js'
import { colourSurprise } from '../lib/colour.js'
import { Photo } from '../components/bits.jsx'
import { Gauge, useTip, Bars, Donut, Treemap, Ring, StackRows, MiniLine, BetterWorse, AgeStrip, Columns } from '../components/viz.jsx'

// The dashboard reads top to bottom in order of importance:
// 1 the herd at a glance → 2 what needs you now → 3 herd quality →
// 4 the goal → 5 breed by breed → 6 who is in the field → 7 colour & breeding → 8 data.
const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null)
const count = (hs, key, order) => {
  const m = new Map()
  for (const h of hs) { const k = key(h) || 'Not set'; m.set(k, (m.get(k) || 0) + 1) }
  const keys = order ? [...order.filter((k) => m.has(k)), ...[...m.keys()].filter((k) => !order.includes(k))] : [...m.keys()].sort((a, b) => m.get(b) - m.get(a))
  return keys.map((k) => ({ label: k, n: m.get(k) }))
}
const HEALTH_KEYS = [
  { key: 'Excellent', color: '#0aac23' }, { key: 'Good', color: '#84c98f' }, { key: 'Average', color: '#fbb315' },
  { key: 'Fair', color: '#f18a59' }, { key: 'Poor', color: '#dc3c3d' },
]
const SECTIONS = [['top', 'At a glance'], ['todo', 'Needs you'], ['goal', 'The goal'], ['breeds', 'Breeds'], ['herd', 'The herd'], ['breeding', 'Colour & breeding'], ['data', 'Your data']]

export default function Dashboard({ herd }) {
  const nav = useNavigate()
  const [breed, setBreed] = useRemembered('dashboard.breed', '')
  const [todoFolded, setTodoFolded] = useState(() => localStorage.getItem('hb-fold-todo') === '1')
  const [scope, setScope] = useRemembered('dashboard.scope', 'stable')
  const coi = useMemo(() => makeCoi(herd.byId), [herd.byId])
  const { settings, lists, list, byId } = herd

  const inBreed = (h) => !breed || h.breed === breed
  const view = list.filter((h) => (scope === 'stable' ? isInStable(h) : h.stable !== 'Pedigree Only') && inBreed(h))
  const stable = list.filter(isInStable)
  const stableB = stable.filter(inBreed)
  const stalls = stable.filter(usesStall).length
  const withMum = stable.length - stalls
  const coiOf = (h) => (h.coi !== null && h.coi !== undefined ? { v: h.coi, game: true } : h.sireId && h.damId ? { v: coi.of(h.id) * 100, game: false } : null)

  // ---- headline numbers
  const gps = view.map((h) => h.d.gp).filter((v) => v !== null)
  const vgs = view.filter((h) => h.d.confoRated).map((h) => h.d.vg)
  const excs = view.filter((h) => h.d.healthRated).map((h) => h.d.exc)
  const cois = view.map(coiOf).filter(Boolean)
  const highCoi = view.filter((h) => (coiOf(h)?.v ?? 0) >= settings.coiHigh).sort((a, b) => coiOf(b).v - coiOf(a).v)
  const perfect = view.filter((h) => h.d.vg === 12 && h.d.exc === 6)
  const progs = view.map((h) => h.d.progress).filter((v) => v !== null)

  // ---- needs you
  const foals = stableB.filter((h) => h.d.age !== null && h.d.age < 3)
  const mumFoals = foals.filter((h) => h.d.age < 0.5).sort((a, b) => b.d.age - a.d.age)
  const turning3 = foals.map((h) => ({ h, days: Math.ceil((3 - h.d.age) * HR_DAYS_PER_YEAR) })).filter((x) => x.days <= 8).sort((a, b) => a.days - b.days)
  const oldAge = Number(settings.oldAge) || 25
  const oldies = stableB.filter((h) => h.d.age !== null && h.d.age >= oldAge).sort((a, b) => b.d.age - a.d.age)
  const surprises = list.filter(inBreed).map((h) => ({ h, why: colourSurprise(h, byId, list) })).filter((x) => x.why)
  const missing = stableB.map((h) => {
    const m = []
    if (h.d.gp === null) m.push('GP')
    if (h.d.confoRated < 12) m.push('conformation')
    if (h.d.healthRated < 6 && !(h.d.age !== null && h.d.age < 3)) m.push('health')
    if (!(h.genetics?.extension && h.genetics?.agouti)) m.push('colour test')
    if (h.d.age === null) m.push('age')
    return m.length ? { h, m } : null
  }).filter(Boolean)
  const todoCount = mumFoals.length + turning3.length + oldies.length + highCoi.length + surprises.length

  // ---- by breed
  const breedRows = lists.breeds.map((b) => {
    const hs = view.filter((h) => h.breed === b)
    if (!hs.length) return null
    const g = hs.map((h) => h.d.gp).filter((v) => v !== null)
    const top = [...hs].filter((h) => h.d.progress !== null).sort((a, c) => c.d.progress - a.d.progress)[0]
    const c = hs.map(coiOf).filter(Boolean)
    return {
      b, n: hs.length, mares: hs.filter((h) => h.gender === 'Mare').length, stallions: hs.filter((h) => h.gender === 'Stallion').length,
      gp: avg(g), best: g.length ? Math.max(...g) : null, vg: avg(hs.filter((h) => h.d.confoRated).map((h) => h.d.vg)),
      exc: avg(hs.filter((h) => h.d.healthRated).map((h) => h.d.exc)), coi: c.length ? avg(c.map((x) => x.v)) : null,
      prog: avg(hs.map((h) => h.d.progress).filter((v) => v !== null)), top,
    }
  }).filter(Boolean)
  const coiRows = lists.breeds.map((b) => {
    const hs = view.filter((h) => h.breed === b)
    const known = hs.map((h) => ({ h, c: coiOf(h) })).filter((x) => x.c).sort((a, c) => c.c.v - a.c.v)
    return { breed: b, n: hs.length, known: known.length, fromGame: known.filter((x) => x.c.game).length, avg: known.length ? avg(known.map((x) => x.c.v)) : null, max: known[0]?.c.v ?? null, maxName: known[0]?.h.name }
  }).filter((r) => r.n)

  // ---- generations
  const gens = {}
  for (const h of view) (gens[h.d.gen ?? 0] ||= []).push(h)
  const genRows = Object.entries(gens).sort((a, b) => a[0] - b[0]).map(([g, hs]) => ({
    x: g, n: hs.length, gp: avg(hs.map((h) => h.d.gp).filter((v) => v !== null)),
    vg: avg(hs.filter((h) => h.d.confoRated).map((h) => h.d.vg)), exc: avg(hs.filter((h) => h.d.healthRated).map((h) => h.d.exc)),
    prog: avg(hs.map((h) => h.d.progress).filter((v) => v !== null)),
  }))
  const line = (k) => genRows.map((r) => ({ x: r.x, y: r[k], n: r.n }))

  // ---- herd make-up
  const owned = list.filter((h) => h.stable !== 'Pedigree Only' && inBreed(h))
  // herd make-up counts every horse owned (not pedigree-only), so its links open the list with the same scope
  const q = (k, v, from = 'owned') => {
    const p = new URLSearchParams({ stable: from === 'view' ? (scope === 'stable' ? 'In My Stable' : 'owned') : 'owned' })
    if (breed) p.set('breed', breed)
    p.set(k, v)
    return `/horses?${p}`
  }
  const ageBands = [[0, 3, 'Foals'], [3, 8, '3–7'], [8, 13, '8–12'], [13, 18, '13–17'], [18, 25, '18–24'], [25, 31, '25–30']]
    .map(([a, b, label]) => ({ label, n: view.filter((h) => h.d.age !== null && h.d.age >= a && h.d.age < b).length, note: a >= 25 ? 'every horse dies between 25 and 30' : undefined, color: a >= 25 ? '#f18a59' : a >= 18 ? '#fbb315' : '#8f7cf0' }))
  const watch = stableB.filter((h) => h.d.age !== null && h.d.age >= 18)
  const healthRows = HEALTH.map(([k, label]) => ({ label, parts: HEALTH_KEYS.map(({ key }) => ({ key, n: view.filter((h) => h.health?.[k] === key).length })) }))
  const perParent = [...herd.kids].map(([id, ks]) => {
    const p = byId.get(id), kids = ks.map((k) => byId.get(k)).filter(Boolean)
    const g = kids.map((k) => k.d.gp).filter((v) => v !== null)
    return p && { id, name: p.name, n: kids.length, own: p.d.gp, kids: avg(g), best: g.length ? Math.max(...g) : null, ks: kids, p }
  }).filter((x) => x && x.n >= 2 && inBreed(x.p) && x.own && x.kids !== null).sort((a, b) => (b.kids - b.own) - (a.kids - a.own))
  const coats = count(view.filter((h) => h.d.coat && h.d.coat !== 'Not tested'), (h) => h.d.coat)
  const appys = view.filter((h) => /appaloosa/i.test(h.breed || ''))
  const shows = view.filter((h) => h.showConfoBest != null)

  const cov = [
    ['GP', view.filter((h) => h.d.gp !== null).length, '#257de0'],
    ['Conformation', view.filter((h) => h.d.confoRated === 12).length, '#8f7cf0'],
    ['Health', view.filter((h) => h.d.healthRated === 6).length, '#0aac23'],
    ['Colour test', view.filter((h) => h.genetics?.extension && h.genetics?.agouti).length, '#f39ac7'],
    ['Both parents', view.filter((h) => byId.get(h.sireId) && byId.get(h.damId)).length, '#f2a600'],
    ['Age', view.filter((h) => h.d.age !== null).length, '#00b894'],
  ]
  const closest = [...view].filter((h) => h.d.progress !== null).sort((a, b) => b.d.progress - a.d.progress).slice(0, 25)
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="dash">
      {/* 1 — hero */}
      <section id="top" className={`dhero ${settings.banner ? 'has-banner' : ''}`} style={settings.banner ? { backgroundImage: `linear-gradient(90deg, rgba(20,12,35,.78), rgba(20,12,35,.35) 55%, rgba(20,12,35,.15)), url(${settings.banner})` } : undefined}>
        <div className="dhero-main">
          <div className="dhero-date">{today}</div>
          <h1>{settings.ranch || 'Acrylic Paints Ranch'}</h1>
          <p>
            <b>{stable.length}</b> horses in the stable · <b>{settings.stallCap - stalls}</b> stalls free
            {todoCount ? <> · <a href="#todo" onClick={(e) => { e.preventDefault(); go('todo') }}><b>{todoCount}</b> things need you</a></> : ' · nothing urgent'}
          </p>
          <div className="dhero-filters">
            <div className="seg dark">
              <button className={scope === 'stable' ? 'on' : ''} onClick={() => setScope('stable')}>In my stable</button>
              <button className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>Everything I own or owned</button>
            </div>
            <div className="seg dark">
              <button className={!breed ? 'on' : ''} onClick={() => setBreed('')}>All breeds</button>
              {lists.breeds.map((b) => <button key={b} className={breed === b ? 'on' : ''} onClick={() => setBreed(breed === b ? '' : b)}><i style={{ background: breedColor(lists.breeds, b) }} />{b}</button>)}
            </div>
          </div>
        </div>
        <div className="dhero-gauge">
          <Gauge value={stalls} max={settings.stallCap} size={190} />
          <div className="dg-num"><b>{stalls}</b><span>/ {settings.stallCap} stalls</span></div>
          <div className="dg-sub">{withMum ? `+ ${withMum} foal${withMum > 1 ? 's' : ''} with mum` : 'no foals with mum'}</div>
        </div>
      </section>

      <SectionNav />

      {/* 2 — quality */}
      <div className="kpis">
        <Kpi icon="♞" label="Horses" value={view.length} to={scope === 'stable' ? '/horses' : '/horses?stable=owned'}>
          <Split a={view.filter((h) => h.gender === 'Mare').length} b={view.filter((h) => h.gender === 'Stallion').length} />
        </Kpi>
        <Kpi icon="✦" label="Avg GP" value={fmtNum(avg(gps))} unit="/1000" to="/ladder">
          <RangeDot lo={gps.length ? Math.min(...gps) : 0} hi={gps.length ? Math.max(...gps) : 0} v={avg(gps)} />
        </Kpi>
        <Kpi icon="◆" label="Avg Very good" value={fmtNum(avg(vgs), 1)} unit="/12">
          <Pips v={avg(vgs)} of={12} color="#8f7cf0" /><div className="kpi-sub">{view.filter((h) => h.d.vg === 12).length} horses with 12/12</div>
        </Kpi>
        <Kpi icon="♥" label="Avg Excellent" value={fmtNum(avg(excs), 1)} unit="/6">
          <Pips v={avg(excs)} of={6} color="#0aac23" /><div className="kpi-sub">{view.filter((h) => h.d.exc === 6).length} horses with 6/6</div>
        </Kpi>
        <Kpi icon="★" label="To the goal" value={progs.length ? `${Math.round(avg(progs) * 100)}%` : '—'} to="/goals">
          <div className="kpi-bar"><i style={{ width: `${(avg(progs) || 0) * 100}%` }} /></div><div className="kpi-sub">{perfect.length} perfect bod{perfect.length === 1 ? 'y' : 'ies'} (12 VG + 6 Exc)</div>
        </Kpi>
        <Kpi icon="⚭" label="Avg COI" value={cois.length ? `${avg(cois.map((c) => c.v)).toFixed(2)}%` : '—'} tone={highCoi.length ? 'bad' : ''}>
          <div className="kpi-sub">{highCoi.length ? <span className="status st-bad">{highCoi.length} at {settings.coiHigh}% or more</span> : `${cois.length} of ${view.length} known · none high`}</div>
        </Kpi>
      </div>

      {/* 3 — needs you */}
      <Title id="todo" icon="!" title="Needs you" sub="What to do in the game soon. Each card lists the most urgent first."
        fold={{ folded: todoFolded, toggle: () => setTodoFolded((v) => { localStorage.setItem('hb-fold-todo', v ? '0' : '1'); return !v }) }} />
      {todoFolded ? (
        <div className="fold-sum">
          {[['🍼', mumFoals.length, 'foals with mum'], ['🎂', turning3.length, 'turning 3'], ['⏳', oldies.length, oldAge >= 25 ? 'could die any day' : 'getting old'],
            ['⚠', highCoi.length, `COI ${settings.coiHigh}%+`], ['◐', surprises.length, 'colour surprises'], ['✎', missing.length, 'missing details']]
            .map(([i, n, l]) => <span key={l} className={n ? '' : 'zero'}><i>{i}</i><b>{n}</b> {l}</span>)}
        </div>
      ) : (
      <TodoGrid>
        <Todo icon="🍼" tone="info" title="Foals with mum" n={mumFoals.length} hint="Under ½ year, sharing mum's stall." empty="No foals with their mother right now."
          rows={mumFoals.map((h) => ({ h, sub: `with ${byId.get(h.damId)?.name || h.damName || 'mum'}`, right: `${h.d.age} yrs` }))} />
        <Todo icon="🎂" tone="good" title="Turning 3 soon" n={turning3.length} hint="Within 8 days: test fertility and breed." empty="Nobody turns 3 in the next 8 days."
          rows={turning3.map(({ h, days }) => ({ h, sub: h.breed, right: days <= 0 ? 'now' : `${days} days` }))} />
        <Todo icon="⏳" tone="warn" title={oldAge >= 25 ? 'Could die any day' : 'Getting old'} n={oldies.length}
          hint={`${oldAge} or older (set in Backup & settings). Every horse dies between 25 and 30.`} empty={`No horse in the stable is ${oldAge} yet.`}
          rows={oldies.map((h) => ({ h, sub: `${h.breed} · ${h.d.gp ?? '—'} GP${h.d.age >= 25 ? ' · could die any day' : ` · ${Math.max(0, Math.ceil(25 - h.d.age))} yr to 25`}`, right: `${h.d.age} yrs` }))} />
        <Todo icon="⚠" tone="bad" title={`COI ${settings.coiHigh}% or more`} n={highCoi.length} hint="Too inbred: avoid breeding these together." empty="No horse is above the COI limit."
          rows={highCoi.map((h) => ({ h, sub: h.breed, right: `${coiOf(h).v.toFixed(1)}%` }))} />
        <Todo icon="◐" tone="info" title="Colour surprises" n={surprises.length} hint="A colour its parents can't fully explain." empty="Every colour fits its parents."
          rows={surprises.map(({ h, why }) => ({ h, sub: why }))} />
        <Todo icon="✎" tone="muted" title="Missing details" n={missing.length} hint="Stable horses with gaps in their record." empty="Every stable horse is complete."
          rows={missing.map(({ h, m }) => ({ h, sub: `needs ${m.join(', ')}`, to: `/horse/${h.id}` }))} />
      </TodoGrid>
      )}

      {/* 4 — goal */}
      <Title id="goal" icon="★" title="Towards the ultimate goal" sub={`Goal = ${lists.breeds.map((b) => `${gpTargetFor(settings, b)} GP for ${b}`).join(', ')}; 12 Very good and 6 Excellent. Progress = (GP ÷ goal + VG ÷ 12 + Excellent ÷ 6) ÷ 3.`} />
      <div className="grid dgoal">
        <div className="card">
          <h3>Every horse against the goal</h3>
          <p className="cap">Each dot is a horse, placed by birth date. Higher = closer. Hover for what it still needs, click to open.</p>
          <GoalScatter horses={view} breeds={lists.breeds} />
        </div>
        <div className="card">
          <h3>Closest to the goal</h3>
          <p className="cap">The top 25 in this view. Scroll for more.</p>
          <div className="leaders scrollbox">
            {closest.map((h, i) => (
              <Link key={h.id} to={`/horse/${h.id}`} className="leader">
                <span className={`lr-rank r${i + 1}`}>{i + 1}</span>
                <Photo horse={h} />
                <span className="lr-main">
                  <b>{h.name}</b>
                  <span className="lr-bar"><i style={{ width: `${h.d.progress * 100}%`, background: breedColor(lists.breeds, h.breed) }} /></span>
                  <small>{h.d.gp ?? '—'} GP · {h.d.vg}/12 VG · {h.d.exc}/6 Exc</small>
                </span>
                <span className="lr-pct">{Math.round(h.d.progress * 100)}%</span>
              </Link>
            ))}
            {!closest.length && <Empty icon="★" text="No horse has GP and grades yet." />}
          </div>
        </div>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <h3>Is every generation better than the last?</h3>
        <p className="cap">Gen 1 = no parents in the book. Hover a chart to read a generation.</p>
        <div className="grid g4">
          <MiniLine title="Average GP" points={line('gp')} fmt={(v) => Math.round(v)} color="#257de0" />
          <MiniLine title="Average VG (of 12)" points={line('vg')} fmt={(v) => v.toFixed(1)} color="#8f7cf0" />
          <MiniLine title="Average Excellent (of 6)" points={line('exc')} fmt={(v) => v.toFixed(1)} color="#0aac23" />
          <MiniLine title="To the goal" points={line('prog')} fmt={(v) => `${Math.round(v * 100)}%`} color="#d0587e" />
        </div>
      </div>

      {/* 5 — breeds */}
      <Title id="breeds" icon="◉" title="Breed by breed" sub="The same numbers for each breed, side by side. Click a card to see its horses." />
      <div className="breedcards" style={{ gridTemplateColumns: `repeat(${Math.max(1, Math.min(3, breedRows.length))}, minmax(0, 1fr))` }}>
        {breedRows.map((r) => (
          <div key={r.b} className="breedcard" style={{ '--bc': breedColor(lists.breeds, r.b) }} onClick={() => nav(q('breed', r.b, 'view'))}>
            <div className="bc-head"><b>{r.b}</b><span>{r.n} horses · ♀ {r.mares} · ♂ {r.stallions}</span></div>
            <div className="bc-stats">
              <Stat label="Avg GP" v={fmtNum(r.gp)} sub={`best ${r.best ?? '—'}`} f={(r.gp || 0) / 1000} />
              <Stat label="Avg VG" v={fmtNum(r.vg, 1)} sub="of 12" f={(r.vg || 0) / 12} />
              <Stat label="Avg Exc" v={fmtNum(r.exc, 1)} sub="of 6" f={(r.exc || 0) / 6} />
              <Stat label="Avg COI" v={r.coi !== null ? `${r.coi.toFixed(1)}%` : '—'} sub={r.coi !== null && r.coi >= settings.coiHigh ? 'high' : 'inbreeding'} />
            </div>
            <div className="bc-goal"><span>To the goal</span><span className="lr-bar"><i style={{ width: `${(r.prog || 0) * 100}%`, background: 'var(--bc)' }} /></span><b>{r.prog !== null ? `${Math.round(r.prog * 100)}%` : '—'}</b></div>
            {r.top && <Link className="bc-top" to={`/horse/${r.top.id}`} onClick={(e) => e.stopPropagation()}><Photo horse={r.top} /><span><small>Best of the breed</small><b>{r.top.name}</b></span><em>{Math.round(r.top.d.progress * 100)}%</em></Link>}
          </div>
        ))}
      </div>
      <div className="grid g2 drow" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>How inbred is each breed?</h3>
          <p className="cap">The game's COI where you have it, otherwise worked out from the recorded pedigree.</p>
          <div className="fillc"><CoiByBreed rows={coiRows} settings={settings} /></div>
        </div>
        <div className="card">
          <h3>Health, trait by trait</h3>
          <p className="cap">Which health trait holds the herd back. Hover a block for the count.</p>
          <div className="fillc"><StackRows rows={healthRows} keys={HEALTH_KEYS} unit="horses" /></div>
        </div>
      </div>

      {/* 6 — herd */}
      <Title id="herd" icon="♞" title="Who is in the field" sub="What the herd is made of. Click a slice to see those horses." />
      <div className="facts">
        <Fact label="Bred by you" v={owned.filter((h) => h.bredBy === 'Bred By Me').length} to={q('bredBy', 'Bred By Me')} />
        <Fact label="Purchased" v={owned.filter((h) => h.bredBy === 'Purchased').length} to={q('bredBy', 'Purchased')} />
        <Fact label="Retired" v={list.filter((h) => h.stable === 'Retired' && inBreed(h)).length} to={q('stable', 'Retired')} />
        <Fact label="Foals recorded" v={list.filter((h) => inBreed(h) && (byId.get(h.sireId) || byId.get(h.damId))).length} />
        <Fact label="Best confo show" v={shows.length ? Math.max(...shows.map((h) => h.showConfoBest)).toFixed(1) : '—'} sub={`${shows.length} scored`} />
        <Fact label="Coats in the herd" v={coats.length} to="/colours" />
      </div>
      <div className="grid g3" style={{ marginTop: 16 }}>
        <div className="card"><h3>Breeds</h3><Donut data={count(view, (h) => h.breed, lists.breeds).map((r) => ({ ...r, color: breedColor(lists.breeds, r.label), to: q('breed', r.label, 'view') }))} /></div>
        <div className="card"><h3>Where they came from</h3><Donut data={count(owned, (h) => h.bredBy, lists.bredBy).map((r) => ({ ...r, to: r.label === 'Not set' ? undefined : q('bredBy', r.label), ...(r.label === 'Not set' ? { color: '#d8d0e6' } : {}) }))} /></div>
        <div className="card"><h3>Stables</h3><Donut data={count(list.filter(inBreed), (h) => h.stable, lists.stables).map((r) => ({ ...r, to: q('stable', r.label) }))} /></div>
      </div>
      <div className="grid drow" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.4fr)', marginTop: 16 }}>
        <div className="card"><h3>Ages</h3><p className="cap">Foals are under 3. Orange = could die any day.</p><div className="fillc"><Columns data={ageBands} height={200} /></div></div>
        <div className="card">
          <h3>The older horses · {watch.length}</h3>
          <p className="cap">Every stable horse aged 18 or more, by age. Colour = breed. Click a dot to open it.</p>
          <div className="legend">{lists.breeds.filter((b) => watch.some((h) => h.breed === b)).map((b) => <span key={b}><i style={{ background: breedColor(lists.breeds, b) }} />{b}</span>)}</div>
          <div className="fillc"><AgeStrip horses={watch} colorOf={(h) => breedColor(lists.breeds, h.breed)} /></div>
        </div>
      </div>

      {/* 7 — colour & breeding */}
      <Title id="breeding" icon="✚" title="Colour & breeding" sub="What the herd looks like, what it is bred for, and whether foals beat their parents." />
      <div className="grid g2 drow tall">
        <div className="card">
          <h3>Coat colours</h3>
          <p className="cap">All {coats.length} coats among colour-tested horses, most common first. Scroll for more; click one to see who has it. <Link to="/colours">All colours & genes →</Link></p>
          <div className="scrollbox"><Bars data={coats.map((r) => ({ to: `/colours?coat=${encodeURIComponent(r.label)}`, ...r }))} color="#8f7cf0" /></div>
        </div>
        <div className="card">
          <h3>Do the foals beat their parents?</h3>
          <p className="cap">Parents with 2+ foals: the foals' average GP against the parent's own. Green = foals are better. Click to see them.</p>
          <div className="scrollbox"><BetterWorse rows={perParent.map((r) => ({
            id: r.id, label: r.name, sub: `${r.n} foals · own ${r.own} GP`, v: r.kids - r.own, onClick: () => nav(`/parents?p=${r.id}`),
            tip: <><b>{r.name}</b><br />Own GP {r.own} · {r.n} foals averaging {Math.round(r.kids)} · best {r.best}</>,
          }))} /></div>
        </div>
      </div>
      <div className="grid g2 drow mid" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>Breeding purposes</h3>
          <p className="cap">What each horse is being bred for, most common first. Click a row to see those horses.</p>
          <div className="scrollbox"><PurposeBars horses={view} to={(p) => q('purpose', p, 'view')} /></div>
        </div>
        <div className="card">
          <h3>Peacock Appaloosas</h3>
          <p className="cap">Who is Peacock, and who carries LP or PATN1 to build the Peacock stock.</p>
          <div className="scrollbox"><PeacockChart horses={appys} /></div>
        </div>
      </div>

      {/* 8 — data */}
      <Title id="data" icon="✓" title="How complete is your data?" sub={`Of ${view.length} horses in this view. Hover a ring for how many are missing.`} />
      <div className="card"><div className="rings even">{cov.map(([label, n, c]) => <Ring key={label} label={label} value={n} total={view.length} color={c} />)}</div></div>
    </div>
  )
}

const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

function Title({ id, icon, title, sub, fold }) {
  return (
    <div id={id} className="dtitle">
      <span className="dt-icon">{icon}</span>
      <div style={{ flex: 1 }}><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
      {fold && <button type="button" className="btn small fold-btn" aria-expanded={!fold.folded} onClick={fold.toggle}>{fold.folded ? '▾ Show' : '▴ Fold up'}</button>}
    </div>
  )
}
function Kpi({ icon, label, value, unit, children, to, tone }) {
  const body = (
    <>
      <div className="kpi-top"><span className="kpi-icon">{icon}</span><span className="kpi-label">{label}</span></div>
      <div className={`kpi-value ${tone || ''}`}>{value}{unit && <small>{unit}</small>}</div>
      <div className="kpi-foot">{children}</div>
    </>
  )
  return to ? <Link to={to} className="kpi">{body}</Link> : <div className="kpi">{body}</div>
}
function TodoGrid({ children }) {
  const all = Array.isArray(children) ? children : [children]
  const busy = all.filter((c) => c.props.n > 0), clear = all.filter((c) => !c.props.n)
  const cols = 3
  const left = (cols - (busy.length % cols)) % cols // empty cells in the last row
  const clearBox = clear.length > 0 && (
    <div className={`allclear ${left ? 'incard' : ''}`} style={left ? { gridColumn: `span ${left}` } : { gridColumn: '1 / -1' }}>
      <b>✓ All clear</b>
      {clear.map((c) => <span key={c.props.title}><i>{c.props.icon}</i>{c.props.empty}</span>)}
    </div>
  )
  // no all-clear to fill the gap → the last card stretches across it
  const cards = !clear.length && left ? busy.map((c, i) => (i === busy.length - 1 ? <div key="last" style={{ gridColumn: `span ${left + 1}`, display: 'grid' }}>{c}</div> : c)) : busy
  return <div className="todo">{cards}{clearBox}</div>
}
function Todo({ icon, tone, title, n, hint, rows, empty }) {
  return (
    <div className={`todo-card t-${tone} ${n ? '' : 'clear'}`}>
      <div className="td-head">
        <span className="td-icon">{icon}</span>
        <div><b>{title}</b><small>{hint}</small></div>
        <span className="td-n">{n}</span>
      </div>
      <div className="td-list">
        {n === 0 ? <div className="td-empty">✓ {empty}</div> : rows.map(({ h, sub, right }) => (
          <Link key={h.id} to={`/horse/${h.id}`} className="td-row">
            <Photo horse={h} />
            <span className="td-main"><b>{h.name}</b><small>{sub}</small></span>
            {right && <em>{right}</em>}
          </Link>
        ))}
      </div>
    </div>
  )
}
function Stat({ label, v, sub, f }) {
  return (
    <div className="bc-stat">
      <small>{label}</small><b>{v}</b>
      {f !== undefined ? <span className="bc-mini"><i style={{ width: `${Math.min(1, f) * 100}%` }} /></span> : <span className="bc-mini none" />}
      <em>{sub}</em>
    </div>
  )
}
function Fact({ label, v, sub, to }) {
  const body = <><small>{label}</small><b>{v}</b>{sub && <em>{sub}</em>}</>
  return to ? <Link className="fact" to={to}>{body}</Link> : <div className="fact">{body}</div>
}
function Split({ a, b }) {
  const t = a + b || 1
  return (
    <>
      <div className="sb"><span style={{ width: `${(a / t) * 100}%`, background: '#ee7fac' }} /><span style={{ width: `${(b / t) * 100}%`, background: '#257de0' }} /></div>
      <div className="kpi-sub"><span style={{ color: '#b0406d' }}>♀ {a} mares</span> · <span style={{ color: '#1b64be' }}>♂ {b} stallions</span></div>
    </>
  )
}
function Pips({ v, of, color }) {
  return <div className="pips">{Array.from({ length: of }, (_, i) => <i key={i} style={{ background: color, opacity: v === null ? 0.15 : Math.max(0.15, Math.min(1, v - i)) }} />)}</div>
}
function RangeDot({ lo, hi, v }) {
  const [tip, show, hide] = useTip()
  const f = hi > lo && v !== null ? (v - lo) / (hi - lo) : 0.5
  return (
    <div className="rangedot" onMouseMove={(e) => show(e, <>Lowest {lo} · average {Math.round(v || 0)} · best {hi}</>)} onMouseLeave={hide}>
      <div className="rd-track"><i style={{ left: `${f * 100}%` }} /></div>
      <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between' }}><span>lowest {lo}</span><span>best {hi}</span></div>
      {tip}
    </div>
  )
}
const Empty = ({ icon, text }) => <div className="emptybox"><span>{icon}</span>{text}</div>

function SectionNav() {
  const [on, setOn] = useState('top')
  useEffect(() => {
    const els = SECTIONS.map(([id]) => document.getElementById(id)).filter(Boolean)
    const io = new IntersectionObserver((es) => {
      const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (vis) setOn(vis.target.id)
    }, { rootMargin: '-80px 0px -60% 0px' })
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [])
  return (
    <nav className="secnav">
      {SECTIONS.map(([id, label]) => (
        <a key={id} href={`#${id}`} className={on === id ? 'on' : ''} onClick={(e) => { e.preventDefault(); go(id) }}>{label}</a>
      ))}
    </nav>
  )
}

// one row per purpose: full name, a bar, the count and the first few horses' faces
function PurposeBars({ horses, to }) {
  const nav = useNavigate()
  const by = new Map()
  for (const h of horses) if (h.purpose) { if (!by.has(h.purpose)) by.set(h.purpose, []); by.get(h.purpose).push(h) }
  const rows = [...by.entries()].map(([label, hs]) => ({ label, hs: hs.sort((a, b) => (b.d.gp ?? 0) - (a.d.gp ?? 0)) })).sort((a, b) => b.hs.length - a.hs.length)
  const none = horses.filter((h) => !h.purpose).length
  if (!rows.length) return <p className="muted">No purposes set yet. Add one on a horse's Edit page.</p>
  const max = rows[0].hs.length
  return (
    <div className="pbars">
      {rows.map(({ label, hs }) => (
        <button key={label} type="button" className="pbar" onClick={() => nav(to(label))} title={`${hs.length} horse${hs.length > 1 ? 's' : ''} bred for ${label}`}>
          <span className="pbar-name">{label}</span>
          <span className="pbar-track"><i style={{ width: `${Math.max(4, (hs.length / max) * 100)}%` }} /></span>
          <b className="num">{hs.length}</b>
          <span className="pbar-faces">{hs.slice(0, 4).map((h) => <Photo key={h.id} horse={h} className="thumb pbar-face" />)}</span>
        </button>
      ))}
      {none > 0 && <p className="muted" style={{ fontSize: 12, margin: '8px 0 0' }}>{none} horse{none > 1 ? 's have' : ' has'} no purpose set.</p>}
    </div>
  )
}
