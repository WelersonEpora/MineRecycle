"use strict";

// Armazenamento do lote (coluna "Storage" da planilha; decisões de 2026-11-30). Regras puras. (O nome do arquivo evita
// "storage", que a regra de pureza do ESLint reserva para src/storage.)
//
// - `storage` é o valor que vale no sistema; `sheetStorage`, o que a planilha disse na última importação com a coluna.
// - O vendedor pode editar o valor (um lote ou vários). A edição vale sobre a planilha até uma reimportação trazer
//   outro valor para aquele lote; aí a planilha volta a mandar (mesma ideia do ajuste manual da situação).
// - Editar para o mesmo valor da planilha é o mesmo que voltar a seguir a planilha.

const STORAGE_MAX = 60;

// Texto digitado ou lido -> valor limpo (espaços juntados), ou null se vazio.
function cleanStorage(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).replace(/\s+/g, " ").trim();
  return text === "" ? null : text;
}

// Edição pedida na tela. lot = { sheetStorage, source }; value = texto (vazio = sem valor).
// -> { error } ou { storage, edited } (edited = false: o lote segue a planilha). Lote criado no sistema (ESP-13) não
// tem planilha a seguir: o valor é só o valor, nunca "editado".
function planStorageEdit(lot, value) {
  const storage = cleanStorage(value);
  if (storage && storage.length > STORAGE_MAX) return { error: "too_long" };
  return { storage, edited: lot.source !== "system" && storage !== (lot.sheetStorage ?? null) };
}

// Reimportação com a coluna na planilha. current = { storage, sheetStorage, storageEditedAt } (ou undefined, lote
// novo); sheetValue = o que a planilha diz agora (já limpo).
// -> { storage, sheetStorage, editCleared } (editCleared: havia edição e a planilha passou a mandar).
function reimportStorage(current, sheetValue) {
  const value = sheetValue ?? null;
  if (current?.storageEditedAt) {
    if ((current.sheetStorage ?? null) === value) return { storage: current.storage ?? null, sheetStorage: value, editCleared: false };
    return { storage: value, sheetStorage: value, editCleared: true };
  }
  return { storage: value, sheetStorage: value, editCleared: false };
}

module.exports = { STORAGE_MAX, cleanStorage, planStorageEdit, reimportStorage };
