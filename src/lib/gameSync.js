// Horses captured by the Herd Book browser extension (extension/ folder) →
// a reviewable plan of changes, in the same shape the Import page already
// shows for HRToolkit files. Nothing is written here.
//
// A captured horse ("record") is plain text read off the game's horse page:
// { hrId, url, name, gender, breed, owner, ownerRanch, breeder, breederRanch,
//   dob: '30 Apr 2026', coi: '10.33%', gpTotal, gp: { Acceleration: '89', … },
//   confo: { Walk: 'Very good', … }, health: { Fertility: 'Average', … },
//   show: { confoHigh, confoLow, btHigh, btLow }, genes: { Extension: 'E / E', … },
//   sire: { hrId, name }, dam: { hrId, name }, imageUrl, capturedAt }

import { CONFO, HEALTH, GP_STATS, GENES, GENE_OPTS } from './model.js'

const num = (v) => {
  if (v === undefined || v === null) return null
  const s = String(v).replace(/[%,\s]/g, '')
  return s === '' || isNaN(Number(s)) ? null : Number(s)
}
const str = (v) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim())
const lower = (s) => String(s).toLowerCase()

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** "30 Apr 2026" -> "2026-04-30" */
const maxOf = (...v) => { const n = v.filter((x) => x !== null && x !== undefined); return n.length ? Math.max(...n) : null }

export function gameDate(s) {
  const m = /^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})$/.exec(str(s) || '')
  if (!m) return null
  const mo = MONTHS.indexOf(lower(m[2]))
  return mo < 0 ? null : `${m[3]}-${String(mo + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`
}

// the game's lab row name -> herd book locus
const LOCUS = {
  extension: 'extension', agouti: 'agouti', grey: 'grey', creampearl: 'creamPearl', dun: 'dun',
  champagne: 'champagne', silver: 'silver', frame: 'frame', mitf: 'splash', sw1: 'splash',
  lp: 'lp', leopard: 'lp', patn1: 'patn1', flaxen: 'flaxen', rabicano: 'rabicano', kit: 'kit',
}
/** "E / e" on the Extension row -> "E/e" exactly as the herd book spells it, or null. */
export function geneFromLab(locus, text) {
  const opts = GENE_OPTS[locus]
  const t = str(text)
  if (!opts || !t) return null
  const [a, b] = t.split('/').map((x) => x.trim())
  if (!a || !b || /\?|-|–/.test(a + b)) return null
  if (locus === 'kit') return opts.find((o) => o === `${a}/${b}` || o === `${b}/${a}`) || `${a}/${b}` // open allele list: keep the lab's text
  for (const o of opts) {
    const [x, y] = o.split('/')
    if ((lower(x) === lower(a) && lower(y) === lower(b)) || (lower(x) === lower(b) && lower(y) === lower(a))) {
      // case matters for some loci (E/e, CH/ch): compare exactly first, then fall back
      if ((x === a && y === b) || (x === b && y === a)) return o
    }
  }
  // exact-case miss: accept a case-insensitive match only when it is unambiguous
  const loose = opts.filter((o) => { const [x, y] = o.split('/'); return (lower(x) === lower(a) && lower(y) === lower(b)) || (lower(x) === lower(b) && lower(y) === lower(a)) })
  return loose.length === 1 ? loose[0] : null
}

const CONFO_LABEL = { frontLegs: 'Frontlegs' }
const GRADES = ['Very good', 'G+', 'Good', 'Average', 'Below average', 'Poor', 'Excellent', 'Fair']
const grade = (v) => GRADES.find((g) => lower(g) === lower(str(v) || '')) || null

/** "Quarter Horse" -> "Quarter" when that's the herd book's name. */
function mapBreed(b, breeds) {
  b = str(b)
  if (!b) return null
  return breeds.find((x) => lower(x) === lower(b)) || breeds.find((x) => lower(x) === lower(b.replace(/\s+horse$/i, ''))) || b.replace(/\s+horse$/i, '')
}

/** One captured record -> herd-book fields. */
export function readGameHorse(rec, breeds = []) {
  const conformation = {}, health = {}, gpStats = {}, genetics = {}
  for (const [k, label] of CONFO) { const g = grade(rec.confo?.[CONFO_LABEL[k] || label] ?? rec.confo?.[label]); if (g) conformation[k] = g }
  for (const [k, label] of HEALTH) { const g = grade(rec.health?.[label]); if (g) health[k] = g }
  for (const [k, label] of GP_STATS) { const v = num(rec.gp?.[label]); if (v !== null) gpStats[k] = v }
  for (const [row, text] of Object.entries(rec.genes || {})) {
    const locus = LOCUS[lower(row).replace(/[^a-z0-9]/g, '')]
    const g = locus && geneFromLab(locus, text)
    if (g) genetics[locus] = g
  }
  const coi = /n\/a|calculating/i.test(rec.coi || '') ? null : num(/([\d.]+)\s*%?/.exec(rec.coi || '')?.[1])
  return {
    hrId: str(rec.hrId), name: str(rec.name), url: str(rec.url),
    breed: mapBreed(rec.breed, breeds), gender: /mare|female/i.test(rec.gender || '') ? 'Mare' : /stallion|gelding|male/i.test(rec.gender || '') ? 'Stallion' : null,
    birthdate: gameDate(rec.dob), coi, gpTotal: num(rec.gpTotal),
    owner: str(rec.owner), breeder: str(rec.breeder),
    showConfoBest: maxOf(num(rec.show?.confoHigh), num(rec.shows?.best)), showConfoLow: num(rec.show?.confoLow),
    showCompBest: num(rec.comp?.best), showCompLow: num(rec.comp?.low),
    conformation, health, gpStats, genetics,
    sire: rec.sire?.name ? { hrId: str(rec.sire.hrId), name: str(rec.sire.name) } : null,
    dam: rec.dam?.name ? { hrId: str(rec.dam.hrId), name: str(rec.dam.name) } : null,
    imageUrl: str(rec.imageUrl), capturedAt: rec.capturedAt || null,
    disciplines: rec.disciplines && Object.keys(rec.disciplines).length ? rec.disciplines : null,
    passport: passportOf(rec),
    pedTree: rec.pedTree && Object.keys(rec.pedTree).length ? rec.pedTree : null,
    scores: rec.scores && (rec.scores.bt || rec.scores.confo) ? { bt: rec.scores.bt || null, confo: rec.scores.confo || null } : null,
    achievements: rec.achievements && Object.values(rec.achievements).some((v) => v > 0) ? rec.achievements : null,
  }
}

// the Info tab's passport facts, when the page gave any
function passportOf(rec) {
  const out = {}
  for (const k of ['tagline', 'height', 'registry', 'location', 'training', 'predicates']) { const v = str(rec[k]); if (v && !/undefined|^[-–]$/.test(v)) out[k] = v }
  return Object.keys(out).length ? out : null
}

// current show scores plus the all-time high and low the herd book has seen across imports
export function mergeScores(prev, cur) {
  if (!cur) return prev || null
  const a = prev?.allTime || {}
  const hi = (x, y) => (x == null ? y ?? null : y == null ? x : Math.max(x, y))
  const lo = (x, y) => (x == null ? y ?? null : y == null ? x : Math.min(x, y))
  return {
    bt: cur.bt, confo: cur.confo,
    allTime: { confoHigh: hi(a.confoHigh, cur.confo?.high), confoLow: lo(a.confoLow, cur.confo?.low), btHigh: hi(a.btHigh, cur.bt?.high), btLow: lo(a.btLow, cur.bt?.low) },
  }
}

const same = (a, b) => (a ?? null) === (b ?? null) || (a !== null && a !== undefined && b !== null && b !== undefined && Number(a) === Number(b) && !isNaN(Number(a)))

/**
 * Compare captured horses with the herd.
 * Returns { source: 'game', matched: [{ id, name, row, changes }], added: [row], ownedNames, warnings }
 */
export function planGame(records, horses, lists = {}, player = null) {
  const byHr = new Map(horses.filter((h) => h.hrId).map((h) => [String(h.hrId), h]))
  const byName = new Map(horses.map((h) => [h.name, h]))
  const find = (p) => p && ((p.hrId && byHr.get(p.hrId)) || byName.get(p.name))
  const matched = [], added = [], warnings = []
  for (const rec of records) {
    if (rec.kind === 'photos') continue // a bundle of pictures only: used by the photo pass below
    const r = readGameHorse(rec, lists.breeds || [])
    if (!r.name) continue
    r.owned = player ? lower(r.owner || '') === lower(player) : null
    // bookName: the name she uses in Herd Book, when it differs from the game's (set when the game id came from her sheet)
    const h = (r.hrId && byHr.get(r.hrId)) || byName.get(r.name) || (rec.bookName && byName.get(rec.bookName))
    if (!h) { added.push(r); continue }
    const changes = []
    const add = (field, label, from, to) => { if (to !== null && to !== undefined && !same(from, to)) changes.push({ field, label, from: from ?? null, to }) }
    if (!h.hrId && r.hrId) add('hrId', 'Game ID', h.hrId, r.hrId)
    if (r.name !== h.name) add('name', 'Name (changed in game)', h.name, r.name)
    if (r.url && !h.url) add('url', 'Game link', h.url, r.url)
    if (r.imageUrl && !h.imageUrl) { add('imageUrl', 'Photo', null, r.imageUrl); changes[changes.length - 1].show = 'photo from the game' }
    if (!h.breed) add('breed', 'Breed', h.breed, r.breed)
    if (!h.gender) add('gender', 'Gender', h.gender, r.gender)
    add('birthdate', 'Birth date', h.birthdate, r.birthdate)
    add('coi', 'COI %', h.coi, r.coi)
    if (r.showConfoBest !== null && (h.showConfoBest ?? -1) < r.showConfoBest) add('showConfoBest', 'Best confo show', h.showConfoBest, r.showConfoBest)
    if (r.showCompBest != null && (h.showCompBest ?? -1) < r.showCompBest) add('showCompBest', 'Best competition', h.showCompBest, r.showCompBest)
    for (const [k, label] of CONFO) if (r.conformation[k]) add(`conformation.${k}`, label, h.conformation?.[k], r.conformation[k])
    for (const [k, label] of HEALTH) if (r.health[k]) add(`health.${k}`, label, h.health?.[k], r.health[k])
    for (const [k, label] of GP_STATS) if (r.gpStats[k] !== undefined) add(`gpStats.${k}`, `GP · ${label}`, h.gpStats?.[k], r.gpStats[k])
    if (r.disciplines && JSON.stringify(r.disciplines) !== JSON.stringify(h.disciplines || null)) {
      add('disciplines', 'Discipline scores', h.disciplines ? 'older scores' : null, r.disciplines)
      changes[changes.length - 1].show = Object.entries(r.disciplines).map(([d, v]) => `${d} ${v.score}`).join(' · ')
    }
    const J = (v) => JSON.stringify(v ?? null)
    if (r.passport && J(r.passport) !== J(h.passport)) {
      add('passport', 'Passport (height, tagline, training…)', h.passport ? 'older' : null, r.passport)
      changes[changes.length - 1].show = Object.values(r.passport).join(' · ')
    }
    if (r.pedTree && J(r.pedTree) !== J(h.gamePedigree)) {
      add('gamePedigree', 'Pedigree from the game', h.gamePedigree ? 'older' : null, r.pedTree)
      changes[changes.length - 1].show = `${Object.keys(r.pedTree).length} ancestors with pictures`
    }
    if (r.scores) {
      const sc = mergeScores(h.scores, r.scores)
      if (J(sc) !== J(h.scores)) {
        add('scores', 'Show scores (BT, Confo)', h.scores ? 'older' : null, sc)
        changes[changes.length - 1].show = [sc.confo && `Confo ${sc.confo.high ?? '—'} / ${sc.confo.low ?? '—'}`, sc.bt && `BT ${sc.bt.high ?? '—'} / ${sc.bt.low ?? '—'}`].filter(Boolean).join(' · ')
      }
    }
    if (r.achievements && J(r.achievements) !== J(h.achievements)) {
      add('achievements', 'Show prizes', h.achievements ? 'older' : null, r.achievements)
      changes[changes.length - 1].show = Object.entries(r.achievements).filter(([, v]) => v).map(([k, v]) => `${v}× ${k}`).join(' · ')
    }
    for (const [k, g] of Object.entries(r.genetics)) add(`genetics.${k}`, `Gene · ${GENES.find(([x]) => x === k)?.[1] || k}`, h.genetics?.[k], g)
    // parents: link to a horse in the book when we can, otherwise keep the name as text
    for (const which of ['sire', 'dam']) {
      const p = r[which]
      if (!p || h[`${which}Id`]) continue
      const inBook = find(p)
      if (inBook) add(`${which}Id`, which === 'sire' ? 'Sire' : 'Dam', h[`${which}Name`], inBook.id)
      else add(`${which}Name`, which === 'sire' ? 'Sire (not in book)' : 'Dam (not in book)', h[`${which}Name`], p.name)
    }
    if (player && r.owner && lower(r.owner) !== lower(player) && h.stable === 'In My Stable') {
      warnings.push(`${h.name}: the game says the owner is ${r.owner} — sold? Change its stable by hand if so.`)
    }
    // show a parent link by name in the review, not by id
    for (const c of changes) if (c.field === 'sireId' || c.field === 'damId') c.show = horses.find((x) => x.id === c.to)?.name
    matched.push({ id: h.id, name: h.name, row: r, changes })
  }
  // ancestors seen in each page's pedigree panel: give book horses with no parents their sire and dam
  const entryOf = new Map(matched.map((m) => [m.id, m]))
  const extra = (h) => {
    if (!entryOf.has(h.id)) { const m = { id: h.id, name: h.name, row: { photoOnly: true }, changes: [] }; matched.push(m); entryOf.set(h.id, m) }
    return entryOf.get(h.id)
  }
  for (const rec of records) for (const a of rec.pedigree || []) {
    const h = (a.hrId && byHr.get(String(a.hrId))) || (!a.hrId && byName.get(a.name))
    if (!h || (!a.hrId && h.hrId)) continue // name-only: just for book horses with no game id, so a namesake is never touched
    const m = extra(h)
    const has = (f) => m.changes.some((c) => c.field === f)
    if (!h.hrId && a.hrId && !has('hrId')) m.changes.push({ field: 'hrId', label: 'Game ID', from: null, to: a.hrId })
    for (const which of ['sire', 'dam']) {
      const p = a[which]
      if (!p?.name || h[`${which}Id`] || has(`${which}Id`) || has(`${which}Name`)) continue
      const inBook = find(p)
      if (inBook && inBook.id !== h.id) m.changes.push({ field: `${which}Id`, label: which === 'sire' ? 'Sire (from a pedigree)' : 'Dam (from a pedigree)', from: h[`${which}Name`] ?? null, to: inBook.id, show: inBook.name })
      else if (!inBook && !h[`${which}Name`]) m.changes.push({ field: `${which}Name`, label: which === 'sire' ? 'Sire (from a pedigree, not in book)' : 'Dam (from a pedigree, not in book)', from: null, to: p.name })
    }
  }

  // photos of parents / grandparents seen in each page's pedigree panel: fill horses in the book that have none
  const touched = new Set(matched.filter((m) => !m.row.photoOnly).map((m) => m.id))
  const seenPic = new Map()
  for (const rec of records) for (const a of rec.ancestorImages || []) {
    if (!a.imageUrl) continue
    if (a.hrId) { if (!seenPic.has(String(a.hrId))) seenPic.set(String(a.hrId), a.imageUrl) }
    // name only: just for book horses that have no game id, so a namesake never gets the wrong picture
    else if (a.name) { const h = byName.get(a.name); if (h && !h.hrId && !seenPic.has(`name:${a.name}`)) seenPic.set(`name:${a.name}`, a.imageUrl) }
  }
  for (const [hrId, url] of seenPic) {
    const h = hrId.startsWith('name:') ? byName.get(hrId.slice(5)) : byHr.get(hrId)
    if (!h || h.imageUrl || touched.has(h.id)) continue
    touched.add(h.id)
    extra(h).changes.push({ field: 'imageUrl', label: 'Photo (from a pedigree)', from: null, to: url, show: 'photo from the game' })
  }
  // drop ancestors that ended up with nothing to change
  for (let i = matched.length - 1; i >= 0; i--) if (!matched[i].changes.length && matched[i].row.photoOnly) matched.splice(i, 1)
  // Is each new horse connected to the herd? Unconnected ones are horses she only looked at.
  const kin = new Map() // hrId or name → why it belongs
  const note = (p, why) => { if (!p) return; if (p.hrId && !kin.has(`#${p.hrId}`)) kin.set(`#${p.hrId}`, why); if (p.name && !kin.has(p.name)) kin.set(p.name, why) }
  const byId = new Map(horses.map((h) => [h.id, h]))
  for (const h of horses) {
    for (const w of ['sire', 'dam']) {
      const par = h[`${w}Id`] && byId.get(h[`${w}Id`])
      note(par ? { hrId: par.hrId && String(par.hrId), name: par.name } : { name: h[`${w}Name`] }, `${w === 'sire' ? 'sire' : 'dam'} of ${h.name}`)
    }
  }
  for (const rec of records) {
    const inBookRec = find({ hrId: str(rec.hrId), name: str(rec.name) })
    if (!inBookRec) continue
    for (const w of ['sire', 'dam']) note(rec[w], `${w} of ${inBookRec.name}`)
    for (const a of rec.pedigree || []) { note(a, `in ${inBookRec.name}'s pedigree`); note(a.sire, `in ${inBookRec.name}'s pedigree`); note(a.dam, `in ${inBookRec.name}'s pedigree`) }
  }
  for (const r of added) {
    const fam = ['sire', 'dam'].map((w) => r[w] && find(r[w])).find(Boolean)
    r.related = r.owned ? 'yours in the game'
      : player && lower(r.breeder || '') === lower(player) ? 'bred by you'
      : fam ? `foal of ${fam.name}`
      : kin.get(`#${r.hrId}`) || kin.get(r.name) || null
  }
  const ownedNames = added.concat(matched.map((m) => m.row)).filter((r) => r.owned).map((r) => r.name)
  return { source: 'game', matched, added, ownedNames, warnings }
}

function setPath(obj, path, value) {
  const [a, b] = path.split('.')
  if (b) obj[a] = { ...(obj[a] || {}), [b]: value }
  else obj[a] = value
}

/** Apply the ticked changes (pure). */
export function applyGame(horse, changes, row, now = new Date().toISOString()) {
  const out = { ...horse }
  for (const c of changes) setPath(out, c.field, c.to)
  if (out.sireId) out.sireName = null
  if (out.damId) out.damName = null
  if (row.photoOnly) { out.updatedAt = now; return out }
  if (!out.imageUrl && row.imageUrl) out.imageUrl = row.imageUrl
  out.game = { capturedAt: row.capturedAt, owner: row.owner, gpTotal: row.gpTotal, showConfoLow: row.showConfoLow }
  out.updatedAt = now
  return out
}

/** A new horse from a captured record. Parents link by game id, then by exact name. */
export function newHorseFromGame(r, horses, makeId, now = new Date().toISOString()) {
  const byHr = new Map(horses.filter((h) => h.hrId).map((h) => [String(h.hrId), h]))
  const byName = new Map(horses.map((h) => [h.name, h]))
  const link = (p) => {
    const h = p && ((p.hrId && byHr.get(p.hrId)) || byName.get(p.name))
    return h ? { id: h.id, name: null } : { id: null, name: p?.name || null }
  }
  const s = link(r.sire), d = link(r.dam)
  return applyGame({
    id: makeId(), hrId: r.hrId, name: r.name, breed: r.breed, gender: r.gender,
    status: 'Alive', stable: r.owned === false ? 'Pedigree Only' : 'In My Stable',
    sireId: s.id, sireName: s.name, damId: d.id, damName: d.name,
    birthdate: r.birthdate, coi: r.coi, showConfoBest: r.showConfoBest, showCompBest: r.showCompBest ?? null, disciplines: r.disciplines ?? null,
    passport: r.passport ?? null, gamePedigree: r.pedTree ?? null, scores: mergeScores(null, r.scores), achievements: r.achievements ?? null,
    url: r.url, conformation: { ...r.conformation }, health: { ...r.health }, gpStats: { ...r.gpStats }, genetics: { ...r.genetics },
    createdAt: now,
  }, [], r, now)
}
