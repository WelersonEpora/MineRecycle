<template>
  <!-- Compradores (2026-12-20): cadastro único das empresas. A etapa não aparece na lista de empresas: é de cada empresa
       em cada pacote. Desde 2026-12-21, a aba "Empresas nos pacotes" (antes a visão por empresa do Painel de vendas)
       lista uma linha por empresa em cada pacote, de todos os pacotes. A aba aberta fica no endereço (?tab=rows). -->
  <div>
    <div class="d-flex flex-wrap align-items-end gap-2 mb-3">
      <div class="flex-grow-1">
        <h1 class="h4 mb-1">{{ t('buyers.title') }}</h1>
        <p class="small text-secondary mb-0">{{ t('buyers.intro') }}</p>
      </div>
      <button v-if="isAdmin" class="btn btn-sm btn-outline-secondary" @click="importing = true"><i class="bi bi-file-earmark-spreadsheet"></i> {{ t('salesMap.open') }}</button>
      <button class="btn btn-sm btn-accent" @click="formOpen = true"><i class="bi bi-plus-lg"></i> {{ t('buyers.newCompany') }}</button>
    </div>
    <ul class="nav nav-tabs mb-3">
      <li class="nav-item"><button type="button" class="nav-link" :class="{ active: tab === 'companies' }" @click="tab = 'companies'">{{ t('buyers.tabs.companies') }}</button></li>
      <li class="nav-item"><button type="button" class="nav-link" :class="{ active: tab === 'rows' }" @click="tab = 'rows'">{{ t('buyers.tabs.rows') }}</button></li>
    </ul>
    <CompanyRowsTable v-if="tab === 'rows'" :key="rowsKey" />
    <template v-else>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <DataTableCard v-model:page="page" v-model:page-size="pageSize" :total="filtered.length" :loading="loading" :empty="!filtered.length" :empty-text="t('buyers.empty')" refreshable clickable @refresh="load">
      <template #filters>
        <input v-model="q" class="form-control form-control-sm flex-grow-1" style="min-width: 240px; max-width: 640px" :placeholder="t('buyers.searchCompany')" />
        <div class="w-100"></div>
        <ChipGroup id="buyer-nda" v-model="nda" :label="t('buyers.fields.nda')" :all-label="t('filters.all')" :all-count="companies.length" :options="ndaOptions" />
      </template>
      <template #head>
        <tr>
          <SortHeader v-model="sort" field="name" :label="t('buyers.company')" />
          <th>{{ t('buyers.fields.kind') }}</th>
          <th>{{ t('buyers.fields.nda') }}</th>
          <SortHeader v-model="sort" field="packageCount" :label="t('buyers.packagesInFunnel')" first-order="desc" />
          <SortHeader v-model="sort" field="lastContactOn" :label="t('buyers.lastContact')" first-order="desc" />
          <th>{{ t('buyers.links') }}</th>
        </tr>
      </template>
      <tr v-for="c in pageItems" :key="c.id" @click="router.push({ name: 'seller-buyer', params: { id: c.id } })">
        <td>
          <div class="fw-medium">{{ c.name }}</div>
          <div class="small text-secondary">{{ [c.contactName, c.email].filter(Boolean).join(' · ') }}</div>
        </td>
        <td class="small">{{ c.kind }}</td>
        <td class="small text-nowrap">{{ t(`enums.nda.${c.ndaStatus}`) }}</td>
        <td>{{ c.packageCount || '' }}</td>
        <td class="small text-nowrap">{{ c.lastContactOn ? f.day(c.lastContactOn) : '' }}</td>
        <td>{{ c.linkCount || '' }}</td>
      </tr>
    </DataTableCard>
    </template>

    <CompanyFormModal v-model:show="formOpen" @saved="(c) => router.push({ name: 'seller-buyer', params: { id: c.id } })" />
    <SalesMapImportModal v-model:show="importing" @done="onImported" />
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useFormat } from '../../composables/useFormat.js'
import { useSession } from '../../stores/session.js'
import { api } from '../../services/api.js'
import DataTableCard from '../../components/table/DataTableCard.vue'
import SortHeader from '../../components/table/SortHeader.vue'
import ChipGroup from '../../components/ChipGroup.vue'
import CompanyFormModal from '../../components/seller/buyers/CompanyFormModal.vue'
import SalesMapImportModal from '../../components/seller/buyers/SalesMapImportModal.vue'
import CompanyRowsTable from '../../components/seller/buyers/CompanyRowsTable.vue'
import { NDA_STATUSES } from '../../components/seller/buyers/stages.js'

const f = useFormat()
const t = f.t
const router = useRouter()
const route = useRoute()
const tab = ref(route.query.tab === 'rows' ? 'rows' : 'companies')
const rowsKey = ref(0)
watch(tab, (v) => router.replace({ query: v === 'rows' ? { tab: v } : {} }))
const session = useSession()
const isAdmin = computed(() => session.state.user?.role === 'admin')

const companies = ref([])
const loading = ref(true)
const error = ref('')
const q = ref('')
const nda = ref('')
const sort = ref({ field: 'name', order: 'asc' })
const page = ref(1)
const pageSize = ref(25)
const formOpen = ref(false)
const importing = ref(false)

const ndaOptions = computed(() => NDA_STATUSES.map((n) => ({ value: n, label: t(`enums.nda.${n}`), count: companies.value.filter((c) => c.ndaStatus === n).length })))
const filtered = computed(() => {
  const term = q.value.trim().toLowerCase()
  const list = companies.value.filter(
    (c) => (!nda.value || c.ndaStatus === nda.value) && (!term || [c.name, c.contactName, c.email, c.kind].some((v) => v && v.toLowerCase().includes(term)))
  )
  const desc = sort.value.order === 'desc'
  const field = sort.value.field
  return [...list].sort((a, b) => {
    const x = a[field] ?? ''
    const y = b[field] ?? ''
    const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
    return desc ? -r : r
  })
})
const pageItems = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
watch([q, nda], () => (page.value = 1))

async function load() {
  loading.value = true
  error.value = ''
  try {
    companies.value = await api.buyers()
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    loading.value = false
  }
}
onMounted(load)

// Depois da importação, as duas abas recarregam.
function onImported() {
  load()
  rowsKey.value += 1
}
</script>
