"use strict";

const { AUTO_PACKAGE_SOURCES } = require("./constants");

// Pacotes automáticos (decisão de 2026-11-19, revista em 2026-11-26): a importação cria um pacote por valor de cada
// coluna de agrupamento da planilha de lotes (sistema vinculado, família comercial, subfamília), já com os lotes desse
// valor. Depois de criado, o pacote é do vendedor, como um manual: a reimportação não mexe nos lotes dele (nem
// acrescenta lotes novos da planilha) e só cria pacotes para valores que ainda não têm pacote. Regra pura.

// Espaços repetidos viram um, sem espaço nas pontas. Vazio = null.
function cleanGroupValue(value) {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return text || null;
}

// Chave de comparação: "Cables", "cables" e " CABLES " são o mesmo pacote (o banco garante o mesmo, por lower()).
function groupKey(value) {
  const clean = cleanGroupValue(value);
  return clean ? clean.toLowerCase() : null;
}

// Ordem natural dos números de lote ("2" antes de "10", "10A" depois de "10").
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
function compareLotNumbers(a, b) {
  return collator.compare(String(a), String(b));
}

// lots = [{ lotNumber, linkedSystem, commercialFamily, subfamily, withdrawn }]: a lista de lotes depois da importação.
// packages = [{ source, sourceValue }]: os pacotes automáticos existentes.
// -> { create: [{ source, sourceValue, lotNumbers }], existing: n (valores da planilha que já têm pacote) }
function planAutoPackages(lots, packages) {
  const sorted = lots.filter((l) => !l.withdrawn).sort((a, b) => compareLotNumbers(a.lotNumber, b.lotNumber));

  // Grupos que a planilha forma: source -> key -> { sourceValue, lotNumbers }.
  const groups = new Map(AUTO_PACKAGE_SOURCES.map((s) => [s.source, new Map()]));
  for (const lot of sorted) {
    for (const { source, field } of AUTO_PACKAGE_SOURCES) {
      const key = groupKey(lot[field]);
      if (!key) continue;
      const bySource = groups.get(source);
      if (!bySource.has(key)) bySource.set(key, { sourceValue: cleanGroupValue(lot[field]), lotNumbers: [] });
      bySource.get(key).lotNumbers.push(lot.lotNumber);
    }
  }

  const seen = new Set(packages.map((pkg) => `${pkg.source}\u0000${groupKey(pkg.sourceValue)}`));
  const create = [];
  let existing = 0;
  for (const { source } of AUTO_PACKAGE_SOURCES) {
    const entries = [...groups.get(source).entries()].sort((a, b) => collator.compare(a[1].sourceValue, b[1].sourceValue));
    for (const [key, group] of entries) {
      if (seen.has(`${source}\u0000${key}`)) existing += 1;
      else create.push({ source, sourceValue: group.sourceValue, lotNumbers: group.lotNumbers });
    }
  }

  return { create, existing };
}

module.exports = { planAutoPackages, cleanGroupValue, groupKey, compareLotNumbers };
