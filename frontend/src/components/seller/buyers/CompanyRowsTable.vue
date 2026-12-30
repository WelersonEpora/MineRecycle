<template>
  <!-- Empresas nos pacotes (2026-12-21; antes a visão "por empresa" do Painel de vendas): uma linha por empresa em
       cada pacote, de todos os pacotes, com etapa, proposta, link e acesso, visita, último contato e próximo passo.
       Responde "com quem preciso falar?". Clicar abre a linha. -->
  <div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <DataTableCard v-model:page="page" v-model:page-size="pageSize" :total="list.length" :loading="loading" :empty="!list.length" :empty-text="t('sales.empty')" refreshable clickable @refresh="load">
      <template #filters>
        <div class="d-flex flex-wrap gap-2 w-100">
          <input v-model="filters.q" class="form-control form-control-sm flex-grow-1" style="min-width: 240px; max-width: 640px" :placeholder="t('sales.searchCompany')" />
          <ResponsibleSelect v-model="filters.responsible" :people="people" />
        </div>
        <div class="d-grid gap-2 w-100">
          <ChipGroup id="rows-stage" v-model="filters.stage" :label="t('buyers.stage')" :all-label="t('filters.all')" :all-count="stageBase.length" :options="stageOptions" />
          <ChipGroup id="rows-phase" v-model="filters.phase" :label="t('sales.phase')" :all-label="t('filters.all')" :options="phaseOptions" />
        </div>
      </template>
      <template #head>
        <tr>
          <SortHeader v-model="sort" field="companyName" :label="t('buyers.company')" />
          <SortHeader v-model="sort" field="packageNumber" :label="t('buyers.package')" />
          <SortHeader v-model="sort" field="phase" :label="t('sales.phase')" />
          <SortHeader v-model="sort" field="stageRank" :label="t('buyers.stage')" first-order="desc" />
          <SortHeader v-model="sort" field="proposalUsd" :label="t('proposals.column')" first-order="desc" class="text-end" />
          <th>{{ t('buyers.linkAccess') }}</th>
          <th>{{ t('buyers.visit') }}</th>
          <SortHeader v-model="sort" field="lastContactOn" :label="t('buyers.lastContact')" first-order="desc" />
          <th>{{ t('buyers.nextStep') }}</th>
        </tr>
      </template>
      <tr v-for="r in pageItems" :key="r.id" :class="{ 'mr-rec-row': r.recommendation }" @click="Object.assign(opp, { show: true, id: r.id })">
        <td class="fw-medium"><div v-if="r.recommendation" class="mb-1"><RecommendedBadge :recommendation="r.recommendation" /></div>{{ r.company.name }} <DealBadges :nda="{ status: r.company.ndaStatus, date: r.company.ndaDate }" :contract="r.contract" class="ms-1" /></td>
        <td>
          <span class="text-secondary mr-mono">#{{ r.package.number }}</span> {{ r.package.name }}
        </td>
        <td class="text-nowrap">{{ r.package.phase ?? '' }}</td>
        <td><StageBadge :stage="r.stage" /></td>
        <td class="text-end text-nowrap small">
          <template v-if="r.proposal">
            <template v-if="r.proposal.total">{{ usdText(r.proposal.total) }}</template>
            <template v-else>{{ priceText(r.proposal, fmt) }}</template>
            <div class="text-secondary">v{{ r.proposal.version }}<template v-if="r.proposal.total && r.proposal.total.currency !== 'USD'"> · {{ f.money(r.proposal.total.amount, r.proposal.total.currency) }}</template></div>
          </template>
        </td>
        <td class="small">
          <template v-if="r.hasLink">{{ r.views ? t('buyers.viewed', { n: r.views.count, date: f.date(r.views.last) }, r.views.count) : t('buyers.notViewed') }}</template>
          <span v-else class="text-secondary">{{ t('buyers.noLink') }}</span>
        </td>
        <td class="small text-nowrap">
          <template v-if="r.visited"><i class="bi bi-check2"></i> {{ r.visitedOn ? f.day(r.visitedOn) : '' }}</template>
        </td>
        <td class="small text-nowrap">{{ r.lastContactOn ? f.day(r.lastContactOn) : '' }}</td>
        <td class="small">{{ r.nextStep }}</td>
      </tr>
    </DataTableCard>
    <p class="small text-secondary mt-2">{{ t('sales.companiesNote') }}</p>
    <OpportunityModal v-model:show="opp.show" :opportunity-id="opp.id" @changed="load" />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '../../../composables/useFormat.js'
import { useSession } from '../../../stores/session.js'
import { api } from '../../../services/api.js'
import DataTableCard from '../../table/DataTableCard.vue'
import SortHeader from '../../table/SortHeader.vue'
import ChipGroup from '../../ChipGroup.vue'
import StageBadge from './StageBadge.vue'
import DealBadges from './DealBadges.vue'
import RecommendedBadge from './RecommendedBadge.vue'
import OpportunityModal from './OpportunityModal.vue'
import ResponsibleSelect from './ResponsibleSelect.vue'
import { OPEN_STAGES, CLOSED_STAGES, STAGE_ORDER } from './stages.js'
import { filterRows, phases, responsibles } from './dashboard.js'
import { priceText } from './proposal.js'
import { slicePage, sortItems } from '../../../utils/pagination.js'

const f = useFormat()
const t = f.t
const { locale } = useI18n()
const session = useSession()
const myId = computed(() => session.state.user?.id || null)

const data = ref(null)
const loading = ref(true)
const error = ref('')
const filters = reactive({ q: '', phase: '', stage: '', responsible: '' })
const sort = ref({ field: 'companyName', order: 'asc' })
const page = ref(1)
const pageSize = ref(50)
const opp = reactive({ show: false, id: null })

const fmt = { money: f.money, price: f.price, unit: (u) => t(`enums.unit.${u}`) }
const usdText = (m) => (m.usd === null ? f.money(m.amount, m.currency) : f.money(m.usd, 'USD'))
const rows = computed(() =>
  (data.value?.rows || []).map((r) => ({
    ...r,
    companyName: r.company.name,
    packageNumber: r.package.number,
    phase: r.package.phase,
    stageRank: STAGE_ORDER.indexOf(r.stage),
    proposalUsd: r.proposal?.total?.usd ?? null
  }))
)
const packages = computed(() => data.value?.packages || [])
const people = computed(() => responsibles(packages.value))
const phaseOptions = computed(() => phases(packages.value).map((p) => ({ value: p, label: p === '-' ? t('sales.noPhase') : p })))
// Contagem das etapas: considera os outros filtros, não a própria etapa.
const stageBase = computed(() => filterRows(rows.value, { ...filters, stage: '', myId: myId.value }))
const stageOptions = computed(() => {
  const count = (s) => stageBase.value.filter((r) => r.stage === s).length
  return [
    ...OPEN_STAGES.map((s) => ({ value: s, label: t(`enums.stage.${s}`), count: count(s) })),
    { value: 'closed', label: t('buyers.closed'), count: CLOSED_STAGES.reduce((n, s) => n + count(s), 0) }
  ]
})
const list = computed(() => sortItems(filterRows(rows.value, { ...filters, myId: myId.value }), sort.value, locale.value))
const pageItems = computed(() => slicePage(list.value, page.value, pageSize.value))
watch(filters, () => (page.value = 1))

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await api.salesDashboard()
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>
