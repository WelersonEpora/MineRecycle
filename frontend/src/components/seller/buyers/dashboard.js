// Filtros do Painel de vendas (2026-12-21), sem Vue. O Painel (por pacote) e "Empresas nos pacotes" (Compradores) usam
// a mesma fase e o mesmo responsável: o do pacote. Fase = a menor prioridade dos lotes do pacote; sem prioridade, "-".
import { filterByStage } from './stages.js'

const norm = (v) =>
  String(v ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

export const phaseOf = (pkg) => (pkg?.priority == null ? '-' : String(pkg.priority))

// responsible: '' = todos, 'me' = os do usuário, 'none' = sem responsável, ou o id de um usuário.
function matchesResponsible(pkg, responsible, myId) {
  if (!responsible) return true
  const id = pkg?.responsible?.id || null
  if (responsible === 'none') return id === null
  if (responsible === 'me') return id !== null && id === myId
  return id === responsible
}

const matchesPackageText = (pkg, term) => !term || norm(`#${pkg.number} ${pkg.number} ${pkg.name}`).includes(term)

// Situações do pacote no filtro do Painel, na ordem da venda. Rascunho, vendido e inativo começam desmarcados (2026-12-21).
export const STATUS_ORDER = ['awaiting_release', 'active', 'under_negotiation', 'sold', 'draft', 'inactive']
export const DEFAULT_STATUSES = STATUS_ORDER.filter((s) => !['draft', 'sold', 'inactive'].includes(s))

// Pacote atrasado: conclusão prevista depois do plano original.
export const isLate = (p) => (p.plan?.delayDays ?? 0) > 0

// statuses: situações marcadas (null = todas).
export function filterPackages(packages, { q = '', phase = '', responsible = '', late = false, statuses = null, myId = null } = {}) {
  const term = norm(q).trim()
  return packages.filter(
    (p) => (!phase || phaseOf(p) === phase) && matchesResponsible(p, responsible, myId) && matchesPackageText(p, term) && (!late || isLate(p)) && (!statuses || statuses.includes(p.status))
  )
}

// Números dos cards do Painel, sobre os pacotes da lista (com os filtros). Empresas distintas entre esses pacotes;
// valores em dólar. A razão oferta ÷ estimativa soma só os pacotes que têm as duas, para não misturar.
export function dashboardCards(packages, rows) {
  const ids = new Set(packages.map((p) => p.id))
  const sum = (list, fn) => list.reduce((n, p) => n + (fn(p) || 0), 0)
  const both = packages.filter((p) => p.bestOffer?.usd != null && p.plan?.estimate?.usd)
  const bothEstimate = sum(both, (p) => p.plan.estimate.usd)
  return {
    packages: packages.length,
    companies: new Set(rows.filter((r) => ids.has(r.package.id)).map((r) => r.company.id)).size,
    proposals: sum(packages, (p) => p.proposals),
    bestOffers: Math.round(sum(packages, (p) => p.bestOffer?.usd) * 100) / 100,
    estimates: Math.round(sum(packages, (p) => p.plan?.estimate?.usd) * 100) / 100,
    ratio: bothEstimate ? Math.round((sum(both, (p) => p.bestOffer.usd) / bothEstimate) * 100) / 100 : null,
    late: packages.filter(isLate).length
  }
}

export function filterRows(rows, { q = '', stage = '', phase = '', responsible = '', myId = null } = {}) {
  const term = norm(q).trim()
  const list = rows.filter(
    (r) =>
      (!phase || phaseOf(r.package) === phase) &&
      matchesResponsible(r.package, responsible, myId) &&
      (!term || norm(r.company.name).includes(term) || matchesPackageText(r.package, term))
  )
  return filterByStage(list, stage)
}

// Fases que aparecem nos pacotes, em ordem, com "-" (sem prioridade) no fim.
export function phases(packages) {
  const set = new Set(packages.map(phaseOf))
  return [...set].sort((a, b) => (a === '-' ? 1 : b === '-' ? -1 : Number(a) - Number(b)))
}

// Responsáveis que aparecem nos pacotes, por nome.
export function responsibles(packages) {
  const map = new Map()
  for (const p of packages) if (p.responsible) map.set(p.responsible.id, p.responsible.name)
  return [...map].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
}

// Estado do Painel no endereço (2026-12-21), para o "voltar" e o "← Painel de vendas" da página do pacote trazerem o
// Painel como estava. Só vai o que difere do padrão: q, phase, resp, late=1, st (situações, separadas por vírgula; "-"
// = nenhuma), sort (campo:ordem) e package (o pacote aberto no painel lateral).
export const DEFAULT_SORT = { field: 'priority', order: 'asc' }

export function dashboardQuery(filters, sort, packageId) {
  const q = {}
  if (filters.q) q.q = filters.q
  if (filters.phase) q.phase = filters.phase
  if (filters.responsible) q.resp = filters.responsible
  if (filters.late) q.late = '1'
  const st = STATUS_ORDER.filter((s) => filters.statuses.includes(s))
  if (st.join() !== DEFAULT_STATUSES.join()) q.st = st.length ? st.join(',') : '-'
  if (sort.field !== DEFAULT_SORT.field || sort.order !== DEFAULT_SORT.order) q.sort = `${sort.field}:${sort.order}`
  if (packageId) q.package = packageId
  return q
}

const one = (v) => (Array.isArray(v) ? v[0] : v) ?? ''

export function readDashboardQuery(query) {
  const st = one(query.st)
  const [field, order] = one(query.sort).split(':')
  return {
    filters: {
      q: one(query.q),
      phase: one(query.phase),
      responsible: one(query.resp),
      late: one(query.late) === '1',
      statuses: !st ? [...DEFAULT_STATUSES] : st === '-' ? [] : st.split(',').filter((s) => STATUS_ORDER.includes(s))
    },
    sort: field && ['asc', 'desc'].includes(order) ? { field, order } : { ...DEFAULT_SORT },
    packageId: one(query.package) || null
  }
}
