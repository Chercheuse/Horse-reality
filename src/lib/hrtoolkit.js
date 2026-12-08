// HRToolkit (hrtools.stablesociety.io) CSV export -> changes for the herd book.
// Column names are the extension's own (checked against a real export, v3.0.2).
// Nothing is written here: `planImport` returns a plan, `applyPlan` turns the
// chosen parts of it into updated horse records.

import Papa from 'papaparse'
import { CONFO } from './model.js'

const CONFO_COL = {
  walk: 'Walk', trot: 'Trot', canter: 'Canter', gallop: 'Gallop', posture: 'Posture',
  head: 'Head', neck: 'Neck', back: 'Back', shoulders: 'Shoulders', frontLegs: 'Frontlegs',
  hindquarters: 'Hindquarters', socks: 'Socks',
}
// game grade codes -> the herd book's grade words
export const GRADE = { VG: 'Very good', 'G+': 'G+', G: 'Good', A: 'Average', BA: 'Below average', P: 'Poor' }
export const SEX = { M: 'Mare', S: 'Stallion', F: 'Mare' }
const DISCIPLINES = { DR: 'Dressage', DV: 'Driving', EN: 'Endurance', EV: 'Eventing', RC: 'Flat Racing', SJ: 'Show Jumping', RE: 'Western Reining' }

const num = (v) => {
  if (v === undefined || v === null) return null
  const s = String(v).replace('%', '').trim()
  return s === '' || isNaN(Number(s)) ? null : Number(s)
}
const str = (v) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim())

export function parseCsv(text) {
  const res = Papa.parse(text.replace(/^﻿/, ''), { header: true, skipEmptyLines: true })
  if (!res.meta.fields?.includes('ID') || !res.meta.fields?.includes('Name')) {
    throw new Error('This does not look like an HRToolkit export (no ID / Name columns).')
  }
  return res.data
}

/** "22-06-2026" -> "2026-06-22" */
export function isoDate(dmy) {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(str(dmy) || '')
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

/** "Quarter Horse" -> "Quarter" when that's what the herd book calls it. */
export function mapBreed(gameBreed, breeds = []) {
  const b = str(gameBreed)
  if (!b) return null
  const lower = (s) => s.toLowerCase()
  const exact = breeds.find((x) => lower(x) === lower(b))
  if (exact) return exact
  const short = b.replace(/\s+horse$/i, '')
  return breeds.find((x) => lower(x) === lower(short)) || short
}

/** Everything the CSV knows about one horse, in herd-book terms. */
export function readRow(row, breeds) {
  const conformation = {}
  const unknownGrades = []
  for (const [key] of CONFO) {
    const code = str(row[CONFO_COL[key]])
    if (!code) continue
    if (GRADE[code]) conformation[key] = GRADE[code]
    else unknownGrades.push(`${CONFO_COL[key]}: ${code}`)
  }
  const pick = (a, b) => (num(row[a]) ?? num(row[b]))
  const disciplines = {}
  for (const [code, label] of Object.entries(DISCIPLINES)) {
    if (num(row[code]) === null) continue
    disciplines[code] = {
      label, gp: num(row[code]), scorePct: num(row[`${code} Score%`]),
      estLow: num(row[`${code} Est. Score Low`]), estHigh: num(row[`${code} Est. Score High`]),
    }
  }
  return {
    hrId: str(row.ID), name: str(row.Name),
    breed: mapBreed(row.Breed, breeds), gender: SEX[str(row.Sex)] || str(row.Sex),
    birthdate: isoDate(row.Birthdate), coi: num(row.COI), gp: num(row.GP),
    owned: str(row.Owned) === 'Yes', owner: str(row.Owner),
    // "AT" = all-time. Keep the highest score ever seen.
    showConfoBest: pick('AT Highest Score', 'Highest Score'),
    showConfoLow: pick('AT Lowest Score', 'Lowest Score'),
    showCompBest: pick('AT Highest Competition Result', 'Highest Competition Result'),
    showCompLow: pick('AT Lowest Competition Result', 'Lowest Competition Result'),
    bt: num(row.BT), conformation, unknownGrades, disciplines,
    sire: str(row.Sire), dam: str(row.Dam), // only present if ticked in export options
    lastSaved: str(row['Last Saved']), privateTag: str(row['Private Tag']),
  }
}

const same = (a, b) => (a ?? null) === (b ?? null) || (a !== null && b !== null && Number(a) === Number(b))

/** Compare a CSV against the herd. Returns { matched, added, ownedNames, warnings } */
export function planImport(rows, horses, lists = {}) {
  const byHr = new Map(horses.filter((h) => h.hrId).map((h) => [String(h.hrId), h]))
  const byName = new Map(horses.map((h) => [h.name, h]))
  const matched = [], added = [], warnings = []
  for (const row of rows) {
    const r = readRow(row, lists.breeds || [])
    if (!r.name) continue
    const h = (r.hrId && byHr.get(r.hrId)) || byName.get(r.name)
    if (r.unknownGrades.length) warnings.push(`${r.name}: unknown grade code (${r.unknownGrades.join(', ')}) — left as is`)
    if (!h) { added.push(r); continue }
    const changes = []
    const add = (field, label, from, to, note) => { if (to !== null && to !== undefined && !same(from, to)) changes.push({ field, label, from, to, note }) }
    if (!h.hrId && r.hrId) add('hrId', 'Game ID', h.hrId, r.hrId)
    if (r.name !== h.name) add('name', 'Name (changed in game)', h.name, r.name)
    add('coi', 'COI %', h.coi, r.coi)
    // best scores: only ever go up
    if (r.showConfoBest !== null && (h.showConfoBest ?? -1) < r.showConfoBest) add('showConfoBest', 'Best confo show', h.showConfoBest, r.showConfoBest)
    if (r.showCompBest !== null && (h.showCompBest ?? -1) < r.showCompBest) add('showCompBest', 'Best competition', h.showCompBest, r.showCompBest)
    add('birthdate', 'Birth date', h.birthdate, r.birthdate)
    for (const [k, label] of CONFO) {
      if (r.conformation[k]) add(`conformation.${k}`, label, h.conformation?.[k] ?? null, r.conformation[k])
    }
    matched.push({ id: h.id, name: h.name, row: r, changes })
  }
  const ownedNames = rows.map((x) => readRow(x, [])).filter((r) => r.owned).map((r) => r.name)
  return { matched, added, ownedNames, warnings }
}

function setPath(obj, path, value) {
  const [a, b] = path.split('.')
  if (b) obj[a] = { ...(obj[a] || {}), [b]: value }
  else obj[a] = value
}

/** Turn the chosen changes into updated horse records (pure). */
export function applyChanges(horse, changes, row, now = new Date().toISOString()) {
  const out = { ...horse }
  for (const c of changes) setPath(out, c.field, c.to)
  out.toolkit = {
    lastSaved: row.lastSaved, bt: row.bt, gp: row.gp, owner: row.owner, privateTag: row.privateTag,
    showConfoBest: row.showConfoBest, showConfoLow: row.showConfoLow,
    showCompBest: row.showCompBest, showCompLow: row.showCompLow, disciplines: row.disciplines,
  }
  out.updatedAt = now
  return out
}

/** A brand-new horse record from a CSV row. Parents are linked by exact name if known. */
export function newHorseFromRow(r, horses, makeId, now = new Date().toISOString()) {
  const byName = new Map(horses.map((h) => [h.name, h]))
  const link = (nm) => (nm && byName.has(nm) ? { id: byName.get(nm).id, name: null } : { id: null, name: nm || null })
  const s = link(r.sire), d = link(r.dam)
  const h = {
    id: makeId(), hrId: r.hrId, name: r.name, breed: r.breed, gender: r.gender,
    status: 'Alive', stable: r.owned ? 'In My Stable' : 'Pedigree Only',
    sireId: s.id, sireName: s.name, damId: d.id, damName: d.name,
    birthdate: r.birthdate, coi: r.coi, gpTyped: r.gp,
    showConfoBest: r.showConfoBest, showCompBest: r.showCompBest,
    url: r.hrId ? `https://www.horsereality.com/horses/${r.hrId}/` : null,
    conformation: { ...r.conformation }, health: {}, gpStats: {}, genetics: {},
    createdAt: now, updatedAt: now,
  }
  return applyChanges(h, [], r, now)
}
