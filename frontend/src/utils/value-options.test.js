import test from 'node:test'
import assert from 'node:assert/strict'
import { filterOptions, mergeOptions, valueState } from './value-options.js'

const options = [
  { value: 'Bombas', count: 3 },
  { value: 'Elétrica', count: 2 },
  { value: 'Refratários', count: 12 },
  { value: 'Tubos e bombas', count: 1 }
]

test('filterOptions keeps everything without text, up to the limit', () => {
  assert.equal(filterOptions(options, '').length, 4)
  assert.equal(filterOptions(options, '', 2).length, 2)
})

test('filterOptions matches without case or accents, starting matches first', () => {
  assert.deepEqual(filterOptions(options, 'BOMB').map((o) => o.value), ['Bombas', 'Tubos e bombas'])
  assert.deepEqual(filterOptions(options, 'eletr').map((o) => o.value), ['Elétrica'])
})

test('valueState tells empty, existing, respelled and new values apart', () => {
  assert.deepEqual(valueState(options, '  '), { state: 'empty' })
  assert.deepEqual(valueState(options, 'Bombas '), { state: 'existing' })
  assert.deepEqual(valueState(options, 'eletrica'), { state: 'respelled', match: 'Elétrica' })
  assert.deepEqual(valueState(options, 'Válvulas  novas'), { state: 'new', value: 'Válvulas novas' })
})

test('mergeOptions adds the current and sheet values once, sorted', () => {
  assert.deepEqual(mergeOptions([{ value: 'B', count: 1 }], ['A', 'B', null]), [
    { value: 'A', count: 0 },
    { value: 'B', count: 1 }
  ])
})
