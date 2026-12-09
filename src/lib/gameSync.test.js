import test from 'node:test'
import assert from 'node:assert/strict'
import { gameDate, geneFromLab, readGameHorse, planGame, applyGame, newHorseFromGame } from './gameSync.js'

// values as read off a real horse page in the game (Dec 2026)
const rec = {
  hrId: '27026326', url: 'https://www.horsereality.com/horses/27026326/mf-x-z', name: 'MF x Z',
  gender: 'Mare', breed: 'Quarter Horse', owner: 'Starspyro', breeder: 'DrBorkBork', dob: '30 Apr 2026', coi: 'COI: 10.33%', gpTotal: '799',
  gp: { Acceleration: '89', Agility: '96', Balance: '95', Bascule: '61', 'Pulling power': '60', Speed: '97', Sprint: '95', Stamina: '59', Strength: '59', Surefootedness: '88' },
  confo: { Walk: 'Very good', Trot: 'Very good', Canter: 'Very good', Gallop: 'Very good', Posture: 'Very good', Head: 'Very good', Neck: 'Very good', Back: 'Very good', Shoulders: 'Very good', Frontlegs: 'Very good', Hindquarters: 'Very good', Socks: 'Very good' },
  health: { Fertility: 'Average', 'Colic resistance': 'Good', 'Hoof quality': 'Average', 'Back problems': 'Good', 'Respiratory disease': 'Good', 'Resistance to lameness': 'Average' },
  show: { confoHigh: '97.052', confoLow: '90.827' },
  genes: { Extension: 'E / E', Agouti: 'A / a', Grey: 'g / g', Creampearl: 'n / n', Dun: 'nd2 / nd2', Champagne: 'ch / ch', Silver: 'z / z', Frame: 'n / n', MITF: 'n / n', KIT: 'n / n' },
  sire: { hrId: '20203682', name: '97.2 ֆ†ʟ Mind Flayer' }, dam: { hrId: '23070923', name: '♣️Zylkene *97.34' },
}

test('dates and genes in the game spelling', () => {
  assert.equal(gameDate('30 Apr 2026'), '2026-04-30')
  assert.equal(gameDate('3 Sept 2026'), '2026-09-03')
  assert.equal(geneFromLab('extension', 'E / e'), 'E/e')
  assert.equal(geneFromLab('extension', 'e / E'), 'E/e')
  assert.equal(geneFromLab('creamPearl', 'Cr / n'), 'CR/n')
  assert.equal(geneFromLab('creamPearl', 'n / prl'), 'prl/n')
  assert.equal(geneFromLab('dun', 'nd2 / nd2'), 'nd2/nd2')
  assert.equal(geneFromLab('champagne', 'ch / ch'), 'ch/ch')
  assert.equal(geneFromLab('splash', 'SW1 / n'), 'SW1/n')
  assert.equal(geneFromLab('agouti', '? / ?'), null)
})

test('reads a whole horse page', () => {
  const r = readGameHorse(rec, ['Quarter', 'Appaloosa'])
  assert.equal(r.breed, 'Quarter')
  assert.equal(r.birthdate, '2026-04-30')
  assert.equal(r.coi, 10.33)
  assert.equal(Object.keys(r.conformation).length, 12)
  assert.equal(r.conformation.frontLegs, 'Very good')
  assert.equal(r.health.colic, 'Good')
  assert.equal(Object.values(r.gpStats).reduce((a, b) => a + b, 0), 799)
  assert.deepEqual(r.genetics, { extension: 'E/E', agouti: 'A/a', grey: 'g/g', creamPearl: 'n/n', dun: 'nd2/nd2', champagne: 'ch/ch', silver: 'z/z', frame: 'n/n', kit: 'n/n', splash: 'n/n' })
})

test('plans changes against the herd and links parents', () => {
  const sire = { id: 's1', name: '97.2 ֆ†ʟ Mind Flayer', hrId: '20203682' }
  const mare = { id: 'm1', name: 'MF x Z', hrId: '27026326', breed: 'Quarter', gender: 'Mare', stable: 'In My Stable', conformation: { walk: 'Good' }, health: {}, gpStats: {}, genetics: {}, showConfoBest: 98 }
  const plan = planGame([rec], [sire, mare], { breeds: ['Quarter'] }, 'Starspyro')
  assert.equal(plan.matched.length, 1)
  const ch = Object.fromEntries(plan.matched[0].changes.map((c) => [c.field, c]))
  assert.equal(ch['conformation.walk'].to, 'Very good')
  assert.equal(ch.sireId.to, 's1')
  assert.equal(ch.damName.to, '♣️Zylkene *97.34')
  assert.equal(ch.showConfoBest, undefined) // best show never goes down
  const out = applyGame(mare, plan.matched[0].changes, plan.matched[0].row)
  assert.equal(out.sireId, 's1'); assert.equal(out.sireName, null)
  assert.equal(out.gpStats.speed, 97)
})

test('a new horse lands in the stable only if she owns it', () => {
  const plan = planGame([{ ...rec, owner: 'Someone' }], [], { breeds: ['Quarter'] }, 'Starspyro')
  const h = newHorseFromGame(plan.added[0], [], () => 'x')
  assert.equal(h.stable, 'Pedigree Only')
  assert.equal(h.genetics.dun, 'nd2/nd2')
})

test('a pedigree panel fills in parents for ancestors in the book, never overwriting', () => {
  const mk = (id, name, extra = {}) => ({ id, name, hrId: null, d: {}, conformation: {}, health: {}, gpStats: {}, genetics: {}, ...extra })
  const pie = mk('a', "Shepherd's Pie", { hrId: '1' })
  const sheet = mk('b', 'Clean Baking Sheet', { hrId: '2' })
  const oreo = mk('c', 'Mr. Overstuffed Oreo', { hrId: '3' })
  const kept = mk('d', 'Lamb', { hrId: '4', sireName: 'Typed by hand' })
  const handAdded = mk('e', 'My own mare') // not in any pedigree: must not appear
  const rec = { kind: 'photos', hrId: 'photos', pedigree: [
    { hrId: '2', name: 'Clean Baking Sheet', sire: { hrId: '3', name: 'Mr. Overstuffed Oreo' }, dam: { hrId: '9', name: 'Clean Them Up' } },
    { hrId: '4', name: 'Lamb', sire: { hrId: '7', name: 'Hollywood Vision' }, dam: { hrId: '8', name: 'Montana Cruzan' } },
  ] }
  const plan = planGame([rec], [pie, sheet, oreo, kept, handAdded], {}, null)
  const bySheet = plan.matched.find((m) => m.id === 'b')
  assert.deepEqual(bySheet.changes.map((c) => [c.field, c.to]), [['sireId', 'c'], ['damName', 'Clean Them Up']])
  const lamb = plan.matched.find((m) => m.id === 'd')
  assert.deepEqual(lamb.changes.map((c) => c.field), ['damName']) // the hand-typed sire stays
  assert.ok(!plan.matched.some((m) => m.id === 'e'))
  assert.equal(plan.added.length, 0)
})
