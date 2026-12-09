import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useRemembered } from '../lib/remember.js'
import Select from '../components/Select.jsx'
import { Photo } from '../components/bits.jsx'
import { Ring } from '../components/viz.jsx'
import { GENES } from '../lib/model.js'

// The sheet's Colour Tracker: every horse, every locus — plus what the herd
// carries, locus by locus. Click any genotype to narrow the table to it.

// The allele that "does something" at each locus. Two copies = solid chip,
// one copy = light chip, none = plain grey.
const TARGET = {
  extension: /^E$/, agouti: /^A/, creamPearl: /^(CR|prl)$/, dun: /^D$/, champagne: /^CH$/, silver: /^Z$/, grey: /^G$/,
  frame: /^OLW$/, splash: /^SW1$/, flaxen: /^f$/, rabicano: /^rab$/, lp: /^LP$/, patn1: /^PATN1$/, kit: /^(Rn|W\d+)$/,
}
const LOCUS_COL = {
  extension: 'var(--ext-col)', agouti: '#8a4b1f', creamPearl: '#d9a441', dun: '#b0874f', champagne: '#c9a15a', silver: '#7d8a96', grey: '#9aa4ad',
  frame: '#f47230', splash: '#257de0', flaxen: '#e6c36a', rabicano: '#6a4ce2', lp: '#ee7fac', patn1: '#ec4647', kit: '#8e6c8a',
}
const SHORT = { extension: 'Ext', agouti: 'Agouti', creamPearl: 'Cream', dun: 'Dun', champagne: 'Champ', silver: 'Silver', grey: 'Grey', frame: 'Frame', splash: 'Splash', flaxen: 'Flax', rabicano: 'Rab', lp: 'LP', patn1: 'PATN1', kit: 'KIT' }
const GROUPS = [['Base colour, grey & flaxen', [['extension'], ['agouti'], ['grey'], ['flaxen']]], ['Dilutions', [['creamPearl'], ['dun'], ['champagne'], ['silver']]], ['White & patterns', [['frame'], ['splash'], ['rabicano'], ['lp', 'patn1'], ['kit']]]]
const copies = (k, gt) => (gt ? gt.split('/').filter((a) => TARGET[k]?.test(a)).length : null)
const MEANS = {
  extension: 'E = black can show · e/e = chestnut base', agouti: 'A/A+/At = bay family · a/a = black', creamPearl: 'CR = cream dilute · prl = pearl',
  dun: 'D = dun (stripe, dilute) · nd1/nd2 = not dun', champagne: 'CH = champagne', silver: 'Z = silver (shows on black)', grey: 'G = greys out with age',
  frame: 'OLW = frame overo — OLW/OLW is lethal', splash: 'SW1 = splashed white', flaxen: 'Hidden — the lab can’t test it. f/f = flaxen mane on chestnut', rabicano: 'rab = rabicano roaning',
  lp: 'LP = appaloosa (leopard complex)', patn1: 'PATN1 = how much white pattern LP shows', kit: 'Rn = roan · W10, W20… = white spotting',
}

function Gt({ k, gt, onClick, on }) {
  if (!gt) return <span className="gt none">·</span>
  const c = copies(k, gt)
  const col = LOCUS_COL[k]
  const style = c === 2 ? { background: col, color: k === 'extension' ? 'var(--ext-on)' : '#fff', borderColor: col } : c === 1 ? { background: `color-mix(in srgb, ${col} 18%, transparent)`, color: 'var(--ink)', borderColor: col } : {}
  const Tag = onClick ? 'button' : 'span' // never a button inside a button
  return <Tag {...(onClick ? { type: 'button', onClick } : {})} className={`gt ${c === 0 ? 'zero' : ''} ${on ? 'on' : ''}`} style={style} title={`${gt}: ${c === 2 ? 'two copies' : c === 1 ? 'one copy (carries)' : 'none'}`}>{gt}</Tag>
}

export default function Colours({ herd }) {
  const [params, setParams] = useSearchParams()
  const geneRail = useRef(null)
  const [breed, setBreed] = useRemembered('colours.breed', '')
  const [scope, setScope] = useRemembered('colours.scope', 'stable')
  const [q, setQ] = useRemembered('colours.q', '')
  const [sort, setSort] = useRemembered('colours.sort', 'name')
  const [sex, setSex] = useRemembered('colours.sex', '')
  const [carry, setCarry] = useRemembered('colours.carry', '')
  const [testedOnly, setTestedOnly] = useRemembered('colours.testedOnly', '')
  const [showAllCoats, setShowAllCoats] = useRemembered('colours.showAllCoats', false)
  const coat = params.get('coat') || ''
  const want = useMemo(() => Object.fromEntries(GENES.map(([k]) => [k, params.get(k)]).filter(([, v]) => v)), [params])
  const set = (k, v) => { const p = new URLSearchParams(params); v && p.get(k) !== v ? p.set(k, v) : p.delete(k); setParams(p, { replace: true }) }
  const clearAll = () => setParams({}, { replace: true })

  const base = herd.list.filter((h) => (!breed || h.breed === breed) && (scope === 'all' || h.stable === 'In My Stable'))
  const tested = base.filter((h) => GENES.some(([k]) => h.genetics?.[k]))
  const rows = base
    .filter((h) => (!coat || (h.d.coat || 'Not tested') === coat) && Object.entries(want).every(([k, v]) => h.genetics?.[k] === v) && (!q || h.name.toLowerCase().includes(q.toLowerCase())))
    .filter((h) => (!sex || h.gender === sex) && (!carry || (h.d.carries || '').split(', ').includes(carry)))
    .filter((h) => !testedOnly || (testedOnly === 'yes' ? h.d.coat && h.d.coat !== 'Not tested' : !h.d.coat || h.d.coat === 'Not tested'))
    .sort(sort === 'coat' ? (a, b) => (a.d.coat || 'zz').localeCompare(b.d.coat || 'zz') || a.name.localeCompare(b.name)
      : sort === 'gen' ? (a, b) => (b.d.gen ?? 0) - (a.d.gen ?? 0) || a.name.localeCompare(b.name)
        : (a, b) => a.name.localeCompare(b.name))

  const coats = {}
  for (const h of tested) coats[h.d.coat || 'Not tested'] = (coats[h.d.coat || 'Not tested'] || 0) + 1
  const coatList = Object.entries(coats).sort((a, b) => b[1] - a[1])
  const partial = tested.filter((h) => !h.d.coat || h.d.coat === 'Not tested')
  const untestedList = base.filter((h) => !GENES.some(([k]) => h.genetics?.[k])).sort((a, b) => (b.d.gp || 0) - (a.d.gp || 0))
  // group every tested coat under its base colour, so nothing hides as "rarer"
  const famOf = (h) => { const g = h.genetics || {}; if (!g.extension) return 'Other'; if (g.extension === 'e/e') return 'Chestnut'; return g.agouti === 'a/a' ? 'Black' : 'Bay' }
  const families = [['Bay', '#9a6b4b'], ['Black', '#4a4a50'], ['Chestnut', '#c07a52'], ['Other', '#a8a8ad']].map(([name, swatch]) => {
    const m = new Map()
    for (const h of tested) if (famOf(h) === name && h.d.coat && h.d.coat !== 'Not tested') { if (!m.has(h.d.coat)) m.set(h.d.coat, []); m.get(h.d.coat).push(h) }
    const list = [...m.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    return { name, swatch, coats: list, n: list.reduce((t, [, l]) => t + l.length, 0) }
  })
  const loci = GENES.map(([k, label]) => {
    const m = {}
    for (const h of tested) { const g = h.genetics?.[k]; if (g) m[g] = (m[g] || 0) + 1 }
    const list = Object.entries(m).sort((a, b) => (copies(k, b[0]) - copies(k, a[0])) || b[1] - a[1])
    const n = list.reduce((s, [, c]) => s + c, 0)
    return { k, label, list, n }
  })
  const active = Object.keys(want).length + (coat ? 1 : 0)
  const carryList = [...new Set(base.flatMap((h) => (h.d.carries ? h.d.carries.split(', ') : [])))].sort()
  const allCoats = Object.keys(coats).filter((c) => c !== 'Not tested').sort()
  // only the gene columns some horse in the list actually has a result for
  const cols = GENES.filter(([k]) => rows.some((h) => h.genetics?.[k]))
  const showExtra = rows.some((h) => h.d.pattern || h.shade || h.markings)
  const clearEverything = () => { clearAll(); setSex(''); setCarry(''); setTestedOnly(''); setQ('') }
  const anyFilter = active + (sex ? 1 : 0) + (carry ? 1 : 0) + (testedOnly ? 1 : 0) + (q ? 1 : 0)

  return (
    <div>
      <div className="page-head">
        <div><h1>Colours</h1><p className="muted">Every horse, every colour gene. Click any coat or genotype to see only the horses that have it.</p></div>
        <div className="row">
          <Select value={breed} onChange={(e) => setBreed(e.target.value)}><option value="">All breeds</option>{herd.lists.breeds.map((b) => <option key={b}>{b}</option>)}</Select>
          <Select value={scope} onChange={(e) => setScope(e.target.value)}><option value="stable">In my stable</option><option value="all">Everyone in the book</option></Select>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,2fr) minmax(0,1fr)', alignItems: 'stretch' }}>
        <div className="card">
          <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
            <h3 style={{ margin: 0 }}>Coat colours</h3>
            <span className="muted" style={{ fontSize: 13 }}>{coatList.filter(([c]) => c !== 'Not tested').length} different coats on {tested.length} tested horses · grouped by base colour · click a coat to filter</span>
          </div>
          <div className="fam-bar" role="img" aria-label={families.map((f) => `${f.name} ${f.n}`).join(', ')}>
            {families.filter((f) => f.n).map((f) => <i key={f.name} style={{ flex: f.n, background: f.swatch }} title={`${f.name}: ${f.n}`} />)}
          </div>
          <div className="fam-cols">
            {families.filter((f) => f.n).map((f) => (
              <div key={f.name} className="fam-col">
                <div className="fam-head"><i style={{ background: f.swatch }} /><b>{f.name}</b><span className="muted">{f.n} horses · {f.coats.length} coats</span></div>
                <div className="fam-list">
                  {f.coats.slice(0, showAllCoats ? undefined : 12).map(([c, list]) => (
                    <button key={c} type="button" className={`fam-coat ${coat === c ? 'on' : ''} ${coat && coat !== c ? 'dim' : ''}`} onClick={() => set('coat', c)} title={c}>
                      <span className="fam-pics">{list.slice(0, 3).map((h) => <Photo key={h.id} horse={h} />)}</span>
                      <span className="fam-name">{c}</span>
                      <b>{list.length}</b>
                    </button>
                  ))}
                  {!showAllCoats && f.coats.length > 12 && <button type="button" className="fam-more" onClick={() => setShowAllCoats(true)}>+ {f.coats.length - 12} more {f.name.toLowerCase()} coats</button>}
                </div>
              </div>
            ))}
          </div>
          <div className="fam-foot">
            {partial.length > 0 && <button type="button" className="fam-more" onClick={() => set('coat', 'Not tested')}>{partial.length} horse{partial.length > 1 ? 's have' : ' has'} only part of a colour test (a base gene missing), so no coat name yet</button>}
            {families.some((x) => x.coats.length > 12) && <button type="button" className="btn small" style={{ marginLeft: 'auto' }} onClick={() => setShowAllCoats((v) => !v)}>{showAllCoats ? 'Show fewer' : `Show all ${coatList.filter(([c]) => c !== 'Not tested').length} coats`}</button>}
          </div>
        </div>
        <div className="col-side">
        <div className="card" style={{ textAlign: 'center' }}>
          <h3 style={{ textAlign: 'left' }}>Colour-tested</h3>
          <Ring value={tested.length} total={base.length} label="tested" size={130} />
          <p className="muted" style={{ fontSize: 13 }}><b>{tested.length}</b> of {base.length} horses have their colour test in the book. {base.length - tested.length > 0 && <>The other {base.length - tested.length} show as “Not tested”.</>}</p>
          <div className="gtkey">
            <span><Gt k="splash" gt="SW1/SW1" /> two copies</span>
            <span><Gt k="splash" gt="SW1/n" /> carries one</span>
            <span><Gt k="splash" gt="n/n" /> none</span>
          </div>
        </div>
          <div className="card untested">
            <div className="row" style={{ alignItems: 'baseline' }}>
              <h3 style={{ margin: 0, flex: 1 }}>Waiting for a colour test</h3>
              <span className="muted" style={{ fontSize: 12 }}>{untestedList.length}</span>
            </div>
            <p className="muted" style={{ fontSize: 12.5, margin: '4px 0 8px' }}>Highest GP first, so the horses that matter most get tested first. Click one to open it.</p>
            {untestedList.length === 0 ? <div className="okbox">Every horse here is colour-tested.</div> : (
              <div className="untested-list">
                {untestedList.map((h) => (
                  <Link key={h.id} to={`/horse/${h.id}`} className="ut-row">
                    <Photo horse={h} />
                    <span className="ut-name"><b>{h.name}</b><small className="muted">{h.breed || '—'} · {h.gender === 'Mare' ? '♀' : '♂'}{h.d.age != null ? ` · ${Math.floor(h.d.age)} yrs` : ''}</small></span>
                    {h.hrId ? <button type="button" className="ut-game" onClick={(e) => { e.preventDefault(); e.stopPropagation(); window.open(h.url || `https://www.horsereality.com/horses/${h.hrId}/`, '_blank', 'noopener') }} title="Open in Horse Reality: with the herd book extension on, its lab results come in to Import">game ↗</button> : <span />}
                    <span className="ut-gp"><b>{h.d.gp ?? '—'}</b><small className="muted">GP</small></span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <h2 className="section-title">Gene by gene</h2>
      <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>How many colour-tested horses have each result. Darker = two copies, lighter = carries one, grey = none. Click a row to list those horses below.</p>
      <div className="gene-carousel-wrap">
        <button type="button" className="gcar-btn prev" aria-label="Scroll back" onClick={() => geneRail.current?.scrollBy({ left: -geneRail.current.clientWidth * 0.9, behavior: 'smooth' })}>‹</button>
        <div className="gene-carousel" ref={geneRail}>
          {GROUPS.flatMap(([title, keys]) => keys.map((ks) => (
              <div key={ks[0]} className={`card gene-card ${ks.some((k) => want[k]) ? 'on' : ''}`} style={{ '--lc': LOCUS_COL[ks[0]] }}>
                <div className="gc-group">{title}</div>
                {ks.map((k, j) => {
                  const { label, list, n } = loci.find((l) => l.k === k)
                  const max = Math.max(1, ...list.map(([, c]) => c))
                  return (
                    <div key={k} className={j ? 'gc-sub' : ''}>
                      <div className="gc-head"><b>{label}</b><span>{n ? `${n} tested` : 'none tested'}</span></div>
                      <p className="gc-means">{MEANS[k]}</p>
                      <div className="gc-rows">
                        {list.map(([g, c]) => {
                          const cp = copies(k, g)
                          return (
                            <button type="button" key={g} className={`gc-row ${want[k] === g ? 'on' : ''}`} onClick={() => set(k, g)} title={`${label} ${g}: ${c} horses — click to list them`}>
                              <Gt k={k} gt={g} />
                              <span className="gc-track"><i style={{ width: `${(c / max) * 100}%`, background: cp === 2 ? LOCUS_COL[k] : cp === 1 ? `color-mix(in srgb, ${LOCUS_COL[k]} 55%, transparent)` : 'var(--gt-none)' }} /></span>
                              <b>{c}</b>
                            </button>
                          )
                        })}
                        {!list.length && <span className="muted" style={{ fontSize: 12.5 }}>Nobody tested for this yet.</span>}
                      </div>
                    </div>
                  )
                })}
              </div>
          )))}
        </div>
        <button type="button" className="gcar-btn next" aria-label="Scroll on" onClick={() => geneRail.current?.scrollBy({ left: geneRail.current.clientWidth * 0.9, behavior: 'smooth' })}>›</button>
      </div>

      <h2 className="section-title">The whole herd</h2>
      <div className="card cfilters">
        <div className="cf-row">
          <input type="search" placeholder="Find a horse…" value={q} onChange={(e) => setQ(e.target.value)} />
          <label><span>Sex</span><Select value={sex} onChange={(e) => setSex(e.target.value)}><option value="">Stallions & mares</option><option value="Stallion">Stallions</option><option value="Mare">Mares</option></Select></label>
          <label><span>Coat colour</span><Select value={coat} onChange={(e) => { const p = new URLSearchParams(params); e.target.value ? p.set('coat', e.target.value) : p.delete('coat'); setParams(p, { replace: true }) }}><option value="">Any coat</option>{allCoats.map((c) => <option key={c} value={c}>{c}</option>)}<option value="Not tested">Not tested</option></Select></label>
          <label><span>Carries</span><Select value={carry} onChange={(e) => setCarry(e.target.value)}><option value="">Anything</option>{carryList.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</Select></label>
          <label><span>Colour test</span><Select value={testedOnly} onChange={(e) => setTestedOnly(e.target.value)}><option value="">Tested or not</option><option value="yes">Tested</option><option value="no">Not tested yet</option></Select></label>
          <label><span>Sort</span><Select value={sort} onChange={(e) => setSort(e.target.value)}><option value="name">Name A to Z</option><option value="coat">By coat colour</option><option value="gen">Newest generation first</option></Select></label>
        </div>
        {(Object.keys(want).length > 0 || anyFilter > 0) && (
          <div className="cf-row cf-active">
            {Object.entries(want).map(([k, v]) => <button key={k} className="fchip" onClick={() => set(k, v)}>{GENES.find(([g]) => g === k)[1]}: {v} ✕</button>)}
            {anyFilter > 0 && <button className="btn small" onClick={clearEverything}>Clear all filters</button>}
          </div>
        )}
        <p className="muted cf-hint">Tip: click any gene chip in the table to show only horses with that result.</p>
      </div>
      <p className="muted" style={{ margin: '4px 2px 8px', fontWeight: 600 }}>{rows.length} horse{rows.length === 1 ? '' : 's'}</p>
      <div className="card" style={{ padding: 0 }}>
        <div className="ctrack">
          <table className="list ctable">
            <thead><tr><th className="stick">Horse</th><th>Coat colour</th>{cols.map(([k, l]) => <th key={k} className="c g" title={l}>{SHORT[k]}</th>)}{showExtra && <th>Pattern · shade · markings</th>}</tr></thead>
            <tbody>
              {rows.map((h) => (
                <tr key={h.id}>
                  <td className="stick"><Link to={`/horse/${h.id}`} className="chorse" title={h.name}><Photo horse={h} /><span className="chorse-txt"><b>{h.name}</b><small><span className={h.gender === 'Mare' ? 'sx-f' : 'sx-m'}>{h.gender === 'Mare' ? '♀ Mare' : '♂ Stallion'}</span>{h.d.gen != null ? ` · Gen ${h.d.gen}` : ''}</small></span></Link></td>
                  <td className="coatcell" title={`${h.d.coat || 'Not tested'}${h.d.carries ? `\ncarries ${h.d.carries}` : ''}`}><b className={!h.d.coat || h.d.coat === 'Not tested' ? 'muted' : ''}>{h.d.coat || 'Not tested'}</b><small>{h.d.carries ? `carries ${h.d.carries}` : '\u00a0'}</small></td>
                  {cols.map(([k]) => <td key={k} className="c"><Gt k={k} gt={h.genetics?.[k]} on={want[k] && want[k] === h.genetics?.[k]} onClick={() => set(k, h.genetics?.[k])} /></td>)}
                  {showExtra && <td className="extracell" title={[h.d.pattern, h.shade, h.markings].filter(Boolean).join(' · ')}>{[h.d.pattern, h.shade, h.markings].filter(Boolean).join(' · ') || <span className="muted">—</span>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <div className="emptybox"><span>◐</span>No horse matches. <button className="btn small" onClick={clearEverything}>Clear the filters</button></div>}
        </div>
      </div>
    </div>
  )
}
