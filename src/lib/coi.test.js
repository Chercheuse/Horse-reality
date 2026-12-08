import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeCoi, repeatedAncestors, pathLabel } from './coi.js'

const herd = (rows) => new Map(rows.map(([id, sireId, damId]) => [id, { id, sireId, damId }]))

test('unrelated parents give 0', () => {
  const m = herd([['a'], ['b'], ['c', 'a', 'b']])
  assert.equal(makeCoi(m).of('c'), 0)
})

test('full siblings mated: 25%', () => {
  const m = herd([['s'], ['d'], ['x', 's', 'd'], ['y', 's', 'd'], ['f', 'x', 'y']])
  assert.equal(makeCoi(m).of('f'), 0.25)
})

test('parent x offspring: 25%', () => {
  const m = herd([['s'], ['d'], ['k', 's', 'd'], ['f', 's', 'k']])
  assert.equal(makeCoi(m).of('f'), 0.25)
})

test('half siblings mated: 12.5%', () => {
  const m = herd([['s'], ['d1'], ['d2'], ['x', 's', 'd1'], ['y', 's', 'd2'], ['f', 'x', 'y']])
  assert.equal(makeCoi(m).of('f'), 0.125)
})

test('first cousins: 6.25%, and the pairing helper agrees before the foal exists', () => {
  const m = herd([['s'], ['d'], ['a', 's', 'd'], ['b', 's', 'd'], ['m1'], ['m2'],
    ['x', 'a', 'm1'], ['y', 'm2', 'b'], ['f', 'x', 'y']])
  const c = makeCoi(m)
  assert.equal(c.of('f'), 0.0625)
  assert.equal(c.pairing('x', 'y'), 0.0625)
})

test('repeated ancestors and path labels', () => {
  const m = herd([['s'], ['d'], ['x', 's', 'd'], ['y', 's', 'd'], ['f', 'x', 'y']])
  assert.deepEqual([...repeatedAncestors(m, 'f')].sort(), ['d', 's'])
  assert.equal(pathLabel('SDS'), "Sire's dam's sire")
})
