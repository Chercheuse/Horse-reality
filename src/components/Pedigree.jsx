import { Link } from 'react-router-dom'
import { ancestors, repeatedAncestors, pathLabel } from '../lib/coi.js'
import { Photo, gameSrc } from './bits.jsx'

// Four generations drawn like the game's pedigree panel (horse | parents |
// grandparents | great-grandparents), then every deeper ancestor that is
// actually known, in plain words. Ancestors that appear twice are marked:
// they are what makes a COI above zero.

function slot(byId, horse, path, byHr) {
  const found = walk(byId, horse, path)
  if (found.known && !found.outside) return found
  // not traceable through the herd book: use the game's own pedigree panel, read by the extension
  const g = horse.gamePedigree?.[path]
  if (g?.name) {
    const inBook = g.hrId && byHr?.get(String(g.hrId))
    if (inBook) return { known: true, horse: inBook }
    return { known: true, name: g.name, outside: true, imageUrl: g.imageUrl, hrId: g.hrId }
  }
  return found
}

function walk(byId, horse, path) {
  let h = horse
  for (let i = 0; i < path.length; i++) {
    const c = path[i]
    if (!h) return { known: false }
    const id = c === 'S' ? h.sireId : h.damId
    const name = c === 'S' ? h.sireName : h.damName
    // a parent known only by name: show it in its own slot, but nobody behind it is known
    if (!id) return name && i === path.length - 1 ? { known: true, name, outside: true } : { known: false }
    h = byId.get(id)
  }
  return h ? { known: true, horse: h } : { known: false }
}

function Box({ s, rel, repeated, tone }) {
  if (!s.known) return <div className="ped-box unknown"><div className="ped-txt"><b>Unknown</b><span className="rel">{rel}</span></div></div>
  if (s.outside) {
    const inner = <>{s.imageUrl ? <img className="thumb ped-pic ped-game" {...gameSrc(s.imageUrl, 'thumb')} alt="" loading="lazy" decoding="async" /> : <div className="thumb ped-pic" aria-hidden="true" />}<div className="ped-txt"><b>{s.name}</b><span className="rel">{rel} · not in your herd book{s.hrId ? ' · game ↗' : ''}</span></div></>
    return s.hrId ? <a className={`ped-box ${tone} outside`} href={`https://www.horsereality.com/horses/${s.hrId}/`} target="_blank" rel="noreferrer">{inner}</a> : <div className="ped-box">{inner}</div>
  }
  const h = s.horse
  const rep = repeated.has(h.id)
  return (
    <Link to={`/horse/${h.id}`} className={`ped-box ${tone} ${rep ? 'repeat' : ''}`} title={rep ? 'Appears more than once in this pedigree' : ''}>
      <Photo horse={h} className="thumb ped-pic" />
      <div className="ped-txt">
        <b>{rep && <span className="rep-mark">↻ </span>}{h.name}</b>
        <span className="meta">{[h.d?.gp ? `${h.d.gp} GP` : null, h.d ? `${h.d.vg}/12 VG` : null, h.d?.coat && h.d.coat !== 'Not tested' ? h.d.coat : null].filter(Boolean).join(' · ')}</span>
        <span className="rel">{rel}</span>
      </div>
    </Link>
  )
}

export default function Pedigree({ herd, horse }) {
  const { byId } = herd
  const byHr = new Map((herd.list || []).filter((h) => h.hrId).map((h) => [String(h.hrId), h]))
  const repeated = repeatedAncestors(byId, horse.id, 8)
  const col = (len) => {
    const paths = []
    const build = (p) => { if (p.length === len) { paths.push(p); return } build(p + 'S'); build(p + 'D') }
    build('')
    return paths
  }
  const all = ancestors(byId, horse.id, 8)
  const times = new Map()
  for (const a of all) times.set(a.id, (times.get(a.id) || 0) + 1)
  const deeper = all.filter((a) => a.path.length > 3)

  return (
    <div>
      <div className="ped-grid">
        <div className="ped-col self"><div className="ped-box me"><Photo horse={horse} className="thumb ped-pic" /><div className="ped-txt"><b>{horse.name}</b><span className="meta">{horse.breed} · {horse.gender}</span></div></div></div>
        {[1, 2, 3].map((len) => (
          <div className={`ped-col pg${len}`} key={len} style={{ gridTemplateRows: `repeat(${2 ** len}, 1fr)` }}>
            {col(len).map((p) => (
              <Box key={p} s={slot(byId, horse, p, byHr)} rel={pathLabel(p)} repeated={repeated} tone={p.endsWith('S') ? 'sire' : 'dam'} />
            ))}
          </div>
        ))}
      </div>
      {repeated.size > 0 && (
        <p className="warnbox" style={{ marginTop: 12 }}>
          ↻ <b>{repeated.size} ancestor{repeated.size > 1 ? 's' : ''} appear more than once</b> in this pedigree:{' '}
          {[...repeated].map((id) => byId.get(id)?.name).join(', ')}. That's where this horse's inbreeding comes from.
        </p>
      )}
      <h3 style={{ marginTop: 18 }}>Further back</h3>
      <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>Everyone older than the great-grandparents, sorted by the grandparent they come through.</p>
      {deeper.length > 0 && (
        <div className="further-key">
          <span className="fchip2 m">♂ Stallion</span>
          <span className="fchip2 f">♀ Mare</span>
          <span className="fchip2 repeat">↻ ×2 Appears more than once in this pedigree</span>
        </div>
      )}
      {deeper.length === 0 ? <p className="muted">None recorded beyond the great-grandparents.</p> : (
        <div className="further">
          {['SS', 'SD', 'DS', 'DD'].map((gp) => {
            const g = slot(byId, horse, gp, byHr)
            const mine = deeper.filter((a) => a.path.startsWith(gp)).sort((x, y) => x.path.length - y.path.length || x.path.localeCompare(y.path))
            if (!mine.length) return null
            const byGen = {}
            for (const a of mine) (byGen[a.path.length] ||= []).push(a)
            return (
              <div key={gp} className={`further-col ${gp[0] === 'S' ? 'sire' : 'dam'}`}>
                <div className="further-head">
                  <small>{gp[0] === 'S' ? "Sire's side" : "Dam's side"} · through {pathLabel(gp).toLowerCase()}</small>
                  <b>{g.horse?.name || g.name || 'Unknown'}</b>
                </div>
                {Object.entries(byGen).map(([len, list]) => (
                  <div key={len} className="further-gen">
                    <span className="further-label">{greatName(Number(len))}<em>{list.length} of {2 ** (len - 2)} known</em></span>
                    <div className="further-chips">
                      {list.map((a) => {
                        const h = byId.get(a.id)
                        return <Link key={a.path} to={`/horse/${a.id}`} className={`fchip2 ${a.path.endsWith('S') ? 'm' : 'f'} ${repeated.has(a.id) ? 'repeat' : ''}`} title={pathLabel(a.path)}>
                          <span className="fsex" aria-hidden="true">{a.path.endsWith('S') ? '♂' : '♀'}</span>
                          <span className="fname">{h?.name}</span>
                          {h?.d?.gp ? <small>{h.d.gp} GP</small> : null}
                          {repeated.has(a.id) ? <em className="ftimes" title={`Appears ${times.get(a.id)} times in this pedigree`}>↻ ×{times.get(a.id)}</em> : null}
                        </Link>
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** path length 4 = great-great-grandparent (generation 5), 5 = 3× great-grandparent … */
function greatName(len) {
  const n = len - 2
  return n === 2 ? 'Great-great-grandparents' : `${n}× great-grandparents`
}
