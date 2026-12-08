// Coefficient of inbreeding from the pedigree the herd book knows.
//
// Kinship (coancestry) recursion: the kinship of two horses is the chance that a
// gene picked at random from each is the same copy. A horse's COI is the kinship
// of its sire and dam. Always expand the YOUNGER of the two (higher generation),
// which guarantees we never expand an ancestor of the other side first.
//
// Only as deep as what's recorded: the game's own COI (typed or imported) is the
// authority; this is for pairings that don't exist yet and as a cross-check.

export function makeCoi(byId) {
  const depth = new Map()
  const depthOf = (id, seen = new Set()) => {
    if (!id || !byId.has(id)) return 0
    if (depth.has(id)) return depth.get(id)
    if (seen.has(id)) return 0 // guards a bad loop in typed data
    seen.add(id)
    const h = byId.get(id)
    const d = 1 + Math.max(depthOf(h.sireId, seen), depthOf(h.damId, seen))
    depth.set(id, d)
    return d
  }
  const kinMemo = new Map()
  const fMemo = new Map()

  function F(id) {
    if (!id || !byId.has(id)) return 0
    if (fMemo.has(id)) return fMemo.get(id)
    fMemo.set(id, 0) // provisional, breaks cycles
    const h = byId.get(id)
    const v = h.sireId && h.damId ? kinship(h.sireId, h.damId) : 0
    fMemo.set(id, v)
    return v
  }

  function kinship(a, b) {
    if (!a || !b || !byId.has(a) || !byId.has(b)) return 0
    if (a === b) return 0.5 * (1 + F(a))
    const key = a < b ? a + '|' + b : b + '|' + a
    if (kinMemo.has(key)) return kinMemo.get(key)
    kinMemo.set(key, 0)
    let young = a, other = b
    if (depthOf(b) > depthOf(a)) { young = b; other = a }
    const h = byId.get(young)
    const v = 0.5 * (kinship(h.sireId, other) + kinship(h.damId, other))
    kinMemo.set(key, v)
    return v
  }

  return {
    /** COI of an existing horse, 0..1 */
    of: (id) => F(id),
    /** COI a foal of this sire x dam would have, 0..1 */
    pairing: (sireId, damId) => kinship(sireId, damId),
  }
}

/** Ancestors up to `gens` generations, as { id, path } where path is 'S', 'SD'... */
export function ancestors(byId, id, gens = 8) {
  const out = []
  const walk = (hid, path) => {
    if (path.length >= gens) return
    const h = byId.get(hid)
    if (!h) return
    if (h.sireId) { out.push({ id: h.sireId, path: path + 'S' }); walk(h.sireId, path + 'S') }
    if (h.damId) { out.push({ id: h.damId, path: path + 'D' }); walk(h.damId, path + 'D') }
  }
  walk(id, '')
  return out
}

/** Ancestors that appear more than once in the pedigree -> the source of COI. */
export function repeatedAncestors(byId, id, gens = 8) {
  const count = new Map()
  for (const a of ancestors(byId, id, gens)) count.set(a.id, (count.get(a.id) || 0) + 1)
  return new Set([...count].filter(([, c]) => c > 1).map(([k]) => k))
}

/** Ancestors shared by two horses (for "what would this pairing double up on"). */
export function sharedAncestors(byId, a, b, gens = 8) {
  const sa = new Set([a, ...ancestors(byId, a, gens).map((x) => x.id)])
  const sb = new Set([b, ...ancestors(byId, b, gens).map((x) => x.id)])
  return [...sa].filter((x) => sb.has(x))
}

export function pathLabel(path) {
  return path.split('').map((c, i) => {
    const w = c === 'S' ? 'sire' : 'dam'
    return i === 0 ? w[0].toUpperCase() + w.slice(1) : w
  }).join("'s ")
}
