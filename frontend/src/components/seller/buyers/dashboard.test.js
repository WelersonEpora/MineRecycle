import test from 'node:test'
import assert from 'node:assert/strict'
import { filterPackages, filterRows, phases, responsibles, phaseOf, dashboardCards, DEFAULT_STATUSES, DEFAULT_SORT, dashboardQuery, readDashboardQuery } from './dashboard.js'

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

test('the dashboard cards add up the listed packages; late packages can be filtered', () => {
  const list = [
    { id: 'a', proposals: 2, bestOffer: { usd: 150 }, plan: { estimate: { usd: 100 }, delayDays: 30 } },
    { id: 'b', proposals: 1, bestOffer: { usd: 50 }, plan: { estimate: null, delayDays: 0 } },
    { id: 'c', proposals: 0, bestOffer: null, plan: { estimate: { usd: 400 }, delayDays: null } }
  ]
  const r = [
    { company: { id: 'x' }, package: { id: 'a' } },
    { company: { id: 'x' }, package: { id: 'b' } },
    { company: { id: 'y' }, package: { id: 'z' } }
  ]
  const c = dashboardCards(list, r)
  assert.deepEqual(c, { packages: 3, companies: 1, proposals: 3, bestOffers: 200, estimates: 500, ratio: 1.5, late: 1 })
  assert.deepEqual(filterPackages(list.map((p) => ({ ...p, number: 1, name: p.id })), { late: true }).map((p) => p.id), ['a'])
  assert.equal(dashboardCards([], []).ratio, null)
})

test('the dashboard filters by package status; draft, sold and inactive start unchecked', () => {
  const list = ['draft', 'active', 'sold', 'under_negotiation', 'inactive'].map((status, i) => ({ id: String(i), number: i, name: status, status }))
  assert.deepEqual(filterPackages(list, { statuses: DEFAULT_STATUSES }).map((p) => p.status), ['active', 'under_negotiation'])
  assert.equal(filterPackages(list, { statuses: null }).length, 5)
  assert.equal(filterPackages(list, { statuses: [] }).length, 0)
})

test('the dashboard state goes to the address and comes back', () => {
  const filters = { q: 'pump', phase: '2', responsible: 'me', late: true, statuses: ['active'] }
  const query = dashboardQuery(filters, { field: 'delayDays', order: 'desc' }, 'p1')
  assert.deepEqual(query, { q: 'pump', phase: '2', resp: 'me', late: '1', st: 'active', sort: 'delayDays:desc', package: 'p1' })
  assert.deepEqual(readDashboardQuery(query), { filters, sort: { field: 'delayDays', order: 'desc' }, packageId: 'p1' })
  // O padrão não vai para o endereço; nenhuma situação marcada vira "-".
  assert.deepEqual(dashboardQuery({ q: '', phase: '', responsible: '', late: false, statuses: [...DEFAULT_STATUSES] }, DEFAULT_SORT, null), {})
  assert.equal(dashboardQuery({ q: '', phase: '', responsible: '', late: false, statuses: [] }, DEFAULT_SORT).st, '-')
  assert.deepEqual(readDashboardQuery({ st: '-' }).filters.statuses, [])
  assert.deepEqual(readDashboardQuery({}).filters.statuses, DEFAULT_STATUSES)
  assert.deepEqual(readDashboardQuery({ sort: 'x' }).sort, DEFAULT_SORT)
})
