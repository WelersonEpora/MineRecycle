<template>
  <!-- Painel de vendas (2026-12-21): o espelho do Summary da planilha do cliente. Por pacote, até onde as empresas
       chegaram, a melhor oferta e oferta ÷ estimativa (etapa 2b) e o plano de venda (estimativa, reposição, datas;
       etapa 2a); por empresa, a etapa de cada uma em cada pacote e a proposta que vale. Valores só para a equipe. -->
  <div>
    <div class="d-flex flex-wrap align-items-end gap-2 mb-2">
      <div class="flex-grow-1">
        <h1 class="h4 mb-1">{{ t('sales.title') }}</h1>
        <p class="small text-secondary mb-0">{{ t('sales.intro') }}</p>
      </div>
    </div>
    <p v-if="data" class="small mb-3">
      <span class="fw-medium">{{ t('sales.totals.packages', { n: data.totals.packages }, data.totals.packages) }}</span> ·
      {{ t('sales.totals.companies', { n: data.totals.companies }, data.totals.companies) }} ·
      {{ t('sales.totals.recentLinks', { n: data.totals.recentLinks }, data.totals.recentLinks) }} ·
      {{ t('sales.totals.proposals', { n: data.totals.proposals }, data.totals.proposals) }}
      <template v-if="bestTotal"> · {{ t('sales.totals.bestOffers', { value: f.money(bestTotal, 'USD') }) }}</template>
      <template v-if="estimateTotal"> · {{ t('sales.totals.estimate', { value: f.money(estimateTotal, 'USD') }) }}</template>
    </p>
    <p v-if="data" class="small text-secondary mb-3">
      <template v-if="data.rates">{{ t('sales.rates', { brl: rateText(data.rates.usdBrl, 'BRL'), usd: rateText(data.rates.eurUsd, 'USD'), date: f.date(data.rates.updatedAt), name: data.rates.updatedBy?.name || '—' }) }}</template>
      <template v-else><i class="bi bi-exclamation-triangle text-warning"></i> {{ t('sales.noRates') }}</template>
      <RouterLink :to="{ name: 'seller-settings' }" class="ms-1">{{ t('sales.changeRates') }}</RouterLink>
    </p>

    <ul class="nav nav-pills mb-3" role="tablist">
      <li class="nav-item"><button class="nav-link py-1" :class="{ active: view === 'packages' }" type="button" @click="view = 'packages'">{{ t('sales.byPackage') }}</button></li>
      <li class="nav-item"><button class="nav-link py-1" :class="{ active: view === 'companies' }" type="button" @click="view = 'companies'">{{ t('sales.byCompany') }}</button></li>
    </ul>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <DataTableCard v-model:page="page" v-model:page-size="pageSize" :total="list.length" :loading="loading" :empty="!list.length" :empty-text="t('sales.empty')" refreshable clickable @refresh="load">
      <template #filters>
        <input v-model="filters.q" class="form-control form-control-sm" style="max-width: 300px" :placeholder="view === 'packages' ? t('sales.searchPackage') : t('sales.searchCompany')" />
        <ChipGroup id="sales-phase" v-model="filters.phase" :label="t('sales.phase')" :all-label="t('filters.all')" :options="phaseOptions" />
        <ChipGroup v-if="view === 'companies'" id="sales-stage" v-model="filters.stage" :label="t('buyers.stage')" :all-label="t('filters.all')" :all-count="stageBase.length" :options="stageOptions" />
        <select v-model="filters.responsible" class="form-select form-select-sm w-auto" :aria-label="t('seller.fields.responsible')">
          <option value="">{{ t('seller.fields.responsible') }}: {{ t('filters.all') }}</option>
          <option value="me">{{ t('seller.responsibleMine') }}</option>
          <option value="none">{{ t('seller.fields.responsibleNone') }}</option>
          <option v-for="u in people" :key="u.id" :value="u.id">{{ u.name }}</option>
        </select>
      </template>

      <template v-if="view === 'packages'" #head>
        <tr>
          <SortHeader v-model="sort" field="priority" :label="t('sales.phase')" />
          <SortHeader v-model="sort" field="number" :label="t('buyers.package')" />
          <th>{{ t('catalog.status') }}</th>
          <SortHeader v-model="sort" field="responsibleName" :label="t('seller.fields.responsible')" />
          <SortHeader v-model="sort" field="companies" :label="t('sales.cols.companies')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="linked" :label="t('sales.cols.linked')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="viewed" :label="t('sales.cols.viewed')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="visited" :label="t('sales.cols.visited')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="proposals" :label="t('sales.cols.proposals')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="bestOfferUsd" :label="t('sales.cols.bestOffer')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="estimateUsd" :label="t('salePlan.estimate')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="offerRatio" :label="t('sales.cols.offerRatio')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="replacementUsd" :label="t('salePlan.replacement')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="plannedOn" :label="t('salePlan.plannedShort')" />
          <SortHeader v-model="sort" field="expectedOn" :label="t('salePlan.expectedShort')" />
          <SortHeader v-model="sort" field="delayDays" :label="t('salePlan.delay')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="approvedOn" :label="t('salePlan.approvedShort')" />
          <SortHeader v-model="sort" field="lastContactOn" :label="t('buyers.lastContact')" first-order="desc" />
          <th style="min-width: 14rem">{{ t('salePlan.nextStep') }}</th>
        </tr>
      </template>
      <template v-else #head>
        <tr>
          <SortHeader v-model="sort" field="companyName" :label="t('buyers.company')" />
          <SortHeader v-model="sort" field="packageNumber" :label="t('buyers.package')" />
          <SortHeader v-model="sort" field="priority" :label="t('sales.phase')" />
          <SortHeader v-model="sort" field="stageRank" :label="t('buyers.stage')" first-order="desc" />
          <SortHeader v-model="sort" field="proposalUsd" :label="t('proposals.column')" first-order="desc" class="text-end" />
          <th>{{ t('buyers.linkAccess') }}</th>
          <th>{{ t('buyers.visit') }}</th>
          <SortHeader v-model="sort" field="lastContactOn" :label="t('buyers.lastContact')" first-order="desc" />
          <th>{{ t('buyers.nextStep') }}</th>
        </tr>
      </template>

      <template v-if="view === 'packages'">
        <tr v-for="p in pageItems" :key="p.id" @click="openPackage(p)">
          <td class="text-nowrap">{{ p.priority ?? '' }}</td>
          <td>
            <span class="text-secondary mr-mono">#{{ p.number }}</span> <span class="fw-medium">{{ p.name }}</span>
          </td>
          <td><StatusBadge :status="p.status" /></td>
          <td class="small">{{ p.responsible?.name || '' }}</td>
          <td class="text-end">{{ p.companies || '' }}</td>
          <td class="text-end">{{ p.linked || '' }}</td>
          <td class="text-end">{{ p.viewed || '' }}</td>
          <td class="text-end">{{ p.visited || '' }}</td>
          <td class="text-end">
            {{ p.proposals || '' }}<i v-if="p.winner" class="bi bi-trophy text-success ms-1" :title="t('enums.stage.winner')"></i>
          </td>
          <td class="text-end text-nowrap">
            <template v-if="p.bestOffer">
              {{ usdText(p.bestOffer) }}
              <div class="small text-secondary">
                <template v-if="p.bestOffer.currency !== 'USD'">{{ f.money(p.bestOffer.amount, p.bestOffer.currency) }} · </template>{{ p.bestOffer.company.name }}
              </div>
            </template>
            <span v-else-if="p.offers" class="small text-secondary" :title="t('sales.noTotalHint')">{{ t('sales.offersNoTotal', { n: p.offers }, p.offers) }}</span>
          </td>
          <td class="text-end text-nowrap">
            <template v-if="p.plan.estimate">{{ usdText(p.plan.estimate) }}<div v-if="p.plan.estimate.currency !== 'USD'" class="small text-secondary">{{ f.money(p.plan.estimate.amount, p.plan.estimate.currency) }}</div></template>
          </td>
          <td class="text-end text-nowrap">{{ p.offerRatio === null ? '' : `${f.num(p.offerRatio, 2)}x` }}</td>
          <td class="text-end text-nowrap">
            <template v-if="p.plan.replacement">{{ usdText(p.plan.replacement) }}<div v-if="p.plan.replacement.currency !== 'USD'" class="small text-secondary">{{ f.money(p.plan.replacement.amount, p.plan.replacement.currency) }}</div></template>
          </td>
          <td class="small text-nowrap">{{ p.plan.plannedOn ? f.day(p.plan.plannedOn) : '' }}</td>
          <td class="small text-nowrap">{{ p.plan.expectedOn ? f.day(p.plan.expectedOn) : '' }}</td>
          <td class="small text-end text-nowrap" :class="{ 'text-danger': p.plan.delayDays > 0 }">{{ p.plan.delayDays ? t('salePlan.days', { n: p.plan.delayDays }, Math.abs(p.plan.delayDays)) : '' }}</td>
          <td class="small text-nowrap">{{ p.plan.approvedOn ? f.day(p.plan.approvedOn) : '' }}</td>
          <td class="small text-nowrap">{{ p.lastContactOn ? f.day(p.lastContactOn) : '' }}</td>
          <td class="small">
            {{ p.plan.nextStep }}
            <div v-if="p.plan.statusNote" class="text-secondary" style="display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden">{{ p.plan.statusNote }}</div>
          </td>
        </tr>
      </template>
      <template v-else>
        <tr v-for="r in pageItems" :key="r.id" @click="openRow(r)">
          <td class="fw-medium">{{ r.company.name }}</td>
          <td>
            <span class="text-secondary mr-mono">#{{ r.package.number }}</span> {{ r.package.name }}
          </td>
          <td class="text-nowrap">{{ r.package.priority ?? '' }}</td>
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
      </template>
    </DataTableCard>
    <p class="small text-secondary mt-2">{{ view === 'packages' ? t('sales.packagesNote') : t('sales.companiesNote') }}</p>

    <OpportunityModal v-model:show="opp.show" :opportunity-id="opp.id" @changed="load" />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useFormat } from '../../composables/useFormat.js'
import { useSession } from '../../stores/session.js'
import { api } from '../../services/api.js'
import DataTableCard from '../../components/table/DataTableCard.vue'
import SortHeader from '../../components/table/SortHeader.vue'
import ChipGroup from '../../components/ChipGroup.vue'
import StatusBadge from '../../components/StatusBadge.vue'
import StageBadge from '../../components/seller/buyers/StageBadge.vue'
import OpportunityModal from '../../components/seller/buyers/OpportunityModal.vue'
import { OPEN_STAGES, CLOSED_STAGES, STAGE_ORDER } from '../../components/seller/buyers/stages.js'
import { filterPackages, filterRows, phases, responsibles } from '../../components/seller/buyers/dashboard.js'
import { slicePage, sortItems } from '../../utils/pagination.js'
import { priceText } from '../../components/seller/buyers/proposal.js'
import { intlLocale } from '../../i18n/locale.js'

const f = useFormat()
const t = f.t
const { locale } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSession()
const myId = computed(() => session.state.user?.id || null)

const data = ref(null)
const loading = ref(true)
const error = ref('')
// A visão fica no endereço (?view=companies), para voltar a ela do pacote.
const view = ref(route.query.view === 'companies' ? 'companies' : 'packages')
const filters = reactive({ q: '', phase: '', stage: '', responsible: '' })
const DEFAULT_SORT = { packages: { field: 'priority', order: 'asc' }, companies: { field: 'companyName', order: 'asc' } }
const sort = ref({ ...DEFAULT_SORT[view.value] })
const page = ref(1)
const pageSize = ref(50)
const opp = reactive({ show: false, id: null })

// Colunas do plano achatadas para ordenar; valor em dólar pelo câmbio (sem câmbio, real e euro não ordenam).
const packages = computed(() =>
  (data.value?.packages || []).map((p) => ({
    ...p,
    responsibleName: p.responsible?.name || '',
    estimateUsd: p.plan.estimate?.usd ?? null,
    bestOfferUsd: p.bestOffer?.usd ?? null,
    replacementUsd: p.plan.replacement?.usd ?? null,
    plannedOn: p.plan.plannedOn,
    expectedOn: p.plan.expectedOn,
    delayDays: p.plan.delayDays,
    approvedOn: p.plan.approvedOn
  }))
)
// Soma das estimativas dos pacotes da lista (com os filtros), em dólar.
const estimateTotal = computed(() => (view.value === 'packages' ? list.value.reduce((n, p) => n + (p.estimateUsd || 0), 0) : 0))
const bestTotal = computed(() => (view.value === 'packages' ? list.value.reduce((n, p) => n + (p.bestOfferUsd || 0), 0) : 0))
const fmt = { money: f.money, price: f.price, unit: (u) => t(`enums.unit.${u}`) }
const usdText = (m) => (m.usd === null ? f.money(m.amount, m.currency) : f.money(m.usd, 'USD'))
const rateText = (v, currency) => new Intl.NumberFormat(intlLocale(locale.value), { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(v)
const rows = computed(() =>
  (data.value?.rows || []).map((r) => ({
    ...r,
    companyName: r.company.name,
    packageNumber: r.package.number,
    priority: r.package.priority,
    stageRank: STAGE_ORDER.indexOf(r.stage),
    proposalUsd: r.proposal?.total?.usd ?? null
  }))
)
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
const list = computed(() => {
  const opts = { ...filters, myId: myId.value }
  const items = view.value === 'packages' ? filterPackages(packages.value, opts) : filterRows(rows.value, opts)
  return sortItems(items, sort.value, locale.value)
})
const pageItems = computed(() => slicePage(list.value, page.value, pageSize.value))

watch(view, (v) => {
  sort.value = { ...DEFAULT_SORT[v] }
  page.value = 1
  router.replace({ query: v === 'companies' ? { view: v } : {} })
})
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

function openPackage(p) {
  router.push({ name: 'seller-package', params: { id: p.id }, query: { tab: 'buyers' } })
}
function openRow(r) {
  Object.assign(opp, { show: true, id: r.id })
}
</script>
