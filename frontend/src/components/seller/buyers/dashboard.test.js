import test from 'node:test'
import assert from 'node:assert/strict'
import { filterPackages, filterRows, phases, responsibles, phaseOf } from './dashboard.js'

const ana = { id: 'u1', name: 'Ana' }
const bia = { id: 'u2', name: 'Bia' }
const pkgs = [
  { id: 'p1', number: 12, name: 'Cabos de média tensão', priority: 1, responsible: ana },
  { id: 'p2', number: 40, name: 'Planta de beneficiamento', priority: 2, responsible: bia },
  { id: 'p3', number: 7, name: 'Bombas', priority: null, responsible: null }
]
const rows = [
  { stage: 'proposal', company: { name: 'Alfa Metais' }, package: pkgs[0] },
  { stage: 'mapped', company: { name: 'Beta Sucatas' }, package: pkgs[0] },
  { stage: 'declined', company: { name: 'Gama Trading' }, package: pkgs[1] },
  { stage: 'contacted', company: { name: 'Alfa Metais' }, package: pkgs[2] }
]

test('the sales dashboard filters packages by phase, responsible and text', () => {
  assert.equal(phaseOf(pkgs[2]), '-')
  assert.deepEqual(filterPackages(pkgs, { phase: '1' }).map((p) => p.id), ['p1'])
  assert.deepEqual(filterPackages(pkgs, { phase: '-' }).map((p) => p.id), ['p3'])
  assert.deepEqual(filterPackages(pkgs, { responsible: 'me', myId: 'u2' }).map((p) => p.id), ['p2'])
  assert.deepEqual(filterPackages(pkgs, { responsible: 'none' }).map((p) => p.id), ['p3'])
  assert.deepEqual(filterPackages(pkgs, { responsible: 'u1' }).map((p) => p.id), ['p1'])
  assert.deepEqual(filterPackages(pkgs, { q: 'media' }).map((p) => p.id), ['p1'])
  assert.deepEqual(filterPackages(pkgs, { q: '#40' }).map((p) => p.id), ['p2'])
  assert.equal(filterPackages(pkgs).length, 3)
})

test('the company view filters by company or package text, stage, phase and responsible', () => {
  assert.equal(filterRows(rows, { q: 'alfa' }).length, 2)
  assert.equal(filterRows(rows, { q: 'bombas' }).length, 1)
  assert.deepEqual(filterRows(rows, { stage: 'closed' }).map((r) => r.company.name), ['Gama Trading'])
  assert.equal(filterRows(rows, { phase: '1', stage: 'mapped' }).length, 1)
  assert.equal(filterRows(rows, { responsible: 'u1' }).length, 2)
})

test('phases come in order with the packages without priority last; responsibles by name', () => {
  assert.deepEqual(phases(pkgs), ['1', '2', '-'])
  assert.deepEqual(responsibles(pkgs).map((r) => r.name), ['Ana', 'Bia'])
})
