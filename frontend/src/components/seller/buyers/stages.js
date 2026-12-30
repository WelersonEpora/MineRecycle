// Etapas de cada empresa em cada pacote (2026-12-20), na ordem. Espelho de backend/src/domain/buyer-funnel.js.
export const OPEN_STAGES = ['mapped', 'contacted', 'link_sent', 'viewed', 'visited', 'proposal']
export const CLOSED_STAGES = ['declined', 'withdrew', 'not_considered', 'winner']
// Ordem para ordenar a coluna Etapa: as abertas em ordem, depois as encerradas.
export const STAGE_ORDER = [...OPEN_STAGES, ...CLOSED_STAGES]
// Marcadas pelo sistema (ao gerar o link e quando a empresa abre o pacote).
export const AUTO_STAGES = ['link_sent', 'viewed']
export const NDA_STATUSES = ['none', 'sent', 'signed']
// Minuta de contrato da empresa no pacote (o "CT" da planilha, 2026-12-22).
export const CONTRACT_STATUSES = ['none', 'sent', 'agreed']
// Origens sugeridas no cadastro da empresa (texto livre).
export const ORIGIN_SUGGESTIONS = ['referral', 'direct', 'previousConsultancy']

export const isClosed = (stage) => CLOSED_STAGES.includes(stage)

// Linhas de um filtro de etapa: '' = todas, 'closed' = encerradas, ou uma etapa aberta.
// Ordem das listas de empresas de um pacote (2026-12-30): as indicadas primeiro, na ordem da indicação (1ª, 2ª...);
// as outras por nome. Para usar em sort: [...rows].sort(byRecommendation).
export function byRecommendation(a, b) {
  const ra = a.recommendation?.rank ?? Infinity
  const rb = b.recommendation?.rank ?? Infinity
  if (ra !== rb) return ra - rb
  return a.company.name.localeCompare(b.company.name)
}

export function filterByStage(rows, filter) {
  if (!filter) return rows
  if (filter === 'closed') return rows.filter((r) => isClosed(r.stage))
  return rows.filter((r) => r.stage === filter)
}
