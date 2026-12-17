"use strict";

// Prioridade de venda do lote (coluna "Priority" da planilha; decisão de 2026-12-17). Regras puras, na mesma ideia do
// armazenamento (lot-warehousing.js):
//
// - Número inteiro de 1 a 99 (hoje a planilha usa 1 a 4: a fase da venda), ou vazio.
// - `priority` é o valor que vale no sistema; `sheetPriority`, o que a planilha disse na última importação com a coluna.
// - O vendedor pode editar (um lote ou vários). A edição vale sobre a planilha até uma reimportação trazer outro valor
//   para aquele lote; editar para o valor da planilha é o mesmo que voltar a segui-la.
// - Só a equipe vê.

const PRIORITY_MIN = 1;
const PRIORITY_MAX = 99;

// Valor da planilha ou da tela -> { value } (null = vazio) ou { error: "invalid" }. Aceita número ou texto com só
// dígitos ("2", "2.0" do Excel vira 2); nada de "P2", fração ou fora de 1 a 99.
function parsePriority(raw) {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw !== "number" && typeof raw !== "string") return { error: "invalid" };
  const text = String(raw).trim();
  if (text === "") return { value: null };
  if (!/^\d+(\.0+)?$/.test(text)) return { error: "invalid" };
  const value = Number(text);
  if (!Number.isInteger(value) || value < PRIORITY_MIN || value > PRIORITY_MAX) return { error: "invalid" };
  return { value };
}

// Edição pedida na tela. lot = { sheetPriority, source }; raw = número ou texto (vazio = sem valor).
// -> { error } ou { priority, edited } (edited = false: o lote segue a planilha). Lote criado no sistema não tem
// planilha a seguir: o valor é só o valor, nunca "editado".
function planPriorityEdit(lot, raw) {
  const parsed = parsePriority(raw);
  if (parsed.error) return parsed;
  return { priority: parsed.value, edited: lot.source !== "system" && parsed.value !== (lot.sheetPriority ?? null) };
}

// Reimportação com a coluna na planilha. current = { priority, sheetPriority, priorityEditedAt } (ou undefined, lote
// novo); sheetValue = o que a planilha diz agora (já convertido).
// -> { priority, sheetPriority, editCleared } (editCleared: havia edição e a planilha passou a mandar).
function reimportPriority(current, sheetValue) {
  const value = sheetValue ?? null;
  if (current?.priorityEditedAt) {
    if ((current.sheetPriority ?? null) === value) return { priority: current.priority ?? null, sheetPriority: value, editCleared: false };
    return { priority: value, sheetPriority: value, editCleared: true };
  }
  return { priority: value, sheetPriority: value, editCleared: false };
}

module.exports = { PRIORITY_MIN, PRIORITY_MAX, parsePriority, planPriorityEdit, reimportPriority };
