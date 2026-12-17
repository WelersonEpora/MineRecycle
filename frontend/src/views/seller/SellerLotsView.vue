<template>
  <div v-if="error" class="alert alert-danger">{{ error }}</div>
  <LotsTable
    v-model:page="page"
    v-model:page-size="pageSize"
    v-model:sort="sort"
    v-model:selected="selected"
    :items="items"
    :total="total"
    :loading="loading"
    show-packages
    show-storage
    selectable
    @open="open"
    @refresh="load"
  >
    <template #filters>
      <LotFilters id="lots" v-model="filters" :facets="facets" with-withdrawn with-storage />
      <div class="d-flex gap-2 ms-auto">
        <a class="btn btn-outline-secondary btn-sm" :href="api.lotExportUrl(locale)" :title="t('lots.exportHint')"><i class="bi bi-download"></i> {{ t('lots.exportLots') }}</a>
        <button class="btn btn-outline-secondary btn-sm" @click="importing = true"><i class="bi bi-upload"></i> {{ t('lots.importLots') }}</button>
        <button class="btn btn-accent btn-sm" @click="creating = true"><i class="bi bi-plus-lg"></i> {{ t('lots.newLot') }}</button>
      </div>
    </template>
    <!-- Ação em massa sobre os lotes marcados (podem ser de outras páginas). -->
    <template #toolbar>
      <div v-if="selected.length" class="d-flex flex-wrap align-items-center gap-2 small">
        <span class="fw-semibold">{{ t('lots.selectedCount', { n: selected.length }, selected.length) }}</span>
        <button type="button" class="btn btn-accent btn-sm" @click="editingStorage = true"><i class="bi bi-pencil"></i> {{ t('lots.storageBulkTitle') }}</button>
        <button type="button" class="btn btn-accent btn-sm" @click="editingPriority = true"><i class="bi bi-flag"></i> {{ t('lots.priorityBulkTitle') }}</button>
        <button type="button" class="btn btn-link btn-sm" @click="selected = []">{{ t('lots.clearSelection') }}</button>
      </div>
      <button v-if="allOnPage && selected.length < total" type="button" class="btn btn-link btn-sm" :disabled="selectingAll" @click="selectAllFiltered">
        {{ t('lots.selectFiltered', { n: total }) }}
      </button>
    </template>
  </LotsTable>

  <LotImportModal v-model:show="importing" @imported="afterImport" />
  <StorageEditModal v-model:show="editingStorage" :lot-ids="selected" :suggestions="storageSuggestions" @saved="storageSaved" />
  <PriorityEditModal v-model:show="editingPriority" :lot-ids="selected" @saved="prioritySaved" />
  <NewLotModal v-model:show="creating" :storage-suggestions="storageSuggestions" @created="lotCreated" />
</template>

<script setup>
import { computed, reactive, ref, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useFormat } from '../../composables/useFormat.js'
import { lotFiltersFromQuery, lotFiltersToQuery } from '../../composables/lotFilters.js'
import { PAGE_SIZES } from '../../utils/pagination.js'
import { notify } from '../../composables/useDialog.js'
import { api } from '../../services/api.js'
import LotFilters from '../../components/seller/LotFilters.vue'
import LotsTable from '../../components/seller/LotsTable.vue'
import LotImportModal from '../../components/seller/LotImportModal.vue'
import StorageEditModal from '../../components/seller/StorageEditModal.vue'
import PriorityEditModal from '../../components/seller/PriorityEditModal.vue'
import NewLotModal from '../../components/seller/NewLotModal.vue'

// Lotes da planilha (decisão de 2026-11-19). Filtros, ordenação, página e tamanho da página na URL, para voltar à
// lista como estava.
const f = useFormat()
const t = f.t
const route = useRoute()
const router = useRouter()
const { locale } = useI18n()

const filters = reactive(lotFiltersFromQuery(route.query))
const page = ref(Math.max(1, Number.parseInt(route.query.page, 10) || 1))
const pageSize = ref(PAGE_SIZES.includes(Number(route.query.pageSize)) ? Number(route.query.pageSize) : PAGE_SIZES[1])
const sort = ref({ field: String(route.query.sort || ''), order: route.query.order === 'desc' ? 'desc' : 'asc' })
const facets = ref(null)
const items = ref([])
const total = ref(0)
const loading = ref(true)
const error = ref('')
const importing = ref(false)
const creating = ref(false)
// Seleção para a ação em massa (Storage, 2026-11-30; prioridade, 2026-12-17). Mudar filtro limpa a seleção.
const selected = ref([])
const selectingAll = ref(false)
const editingStorage = ref(false)
const editingPriority = ref(false)
const storageSuggestions = computed(() => (facets.value?.storage || []).map((o) => o.value).filter(Boolean))
const allOnPage = computed(() => items.value.length > 0 && items.value.every((l) => selected.value.includes(l.id)))
let seq = 0
let timer = null

function query() {
  const q = lotFiltersToQuery(filters)
  if (sort.value.field) Object.assign(q, { sort: sort.value.field, order: sort.value.order })
  return q
}

async function load() {
  const mine = ++seq
  loading.value = true
  error.value = ''
  try {
    const r = await api.lots({ ...query(), page: page.value, pageSize: pageSize.value })
    if (mine !== seq) return
    items.value = r.items
    total.value = r.total
  } catch (err) {
    if (mine === seq) error.value = f.errorMessage(err)
  } finally {
    if (mine === seq) loading.value = false
  }
}

async function loadFacets() {
  facets.value = await api.lotFacets().catch(() => null)
}

function syncUrl() {
  const q = query()
  if (page.value > 1) q.page = String(page.value)
  if (pageSize.value !== PAGE_SIZES[1]) q.pageSize = String(pageSize.value)
  router.replace({ query: q })
}

function open(lot) {
  router.push({ name: 'seller-lot', params: { id: lot.id } })
}

async function afterImport() {
  await Promise.all([load(), loadFacets()])
}

// Lote criado no sistema (ESP-13): abre a página dele (Pacotes e Fotos estão lá).
function lotCreated(lot) {
  notify(t('lots.newLotCreated', { number: lot.lotNumber }))
  router.push({ name: 'seller-lot', params: { id: lot.id } })
}

// Todos os lotes do filtro, não só os da página.
async function selectAllFiltered() {
  selectingAll.value = true
  try {
    selected.value = await api.lotIds(lotFiltersToQuery(filters))
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    selectingAll.value = false
  }
}

async function prioritySaved({ updated }) {
  notify(t('lots.priorityBulkDone', { n: updated }, updated))
  selected.value = []
  await Promise.all([load(), loadFacets()])
}

async function storageSaved({ updated }) {
  notify(t('lots.storageBulkDone', { n: updated }, updated))
  selected.value = []
  await Promise.all([load(), loadFacets()])
}

// Filtro ou ordenação novos: volta à página 1 (a troca de página já recarrega).
function reloadFromStart() {
  if (page.value !== 1) {
    page.value = 1
    return
  }
  syncUrl()
  load()
}

watch(filters, () => {
  selected.value = []
  clearTimeout(timer)
  timer = setTimeout(reloadFromStart, filters.q ? 300 : 0)
})
watch(sort, reloadFromStart)
watch([page, pageSize], () => {
  syncUrl()
  load()
})
onMounted(() => {
  load()
  loadFacets()
})
</script>
