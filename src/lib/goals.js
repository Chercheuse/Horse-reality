// Goal scoring, as on the sheet's Goals tab.
// A colour target is comma text ("E/E, A/A, prl/prl, Peacock"). Per token:
//   exact genotype = 1, one copy of a wanted allele = ½ ("n" ignored),
//   a word (pattern / marking) = 1 if the horse's pattern text contains it.
// Sooty, liver, pangaré, wild bay and seal brown can't be tested: shown, not scored.

import { GENES } from './model.js'
import { flaxenFor } from './colour.js'

const UNTESTABLE = /sooty|liver|pangar|wild bay|seal brown/i

export const tokens = (target) => (target || '').split(',').map((t) => t.trim()).filter(Boolean)
export const scoredTokens = (target) => tokens(target).filter((t) => !UNTESTABLE.test(t))

/** Every token of a colour target with how well this horse meets it: 1, ½, 0, or null (can't be tested). */
export function tokenMatches(h, target, herdList) {
  const pairs = GENES.map(([k]) => (k === 'flaxen' ? flaxenFor(h, herdList).value : h.genetics?.[k])).filter(Boolean)
  const words = [h.d?.pattern, h.markings, h.patternSeen, h.shade].filter(Boolean).join(' ').toLowerCase()
  return tokens(target).map((t) => {
    if (UNTESTABLE.test(t)) return { t, score: null, shows: words.includes(t.toLowerCase()) }
    if (t.includes('/')) {
      if (pairs.includes(t)) return { t, score: 1 }
      const [a, b] = t.split('/')
      const has = (al) => al !== 'n' && pairs.some((p) => p.split('/').includes(al))
      return { t, score: has(a) || has(b) ? 0.5 : 0 }
    }
    return { t, score: words.includes(t.toLowerCase()) ? 1 : 0 }
  })
}

export function colourScore(h, target, herdList) {
  const m = tokenMatches(h, target, herdList).filter((x) => x.score !== null)
  return { score: m.reduce((a, x) => a + x.score, 0), of: m.length }
}

/** Stat score 0..1 (Goals AC): Max = GP/target + VG/12 + Exc/6; Backwards uses low GP and Poor. */
export function statScore(h, aim, { target = 1000, floor = 0 } = {}) {
  if (h.d.gp === null) return null
  const back = aim === 'Backwards'
  if (typeof target === 'function') target = target(h) // per-breed goal
  const gp = back ? (target - h.d.gp) / Math.max(1, target - floor) : h.d.gp / target
  return (gp + (back ? h.d.poor : h.d.vg) / 12 + h.d.exc / 6) / 3
}

/** Overall goal score (Goals L): mean of stats and colour when there is a colour target. */
export function goalScore(h, goal, herdList, opts) {
  const st = statScore(h, goal.aim, opts)
  if (st === null) return null
  const c = colourScore(h, goal.colourTarget, herdList)
  return { total: c.of ? (st + c.score / c.of) / 2 : st, stat: st, colour: c }
}

export const fmtColour = (c) => (c.of ? `${Number.isInteger(c.score) ? c.score : `${Math.floor(c.score)}½`}/${c.of}` : null)
