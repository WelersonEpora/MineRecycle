import test from 'node:test'
import assert from 'node:assert/strict'
import { priceText, proposalForm, proposalBody } from './proposal.js'

const fmt = { money: (a, c) => `${c} ${a}`, price: (a, c) => `${c} ${a.toFixed(2)}`, unit: (u) => u }
const parse = (s) => {
  const t = String(s ?? '').trim()
  if (!t) return null
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN
}

test('the price shows as proposed: a lump sum or a price per unit', () => {
  assert.equal(priceText({ priceType: 'lump_sum', amount: 7800000, currency: 'BRL' }, fmt), 'BRL 7800000')
  assert.equal(priceText({ priceType: 'unit', amount: 26.3, currency: 'BRL', unit: 'kg' }, fmt), 'BRL 26.30/kg')
  assert.equal(priceText(null, fmt), '')
})

test('the form starts empty, or from a proposal', () => {
  const empty = proposalForm(null, String)
  assert.equal(empty.priceType, 'lump_sum')
  assert.equal(empty.currency, 'BRL')
  assert.equal(empty.scope, 'whole')
  const from = proposalForm({ priceType: 'unit', amount: 26.3, currency: 'USD', unit: 't', quantity: 280, scope: 'partial', scopeNote: 'No copper', taxesBy: 'buyer' }, String)
  assert.equal(from.amount, '26.3')
  assert.equal(from.quantity, '280')
  assert.equal(from.unit, 't')
  assert.equal(from.taxesBy, 'buyer')
})

test('the body: unit and quantity only for a unit price; invalid numbers are reported', () => {
  const lump = proposalBody({ ...proposalForm(null, String), amount: '1000', unit: 'kg', quantity: '5' }, parse)
  assert.equal(lump.body.unit, null)
  assert.equal(lump.body.quantity, null)
  assert.equal(lump.body.scopeNote, null)
  const unit = proposalBody({ ...proposalForm(null, String), priceType: 'unit', amount: '26.3', quantity: '', scope: 'partial', scopeNote: ' No copper ' }, parse)
  assert.equal(unit.body.unit, 'kg')
  assert.equal(unit.body.quantity, null)
  assert.equal(unit.body.scopeNote, 'No copper')
  assert.deepEqual(proposalBody({ ...proposalForm(null, String), amount: 'x', advanceAmount: '-1' }, parse).invalid, ['amount', 'advanceAmount'])
  assert.deepEqual(proposalBody({ ...proposalForm(null, String), priceType: 'unit', amount: '1', quantity: '0' }, parse).invalid, ['quantity'])
})
