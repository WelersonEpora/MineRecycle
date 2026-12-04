"use strict";

// TAGs dos arquivos (ESP-10, decisão de 2026-12-04). Texto livre, uma ou mais por arquivo, opcionais. A comparação
// nunca diferencia maiúsculas, acentos nem espaços repetidos: "Cabos", "cabos" e " CABOS " são a mesma TAG. Grava-se
// a grafia da primeira ocorrência. O filtro dos arquivos na página do pacote fica no frontend
// (frontend/src/utils/file-filter.js), com a mesma normalização.

const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 60;

// Forma de comparação: sem acento, minúscula, espaços simples.
function normalizeTag(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Grafia gravada: só limpa os espaços.
const cleanTag = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

// Entrada da API: array de textos ou, no envio multipart, o mesmo array em JSON. Devolve as TAGs limpas e sem
// repetição, ou { error } com o código do campo.
function parseTags(input) {
  let list = input;
  if (input === undefined || input === null || input === "") return { tags: [] };
  if (typeof input === "string") {
    try {
      list = JSON.parse(input);
    } catch {
      return { error: "invalid" };
    }
  }
  if (!Array.isArray(list) || list.some((t) => typeof t !== "string")) return { error: "invalid" };
  const seen = new Set();
  const tags = [];
  for (const raw of list) {
    const tag = cleanTag(raw);
    const key = normalizeTag(tag);
    if (!key || seen.has(key)) continue;
    if (tag.length > MAX_TAG_LENGTH) return { error: "too_long" };
    seen.add(key);
    tags.push(tag);
  }
  if (tags.length > MAX_TAGS) return { error: "too_many" };
  return { tags };
}

// Sugestões do campo de TAGs: primeiro os valores esperados (família e site dos lotes), depois as TAGs já usadas,
// sem repetição (pela forma normalizada) e em ordem alfabética dentro de cada grupo.
const collator = new Intl.Collator("pt", { sensitivity: "base", numeric: true });
function tagSuggestions(expected = [], used = []) {
  const seen = new Set();
  const pick = (values) =>
    values
      .map(cleanTag)
      .filter((v) => {
        const key = normalizeTag(v);
        if (!key || key === "-" || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort(collator.compare);
  const first = pick(expected);
  return [...first, ...pick(used)];
}

module.exports = { normalizeTag, parseTags, tagSuggestions, MAX_TAGS, MAX_TAG_LENGTH };
