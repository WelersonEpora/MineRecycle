<template>
  <div v-if="error" class="alert alert-danger">{{ error }}</div>
  <DataTableCard
    v-model:page="page"
    v-model:page-size="pageSize"
    :total="sorted.length"
    :loading="loading"
    :empty="!pageItems.length"
    :empty-text="t('seller.noPackages')"
    clickable
    refreshable
    @refresh="load"
  >
    <template #filters>
      <div>
        <label class="form-label">{{ t('seller.level') }}</label>
        <select v-model="filters.level" class="form-select form-select-sm">
          <option value="">{{ t('common.all') }}</option>
          <option v-for="l in SOURCES" :key="l" :value="l">{{ f.sourceLabel(l) }}</option>
        </select>
      </div>
      <div v-if="SHOW_ORIGIN && origins.length">
        <label class="form-label">{{ t('seller.fields.origin') }}</label>
        <select v-model="filters.originId" class="form-select form-select-sm">
          <option value="">{{ t('common.all') }}</option>
          <option v-for="o in origins" :key="o.id" :value="o.id">{{ o.name }}</option>
        </select>
      </div>
      <div>
        <label class="form-label">{{ t('seller.site') }}</label>
        <select v-model="filters.site" class="form-select form-select-sm">
          <option value="">{{ t('common.all') }}</option>
          <option v-for="s in sites" :key="s" :value="s">{{ s }}</option>
        </select>
      </div>
      <!-- Fase do pacote (2026-12-22): campo do pacote, da importação da planilha de acompanhamento ou definido aqui. -->
      <div>
        <label class="form-label">{{ t('seller.fields.phase') }}<HelpTip :text="t('seller.fields.phaseHint')" :label="t('seller.fields.help', { field: t('seller.fields.phase') })" /></label>
        <select v-model="filters.phase" class="form-select form-select-sm">
          <option value="">{{ t('common.all') }}</option>
          <option v-for="p in phases" :key="p" :value="String(p)">{{ p }}</option>
          <option value="-">{{ t('lots.emptyValue') }}</option>
        </select>
      </div>
      <div>
        <label class="form-label">{{ t('seller.fields.responsible') }}</label>
        <select v-model="filters.responsible" class="form-select form-select-sm">
          <option value="">{{ t('common.all') }} ({{ respFacet.all }})</option>
          <option value="me">{{ t('seller.responsibleMine') }} ({{ respFacet.mine }})</option>
          <option value="none">{{ t('seller.fields.responsibleNone') }} ({{ respFacet.none }})</option>
          <option v-for="u in responsibleOptions" :key="u.id" :value="u.id">{{ u.name }} ({{ u.count }})</option>
        </select>
      </div>
      <div>
        <label class="form-label">{{ t('common.search') }}</label>
        <input v-model="filters.q" type="search" class="form-control form-control-sm" />
      </div>
      <button v-if="activeCount" type="button" class="btn btn-link btn-sm mb-1" @click="reset">{{ t('filters.clear') }}</button>
      <button class="btn btn-accent btn-sm ms-auto" @click="openCreate"><i class="bi bi-plus-lg"></i> {{ t('seller.newPackage') }}</button>
      <div class="w-100">
        <ChipGroup
          id="seller-status"
          :label="t('catalog.status')"
          :model-value="filters.status"
          :all-label="t('common.all')"
          :all-count="statusView.statusFacet.all"
          :options="statusOptions"
          @update:model-value="filters.status = $event"
        />
      </div>
    </template>
    <!-- Seleção para definir o responsável de vários pacotes de uma vez. -->
    <template #toolbar>
      <div v-if="selected.length" class="d-flex flex-wrap align-items-center gap-2 small">
        <span class="fw-semibold">{{ t('seller.selectedCount', { n: selected.length }, selected.length) }}</span>
        <select v-model="bulk.responsibleId" class="form-select form-select-sm w-auto" :aria-label="t('seller.bulkResponsible')">
          <option value="">{{ t('seller.bulkResponsible') }}…</option>
          <option v-for="u in team" :key="u.id" :value="u.id">{{ u.name }}</option>
          <option value="none">{{ t('seller.bulkRemoveResponsible') }}</option>
        </select>
        <button type="button" class="btn btn-accent btn-sm" :disabled="!bulk.responsibleId || bulk.busy" @click="applyBulk">{{ t('seller.bulkApply') }}</button>
        <span class="vr mx-1" aria-hidden="true"></span>
        <input v-model="bulk.phase" type="number" min="1" max="99" step="1" class="form-control form-control-sm" style="width: 9rem" :placeholder="t('seller.bulkPhase')" :aria-label="t('seller.bulkPhase')" />
        <button type="button" class="btn btn-accent btn-sm" :disabled="bulk.phase === '' || bulk.phase === null || bulk.busy" @click="applyPhase(bulk.phase)">{{ t('seller.bulkApply') }}</button>
        <button type="button" class="btn btn-outline-secondary btn-sm" :disabled="bulk.busy" @click="applyPhase(null)">{{ t('seller.bulkRemovePhase') }}</button>
        <button type="button" class="btn btn-link btn-sm" @click="selected = []">{{ t('seller.clearSelection') }}</button>
      </div>
      <button v-if="allOnPage && selected.length < sorted.length" type="button" class="btn btn-link btn-sm" @click="selectAllFiltered">
        {{ t('seller.selectAllFiltered', { n: sorted.length }) }}
      </button>
    </template>
    <template #head>
      <tr>
        <th style="width: 2.5rem" @click.stop>
          <input class="form-check-input" type="checkbox" :checked="allOnPage" :aria-label="t('seller.selectPage')" @change="togglePage" />
        </th>
        <!-- Larguras: ID e Site encolhem até o conteúdo (width 1%); o nome fica com a maior parte. -->
        <SortHeader v-model="sort" field="number" :label="t('seller.fields.number')" class="text-nowrap pe-0 mr-col-id" style="width: 1%" />
        <th class="ps-2"></th>
        <SortHeader v-model="sort" field="name" :label="t('seller.fields.name')" style="width: 45%" />
        <SortHeader v-model="sort" field="source" :label="t('seller.level')" />
        <th style="width: 1%">{{ t('seller.site') }}</th>
        <SortHeader v-model="sort" field="status" :label="t('catalog.status')" />
        <SortHeader v-model="sort" field="responsibleName" :label="t('seller.fields.responsible')" />
        <SortHeader v-model="sort" field="phase" :label="t('seller.fields.phase')" />
        <SortHeader v-model="sort" field="lotCount" :label="t('seller.lotCount')" first-order="desc" />
        <SortHeader v-model="sort" field="attachmentCount" :label="t('seller.attachmentCount')" first-order="desc" />
        <SortHeader v-model="sort" field="updatedAt" :label="t('seller.updated')" first-order="desc" />
      </tr>
    </template>
    <tr v-for="p in pageItems" :key="p.id" :class="{ 'table-active': selected.includes(p.id) }" @click="open(p)">
      <td @click.stop>
        <input class="form-check-input" type="checkbox" :checked="selected.includes(p.id)" :aria-label="String(p.number)" @change="toggle(p.id)" />
      </td>
      <td class="mr-number fw-normal text-nowrap pe-0">{{ p.number }}</td>
      <td class="ps-2" style="width: 64px">
        <img v-if="p.coverUrl" :src="p.coverUrl" alt="" style="width: 56px; height: 42px; object-fit: cover" class="rounded" loading="lazy" />
      </td>
      <td>
        <div class="fw-medium">{{ p.name }}</div>
        <div v-if="p.source !== 'manual' && p.sourceValue !== p.name" class="small text-secondary">{{ p.sourceValue }}</div>
        <div v-if="SHOW_ORIGIN && p.origin" class="small text-secondary" :title="p.origin.name">{{ p.origin.code }}</div>
      </td>
      <td class="small text-nowrap">{{ f.sourceLabel(p.source) }}</td>
      <td class="small" style="min-width: 9rem">{{ (p.sites || []).join(' · ') }}</td>
      <td><StatusBadge :status="p.status" /></td>
      <td class="small text-nowrap">
        <template v-if="p.responsible">{{ p.responsible.name }}<i v-if="!p.responsible.active" class="bi bi-person-slash text-secondary ms-1" :title="t('seller.fields.responsibleInactive')"></i></template>
        <span v-else class="text-secondary">—</span>
      </td>
      <td class="small text-nowrap">{{ p.phase ?? '' }}</td>
      <td class="text-nowrap">
        {{ p.lotCount }}
        <div v-if="p.soldCount" class="small text-secondary">{{ t('seller.soldOf', { sold: p.soldCount, total: p.lotCount }) }}</div>
      </td>
      <td>{{ p.attachmentCount || '' }}</td>
      <td class="small text-secondary text-nowrap">{{ f.date(p.updatedAt) }}</td>
    </tr>
  </DataTableCard>

  <ModalDialog v-model:show="creating" :title="t('seller.newPackage')" size="lg" persistent scrollable>
    <PackageForm v-model="draft" />
    <div v-if="createError" class="alert alert-danger py-2 small mt-3">{{ createError }}</div>
    <template #footer>
      <button class="btn btn-outline-secondary btn-sm" @click="creating = false">{{ t('common.cancel') }}</button>
      <button class="btn btn-accent btn-sm" :disabled="busy" @click="create">{{ t('common.create') }}</button>
    </template>
  </ModalDialog>
</template>

<script setup>
import { computed, reactive, ref, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useFormat, SOURCES, STATUSES } from '../../composables/useFormat.js'
import { EMPTY_SELLER_FILTERS, sellerFiltersFromQuery, sellerFiltersToQuery, applyLocalFilters } from '../../composables/sellerPackageFilters.js'
import { api } from '../../services/api.js'
import StatusBadge from '../../components/StatusBadge.vue'
import ChipGroup from '../../components/ChipGroup.vue'
import DataTableCard from '../../components/table/DataTableCard.vue'
import SortHeader from '../../components/table/SortHeader.vue'
import { PAGE_SIZES, slicePage, sortItems } from '../../utils/pagination.js'
import ModalDialog from '../../components/ModalDialog.vue'
import { notify } from '../../composables/useDialog.js'
import { useSession } from '../../stores/session.js'
import PackageForm from '../../components/seller/PackageForm.vue'
import { SHOW_ORIGIN } from '../../utils/features.js'
import HelpTip from '../../components/HelpTip.vue'

const f = useFormat()
const t = f.t
const route = useRoute()
const router = useRouter()
const listRoute = route.name
const filters = reactive(sellerFiltersFromQuery(route.query))
const origins = ref([])
if (SHOW_ORIGIN) {
  api
    .origins()
    .then((list) => (origins.value = list))
    .catch(() => {})
}
// Sites dos lotes (como estão na planilha), para o filtro.
const sites = ref([])
api
  .lotFacets()
  .then((x) => {
    sites.value = x.site.map((s) => s.value).filter(Boolean)
  })
  .catch(() => {})
const items = ref([])
// Fases em uso, para o filtro: lidas da lista sem o filtro de fase (com ele, a lista só teria a fase escolhida).
const knownPhases = ref([])
watch(items, (list) => {
  if (!filters.phase) knownPhases.value = [...new Set(list.map((p) => p.phase).filter((v) => v != null))].sort((a, b) => a - b)
})
const phases = computed(() => [...new Set([...knownPhases.value, ...(/^\d+$/.test(filters.phase) ? [Number(filters.phase)] : [])])].sort((a, b) => a - b))
const loading = ref(true)
const error = ref('')
const creating = ref(false)
const createError = ref('')
const busy = ref(false)
const draft = ref({})
let timer = null
let seq = 0

// Situação e responsável são filtrados na tela (ver applyLocalFilters); os outros filtros vão para a API.
const session = useSession()
const myId = computed(() => session.state.user?.id || null)
const statusView = computed(() => applyLocalFilters(items.value, filters, STATUSES, myId.value))
const shown = computed(() => statusView.value.items)
const respFacet = computed(() => statusView.value.responsibleFacet)
// Opções do filtro Responsável: a equipe ativa, mais quem ainda é responsável por algum pacote (ex.: inativo).
const team = ref([])
api
  .team()
  .then((list) => (team.value = list))
  .catch(() => {})
const responsibleOptions = computed(() => {
  const names = new Map(team.value.map((u) => [u.id, u.name]))
  for (const p of items.value) if (p.responsible && !names.has(p.responsible.id)) names.set(p.responsible.id, p.responsible.name)
  return [...names].map(([id, name]) => ({ id, name, count: respFacet.value.byUser.get(id) || 0 }))
})
// Ordenação e paginação em memória (são poucas dezenas de pacotes). Padrão: nome.
const { locale } = useI18n()
const sort = ref({ field: 'name', order: 'asc' })
const page = ref(1)
const pageSize = ref(PAGE_SIZES[1])
const sorted = computed(() => sortItems(shown.value, sort.value, locale.value))
const pageItems = computed(() => slicePage(sorted.value, page.value, pageSize.value))
watch([() => filters.status, () => filters.responsible, sort], () => (page.value = 1))
const statusOptions = computed(() => statusView.value.statusFacet.options.map((o) => ({ ...o, label: f.statusLabel(o.value) })))
const activeCount = computed(() => Object.keys(sellerFiltersToQuery(filters)).length)

async function load() {
  const mine = ++seq
  loading.value = true
  error.value = ''
  try {
    const list = await api.sellerPackages(serverKey())
    // Nome do responsável num campo próprio, para ordenar.
    if (mine === seq) items.value = list.map((p) => ({ ...p, responsibleName: p.responsible?.name || '' }))
  } catch (err) {
    if (mine === seq) error.value = f.errorMessage(err)
  } finally {
    if (mine === seq) loading.value = false
  }
}

function reset() {
  Object.assign(filters, EMPTY_SELLER_FILTERS)
}

function openCreate() {
  const next = items.value.reduce((m, p) => Math.max(m, p.number), 0) + 1
  draft.value = { number: next, name: '', category: 'other', originId: '', responsibleId: '', phase: '', description: '' }
  createError.value = ''
  creating.value = true
}

async function create() {
  busy.value = true
  createError.value = ''
  try {
    const p = await api.createPackage(draft.value)
    creating.value = false
    router.push({ name: 'seller-package', params: { id: p.id } })
  } catch (err) {
    createError.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}

// ---------- Seleção e responsável em massa ----------
// A seleção vale para o que está filtrado: mudar um filtro limpa a seleção (nada escondido muda sem ser visto).
const selected = ref([])
const bulk = reactive({ responsibleId: '', phase: '', busy: false })
const allOnPage = computed(() => pageItems.value.length > 0 && pageItems.value.every((p) => selected.value.includes(p.id)))
watch(
  () => JSON.stringify(sellerFiltersToQuery(filters)),
  () => (selected.value = [])
)

function toggle(id) {
  selected.value = selected.value.includes(id) ? selected.value.filter((x) => x !== id) : [...selected.value, id]
}

function togglePage() {
  const ids = pageItems.value.map((p) => p.id)
  selected.value = allOnPage.value ? selected.value.filter((x) => !ids.includes(x)) : [...new Set([...selected.value, ...ids])]
}

function selectAllFiltered() {
  selected.value = sorted.value.map((p) => p.id)
}

// Fase de vários pacotes de uma vez (2026-12-22); null tira a fase.
async function applyPhase(phase) {
  bulk.busy = true
  error.value = ''
  try {
    const { updated } = await api.setPackagesPhase(selected.value, phase === null ? null : String(phase))
    notify(t('seller.bulkDone', { n: updated }, updated))
    selected.value = []
    bulk.phase = ''
    await load()
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    bulk.busy = false
  }
}

async function applyBulk() {
  bulk.busy = true
  error.value = ''
  try {
    const responsibleId = bulk.responsibleId === 'none' ? null : bulk.responsibleId
    const { updated } = await api.setPackagesResponsible(selected.value, responsibleId)
    notify(t('seller.bulkDone', { n: updated }, updated))
    selected.value = []
    bulk.responsibleId = ''
    await load()
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    bulk.busy = false
  }
}

function open(p) {
  router.push({ name: 'seller-package', params: { id: p.id } })
}

// A URL acompanha os filtros (replace, para o "voltar" sair da lista e não desfazer filtro por filtro). Só a busca
// por texto espera o usuário parar de digitar; a situação não chama a API.
let lastServer = JSON.stringify(serverKey())
function serverKey() {
  const rest = sellerFiltersToQuery(filters)
  delete rest.status
  return rest
}
// Link de menu para a própria lista (sem filtros na URL) limpa os filtros na tela também.
watch(
  () => route.query,
  (query) => {
    if (route.name !== listRoute) return
    const next = sellerFiltersFromQuery(query)
    if (JSON.stringify(sellerFiltersToQuery(next)) !== JSON.stringify(sellerFiltersToQuery(filters))) Object.assign(filters, next)
  }
)
watch(filters, () => {
  if (route.name !== listRoute) return
  page.value = 1
  router.replace({ query: sellerFiltersToQuery(filters) })
  const key = JSON.stringify(serverKey())
  if (key === lastServer) return
  const typing = JSON.parse(key).q !== JSON.parse(lastServer).q
  lastServer = key
  clearTimeout(timer)
  timer = setTimeout(load, typing ? 300 : 0)
}, { deep: true })
onMounted(load)
</script>

<style scoped>
/* Coluna ID: ícone de ordenação colado ao rótulo, para a coluna ficar estreita. */
.mr-col-id :deep(.mr-th-sort) {
  gap: 0.15rem;
}
</style>
