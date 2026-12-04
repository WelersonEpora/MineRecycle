// Filtro dos arquivos do pacote pelo filtro dos lotes (ESP-10, decisão de 2026-12-04). Na página do pacote, quando o
// visitante escolhe uma família, um site ou digita na busca da tabela de lotes, a galeria e os documentos do pacote
// mostram só os arquivos cujas TAGs combinam. O título do arquivo vale como mais uma TAG. Regras:
// - sem filtro: todos os arquivos;
// - chip de família ou de site: alguma TAG (ou o título) igual ao valor;
// - busca: alguma TAG (ou o título) contém o texto digitado;
// - filtros juntos: todos precisam combinar; arquivo sem TAG e sem título não aparece com filtro;
// - "-" (Sem família / Sem site) não combina com nenhum arquivo.
// Comparação sem maiúsculas, acentos nem espaços repetidos, como no backend (domain/attachment-tags.js).

export const NONE = '-'

export function normalizeTag(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function hasFileFilter({ family = '', site = '', q = '' } = {}) {
  return Boolean(family || site || normalizeTag(q))
}

function termsOf(file) {
  return [...(file.tags || []), file.title].map(normalizeTag).filter(Boolean)
}

function equalsValue(terms, value) {
  if (!value) return true
  if (value === NONE) return false
  const v = normalizeTag(value)
  return terms.includes(v)
}

export function filterFiles(files, filter = {}) {
  if (!hasFileFilter(filter)) return files
  const q = normalizeTag(filter.q)
  return files.filter((file) => {
    const terms = termsOf(file)
    if (!terms.length) return false
    if (!equalsValue(terms, filter.family) || !equalsValue(terms, filter.site)) return false
    return !q || terms.some((term) => term.includes(q))
  })
}
