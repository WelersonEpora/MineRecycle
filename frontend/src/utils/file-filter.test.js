import test from 'node:test'
import assert from 'node:assert/strict'
import { filterFiles, hasFileFilter, normalizeTag } from './file-filter.js'

const files = [
  { id: 'cable', tags: ['Cables', 'Site A'], title: null },
  { id: 'pump', tags: ['Bombas Ação'], title: 'Pump room' },
  { id: 'titled', tags: [], title: 'Cables overview' },
  { id: 'bare', tags: [], title: null }
]
const ids = (list) => list.map((f) => f.id)

test('normalizeTag ignores case, accents and repeated spaces', () => {
  assert.equal(normalizeTag('  Bombas   AÇÃO '), 'bombas acao')
})

test('no filter shows every file, untagged included', () => {
  assert.equal(hasFileFilter({ q: '   ' }), false)
  assert.deepEqual(ids(filterFiles(files, { family: '', site: '', q: ' ' })), ['cable', 'pump', 'titled', 'bare'])
})

test('chips need a tag (or the title) equal to the value', () => {
  assert.deepEqual(ids(filterFiles(files, { family: 'cables' })), ['cable'])
  assert.deepEqual(ids(filterFiles(files, { family: 'Cables overview' })), ['titled'])
  assert.deepEqual(ids(filterFiles(files, { family: 'Cables', site: 'site a' })), ['cable'])
  assert.deepEqual(ids(filterFiles(files, { family: 'Cables', site: 'Site B' })), [])
  assert.deepEqual(ids(filterFiles(files, { family: '-' })), [])
})

test('search looks for the text inside tags and titles, without accents', () => {
  assert.deepEqual(ids(filterFiles(files, { q: 'acao' })), ['pump'])
  assert.deepEqual(ids(filterFiles(files, { q: 'cable' })), ['cable', 'titled'])
  assert.deepEqual(ids(filterFiles(files, { q: 'room' })), ['pump'])
  assert.deepEqual(ids(filterFiles(files, { family: 'Cables', q: 'site' })), ['cable'])
})

test('a file with no tag and no title never shows under a filter', () => {
  assert.ok(!ids(filterFiles(files, { q: 'a' })).includes('bare'))
})
