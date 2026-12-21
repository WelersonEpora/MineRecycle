// Filtros do Painel de vendas (2026-12-21), sem Vue. As duas visões (por pacote e por empresa) usam a mesma fase e o
// mesmo responsável: o do pacote. Fase = a menor prioridade dos lotes do pacote; sem prioridade, "-".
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

export function filterPackages(packages, { q = '', phase = '', responsible = '', myId = null } = {}) {
  const term = norm(q).trim()
  return packages.filter((p) => (!phase || phaseOf(p) === phase) && matchesResponsible(p, responsible, myId) && matchesPackageText(p, term))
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
