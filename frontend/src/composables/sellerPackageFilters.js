// Filtros da lista de pacotes do vendedor, refletidos na URL (?status=&level=&originId=&site=&priority=&responsible=&q=) para a lista
// voltar filtrada depois de abrir um pacote e para o link poder ser passado a um colega. Regras puras, sem Vue.
// Nível = de onde veio o pacote (sistema, família, subfamília ou montado pelo vendedor); site = onde estão os lotes.
// Responsável (2026-11-26): '' = todos, 'me' = meus pacotes, 'none' = sem responsável, ou o id de um usuário.
// Prioridade (2026-12-17): a do pacote (a menor entre os lotes), um número ou '-' (sem prioridade); filtrada na API.
export const EMPTY_SELLER_FILTERS = { status: '', level: '', originId: '', site: '', priority: '', responsible: '', q: '' }

export function sellerFiltersFromQuery(query) {
  const one = (v) => String((Array.isArray(v) ? v[0] : v) || '')
  return {
    status: one(query.status),
    level: one(query.level),
    originId: one(query.originId),
    site: one(query.site).slice(0, 120),
    priority: /^(\d{1,2}|-)$/.test(one(query.priority)) ? one(query.priority) : '',
    responsible: one(query.responsible).slice(0, 36),
    q: one(query.q).slice(0, 100)
  }
}

export function sellerFiltersToQuery(f) {
  const q = {}
  for (const k of ['status', 'level', 'originId', 'site', 'priority', 'responsible']) if (f[k]) q[k] = f[k]
  if (f.q.trim()) q.q = f.q.trim()
  return q
}

// Situação em chips: a API devolve os pacotes dos outros filtros e a situação é filtrada aqui, para a contagem de
// cada situação considerar Nível, Origem, Site e busca, mas não a própria situação (como os chips do catálogo).
export function applyStatus(packages, status, statuses) {
  const counts = new Map(statuses.map((s) => [s, 0]))
  for (const p of packages) counts.set(p.status, (counts.get(p.status) || 0) + 1)
  return {
    items: status ? packages.filter((p) => p.status === status) : packages,
    facet: { all: packages.length, options: statuses.map((value) => ({ value, count: counts.get(value) })) }
  }
}

export function matchesResponsible(p, responsible, myId) {
  if (!responsible) return true
  if (responsible === 'none') return !p.responsibleId
  if (responsible === 'me') return Boolean(myId) && p.responsibleId === myId
  return p.responsibleId === responsible
}

// Situação e responsável são filtrados na tela, juntos: a contagem de cada situação considera o responsável escolhido,
// e a de cada responsável considera a situação escolhida (nenhum dos dois conta com o próprio filtro).
export function applyLocalFilters(packages, { status, responsible }, statuses, myId) {
  const view = applyStatus(packages.filter((p) => matchesResponsible(p, responsible, myId)), status, statuses)
  const sameStatus = status ? packages.filter((p) => p.status === status) : packages
  const byUser = new Map()
  let none = 0
  for (const p of sameStatus) {
    if (p.responsibleId) byUser.set(p.responsibleId, (byUser.get(p.responsibleId) || 0) + 1)
    else none++
  }
  return {
    items: view.items,
    statusFacet: view.facet,
    responsibleFacet: { all: sameStatus.length, mine: (myId && byUser.get(myId)) || 0, none, byUser }
  }
}
