import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCsv, planImport, applyChanges, mapBreed, isoDate, newHorseFromRow } from './hrtoolkit.js'

// Same header shape as a real HRToolkit v3.0.2 export (trimmed to the columns we read).
const CSV = [
  'ID,Name,Public Tag,Private Tag,Breed,Sex,Birthdate,COI,Owned,Owner,GP,BT,AT Highest Score,Highest Score,Highest Competition Result,Walk,Trot,Canter,Gallop,Posture,Head,Neck,Back,Shoulders,Frontlegs,Hindquarters,Socks,Last Saved,DR,DR Score%',
  '111,Known Mare,,,Quarter Horse,M,22-06-2026,3.13,Yes,me (#1),900,,96.1,95.2,91.4,VG,VG,G,A,BA,VG,VG,VG,VG,VG,VG,VG,2026-12-08T12:50:13.220Z,182,63.970',
  '222,Brand New Colt,,,Appaloosa Horse,S,01-12-2026,0.00,Yes,me (#1),540,,,,,G,G,G,G,G,G,G,G,G,G,G,G,2026-12-08T12:50:13.220Z,,',
].join('\n')

const herd = [{ id: 'h1', hrId: '111', name: 'Known Mare', breed: 'Quarter', coi: null, showConfoBest: 97, conformation: { walk: 'Good' } }]

test('parses and maps game values', () => {
  assert.equal(isoDate('22-06-2026'), '2026-06-22')
  assert.equal(mapBreed('Quarter Horse', ['Quarter', 'Appaloosa']), 'Quarter')
  assert.equal(mapBreed('Appaloosa Horse', ['Quarter', 'Appaloosa']), 'Appaloosa')
  assert.equal(mapBreed('Lipizzaner Horse', []), 'Lipizzaner')
})

test('plans changes for a known horse, never lowers a best score', () => {
  const plan = planImport(parseCsv(CSV), herd, { breeds: ['Quarter', 'Appaloosa'] })
  assert.equal(plan.matched.length, 1)
  assert.equal(plan.added.length, 1)
  const ch = Object.fromEntries(plan.matched[0].changes.map((c) => [c.field, c.to]))
  assert.equal(ch.coi, 3.13)
  assert.equal(ch.showConfoBest, undefined, 'typed 97 beats CSV 96.1')
  assert.equal(ch.showCompBest, 91.4)
  assert.equal(ch['conformation.walk'], 'Very good')
  assert.equal(ch['conformation.gallop'], 'Average')
  assert.deepEqual(plan.ownedNames, ['Known Mare', 'Brand New Colt'])
})

test('applies changes and builds new horses', () => {
  const plan = planImport(parseCsv(CSV), herd, { breeds: ['Quarter', 'Appaloosa'] })
  const m = plan.matched[0]
  const out = applyChanges(herd[0], m.changes, m.row)
  assert.equal(out.coi, 3.13)
  assert.equal(out.conformation.walk, 'Very good')
  assert.equal(out.toolkit.disciplines.DR.gp, 182)
  const nh = newHorseFromRow(plan.added[0], herd, () => 'new1')
  assert.equal(nh.gender, 'Stallion')
  assert.equal(nh.breed, 'Appaloosa')
  assert.equal(nh.stable, 'In My Stable')
})
