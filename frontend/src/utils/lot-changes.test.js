import test from 'node:test'
import assert from 'node:assert/strict'
import { lotChangesMessage } from './lot-changes.js'

// t falso: devolve a chave e os parâmetros, para conferir a montagem da mensagem.
const t = (key, params) => `${key}${params ? JSON.stringify(params) : ''}`

test('lotChangesMessage: count only when every lot changed', () => {
  assert.equal(lotChangesMessage(t, 2, [], 'seller.lotsAdded'), 'seller.lotsAdded{"n":2}')
})

test('lotChangesMessage groups the rejected lots by reason', () => {
  const msg = lotChangesMessage(
    t,
    1,
    [
      { lotNumber: 'P-1', reason: 'LOT_ALREADY_IN_PACKAGE' },
      { lotNumber: null, reason: 'LOT_NOT_FOUND' },
      { lotNumber: 'P-3', reason: 'LOT_ALREADY_IN_PACKAGE' }
    ],
    'seller.lotsAdded'
  )
  assert.equal(
    msg,
    'seller.lotsAdded{"n":1} seller.lotsRejected.LOT_ALREADY_IN_PACKAGE{"lots":"P-1, P-3","n":2} seller.lotsRejected.LOT_NOT_FOUND{"lots":"","n":1}'
  )
})
