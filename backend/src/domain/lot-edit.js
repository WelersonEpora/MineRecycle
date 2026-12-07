"use strict";

// Edição dos campos da planilha pelo vendedor (ESP-06, decisões de 2026-12-04). Regras puras, na mesma ideia do
// armazenamento (lot-warehousing.js), campo a campo:
//
// - Campos: descrição do lote (título), fornecedor, site, sistema vinculado e família comercial. A subfamília ficou de
//   fora (nenhum lote a tem preenchida; decisão do usuário de 2026-12-04): segue sempre a planilha.
// - As colunas do lote guardam o valor que vale no sistema. `sheetValues` guarda, só para os campos editados, o que a
//   planilha dizia (chave ausente = o campo segue a planilha). Editar para o valor da planilha volta a segui-la.
// - A edição de um campo vale até uma reimportação trazer outro valor para aquele campo do lote; aí a planilha volta a
//   mandar naquele campo.
// - A descrição é obrigatória. Os outros quatro aceitam valor novo (decisão de 2026-12-07; antes, só os existentes),
//   mas sem criar grafia diferente do mesmo valor: se o texto bate, sem maiúsculas, acentos nem espaços repetidos, com
//   um valor de outro lote ou com o da planilha, grava-se essa grafia ("weg" vira "WEG").
// - Pacotes não mudam com a edição: o lote continua onde está (pacotes só a importação cria).
// - Sem histórico por campo (decisão do usuário): só quem editou por último e quando.

const { normalizeTag } = require("./attachment-tags");

const LOT_FIELD_MAX = { siteName: 120, title: 5000, masterSupplier: 200, linkedSystem: 200, commercialFamily: 200, subfamily: 200 };
const LOT_EDIT_FIELDS = ["title", "masterSupplier", "siteName", "linkedSystem", "commercialFamily"];
// Campos de lista: sugerem os valores da base e aceitam valor novo (com a grafia existente, se houver).
const LOT_LIST_FIELDS = LOT_EDIT_FIELDS.filter((f) => f !== "title");

// Texto -> valor limpo (espaços e quebras de linha juntados, como na importação), ou null se vazio.
function cleanField(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).replace(/\s+/g, " ").trim();
  return text === "" ? null : text;
}

// O que a planilha diz do campo: o guardado em sheetValues, se o campo foi editado; senão, o próprio valor.
function sheetValueOf(lot, field) {
  const saved = lot.sheetValues || {};
  return Object.hasOwn(saved, field) ? (saved[field] ?? null) : (lot[field] ?? null);
}

// Grafia a gravar num campo de lista. candidates = o valor da planilha e os de outros lotes. Igual a um deles, fica;
// igual sem maiúsculas, acentos e espaços, vira a grafia existente (a da planilha primeiro); senão, valor novo como
// digitado. O valor atual do próprio lote não conta, para poder corrigir a grafia de um valor que só ele tem.
function canonicalValue(value, candidates) {
  if (!value) return value;
  const list = candidates.filter(Boolean);
  if (list.includes(value)) return value;
  const key = normalizeTag(value);
  return list.find((c) => normalizeTag(c) === key) ?? value;
}

// Valida um campo. -> código do erro, ou null.
function fieldError(field, raw, value) {
  if (raw !== null && typeof raw !== "string") return "invalid";
  if (field === "title" && !value) return "required";
  if (value && value.length > LOT_FIELD_MAX[field]) return "too_long";
  return null;
}

// Edição pedida na tela. lot = { ...campos, sheetValues }; input = só os campos enviados; known = { campo: [valores] }
// com os valores de outros lotes para os campos de lista enviados (bastam os que batem com o enviado).
// -> { error: { field, code } } ou { changes, sheetValues, changed } (changed: algum valor ou marcação mudou).

function planLotEdit(lot, input, known = {}) {
  const changes = {};
  const sheetValues = { ...lot.sheetValues };
  for (const field of LOT_EDIT_FIELDS) {
    if (input[field] === undefined) continue;
    let value = typeof input[field] === "string" ? cleanField(input[field]) : null;
    const code = fieldError(field, input[field], value);
    if (code) return { error: { field, code } };
    const sheet = sheetValueOf(lot, field);
    if (LOT_LIST_FIELDS.includes(field)) value = canonicalValue(value, [sheet, ...(known[field] || [])]);
    const current = lot[field] ?? null;
    if (value === sheet) delete sheetValues[field];
    else sheetValues[field] = sheet;
    if (value !== current) changes[field] = value;
  }
  const changed = Object.keys(changes).length > 0 || !sameSheetValues(lot.sheetValues, sheetValues);
  return { changes, sheetValues: sortKeys(sheetValues), changed };
}

// Reimportação. current = lote no banco (ou undefined, lote novo); sheetData = campos lidos da planilha (já limpos).
// -> { values, sheetValues, cleared } (cleared: [{ field, value, sheetValue }], edições que a planilha substituiu com
// valor diferente; a planilha passar a dizer o mesmo que a edição só desfaz a marcação).
function reimportLotFields(current, sheetData) {
  const values = {};
  const sheetValues = {};
  const cleared = [];
  const saved = current?.sheetValues || {};
  for (const field of LOT_EDIT_FIELDS) {
    const sheet = sheetData[field] ?? null;
    if (!current || !Object.hasOwn(saved, field)) {
      values[field] = sheet;
      continue;
    }
    if ((saved[field] ?? null) === sheet) {
      values[field] = current[field] ?? null;
      if (values[field] !== sheet) sheetValues[field] = sheet;
      continue;
    }
    values[field] = sheet;
    if ((current[field] ?? null) !== sheet) cleared.push({ field, value: current[field] ?? null, sheetValue: sheet });
  }
  return { values, sheetValues: sortKeys(sheetValues), cleared };
}

// Mesmas edições, sem depender da ordem das chaves (o jsonb do Postgres reordena).
function sameSheetValues(a, b) {
  return JSON.stringify(sortKeys(a || {})) === JSON.stringify(sortKeys(b || {}));
}

function sortKeys(obj) {
  return Object.fromEntries(Object.keys(obj).sort((a, b) => a.localeCompare(b)).map((k) => [k, obj[k]]));
}

module.exports = { LOT_FIELD_MAX, LOT_EDIT_FIELDS, LOT_LIST_FIELDS, cleanField, canonicalValue, sheetValueOf, planLotEdit, reimportLotFields, sameSheetValues };
