import test from 'node:test'
import assert from 'node:assert/strict'
import { sellerFiltersFromQuery, sellerFiltersToQuery, applyStatus, applyLocalFilters, matchesResponsible } from './sellerPackageFilters.js'

test('seller filters round-trip through the URL query', () => {
  const f = sellerFiltersFromQuery({ status: 'draft', level: 'family', originId: 'abc', site: 'Site A', priority: '2', responsible: 'me', q: ' kiln ' })
  assert.deepEqual(f, { status: 'draft', level: 'family', originId: 'abc', site: 'Site A', priority: '2', responsible: 'me', q: ' kiln ' })
  assert.deepEqual(sellerFiltersToQuery(f), { status: 'draft', level: 'family', originId: 'abc', site: 'Site A', priority: '2', responsible: 'me', q: 'kiln' })
  // Prioridade: só número de até 2 dígitos ou "-".
  assert.equal(sellerFiltersFromQuery({ priority: '-' }).priority, '-')
  assert.equal(sellerFiltersFromQuery({ priority: 'P1' }).priority, '')
  assert.deepEqual(sellerFiltersToQuery(sellerFiltersFromQuery({})), {})
  assert.equal(sellerFiltersFromQuery({ q: ['a', 'b'] }).q, 'a')
})

test('status facet counts every status and filters the list', () => {
  const pkgs = [{ status: 'draft' }, { status: 'active' }, { status: 'draft' }]
  const { items, facet } = applyStatus(pkgs, 'draft', ['draft', 'active', 'sold'])
  assert.equal(items.length, 2)
  assert.deepEqual(facet, {
    all: 3,
    options: [
      { value: 'draft', count: 2 },
      { value: 'active', count: 1 },
      { value: 'sold', count: 0 }
    ]
  })
  assert.equal(applyStatus(pkgs, '', ['draft']).items.length, 3)
})

test('responsible filter: mine, none or a user', () => {
  const p = { responsibleId: 'u1' }
  assert.equal(matchesResponsible(p, '', 'u1'), true)
  assert.equal(matchesResponsible(p, 'me', 'u1'), true)
  assert.equal(matchesResponsible(p, 'me', 'u2'), false)
  assert.equal(matchesResponsible(p, 'me', null), false)
  assert.equal(matchesResponsible(p, 'none', 'u1'), false)
  assert.equal(matchesResponsible({ responsibleId: null }, 'none', 'u1'), true)
  assert.equal(matchesResponsible(p, 'u1', 'u2'), true)
})

test('status and responsible count each other, not themselves', () => {
  const pkgs = [
    { status: 'draft', responsibleId: 'u1' },
    { status: 'active', responsibleId: 'u1' },
    { status: 'draft', responsibleId: null },
    { status: 'active', responsibleId: 'u2' }
  ]
  const r = applyLocalFilters(pkgs, { status: 'active', responsible: 'me' }, ['draft', 'active'], 'u1')
  assert.equal(r.items.length, 1)
  // Situação: só os meus (u1), sem filtrar a situação.
  assert.deepEqual(r.statusFacet, { all: 2, options: [{ value: 'draft', count: 1 }, { value: 'active', count: 1 }] })
  // Responsável: só os ativos, sem filtrar o responsável.
  assert.equal(r.responsibleFacet.all, 2)
  assert.equal(r.responsibleFacet.mine, 1)
  assert.equal(r.responsibleFacet.none, 0)
  assert.equal(r.responsibleFacet.byUser.get('u2'), 1)
  assert.equal(applyLocalFilters(pkgs, { status: '', responsible: 'none' }, ['draft'], 'u1').items.length, 1)
})
