// Breeding Record + Offspring: how each parent and each pairing performs.
// Verdict rules are the sheet's (Breeding Record Q5 / AB5).

const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null)
const nums = (a) => a.filter((v) => v !== null && v !== undefined && !isNaN(v))

export function parentStats(herd) {
  const rows = []
  for (const [pid, kidIds] of herd.kids) {
    const p = herd.byId.get(pid)
    if (!p) continue
    const foals = kidIds.map((k) => herd.byId.get(k)).filter(Boolean)
    const gps = nums(foals.map((f) => f.d.gp))
    const avgGp = avg(gps)
    const avgVg = avg(foals.filter((f) => f.d.confoRated > 0).map((f) => f.d.vg))
    const avgH = avg(foals.filter((f) => f.d.healthRated > 0).map((f) => f.d.exc))
    const ups = foals.filter((f) => f.roll === 'Roll Up').length
    const downs = foals.filter((f) => f.roll === 'Roll Down').length
    const best = foals.reduce((b, f) => (f.d.gp !== null && (!b || f.d.gp > b.d.gp) ? f : b), null)
    const r = {
      id: pid, horse: p, foals, n: foals.length, avgGp, best,
      gpDiff: avgGp !== null && p.d.gp ? avgGp - p.d.gp : null,
      ownVg: p.d.confoRated ? p.d.vg : null, avgVg, vgDiff: avgVg !== null && p.d.confoRated ? avgVg - p.d.vg : null,
      ownH: p.d.healthRated ? p.d.exc : null, avgH, hDiff: avgH !== null && p.d.healthRated ? avgH - p.d.exc : null,
      avgConfo: avgVg, avgHealth: avgH, ups, downs,
    }
    // each sign scores +1 / −1 / 0; a sign is left out (null) when the parent or its foals have no rating
    const gpS = r.avgGp === null || !p.d.gp ? null : r.avgGp >= p.d.gp ? 1 : -1
    const vgS = r.vgDiff === null ? null : Math.sign(r.vgDiff)
    const hS = r.hDiff === null ? null : Math.sign(r.hDiff)
    const sc = ups - downs + (gpS ?? 0) + (vgS ?? 0) + (hS ?? 0)
    r.score = sc
    r.why = [
      ...(ups || downs ? [{ t: `rolls ▲${ups} ▼${downs}`, s: ups - downs }] : []),
      { t: 'GP', s: gpS }, { t: 'VG', s: vgS }, { t: 'health', s: hS },
    ]
    r.verdict = r.n < 3 ? 'Too few foals yet' : sc >= 2 ? 'Keep breeding' : sc <= -2 ? 'Consider retiring' : 'Mixed'
    rows.push(r)
  }
  return rows.sort((a, b) => b.n - a.n || (b.avgGp ?? 0) - (a.avgGp ?? 0))
}

export function pairingStats(herd) {
  const map = new Map()
  for (const f of herd.list) {
    if (!f.sireId || !f.damId) continue
    const key = f.sireId + '|' + f.damId
    if (!map.has(key)) map.set(key, { sire: herd.byId.get(f.sireId), dam: herd.byId.get(f.damId), foals: [] })
    map.get(key).foals.push(f)
  }
  return [...map.values()].filter((x) => x.sire && x.dam).map((x) => {
    const gps = nums(x.foals.map((f) => f.d.gp))
    const ups = x.foals.filter((f) => f.roll === 'Roll Up').length
    const downs = x.foals.filter((f) => f.roll === 'Roll Down').length
    const best = x.foals.reduce((b, f) => (f.d.gp !== null && (!b || f.d.gp > b.d.gp) ? f : b), null)
    return {
      ...x, n: x.foals.length, breed: x.sire.breed, avgGp: avg(gps), best, ups, downs,
      avgVg: avg(x.foals.filter((f) => f.d.confoRated).map((f) => f.d.vg)),
      avgH: avg(x.foals.filter((f) => f.d.healthRated).map((f) => f.d.exc)),
      verdict: x.foals.length < 2 ? 'Only one foal so far' : ups > downs ? 'Working' : downs > ups ? 'Try a different partner' : 'Even',
    }
  }).sort((a, b) => b.n - a.n || (b.avgGp ?? 0) - (a.avgGp ?? 0))
}

export const VERDICT_TONE = {
  'Keep breeding': 'st-good', Working: 'st-good', Mixed: 'st-warn', Even: 'st-warn',
  'Consider retiring': 'st-bad', 'Try a different partner': 'st-bad',
}

/** Every descendant of a founder by generation (Bloodlines). */
export function descendants(herd, founderId, maxGen = 4) {
  const gens = []
  let current = [founderId]
  const seen = new Set([founderId])
  for (let g = 1; g <= maxGen; g++) {
    const next = []
    for (const id of current) for (const k of herd.kids.get(id) || []) if (!seen.has(k)) { seen.add(k); next.push(k) }
    gens.push(next.map((k) => herd.byId.get(k)).filter(Boolean))
    current = next
  }
  return gens
}

/** GP change of a foal against the parent that is in the line (Bloodlines AK:AN). */
export function deltaVsLineParent(foal, lineIds, byId) {
  const pid = lineIds.has(foal.sireId) ? foal.sireId : lineIds.has(foal.damId) ? foal.damId : null
  const p = pid && byId.get(pid)
  if (!p || p.d.gp === null || foal.d.gp === null) return null
  return foal.d.gp - p.d.gp
}
