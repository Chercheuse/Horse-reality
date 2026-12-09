// Everything the sheet calculated with formulas, as plain functions.
// A "horse" is the stored record; `deriveHerd` adds the calculated fields once
// per render so every page reads the same numbers.

import { coatName, carries, lpPattern } from './colour.js'
export { lpPattern }

export const HR_DAYS_PER_YEAR = 16 // one Horse Reality year = 16 real days

export const CONFO = [
  ['walk', 'Walk'], ['trot', 'Trot'], ['canter', 'Canter'], ['gallop', 'Gallop'],
  ['posture', 'Posture'], ['head', 'Head'], ['neck', 'Neck'], ['back', 'Back'],
  ['shoulders', 'Shoulders'], ['frontLegs', 'Front legs'], ['hindquarters', 'Hindquarters'],
  ['socks', 'Socks'],
]
export const HEALTH = [
  ['fertility', 'Fertility'], ['colic', 'Colic resistance'], ['hoof', 'Hoof quality'],
  ['backProblems', 'Back problems'], ['respiratory', 'Respiratory disease'],
  ['lameness', 'Resistance to lameness'],
]
export const GP_STATS = [
  ['acceleration', 'Acceleration'], ['agility', 'Agility'], ['balance', 'Balance'],
  ['bascule', 'Bascule'], ['pullingPower', 'Pulling power'], ['speed', 'Speed'],
  ['sprint', 'Sprint'], ['stamina', 'Stamina'], ['strength', 'Strength'],
  ['surefootedness', 'Surefootedness'],
]
export const GENES = [
  ['extension', 'Extension'], ['agouti', 'Agouti'], ['creamPearl', 'Cream/Pearl'],
  ['dun', 'Dun'], ['champagne', 'Champagne'], ['silver', 'Silver'], ['grey', 'Grey'],
  ['frame', 'Frame (OLW)'], ['splash', 'Splash (SW1)'], ['flaxen', 'Flaxen'],
  ['rabicano', 'Rabicano'], ['lp', 'Appaloosa (LP)'], ['patn1', 'PATN1'], ['kit', 'KIT (roan, W)'],
]

/** Every genotype the game's lab can print, per locus, in the herd book's spelling. */
export const GENE_OPTS = {
  extension: ['E/E', 'E/e', 'e/e'],
  agouti: ['A+/A+', 'A+/A', 'A+/At', 'A+/a', 'A/A', 'A/At', 'A/a', 'At/At', 'At/a', 'a/a'],
  creamPearl: ['n/n', 'CR/n', 'CR/CR', 'CR/prl', 'prl/n', 'prl/prl'],
  dun: ['D/D', 'D/nd1', 'D/nd2', 'nd1/nd1', 'nd1/nd2', 'nd2/nd2'],
  champagne: ['CH/CH', 'CH/ch', 'ch/ch'], silver: ['Z/Z', 'Z/z', 'z/z'], grey: ['G/G', 'G/g', 'g/g'],
  frame: ['OLW/OLW', 'OLW/n', 'n/n'], splash: ['SW1/SW1', 'SW1/n', 'n/n'], flaxen: ['F/F', 'F/f', 'f/f'],
  rabicano: ['N/N', 'N/rab', 'rab/rab'], lp: ['LP/LP', 'LP/lp', 'lp/lp'], patn1: ['PATN1/PATN1', 'PATN1/patn1', 'patn1/patn1'],
  // KIT carries several alleles (roan, W10, W20…): the lab's own spelling is kept, these are only the common ones
  kit: ['n/n', 'Rn/n', 'Rn/Rn', 'W10/n', 'W20/n', 'W20/W20', 'Rn/W20'],
}
export const DISCIPLINES = ['Dressage', 'Driving', 'Endurance', 'Eventing', 'Flat Racing', 'Show Jumping', 'Western Reining']

const num = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v))
const round1 = (v) => Math.round(v * 10) / 10

export function daysBetween(fromIso, to = new Date()) {
  const a = new Date(fromIso + (fromIso.length === 10 ? 'T00:00:00' : ''))
  return (to - a) / 86400000
}

/** Age in HR years: from the extension's birthdate if we have one, else from the
 *  sheet's "age checked on date" pair (same formula as Horses!T). */
export function ageNow(h, today = new Date()) {
  if (h.birthdate) return round1(daysBetween(h.birthdate, today) / HR_DAYS_PER_YEAR)
  const a = num(h.ageChecked)
  if (a === null || !h.dateChecked) return null
  return round1(a + daysBetween(h.dateChecked, today) / HR_DAYS_PER_YEAR)
}

export function lifeStage(age, h) {
  if (h.stable === 'Deceased' || age === null) return ''
  if (age < 3) return 'Foal'
  if (age < 18) return 'Adult'
  if (age < 25) return 'Approaching'
  if (age < 30) return 'In the death window'
  return 'Overdue'
}

export function gpTotal(h) {
  const vals = GP_STATS.map(([k]) => num(h.gpStats?.[k])).filter((v) => v !== null)
  if (vals.length) return vals.reduce((s, v) => s + v, 0)
  return num(h.gpTyped)
}

export function confoCounts(h) {
  const vals = CONFO.map(([k]) => h.conformation?.[k]).filter(Boolean)
  const vg = vals.filter((v) => v === 'Very good').length
  const poor = vals.filter((v) => v === 'Poor').length
  if (!vals.length && num(h.vgTyped) !== null) return { vg: num(h.vgTyped), poor: 0, rated: 0 }
  return { vg, poor, rated: vals.length }
}

export function healthCounts(h) {
  const vals = HEALTH.map(([k]) => h.health?.[k]).filter(Boolean)
  const exc = vals.filter((v) => v === 'Excellent').length
  if (!vals.length && num(h.hTyped) !== null) return { exc: num(h.hTyped), rated: 0 }
  return { exc, rated: vals.length }
}

export function genotype(h) {
  return GENES.map(([k]) => h.genetics?.[k]).filter(Boolean).join(' / ')
}

/** Progress toward the ultimate goal, 0..1: mean of GP/target, VG/12, Excellent/6
 *  (Calc!BM, non-backwards case). */
export function progress(gp, vg, exc, target) {
  if (gp === null) return null
  return (Math.min(gp / target, 1) + vg / 12 + exc / 6) / 3
}

export function stillNeeds(gp, vg, exc, target) {
  const parts = []
  if (gp !== null && target - gp > 0) parts.push(`${Math.round(target - gp)} GP`)
  if (12 - vg > 0) parts.push(`${12 - vg} more VG`)
  if (6 - exc > 0) parts.push(`${6 - exc} more Excellent`)
  return parts.join(' · ')
}

/** The GP goal for a breed: her own number for that breed, else the one shared goal. */
export function gpTargetFor(settings = {}, breed) {
  return Number(settings.gpTargets?.[breed]) || Number(settings.gpTarget) || 1000
}

/** Adds calculated fields to every horse. Returns { list, byId, kids }. */
export function deriveHerd(horses, settings = {}, today = new Date()) {
  const target = settings.gpTarget || 1000
  const byId = new Map(horses.map((h) => [h.id, h]))
  const kids = new Map()
  for (const h of horses) {
    for (const p of [h.sireId, h.damId]) {
      if (!p) continue
      if (!kids.has(p)) kids.set(p, [])
      kids.get(p).push(h.id)
    }
  }
  // generation: 1 when no parent recorded, else 1 + the older parent's generation
  const gen = new Map()
  const genOf = (id, seen = new Set()) => {
    if (gen.has(id)) return gen.get(id)
    const h = byId.get(id)
    if (!h || seen.has(id)) return 0
    seen.add(id)
    const g = 1 + Math.max(h.sireId ? genOf(h.sireId, seen) : 0, h.damId ? genOf(h.damId, seen) : 0)
    gen.set(id, g)
    return g
  }
  const list = horses.map((h) => {
    const gp = gpTotal(h)
    const c = confoCounts(h)
    const he = healthCounts(h)
    const age = ageNow(h, today)
    return {
      ...h,
      d: {
        gp, vg: c.vg, poor: c.poor, confoRated: c.rated, exc: he.exc, healthRated: he.rated,
        age, stage: lifeStage(age, h), gen: genOf(h.id),
        foals: (kids.get(h.id) || []).length,
        genotype: genotype(h),
        pattern: lpPattern(h),
        coat: coatName(h.genetics, h.shade, lpPattern(h)),
        carries: carries(h.genetics),
        progress: progress(gp, c.vg, he.exc, gpTargetFor(settings, h.breed)),
        needs: stillNeeds(gp, c.vg, he.exc, gpTargetFor(settings, h.breed)),
      },
    }
  })
  // rank in breed: share of same-breed horses with a lower GP (Horses!BZ)
  const byBreed = new Map()
  for (const h of list) {
    if (!h.breed || h.d.gp === null) continue
    if (!byBreed.has(h.breed)) byBreed.set(h.breed, [])
    byBreed.get(h.breed).push(h.d.gp)
  }
  for (const h of list) {
    const arr = byBreed.get(h.breed)
    if (!arr || h.d.gp === null || arr.length < 2) { h.d.rank = null; continue }
    h.d.rank = arr.filter((g) => g < h.d.gp).length / (arr.filter((g) => g > 0).length - 1)
  }
  const derivedById = new Map(list.map((h) => [h.id, h]))
  return { list, byId: derivedById, kids }
}

export const isInStable = (h) => h.stable === 'In My Stable'
/** Foals under six months stay with their dam and do not use a stall. */
export const usesStall = (h) => isInStable(h) && !(h.d?.age !== null && h.d?.age < 0.5)

/** The game's horse-list order: case-insensitive, symbols before letters. */
export function gameOrder(a, b) {
  const ka = a.name.toLowerCase(), kb = b.name.toLowerCase()
  return ka < kb ? -1 : ka > kb ? 1 : 0
}

export const fmtPct = (v, d = 0) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(d)}%`)
export const fmtNum = (v, d = 0) => (v === null || v === undefined ? '—' : Number(v).toFixed(d))
