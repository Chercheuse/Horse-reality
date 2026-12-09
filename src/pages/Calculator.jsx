import { useMemo, useState } from 'react'
import Select from '../components/Select.jsx'
import { useRemembered } from '../lib/remember.js'
import { Link, useSearchParams } from 'react-router-dom'
import HorsePicker from '../components/HorsePicker.jsx'
import { Photo, Coi } from '../components/bits.jsx'
import { coatOdds, locusOdds, watchOuts, pairingNotes, flaxenFor } from '../lib/colour.js'
import { makeCoi, sharedAncestors } from '../lib/coi.js'
import { GENES } from '../lib/model.js'

const BREEDABLE = ['In My Stable', 'Outside stud', 'Vials in freezer']
// a gene "shows" when the horse has at least one non-n allele of it
const CARRY = { creamPearl: /^(CR|prl)$/, dun: /^D$/, champagne: /^CH$/, silver: /^Z$/, grey: /^G$/, frame: /^OLW$/, splash: /^SW1$/, rabicano: /^rab$/, lp: /^LP$/, patn1: /^PATN1$/ }
const hasGene = (h, k) => (h.genetics?.[k] || '').split('/').some((a) => CARRY[k].test(a.trim()))
const baseOf = (h) => { const g = h.genetics || {}; if (!g.extension) return ''; if (g.extension === 'e/e') return 'Chestnut'; return g.agouti === 'a/a' ? 'Black' : 'Bay' }

export default function Calculator({ herd }) {
  const [params, setParams] = useSearchParams()
  const sire = herd.byId.get(params.get('sire'))
  const dam = herd.byId.get(params.get('dam'))
  const set = (k, id) => { const p = new URLSearchParams(params); id ? p.set(k, id) : p.delete(k); setParams(p, { replace: true }) }
  const coi = useMemo(() => makeCoi(herd.byId), [herd.byId])

  const [f, setF] = useRemembered('calculator.filters', { breed: '', base: '', gene: '', minGp: '', where: '' })
  const upd = (k) => (e) => setF((o) => ({ ...o, [k]: e.target.value }))
  const fit = (h) => (!f.breed || h.breed === f.breed) && (!f.base || baseOf(h) === f.base) && (!f.gene || hasGene(h, f.gene))
    && (!f.minGp || (h.d.gp || 0) >= Number(f.minGp))
  const nFilters = Object.values(f).filter(Boolean).length
  const stallions = herd.list.filter((h) => h.gender === 'Stallion' && BREEDABLE.includes(h.stable) && (!f.where || h.stable === f.where) && (!dam || h.breed === dam.breed) && fit(h))
  const mares = herd.list.filter((h) => h.gender === 'Mare' && h.stable === 'In My Stable' && (!sire || h.breed === sire.breed) && fit(h))

  const both = sire && dam
  const sg = both && { ...sire.genetics, flaxen: flaxenFor(sire, herd.list).value }
  const dg = both && { ...dam.genetics, flaxen: flaxenFor(dam, herd.list).value }
  const coats = both ? coatOdds(sg, dg) : null
  const loci = both ? locusOdds(sg, dg) : null
  const warn = both ? watchOuts(sire, dam, herd.list) : []
  const notes = both ? pairingNotes(sire, dam, herd.byId) : []
  const foalCoi = both ? coi.pairing(sire.id, dam.id) : null
  const shared = both ? sharedAncestors(herd.byId, sire.id, dam.id).map((id) => herd.byId.get(id)) : []
  const past = both ? herd.list.filter((f) => f.sireId === sire.id && f.damId === dam.id) : []
  const one = !both ? sire || dam : null
  const partners = useMemo(() => {
    if (!one) return []
    const pool = one === sire ? mares : stallions
    return pool.map((h) => ({ h, avg: one.d.gp && h.d.gp ? Math.round((one.d.gp + h.d.gp) / 2) : null, c: one === sire ? coi.pairing(one.id, h.id) : coi.pairing(h.id, one.id) }))
      .sort((a, b) => (b.avg || 0) - (a.avg || 0)).slice(0, 12)
  }, [one, sire, mares, stallions, coi]) // eslint-disable-line

  return (
    <div>
      <div className="page-head"><div><h1>Breeding calculator</h1><p className="muted">Pick a sire and a dam. Odds follow Horse Reality's genetics; the foal's COI comes from the pedigrees you've recorded.</p></div></div>

      <div className="card calc-filters">
        <span className="cf-label">Narrow down</span>
        <Select value={f.breed} onChange={upd('breed')}><option value="">Any breed</option>{herd.lists.breeds.map((b) => <option key={b}>{b}</option>)}</Select>
        <Select value={f.base} onChange={upd('base')}><option value="">Any base colour</option>{['Bay', 'Black', 'Chestnut'].map((b) => <option key={b}>{b}</option>)}</Select>
        <Select value={f.gene} onChange={upd('gene')}><option value="">Any gene</option>{GENES.filter(([k]) => CARRY[k]).map(([k, l]) => <option key={k} value={k}>Has {l}</option>)}</Select>
        <Select value={f.minGp} onChange={upd('minGp')}><option value="">Any GP</option>{[950, 925, 900, 850, 800, 700].map((g) => <option key={g} value={g}>GP {g}+</option>)}</Select>
        <Select value={f.where} onChange={upd('where')}><option value="">Stallions: all</option>{BREEDABLE.map((w) => <option key={w} value={w}>{w === 'In My Stable' ? 'My stallions' : w}</option>)}</Select>
        <span className="muted cf-count">{stallions.length} stallions · {mares.length} mares</span>
        {nFilters > 0 && <button className="btn small" onClick={() => setF({ breed: '', base: '', gene: '', minGp: '', where: '' })}>Clear</button>}
      </div>

      <div className="calc-pair">
        {[['Sire', sire, stallions, 'sire', '♂'], ['Dam', dam, mares, 'dam', '♀']].map(([label, h, opts, key, sym], idx) => (
          <div className={`card calc-pick ${h ? 'picked' : ''}`} key={key}>
            <div className="calc-pick-head">
              <span className={`calc-step ${h ? 'done' : ''}`}>{h ? '✓' : idx + 1}</span>
              <h3 style={{ margin: 0 }}>{label} <span className="muted" style={{ fontWeight: 400 }}>{sym}</span></h3>
              {h && <button className="btn small" style={{ marginLeft: 'auto' }} onClick={() => set(key, null)}>Change</button>}
            </div>
            {h ? (
              <Link to={`/horse/${h.id}`} className="calc-chosen">
                <Photo horse={h} className="midphoto" />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{h.name}</div>
                  <div style={{ fontWeight: 600, marginTop: 2 }}>{h.d.coat}</div>
                  <div className="muted mono" style={{ fontSize: 12 }}>{h.d.genotype || 'Not colour-tested'}</div>
                  <div className="calc-stats">
                    <span><b>{h.d.gp ?? '—'}</b> GP</span><span><b>{h.d.vg}</b>/12 VG</span><span><b>{h.d.exc}</b>/6 Exc</span><span><b>{h.d.age != null ? Math.floor(h.d.age) : '?'}</b> yrs</span>
                  </div>
                </div>
              </Link>
            ) : (
              <>
                <HorsePicker horses={opts} value={null} onChange={(id) => set(key, id)} placeholder={`Search ${opts.length} ${key === 'sire' ? 'stallions' : 'mares'}…`} />
                <div className="muted" style={{ fontSize: 12, margin: '12px 0 6px' }}>…or tap one of the highest GP{(key === 'sire' ? dam : sire) ? ` ${(key === 'sire' ? dam : sire).breed}s` : ''}:</div>
                <div className="calc-quick">
                  {[...opts].sort((a, b) => (b.d.gp || 0) - (a.d.gp || 0)).slice(0, 8).map((o) => (
                    <button key={o.id} type="button" onClick={() => set(key, o.id)} title={o.name}>
                      <Photo horse={o} /><span>{o.name}</span><b>{o.d.gp ?? '—'}</b>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {!both ? (
        one ? (
          <div className="card" style={{ marginTop: 16 }}>
            <h2 style={{ marginBottom: 2 }}>Best partners for {one.name}</h2>
            <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Same breed, ranked by the parents' average GP. COI is worked out from the pedigrees in your book. Tap one to pair them.</p>
            <div className="calc-partners">
              {partners.map(({ h, avg, c }) => (
                <button key={h.id} type="button" className="calc-partner" onClick={() => set(one === sire ? 'dam' : 'sire', h.id)}>
                  <Photo horse={h} />
                  <span className="cp-name"><b>{h.name}</b><small className="muted">{h.d.coat}</small></span>
                  <span className="cp-num"><small className="muted">avg GP</small><b>{avg ?? '—'}</b></span>
                  <span className="cp-num"><small className="muted">foal COI</small><Coi calc={c} settings={herd.settings} /></span>
                </button>
              ))}
              {partners.length === 0 && <p className="muted">No {one === sire ? 'mares' : 'stallions'} of this breed in the book.</p>}
            </div>
          </div>
        ) : (
          <div className="card calc-how" style={{ marginTop: 16 }}>
            <div><span>1</span><b>Pick a sire</b><small className="muted">search, or tap a top stallion</small></div>
            <div><span>2</span><b>Pick a dam</b><small className="muted">only mares of the same breed show</small></div>
            <div><span>3</span><b>Read the foal</b><small className="muted">COI, coat odds, every gene, what to watch</small></div>
          </div>
        )
      ) : (
        <>
          {notes.length > 0 && <div className="warnbox" style={{ marginTop: 16 }}>{notes.map((n) => <div key={n}>⚠ {n}</div>)}</div>}
          <div className="tiles" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginTop: 16 }}>
            <div className="tile"><div className="label">Foal COI</div><div className="value" style={{ fontSize: 20 }}><Coi calc={foalCoi} settings={herd.settings} /></div><div className="sub">{shared.length ? `shares ${shared.length} ancestor${shared.length > 1 ? 's' : ''}` : 'no shared ancestors recorded'}</div></div>
            <div className="tile"><div className="label">Parents' average GP</div><div className="value">{sire.d.gp && dam.d.gp ? Math.round((sire.d.gp + dam.d.gp) / 2) : '—'}</div><div className="sub">sire {sire.d.gp ?? '—'} · dam {dam.d.gp ?? '—'}</div></div>
            <div className="tile"><div className="label">Parents' VG</div><div className="value">{sire.d.vg} + {dam.d.vg}</div><div className="sub">of 12 each</div></div>
            <div className="tile"><div className="label">Foals already</div><div className="value">{past.length}</div><div className="sub">{past.length ? `best ${Math.max(...past.map((f) => f.d.gp || 0))} GP` : 'first time together'}</div></div>
          </div>
          {shared.length > 0 && <p className="muted" style={{ marginTop: -6 }}>Shared ancestors: {shared.map((h, i) => <span key={h.id}>{i ? ', ' : ''}<Link to={`/horse/${h.id}`}>{h.name}</Link></span>)}</p>}

          <div className="grid g3" style={{ marginTop: 4 }}>
            <div className="card">
              <h2>Foal coat colour</h2>
              {!coats ? <p className="muted">One of this pair is not fully colour-tested. Fill in Extension, Agouti, Cream/Pearl, Dun, Champagne and Silver to get colour odds.</p> : (
                <div>
                  {coats.map((c) => (
                    <div key={c.coat} className="oddsrow">
                      <span>{c.coat}</span>
                      <span className="oddsbar"><span style={{ width: `${c.p * 100}%` }} /></span>
                      <span className="num">{fmtP(c.p)}</span>
                    </div>
                  ))}
                  <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>Base coat only — grey, frame, splash, rabicano and patterns are in the next column.</p>
                </div>
              )}
            </div>
            <div className="card">
              <h2>Every gene, every outcome</h2>
              {GENES.map(([k, label]) => (
                <div key={k} className="locus">
                  <div className="muted" style={{ fontSize: 12, fontWeight: 600 }}>{label}</div>
                  {loci[k] ? (
                    <div className="row" style={{ gap: 6 }}>{loci[k].map((o) => <span key={o.genotype} className="pill">{o.genotype} <b>{fmtP(o.p)}</b></span>)}</div>
                  ) : <span className="muted" style={{ fontSize: 12 }}>not tested on both</span>}
                </div>
              ))}
            </div>
            <div className="card">
              <h2>Watch out</h2>
              {warn.map((w) => (
                <p key={w.text} className={w.level === 'bad' ? 'warnbox' : w.level === 'good' ? 'okbox' : 'note'} style={{ margin: '0 0 8px' }}>
                  <span className={`status ${w.level === 'bad' ? 'st-bad' : w.level === 'good' ? 'st-good' : 'st-warn'}`} />{w.text}
                </p>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const fmtP = (p) => (p >= 0.1 ? `${Math.round(p * 100)}%` : `${(p * 100).toFixed(1)}%`)
