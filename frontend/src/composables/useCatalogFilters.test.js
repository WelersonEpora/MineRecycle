import test from 'node:test'
import assert from 'node:assert/strict'
import { filtersFromQuery, filtersToQuery, activeFilterCount } from './useCatalogFilters.js'

test('filters round-trip through the URL query', () => {
  const f = filtersFromQuery({ q: ' brick ', level: 'family', origin: 'anm', site: 'Site A' })
  assert.deepEqual(f, { q: ' brick ', level: 'family', origin: 'ANM', site: 'Site A' })
  assert.deepEqual(filtersToQuery(f), { q: 'brick', level: 'family', origin: 'ANM', site: 'Site A' })
})

test('empty filters leave a clean URL', () => {
  assert.deepEqual(filtersToQuery(filtersFromQuery({})), {})
  assert.deepEqual(filtersFromQuery({ q: ['a', 'b'] }).q, 'a')
})

test('active filter count', () => {
  assert.equal(activeFilterCount(filtersFromQuery({})), 0)
  assert.equal(activeFilterCount(filtersFromQuery({ level: 'family', q: 'x', origin: 'VTM' })), 3)
})
