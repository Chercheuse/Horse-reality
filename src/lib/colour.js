// The sheet's colour engine, in code: coat names, foal odds, watch-outs and
// colour surprises. Every rule here mirrors a formula on the sheet's Calc /
// Rules / Breeding Calculator tabs; comments name the cell it came from.

import { COAT_NAMES, AGOUTI_BASE, CREAM_STATE, DUN_STATE, CHAMP_STATE, SILVER_STATE, PAIR_NORMAL } from './colourRules.js'

/** Leopard-complex pattern from LP x PATN1 (Horses!AL). Pattern seen overrides. */
export function lpPattern(h) {
  if (h.patternSeen) return h.patternSeen === 'None' ? '' : h.patternSeen
  const lp = h.genetics?.lp, p = h.genetics?.patn1
  if (!lp || lp === 'lp/lp') return ''
  if (!p) return 'LP - PATN1 untested'
  if (lp === 'LP/LP') return p === 'PATN1/PATN1' ? 'Few Spot' : p === 'PATN1/patn1' ? 'Snowcap Blanket' : 'Varnish Roan'
  return p === 'PATN1/PATN1' ? 'Leopard' : p === 'PATN1/patn1' ? 'Spotted Blanket' : 'Varnish Roan'
}


const GENE_KEYS = ['extension', 'agouti', 'creamPearl', 'dun', 'champagne', 'silver', 'grey', 'frame', 'splash', 'flaxen', 'rabicano', 'lp', 'patn1']
const BASE_LOCI = ['extension', 'agouti', 'creamPearl', 'dun', 'champagne', 'silver']

/** Coat name from the six base loci + modifiers (Horses!AN). */
export function coatName(g = {}, shade, pattern) {
  if (!g) return 'Not tested'
  if (g.frame === 'OLW/OLW') return '!! Lethal white (OLWS)'
  if (BASE_LOCI.some((k) => !g[k])) return 'Not tested'
  let base = g.extension === 'e/e' ? 'Chestnut' : AGOUTI_BASE[g.agouti] || ''
  if (base !== 'Chestnut' && /Seal brown/.test(shade || '') && ['Bay', 'WildBay', 'SealBrown'].includes(base)) base = 'SealBrown'
  const key = [base, CREAM_STATE[g.creamPearl], DUN_STATE[g.dun], CHAMP_STATE[g.champagne], SILVER_STATE[g.silver]].join('|')
  let raw = COAT_NAMES[key] || ''
  if (g.flaxen === 'f/f' && base === 'Chestnut') raw = 'Flaxen ' + raw
  if (g.grey === 'G/G' || g.grey === 'G/g') raw += ' Grey'
  if (g.frame === 'OLW/n') raw += ' Frame Overo'
  if (g.splash === 'SW1/SW1') raw += ' Homozygous Splash'
  else if (g.splash === 'SW1/n') raw += ' Splash'
  if (g.rabicano === 'rab/rab') raw += ' Rabicano'
  const shd = shade ? shade.replace(' + ', ' ').replace('Seal brown', '').trim() : ''
  return [shd, raw, pattern].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
}

/** What a horse carries but doesn't show (Horses!AO). */
export function carries(g = {}) {
  const c = []
  if (g.extension === 'E/e') c.push('red')
  if (g.creamPearl === 'prl/n' || g.creamPearl === 'CR/prl') c.push('pearl')
  if (g.creamPearl === 'CR/n') c.push('cream')
  if (g.dun === 'D/nd1' || g.dun === 'D/nd2') c.push('dun')
  if (g.champagne === 'CH/ch') c.push('champagne')
  if (g.silver === 'Z/z') c.push('silver')
  if (g.grey === 'G/g') c.push('grey')
  if (g.frame === 'OLW/n') c.push('frame')
  if (g.splash === 'SW1/n') c.push('splash')
  if (g.flaxen === 'F/f') c.push('flaxen')
  if (g.rabicano === 'N/rab') c.push('rabicano')
  return c.join(', ')
}

export const normalPair = (a, b) => PAIR_NORMAL[`${a}/${b}`] || `${a}/${b}`

/** The four equally likely foal genotypes at one locus. */
export function punnett(sirePair, damPair) {
  if (!sirePair || !damPair) return null
  const [s1, s2] = sirePair.split('/'), [d1, d2] = damPair.split('/')
  return [normalPair(s1, d1), normalPair(s1, d2), normalPair(s2, d1), normalPair(s2, d2)]
}

/** Odds per genotype at every locus: { locus: [{ genotype, p }] | null } */
export function locusOdds(sireG = {}, damG = {}) {
  const out = {}
  for (const k of GENE_KEYS) {
    const four = punnett(sireG[k], damG[k])
    if (!four) { out[k] = null; continue }
    const count = {}
    for (const x of four) count[x] = (count[x] || 0) + 0.25
    out[k] = Object.entries(count).map(([genotype, p]) => ({ genotype, p })).sort((a, b) => b.p - a.p)
  }
  return out
}

/** Foal coat colour odds from the six base loci (Breeding Calculator A11). */
export function coatOdds(sireG = {}, damG = {}) {
  const per = BASE_LOCI.map((k) => punnett(sireG[k], damG[k]))
  if (per.some((x) => !x)) return null
  const tally = new Map()
  const walk = (i, g) => {
    if (i === per.length) {
      const name = coatName(g) // base coat only, like the sheet's table
      tally.set(name, (tally.get(name) || 0) + 1)
      return
    }
    for (const gt of per[i]) walk(i + 1, { ...g, [BASE_LOCI[i]]: gt })
  }
  walk(0, {})
  const total = 4 ** per.length
  return [...tally].map(([coat, n]) => ({ coat, p: n / total })).sort((a, b) => b.p - a.p)
}

/** Flaxen used by the calculator: typed, else F/f if parent of an f/f foal (Calc BG/BH). */
export function flaxenFor(h, herdList) {
  if (h.genetics?.flaxen) return { value: h.genetics.flaxen, inferred: false }
  const hasFlaxenFoal = herdList.some((k) => (k.sireId === h.id || k.damId === h.id) && k.genetics?.flaxen === 'f/f')
  return hasFlaxenFoal ? { value: 'F/f', inferred: true } : { value: null, inferred: false }
}

/** Plain-language warnings for a pairing (Breeding Calculator G12:G26). */
export function watchOuts(sire, dam, herdList) {
  const out = []
  const sg = { ...sire.genetics, flaxen: flaxenFor(sire, herdList).value }
  const dg = { ...dam.genetics, flaxen: flaxenFor(dam, herdList).value }
  const odds = locusOdds(sg, dg)
  const p = (k, gt) => (odds[k] || []).find((x) => x.genotype === gt)?.p || 0
  if (!odds.frame) out.push({ level: 'bad', text: 'Frame not tested — one or both parents have no Frame (OLW) result, so this pair cannot be cleared. Two carriers give 1 in 4 lethal white foals: test before breeding.' })
  else if (p('frame', 'OLW/OLW') > 0) out.push({ level: 'bad', text: 'LETHAL WHITE RISK: 1 in 4 foals from this pair is OLW/OLW and will not survive.' })
  else out.push({ level: 'good', text: 'No lethal white (OLWS) risk — both parents have a Frame result and are not both carriers.' })
  if (p('rabicano', 'rab/rab') > 0) out.push({ level: 'info', text: 'Rabicano can show in this cross.' })
  if (p('flaxen', 'f/f') > 0) out.push({ level: 'info', text: 'Flaxen can show, on chestnut-based foals only.' })
  if (p('grey', 'G/G') + p('grey', 'G/g') > 0) out.push({ level: 'info', text: 'Grey can show. It appears in the adult artwork at age 3 and hides the colour underneath (the game does not grey further with age).' })
  const pch = odds.extension ? p('extension', 'e/e') : null
  if (pch) {
    if (!odds.flaxen) out.push({ level: 'info', text: 'Flaxen chestnut chance unknown — flaxen is not recorded for one or both parents.' })
    else if (p('flaxen', 'f/f') > 0) out.push({ level: 'info', text: `Flaxen chestnut chance: ${(pch * p('flaxen', 'f/f') * 100).toFixed(2)}% (chestnut ${Math.round(pch * 100)}% × flaxen ${Math.round(p('flaxen', 'f/f') * 100)}%)` })
  }
  const shadeHas = (h, re) => re.test(h.shade || '')
  const who = (a, b) => (a && b ? 'Both parents are' : `The ${a ? 'sire' : 'dam'} is`)
  const ss = shadeHas(sire, /Sooty|Liver/), ds = shadeHas(dam, /Sooty|Liver/)
  if (ss || ds) out.push({ level: 'info', text: `${who(ss, ds)} sooty — sooty may show when the foal turns 3. It cannot be tested and how it passes on differs by breed and colour, so there are no odds.` })
  const sp = shadeHas(sire, /Pangar/), dp = shadeHas(dam, /Pangar/)
  if (sp || dp) out.push({ level: 'info', text: `${who(sp, dp)} pangaré — it is dominant, so it can pass on. It cannot be tested, so there are no odds.` })
  const si = flaxenFor(sire, herdList).inferred, di = flaxenFor(dam, herdList).inferred
  if (si || di) out.push({ level: 'info', text: `${si && di ? 'Both parents carry' : `The ${si ? 'sire' : 'dam'} carries`} flaxen (F/f) — worked out from a flaxen foal, because the lab cannot test it.` })
  return out
}

/** Breeding rules + relatedness (Breeding Calculator D4 / A8). Notes, never blocks. */
export function pairingNotes(sire, dam, byId) {
  const notes = []
  if (sire.gender !== 'Stallion') notes.push('The sire is not a stallion.')
  if (dam.gender !== 'Mare') notes.push('The dam is not a mare.')
  if (sire.breed !== dam.breed) notes.push('Horse Reality only breeds horses of the same breed.')
  if (sire.d?.age === null || dam.d?.age === null) notes.push('No age recorded for one of them — add it to test the 3-year rule.')
  else if (sire.d.age < 3 || dam.d.age < 3) notes.push('One of them is under 3 — Horse Reality will not allow this pairing yet.')
  const parentsOf = (h) => [h.sireId, h.damId].filter(Boolean)
  if (parentsOf(sire).includes(dam.id)) notes.push('Related: the dam is a parent of the sire.')
  if (parentsOf(dam).includes(sire.id)) notes.push('Related: the sire is a parent of the dam.')
  if (sire.sireId && sire.sireId === dam.sireId && sire.damId && sire.damId === dam.damId) notes.push('Related: they are full siblings.')
  else if ((sire.sireId && sire.sireId === dam.sireId) || (sire.damId && sire.damId === dam.damId)) notes.push('Related: they are half siblings.')
  return notes
}

/** Colour surprises: a foal whose colour its recorded parents can't explain (Calc BZ). */
export function colourSurprise(h, byId, herdList) {
  const s = byId.get(h.sireId), d = byId.get(h.damId)
  if (!s || !d) return ''
  const sx = s.genetics?.extension, dx = d.genetics?.extension
  const why = []
  const fx = h.genetics?.extension
  if (fx === 'e/e' && (sx === 'E/E' || dx === 'E/E')) why.push('Check the data: a parent is E/E, so a chestnut foal should be impossible')
  if (fx === 'e/e' && sx && dx && sx !== 'e/e' && dx !== 'e/e' && sx !== 'E/E' && dx !== 'E/E') why.push('Chestnut from two non-chestnut parents — both carry red (e)')
  const ff = flaxenFor(h, herdList).value
  const sf = s.genetics?.flaxen, df = d.genetics?.flaxen
  const showsNoFlaxen = (f, x) => f !== 'f/f' && (Boolean(f) || (Boolean(x) && x !== 'e/e'))
  if (ff === 'f/f' && showsNoFlaxen(sf, sx) && showsNoFlaxen(df, dx)) {
    why.push(fx === 'e/e' && sx && dx && sx !== 'e/e' && dx !== 'e/e'
      ? 'RARE: flaxen chestnut from two non-chestnut parents (1 in 16 at best) — both carry e and f'
      : 'Flaxen from parents that do not show it — both carry flaxen (f)')
  }
  const isDun = (x) => /^D\//.test(x || '')
  if (isDun(h.genetics?.dun) && s.genetics?.dun && d.genetics?.dun && !isDun(s.genetics.dun) && !isDun(d.genetics.dun)) why.push('Check the data: dun (D) foal but neither parent has D')
  return why.join(' · ')
}

