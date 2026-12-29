import test from 'node:test'
import assert from 'node:assert/strict'
import { filterByStage, isClosed } from './stages.js'

const rows = [{ stage: 'mapped' }, { stage: 'proposal' }, { stage: 'declined' }, { stage: 'winner' }]

test('filters the funnel by an open stage, by the closed ones or not at all', () => {
  assert.equal(filterByStage(rows, '').length, 4)
  assert.deepEqual(filterByStage(rows, 'proposal'), [{ stage: 'proposal' }])
  assert.deepEqual(filterByStage(rows, 'closed').map((r) => r.stage), ['declined', 'winner'])
})

test('knows the closed stages', () => {
  assert.equal(isClosed('winner'), true)
  assert.equal(isClosed('viewed'), false)
})
