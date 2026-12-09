import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useRemembered } from '../lib/remember.js'
import Select from '../components/Select.jsx'
import { parentStats, pairingStats } from '../lib/records.js'
import { Grade, Photo } from '../components/bits.jsx'
import { CONFO, HEALTH, GP_STATS } from '../lib/model.js'
import { BetterWorse } from '../components/viz.jsx'
import { breedColor } from '../components/charts.jsx'

const VCOL = { 'Keep breeding': '#0aac23', Working: '#0aac23', Mixed: '#f2a600', Even: '#f2a600', 'Consider retiring': '#dc3c3d', 'Try a different partner': '#dc3c3d' }
const VICON = { 'Keep breeding': '✓', Working: '✓', Mixed: '~', Even: '~', 'Consider retiring': '✗', 'Try a different partner': '✗' }
const vcol = (v) => VCOL[v] || '#a9b6c2'
const f0 = (v) => (v === null || v === undefined ? '—' : Math.round(v))
const Verdict = ({ v }) => <span className="verdict" style={{ background: vcol(v) }}>{VICON[v] || '·'} {v}</span>
// the sum behind a parent's verdict: "GP ▲ · VG ▼ · health ▼ = −1"
const mark = (s) => (s === null ? 'n/a' : s > 0 ? '▲' : s < 0 ? '▼' : '=')
function Why({ r }) {
  if (!r.why) return null
  const tot = r.score
  return (
    <span className="why" title="Each sign scores +1 (▲), −1 (▼) or 0 (=). n/a = no rating, left out. 2 or more = keep breeding, −2 or less = consider retiring.">
      {r.why.map((w, i) => (
        <span key={w.t} className={w.s === null ? 'na' : w.s > 0 ? 'up' : w.s < 0 ? 'down' : ''}>
          {i > 0 && <i> · </i>}{/^rolls/.test(w.t) ? <>{w.t} <b>{w.s > 0 ? `+${w.s}` : w.s}</b></> : <>{w.t} {mark(w.s)}</>}
        </span>
      ))}
      <b> = {tot > 0 ? `+${tot}` : tot === 0 ? '0' : `−${Math.abs(tot)}`}</b>
    </span>
  )
}

export default function Parents({ herd }) {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'parents'
  const selected = params.get('p')
  const view = params.get('view')
  const [breed, setBreed] = useRemembered('parents.breed', '')
  const [sex, setSex] = useRemembered('parents.sex', '')
  const [sort, setSort] = useRemembered('parents.sort', 'foals')
  const [q, setQ] = useRemembered('parents.q', '')
  // search: any part of a parent's, partner's or foal's name, case and symbols ignored
  const norm = (x) => (x || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N} ]/gu, '')
  const nq = norm(q).trim()
  const hit = (...names) => !nq || names.some((n) => norm(n).includes(nq))
  const parents = useMemo(() => parentStats(herd), [herd])
  // the pairing open in the details window (kept in the address, so it reopens with the page)
  const pairKey = params.get('pair')
  const openPair = (k) => { const q = new URLSearchParams(params); k ? q.set('pair', k) : q.delete('pair'); setParams(q, { replace: true }) }
  const pairs = useMemo(() => pairingStats(herd), [herd])
  const go = (k, v) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); setParams(p, { replace: true }) }

  const SORTS = {
    foals: (a, b) => b.n - a.n, up: (a, b) => (b.gpDiff ?? -999) - (a.gpDiff ?? -999), down: (a, b) => (a.gpDiff ?? 999) - (b.gpDiff ?? 999), gp: (a, b) => (b.avgGp ?? 0) - (a.avgGp ?? 0),
  }
  const rows = parents.filter((r) => (!breed || r.horse.breed === breed) && (!sex || r.horse.gender === sex) && hit(r.horse.name, ...r.foals.map((f) => f.name))).sort(SORTS[sort])
  const prs = pairs.filter((p) => (!breed || p.breed === breed) && hit(p.sire.name, p.dam.name, ...p.foals.map((f) => f.name))).sort(sort === 'gp' ? (a, b) => (b.avgGp ?? 0) - (a.avgGp ?? 0) : (a, b) => b.n - a.n)
  const sel = parents.find((r) => r.id === selected)

  return (
    <div>
      <div className="page-head">
        <div><h1>Parents & pairings</h1><p className="muted">Who really improves your herd? Every dot and card is a parent — click one to see its foals.</p></div>
        <div className="seg">
          <button className={tab === 'parents' ? 'on' : ''} onClick={() => go('tab', '')}>♞ By parent</button>
          <button className={tab === 'pairs' ? 'on' : ''} onClick={() => go('tab', 'pairs')}>⚭ By pairing</button>
          <button className={tab === 'foals' ? 'on' : ''} onClick={() => go('tab', 'foals')}>✿ Every foal</button>
        </div>
      </div>
      <div className="filters">
        <input type="search" placeholder={tab === 'pairs' ? 'Find a sire, dam or foal…' : tab === 'foals' ? 'Find a foal or parent…' : 'Find a parent or foal…'} value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} />
        <Select value={breed} onChange={(e) => setBreed(e.target.value)}><option value="">All breeds</option>{herd.lists.breeds.map((b) => <option key={b}>{b}</option>)}</Select>
        {tab === 'parents' && <Select value={sex} onChange={(e) => setSex(e.target.value)}><option value="">Sires & dams</option><option value="Stallion">Sires only</option><option value="Mare">Dams only</option></Select>}
        <Select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="foals">Most foals first</option><option value="gp">Best foals first</option>
          {tab === 'parents' && <><option value="up">Biggest improvement first</option><option value="down">Foals fall shortest first</option></>}
        </Select>
      </div>

      {tab === 'foals' ? <AllFoals herd={herd} breed={breed} sort={sort} hit={hit} /> : tab === 'parents' ? (
        <>
          <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,2fr)', marginBottom: 16, alignItems: 'start' }}>
            <div className="card">
              <h3>In short</h3>
              <Summary rows={rows} onPick={(id) => go('p', id === selected ? '' : id)} />
            </div>
            <div className="card match-height">
              <h3>Are the foals better than the parent?</h3>
              <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>Foals' average GP compared with the parent's own GP. Parents with 2+ foals. Click a row to see the foals.</p>
              <div className="fill-scroll"><div><BetterWorse selected={selected} rows={rows.filter((r) => r.n >= 2 && r.gpDiff !== null).sort((a, b) => b.gpDiff - a.gpDiff).map((r) => ({
                id: r.id, label: r.horse.name, pre: <Photo horse={r.horse} className="thumb bw-pic" />, sub: `${r.n} foals · own ${r.horse.d.gp} GP`, v: r.gpDiff, onClick: () => go('p', r.id === selected ? '' : r.id),
                tip: <><b>{r.horse.name}</b><br />Own GP {r.horse.d.gp}<br />{r.n} foals, average {f0(r.avgGp)} GP<br />Verdict: {r.verdict}</>,
              }))} /></div></div>
            </div>
          </div>

          {sel && <ParentPanel r={sel} herd={herd} onClose={() => go('p', '')} />}

          <div className="row" style={{ justifyContent: 'space-between', margin: '4px 0 10px' }}>
            <h2 className="section-title" style={{ margin: 0, flex: 1 }}>Every breeding parent · {rows.length}</h2>
            <div className="seg small">
              <button className={view !== 'table' ? 'on' : ''} onClick={() => go('view', '')}>▦ Cards</button>
              <button className={view === 'table' ? 'on' : ''} onClick={() => go('view', 'table')}>☰ Table</button>
            </div>
          </div>
          {view === 'table' ? <ParentTable rows={rows} breeds={herd.lists.breeds} selected={selected} onPick={(id) => { go('p', id === selected ? '' : id); window.scrollTo({ top: 0, behavior: 'smooth' }) }} /> : (
            <div className="pcards">
              {rows.map((r) => <ParentCard key={r.id} r={r} on={r.id === selected} breeds={herd.lists.breeds} onClick={() => { go('p', r.id === selected ? '' : r.id); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />)}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <h3>In short</h3>
            <div className="says says-row">
              <div className="say good" title="More roll ups than downs: repeat these pairings"><i>✓</i><span><b>{prs.filter((p) => p.verdict === 'Working').length} work</b> — repeat them</span></div>
              <div className="say warn" title="As many roll ups as downs"><i>~</i><span><b>{prs.filter((p) => p.verdict === 'Even').length} even</b> — ups = downs</span></div>
              <div className="say bad" title="More roll downs: try a different partner"><i>✗</i><span><b>{prs.filter((p) => p.verdict === 'Try a different partner').length} change partner</b> — more downs</span></div>
              <div className="say info" title="Only one foal so far"><i>1</i><span><b>{prs.filter((p) => p.verdict === 'Only one foal so far').length} one foal</b> — too early</span></div>
            </div>
          </div>
          <div className="paircards">
            {prs.map((p) => <PairCard key={p.sire.id + p.dam.id} p={p} onOpen={() => openPair(`${p.sire.id}|${p.dam.id}`)} />)}
          </div>
          {pairKey && (() => { const p = pairs.find((x) => `${x.sire.id}|${x.dam.id}` === pairKey); return p ? <PairModal p={p} herd={herd} onClose={() => openPair(null)} /> : null })()}
        </>
      )}
    </div>
  )
}

function ParentCard({ r, on, onClick, breeds }) {
  const own = r.horse.d.gp, kid = r.avgGp
  const lo = Math.min(own ?? 999, kid ?? 999) - 30, hi = Math.max(own ?? 0, kid ?? 0) + 30
  const px = (v) => `${((v - lo) / (hi - lo)) * 100}%`
  return (
    <button className={`pcard ${on ? 'on' : ''}`} onClick={onClick}>
      <div className="pc-top">
        <Photo horse={r.horse} className="pc-img" />
        <span className="pc-breed" style={{ background: breedColor(breeds, r.horse.breed) }}>{r.horse.breed}</span>
        <Verdict v={r.verdict} />
      </div>
      <div className="pc-body">
        <b className="pc-name">{r.horse.name} <span className={r.horse.gender === 'Mare' ? 'sx-f' : 'sx-m'}>{r.horse.gender === 'Mare' ? '♀' : '♂'}</span></b>
        <div className="pc-dumb" title={`Own ${own ?? '—'} · foals ${f0(kid)}`}>
          {own && kid !== null ? <>
            <i className="pc-line" style={{ left: px(Math.min(own, kid)), width: `calc(${px(Math.max(own, kid))} - ${px(Math.min(own, kid))})`, background: kid >= own ? '#0aac23' : '#dc3c3d' }} />
            <i className="pc-own" style={{ left: px(own) }} /><i className="pc-kid" style={{ left: px(kid) }} />
          </> : null}
        </div>
        <div className="pc-nums"><span>own <b>{own ?? '—'}</b></span><span style={{ color: r.gpDiff >= 0 ? 'var(--good-ink)' : 'var(--bad)' }}>{r.gpDiff === null ? '' : `${r.gpDiff >= 0 ? '▲ +' : '▼ '}${f0(r.gpDiff)}`}</span><span>foals <b>{f0(kid)}</b></span></div>
        <div className="pc-foals">
          {r.foals.slice(0, 7).map((f) => <Photo key={f.id} horse={f} className="pc-foal" />)}
          {r.n > 7 && <span className="pc-more">+{r.n - 7}</span>}
        </div>
        <div className="pc-vh">
          <span title="Very good conformation: own → foals' average">VG <b>{r.ownVg ?? '—'}</b> → <b>{r.avgVg === null ? '—' : r.avgVg.toFixed(1)}</b>{r.vgDiff !== null && <i className={r.vgDiff >= 0 ? 'up' : 'down'}>{r.vgDiff >= 0 ? '▲' : '▼'}</i>}</span>
          <span title="Excellent health traits: own → foals' average">Health <b>{r.ownH ?? '—'}</b> → <b>{r.avgH === null ? '—' : r.avgH.toFixed(1)}</b>{r.hDiff !== null && <i className={r.hDiff >= 0 ? 'up' : 'down'}>{r.hDiff >= 0 ? '▲' : '▼'}</i>}</span>
        </div>
        <div className="pc-rolls"><span title="Roll ups">▲ {r.ups}</span><span title="Roll downs">▼ {r.downs}</span><span>{r.n} foal{r.n > 1 ? 's' : ''}</span></div>
        {r.n >= 3 && <div className="pc-why"><Why r={r} /></div>}
      </div>
    </button>
  )
}

function ParentPanel({ r, herd, onClose }) {
  const foals = [...r.foals].sort((a, b) => (b.d.gp ?? 0) - (a.d.gp ?? 0))
  return (
    <div className="parentpanel">
      <div className="row" style={{ gap: 14, alignItems: 'center' }}>
        <Photo horse={r.horse} className="pp-img" />
        <div style={{ flex: 1 }}>
          <Link to={`/horse/${r.id}`} className="gd-name">{r.horse.name}</Link>
          <div className="muted">{r.horse.breed} · own {r.horse.d.gp ?? '—'} GP, {r.horse.d.vg}/12 VG, {r.horse.d.exc}/6 Excellent</div>
          <div className="row" style={{ marginTop: 6, gap: 10 }}><Verdict v={r.verdict} />{r.n >= 3 && <Why r={r} />}</div>
        </div>
        <div className="pp-stats">
          <span><small>Foals</small><b>{r.n}</b></span>
          <span><small>Avg foal GP</small><b>{f0(r.avgGp)}</b></span>
          <span><small>vs own</small><b style={{ color: r.gpDiff >= 0 ? 'var(--good-ink)' : 'var(--bad)' }}>{r.gpDiff === null ? '—' : `${r.gpDiff >= 0 ? '+' : ''}${f0(r.gpDiff)}`}</b></span>
          <span><small>Best foal</small><b>{r.best?.d.gp ?? '—'}</b></span>
          <span><small>VG own → foals</small><b>{r.ownVg ?? '—'} → {r.avgVg === null ? '—' : r.avgVg.toFixed(1)}</b></span>
          <span><small>Health own → foals</small><b>{r.ownH ?? '—'} → {r.avgH === null ? '—' : r.avgH.toFixed(1)}</b></span>
          <span><small>Ups / downs</small><b>{r.ups} / {r.downs}</b></span>
        </div>
        <button className="btn small" onClick={onClose}>Close ✕</button>
      </div>
      <div className="pp-foals">
        {foals.map((f) => {
          const other = herd.byId.get(r.horse.gender === 'Mare' ? f.sireId : f.damId)
          const diff = f.d.gp !== null && r.horse.d.gp ? f.d.gp - r.horse.d.gp : null
          return (
            <Link key={f.id} to={`/horse/${f.id}`} className="pp-foal">
              <Photo horse={f} className="pp-fimg" />
              {diff !== null && <span className={`pp-delta ${diff >= 0 ? 'up' : 'down'}`}>{diff >= 0 ? '▲ +' : '▼ '}{diff}</span>}
              <b>{f.name}</b>
              <span className="muted">with {other?.name || (r.horse.gender === 'Mare' ? f.sireName : f.damName) || 'unknown'}</span>
              <span className="pp-mini"><span>{f.d.gp ?? '—'} GP</span><span>{f.d.vg} VG</span><span>{f.d.exc} Exc</span></span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

function PairCard({ p, onOpen }) {
  return (
    <div className="paircard" role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen() }} title="Open the details of this pairing">
      <div className="pr-photos">
        <Photo horse={p.sire} className="pr-img" /><span className="pr-x">✕</span><Photo horse={p.dam} className="pr-img" />
      </div>
      <div className="pr-names"><Link onClick={(e) => e.stopPropagation()} to={`/horse/${p.sire.id}`}>{p.sire.name}</Link><span className="muted">✕</span><Link onClick={(e) => e.stopPropagation()} to={`/horse/${p.dam.id}`}>{p.dam.name}</Link></div>
      <Verdict v={p.verdict} />
      <div className="pr-stats">
        <span><small>Foals</small><b>{p.n}</b></span><span><small>Avg GP</small><b>{f0(p.avgGp)}</b></span><span><small>Best</small><b>{p.best?.d.gp ?? '—'}</b></span>
        <span><small>Avg VG</small><b>{p.avgVg === null ? '—' : p.avgVg.toFixed(1)}</b></span><span><small>Avg health</small><b>{p.avgH === null ? '—' : p.avgH.toFixed(1)}</b></span><span><small>Ups / downs</small><b>{p.ups} / {p.downs}</b></span>
      </div>
      <div className="pc-foals" style={{ justifyContent: 'center' }}>{p.foals.slice(0, 6).map((f) => <Link key={f.id} to={`/horse/${f.id}`} title={`${f.name} · ${f.d.gp ?? '—'} GP`}><Photo horse={f} className="pc-foal" /></Link>)}</div>
      <div className="row" style={{ gap: 6, justifyContent: 'center' }}><button className="btn small primary" onClick={(e) => { e.stopPropagation(); onOpen() }}>Details</button><Link className="btn small" onClick={(e) => e.stopPropagation()} to={`/calculator?sire=${p.sire.id}&dam=${p.dam.id}`}>Open in calculator</Link></div>
    </div>
  )
}

function Summary({ rows, onPick }) {
  const by = (v) => rows.filter((r) => r.verdict === v)
  const keep = by('Keep breeding'), mixed = by('Mixed'), retire = by('Consider retiring'), few = by('Too few foals yet')
  const total = Math.max(1, keep.length + mixed.length + retire.length + few.length)
  // every horse in the group as a little photo; click one to open its foals below
  const faces = (xs) => xs.length > 0 && (
    <span className="say-faces">{xs.map((r) => <button key={r.id} type="button" title={`${r.horse.name} · ${r.n} foals`} onClick={() => onPick(r.id)}><Photo horse={r.horse} className="thumb say-face" /></button>)}</span>
  )
  return (
    <div className="says">
      <div className="say-bar" aria-hidden="true">
        <i className="good" style={{ flex: keep.length }} /><i className="warn" style={{ flex: mixed.length }} /><i className="bad" style={{ flex: retire.length }} /><i className="info" style={{ flex: few.length }} />
      </div>
      <div className="say good"><i>✓</i><span><b>{keep.length} worth breeding again</b> <em>{Math.round((keep.length / total) * 100)}%</em>{faces(keep)}</span></div>
      <div className="say warn"><i>~</i><span><b>{mixed.length} mixed results</b> <em>{Math.round((mixed.length / total) * 100)}%</em>{faces(mixed)}</span></div>
      <div className="say bad"><i>✗</i><span><b>{retire.length} to think about retiring</b> <em>{Math.round((retire.length / total) * 100)}%</em>{faces(retire)}</span></div>
      <div className="say info"><i>…</i><span><b>{few.length} not judged yet</b> — they need 3 foals first.</span></div>
      <p className="muted" style={{ fontSize: 12, margin: 0 }}>The verdict adds up the signs: each roll up +1, each roll down −1, and +1 or −1 for whether the foals beat the parent on GP, very good conformation and excellent health (a sign is left out when there is no rating). 2 or more = keep breeding, −2 or less = consider retiring, in between = mixed, under 3 foals = too early.</p>
    </div>
  )
}

function AllFoals({ herd, breed, sort, hit }) {
  const foals = herd.list.filter((h) => (h.sireId || h.damId || h.sireName || h.damName) && (!breed || h.breed === breed)
    && hit(h.name, herd.byId.get(h.sireId)?.name || h.sireName, herd.byId.get(h.damId)?.name || h.damName))
    .sort(sort === 'gp' ? (a, b) => (b.d.gp ?? 0) - (a.d.gp ?? 0) : (a, b) => (b.d.gen ?? 0) - (a.d.gen ?? 0) || (b.d.gp ?? 0) - (a.d.gp ?? 0))
  const name = (id, n) => herd.byId.get(id)?.name || n || '?'
  return (
    <>
      <p className="muted">{foals.length} foals with a recorded sire or dam{sort === 'gp' ? ', best GP first' : ', newest generation first'}. Badge = foal GP compared with its parents' average.</p>
      <div className="pp-foals" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
        {foals.map((f) => {
          const s = herd.byId.get(f.sireId), d = herd.byId.get(f.damId)
          const pa = s?.d.gp && d?.d.gp ? (s.d.gp + d.d.gp) / 2 : null
          const diff = pa !== null && f.d.gp !== null ? Math.round(f.d.gp - pa) : null
          return (
            <Link key={f.id} to={`/horse/${f.id}`} className="pp-foal" style={{ background: 'var(--card)', border: '1px solid var(--line)' }}>
              <Photo horse={f} className="pp-fimg" />
              {diff !== null && <span className={`pp-delta ${diff >= 0 ? 'up' : 'down'}`}>{diff >= 0 ? '▲ +' : '▼ '}{diff}</span>}
              <b>{f.name} <span className={f.gender === 'Mare' ? 'sx-f' : 'sx-m'}>{f.gender === 'Mare' ? '♀' : '♂'}</span></b>
              <span className="muted">{name(f.sireId, f.sireName)} ✕ {name(f.damId, f.damName)}</span>
              <span className="muted">{f.d.coat || 'Not tested'} · gen {f.d.gen ?? '—'}</span>
              <span className="pp-mini"><span>{f.d.gp ?? '—'} GP</span><span>{f.d.vg} VG</span><span>{f.d.exc} Exc</span>{f.roll && <span className={`roll ${f.roll === 'Roll Up' ? 'up' : f.roll === 'Roll Down' ? 'down' : ''}`}>{f.roll}</span>}</span>
            </Link>
          )
        })}
      </div>
    </>
  )
}

// The sheet's Offspring "by parent" table, which the owner liked: one row per
// parent, the averages its foals reached, and how that compares with the parent.
function ParentTable({ rows, breeds, selected, onPick }) {
  const d = (v) => (v === null || v === undefined ? null : v)
  const Cell = ({ v, own, dp = 1 }) => {
    if (d(v) === null) return <td className="r muted">—</td>
    const diff = own === null || own === undefined ? null : v - own
    return <td className="r num">{v.toFixed(dp)}{diff !== null && Math.abs(diff) >= 0.05 && <small className={diff > 0 ? 'up' : 'down'}> {diff > 0 ? '▲' : '▼'}</small>}</td>
  }
  return (
    <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
      <table className="list ptable">
        <thead><tr><th>Parent</th><th className="r">Foals</th><th>Breed</th><th className="r">Avg GP</th><th className="r">Avg confo (VG)</th><th className="r">Avg health</th><th className="r">Best GP</th><th>Verdict</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.id === selected ? 'on' : ''} onClick={() => onPick(r.id)} style={{ cursor: 'pointer' }}>
              <td><span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><Photo horse={r.horse} /><b>{r.horse.name}</b> <span className={r.horse.gender === 'Mare' ? 'sx-f' : 'sx-m'}>{r.horse.gender === 'Mare' ? '♀' : '♂'}</span></span></td>
              <td className="r num"><b>{r.n}</b></td>
              <td><span className="dotk" style={{ background: breedColor(breeds, r.horse.breed) }} /> {r.horse.breed}</td>
              <Cell v={r.avgGp} own={r.horse.d.gp} />
              <Cell v={r.avgVg} own={r.ownVg} />
              <Cell v={r.avgH} own={r.ownH} />
              <td className="r num">{r.best?.d.gp ?? '—'}</td>
              <td><Verdict v={r.verdict} />{r.n >= 3 && <div><Why r={r} /></div>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted" style={{ fontSize: 12, padding: '0 14px 12px', margin: 0 }}>▲ ▼ = the foals' average compared with the parent's own score. Click a row to see its foals.</p>
    </div>
  )
}

// ---------- one pairing in full: both parents, every foal, and how the foals measure up
const sgn = (v, dp = 0) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(dp)}`)
const fmtCoi = (h) => (h.coi !== null && h.coi !== undefined && h.coi !== '' ? `${Number(h.coi).toFixed(2)}%` : '—')

function PairParent({ h, role }) {
  return (
    <div className="pm-parent">
      <div className="pm-ph"><Photo horse={h} className="pm-img" /><span className="pm-role">{role}</span></div>
      <Link to={`/horse/${h.id}`} className="pm-name">{h.name}</Link>
      <div className="muted pm-sub">{h.breed} · {h.d.age ?? '?'} yrs · {h.d.coat !== 'Not tested' ? h.d.coat : 'colour not tested'}</div>
      <div className="pm-tiles"><span><small>GP</small><b>{h.d.gp ?? '—'}</b></span><span><small>Very good</small><b>{h.d.vg}/12</b></span><span><small>Excellent</small><b>{h.d.exc}/6</b></span><span><small>COI</small><b>{fmtCoi(h)}</b></span></div>
      {h.d.genotype && <div className="pm-genes mono">{h.d.genotype}{h.d.carries ? <><br /><span className="muted">carries {h.d.carries}</span></> : null}</div>}
      <details className="pm-more">
        <summary>Conformation, health & GP stats</summary>
        <div className="pm-grades">
          {CONFO.map(([k, l]) => <div key={k}><span>{l}</span><Grade value={h.conformation?.[k]} /></div>)}
        </div>
        <div className="pm-grades">
          {HEALTH.map(([k, l]) => <div key={k}><span>{l}</span><Grade value={h.health?.[k]} /></div>)}
        </div>
        <div className="pm-grades">
          {GP_STATS.map(([k, l]) => <div key={k}><span>{l}</span><b>{h.gpStats?.[k] ?? '—'}</b></div>)}
        </div>
      </details>
    </div>
  )
}

function PairModal({ p, herd, onClose }) {
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = '' }
  }, [onClose])
  const pGp = p.sire.d.gp && p.dam.d.gp ? (p.sire.d.gp + p.dam.d.gp) / 2 : null
  const pVg = (p.sire.d.vg + p.dam.d.vg) / 2, pH = (p.sire.d.exc + p.dam.d.exc) / 2
  const foals = [...p.foals].sort((a, b) => (b.d.gp ?? 0) - (a.d.gp ?? 0))
  const beat = pGp === null ? 0 : foals.filter((f) => f.d.gp !== null && f.d.gp > pGp).length
  const others = (herd.kids.get(p.sire.id) || []).length - p.n
  return (
    <div className="dlg-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="pm" role="dialog" aria-modal="true" aria-label={`${p.sire.name} × ${p.dam.name}`}>
        <div className="pm-head">
          <div><small className="muted">PAIRING · {p.breed}</small><h2>{p.sire.name} <span className="muted">×</span> {p.dam.name}</h2></div>
          <span className="verdict" style={{ background: vcol(p.verdict) }}>{VICON[p.verdict] || '·'} {p.verdict}</span>
          <button className="btn small" onClick={onClose} aria-label="Close">Close ✕</button>
        </div>
        <div className="pm-body">
          <div className="pm-sum">
            <span><small>Foals</small><b>{p.n}</b></span>
            <span><small>Parents' avg GP</small><b>{pGp === null ? '—' : Math.round(pGp)}</b></span>
            <span><small>Foals' avg GP</small><b>{p.avgGp === null ? '—' : Math.round(p.avgGp)}</b><em className={p.avgGp !== null && pGp !== null ? (p.avgGp >= pGp ? 'up' : 'down') : ''}>{p.avgGp !== null && pGp !== null ? sgn(p.avgGp - pGp) : ''}</em></span>
            <span><small>Best foal</small><b>{p.best?.d.gp ?? '—'}</b></span>
            <span><small>Beat the parents</small><b>{beat} of {p.n}</b></span>
            <span><small>Avg VG (parents {pVg.toFixed(1)})</small><b>{p.avgVg === null ? '—' : p.avgVg.toFixed(1)}</b></span>
            <span><small>Avg health (parents {pH.toFixed(1)})</small><b>{p.avgH === null ? '—' : p.avgH.toFixed(1)}</b></span>
            <span><small>Roll ups / downs</small><b>{p.ups} / {p.downs}</b></span>
          </div>
          <div className="pm-parents">
            <PairParent h={p.sire} role="♂ Sire" />
            <div className="pm-x">×</div>
            <PairParent h={p.dam} role="♀ Dam" />
          </div>
          <h3 className="pm-h">Their foals <span className="muted">· {p.n}{others > 0 ? ` (the sire has ${others} more with other mares)` : ''}</span></h3>
          <div className="pm-foals">
            {foals.map((f) => {
              const d = f.d.gp !== null && pGp !== null ? f.d.gp - pGp : null
              return (
                <Link key={f.id} to={`/horse/${f.id}`} className="pm-foal">
                  <Photo horse={f} className="pm-fimg" />
                  {d !== null && <span className={`pp-delta ${d >= 0 ? 'up' : 'down'}`}>{d >= 0 ? '▲ ' : '▼ '}{sgn(d)}</span>}
                  <b>{f.name} <span className={f.gender === 'Mare' ? 'sx-f' : 'sx-m'}>{f.gender === 'Mare' ? '♀' : '♂'}</span></b>
                  <span className="muted pm-sub">{f.d.age ?? '?'} yrs · {f.d.coat !== 'Not tested' ? f.d.coat : 'not tested'}{f.stable && f.stable !== 'In My Stable' ? ` · ${f.stable}` : ''}</span>
                  <span className="pp-mini"><span>{f.d.gp ?? '—'} GP</span><span>{f.d.vg}/12 VG</span><span>{f.d.exc}/6 Exc</span>{f.roll === 'Roll Up' && <span className="up">▲ roll up</span>}{f.roll === 'Roll Down' && <span className="down">▼ roll down</span>}</span>
                </Link>
              )
            })}
          </div>
        </div>
        <div className="pm-foot">
          <Link className="btn" to={`/calculator?sire=${p.sire.id}&dam=${p.dam.id}`}>Open in calculator</Link>
          <Link className="btn" to={`/compare?h0=${p.sire.id}&h1=${p.dam.id}${foals[0] ? `&h2=${foals[0].id}` : ''}${foals[1] ? `&h3=${foals[1].id}` : ''}`}>Compare parents & best foals</Link>
          <button className="btn primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  )
}
