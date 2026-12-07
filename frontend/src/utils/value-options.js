// Campo de lista com valor novo ("Editar lote", decisão de 2026-12-07): sugere os valores que já existem e aceita um
// novo, sem criar grafia diferente do mesmo valor. A comparação ignora maiúsculas, acentos e espaços repetidos, como no
// backend (domain/lot-edit.js, que grava a grafia existente).
import { normalizeTag } from './file-filter.js'

// Opções que contêm o texto digitado; as que começam com ele vêm primeiro. options = [{ value, count }].
export function filterOptions(options, text, limit = 50) {
  const key = normalizeTag(text)
  if (!key) return options.slice(0, limit)
  const starts = []
  const contains = []
  for (const o of options) {
    const v = normalizeTag(o.value)
    if (v.startsWith(key)) starts.push(o)
    else if (v.includes(key)) contains.push(o)
  }
  return [...starts, ...contains].slice(0, limit)
}

// Situação do texto digitado: 'empty', 'existing' (igual a uma opção), 'respelled' (igual sem maiúsculas ou acentos:
// será gravado como `match`) ou 'new' (nenhuma opção igual).
export function valueState(options, text) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (!value) return { state: 'empty' }
  if (options.some((o) => o.value === value)) return { state: 'existing' }
  const key = normalizeTag(value)
  const match = options.find((o) => normalizeTag(o.value) === key)
  return match ? { state: 'respelled', match: match.value } : { state: 'new', value }
}

// Junta as opções da base com valores que precisam aparecer (o atual e o da planilha), sem repetir, em ordem alfabética.
export function mergeOptions(options, extra = []) {
  const list = [...options]
  for (const v of extra) if (v && !list.some((o) => o.value === v)) list.push({ value: v, count: 0 })
  return list.sort((a, b) => a.value.localeCompare(b.value, undefined, { sensitivity: 'base', numeric: true }))
}
