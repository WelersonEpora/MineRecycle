<template>
  <!-- Painel de vendas (2026-12-21): o espelho do Summary da planilha do cliente, só por pacote. Cards com os números
       da lista (com os filtros), até onde as empresas chegaram, a melhor oferta e oferta ÷ estimativa (etapa 2b) e o
       plano de venda (estimativa, reposição, datas; etapa 2a). A lista de empresas em todos os pacotes fica em
       Compradores ("Empresas nos pacotes"). Primeira aba da área do vendedor, que abre aqui. Valores só para a equipe. -->
  <div>
    <div class="d-flex flex-wrap align-items-end gap-2 mb-3">
      <div class="flex-grow-1">
        <h1 class="h4 mb-0">{{ t('sales.title') }} <span class="text-secondary fw-normal">– {{ t('sales.intro') }}</span></h1>
      </div>
    </div>

    <div v-if="data" class="row g-2 mb-2">
      <div v-for="c in cardList" :key="c.key" class="col-6 col-md-4 col-xl-2">
        <component
          :is="c.toggle ? 'button' : 'div'"
          :type="c.toggle ? 'button' : undefined"
          class="mr-card mr-kpi p-2 h-100 w-100 text-start"
          :class="{ 'mr-kpi--on': c.toggle && filters.late, 'mr-kpi--button': c.toggle }"
          :aria-pressed="c.toggle ? String(filters.late) : undefined"
          @click="c.toggle && (filters.late = !filters.late)"
        >
          <div class="small text-secondary">{{ c.label }}</div>
          <div class="fs-4 fw-semibold lh-sm" :class="c.cls">{{ c.value }}</div>
          <div v-if="c.sub" class="small text-secondary">{{ c.sub }}</div>
        </component>
      </div>
    </div>
    <p v-if="data" class="small text-secondary mb-3">
      <template v-if="data.rates">{{ t('sales.rates', { brl: rateText(data.rates.usdBrl, 'BRL'), usd: rateText(data.rates.eurUsd, 'USD'), date: f.date(data.rates.updatedAt), name: data.rates.updatedBy?.name || '—' }) }}</template>
      <template v-else><i class="bi bi-exclamation-triangle text-warning"></i> {{ t('sales.noRates') }}</template>
      <RouterLink :to="{ name: 'seller-settings' }" class="ms-1">{{ t('sales.changeRates') }}</RouterLink>
    </p>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <DataTableCard class="mr-sales-table" v-model:page="page" v-model:page-size="pageSize" :total="list.length" :loading="loading" :empty="!list.length" :empty-text="t('sales.empty')" refreshable clickable @refresh="load">
      <template #filters>
        <div class="d-flex flex-wrap gap-2 w-100">
          <input v-model="filters.q" class="form-control form-control-sm flex-grow-1" style="min-width: 240px; max-width: 640px" :placeholder="t('sales.searchPackage')" />
          <ResponsibleSelect v-model="filters.responsible" :people="people" />
          <button v-if="filters.late" type="button" class="btn btn-sm btn-outline-danger" @click="filters.late = false">{{ t('sales.lateOnly') }} <i class="bi bi-x"></i></button>
        </div>
        <div class="d-flex flex-column gap-2 w-100">
          <ChipGroup id="sales-phase" v-model="filters.phase" small :label="t('sales.phase')" :all-label="t('filters.all')" :options="phaseOptions" />
          <div class="mr-chip-group mr-chip-group--small">
            <span id="mr-chips-sales-status" class="mr-chip-label">{{ t('catalog.status') }}</span>
            <div class="mr-chips" role="group" aria-labelledby="mr-chips-sales-status">
            <button
              v-for="s in statusOptions"
              :key="s.value"
              type="button"
              class="mr-chip-toggle"
              :aria-pressed="String(filters.statuses.includes(s.value))"
              @click="toggleStatus(s.value)"
            >
              <StatusDot :status="s.value" />{{ s.label }}<span class="mr-chip-count">{{ s.count }}</span>
            </button>
            </div>
          </div>
        </div>
      </template>

      <template #head>
        <tr>
          <SortHeader v-model="sort" field="phase" :label="t('sales.phase')" compact class="ps-3 pe-1" style="width: 1%" />
          <th class="px-1"><span class="visually-hidden">{{ t('catalog.status') }}</span></th>
          <SortHeader v-model="sort" field="number" :label="t('buyers.package')" />
          <SortHeader v-model="sort" field="proposals" :label="t('sales.cols.proposals')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="bestOfferUsd" :label="t('sales.cols.bestOffer')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="estimateUsd" :label="t('salePlan.estimate')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="replacementUsd" :label="t('salePlan.replacement')" first-order="desc" class="text-end" />
          <SortHeader v-model="sort" field="approvedOn" :label="t('salePlan.approvedShort')" />
          <SortHeader v-model="sort" field="expectedOn" :label="t('salePlan.expectedShort')" />
          <SortHeader v-model="sort" field="plannedOn" :label="t('salePlan.plannedShort')" />
          <SortHeader v-model="sort" field="delayDays" :label="t('salePlan.delay')" first-order="desc" class="text-end" />
          <th style="min-width: 16rem">{{ t('sales.cols.progress') }}</th>
        </tr>
      </template>
        <tr v-for="p in pageItems" :key="p.id" :class="{ 'mr-row-open': p.id === openId }" @click="openDrawer(p)">
          <td class="ps-3 pe-1 text-center">{{ p.phase ?? '' }}</td>
          <td class="px-1"><StatusDot :status="p.status" /></td>
          <td style="min-width: 18rem">
            <span class="text-secondary mr-mono">#{{ p.number }}</span>
            <RouterLink class="mr-pkg-link fw-medium ms-1" :data-pkg="p.id" :to="{ name: 'seller-package', params: { id: p.id } }" :title="t('sales.drawer.openPackage')" @click.stop>{{ p.name }}<i class="bi bi-box-arrow-up-right ms-1" aria-hidden="true"></i></RouterLink>
          </td>
          <td class="text-end">
            {{ p.proposals || '' }}<i v-if="p.winner" class="bi bi-trophy text-success ms-1" :title="t('enums.stage.winner')"></i>
          </td>
          <td class="text-end text-nowrap">
            <template v-if="p.bestOffer">
              {{ usdText(p.bestOffer) }}<span @click.stop><HelpTip symbol="i" :text="offerTip(p)" :label="t('sales.offerTip.label')" /></span>
            </template>
            <span v-else-if="p.offers" class="small text-secondary" :title="t('sales.noTotalHint')">{{ t('sales.offersNoTotal', { n: p.offers }, p.offers) }}</span>
          </td>
          <td class="text-end text-nowrap">
            <template v-if="p.plan.estimate">{{ usdText(p.plan.estimate) }}<div v-if="p.plan.estimate.currency !== 'USD'" class="small text-secondary">{{ f.money(p.plan.estimate.amount, p.plan.estimate.currency) }}</div></template>
          </td>
          <td class="text-end text-nowrap">
            <template v-if="p.plan.replacement">{{ usdText(p.plan.replacement) }}<div v-if="p.plan.replacement.currency !== 'USD'" class="small text-secondary">{{ f.money(p.plan.replacement.amount, p.plan.replacement.currency) }}</div></template>
          </td>
          <td class="text-nowrap">{{ p.plan.approvedOn ? f.day(p.plan.approvedOn) : '' }}</td>
          <td class="text-nowrap">{{ p.plan.expectedOn ? f.day(p.plan.expectedOn) : '' }}</td>
          <td class="text-nowrap">{{ p.plan.plannedOn ? f.day(p.plan.plannedOn) : '' }}</td>
          <td class="text-end text-nowrap" :class="{ 'text-danger': p.plan.delayDays > 0 }">{{ p.plan.delayDays ? t('salePlan.days', { n: p.plan.delayDays }, Math.abs(p.plan.delayDays)) : '' }}</td>
          <td>
            <div v-if="p.plan.nextStep" class="fw-medium">{{ p.plan.nextStep }}</div>
            <div v-if="p.plan.statusNote" class="text-secondary" :title="p.plan.statusNote" style="display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden">{{ p.plan.statusNote }}</div>
          </td>
        </tr>
    </DataTableCard>
    <p class="small text-secondary mt-2">{{ t('sales.packagesNote') }}</p>
    <SaleDrawer :pkg="openPkg" :rows="openRows" :has-prev="openIndex > 0" :has-next="openIndex >= 0 && openIndex < list.length - 1" :position="openIndex >= 0 ? { n: openIndex + 1, total: list.length } : null" @close="closeDrawer" @prev="step(-1)" @next="step(1)" @changed="load" />
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useFormat } from '../../composables/useFormat.js'
import { useSession } from '../../stores/session.js'
import { api } from '../../services/api.js'
import DataTableCard from '../../components/table/DataTableCard.vue'
import HelpTip from '../../components/HelpTip.vue'
import SortHeader from '../../components/table/SortHeader.vue'
import ChipGroup from '../../components/ChipGroup.vue'
import StatusDot from '../../components/StatusDot.vue'
import SaleDrawer from '../../components/seller/buyers/SaleDrawer.vue'
import ResponsibleSelect from '../../components/seller/buyers/ResponsibleSelect.vue'
import { filterPackages, phases, responsibles, dashboardCards, STATUS_ORDER, dashboardQuery, readDashboardQuery } from '../../components/seller/buyers/dashboard.js'
import { slicePage, sortItems } from '../../utils/pagination.js'
import { intlLocale } from '../../i18n/locale.js'

const f = useFormat()
const t = f.t
const { locale } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSession()
const myId = computed(() => session.state.user?.id || null)

// Endereço antigo da visão por empresa (?view=companies): agora em Compradores.
if (route.query.view === 'companies') router.replace({ name: 'seller-buyers', query: { tab: 'rows' } })

const data = ref(null)
const loading = ref(true)
const error = ref('')
// Filtros, ordem e o pacote aberto vêm do endereço (situações: rascunho, vendido e inativo começam desmarcados).
const initial = readDashboardQuery(route.query)
const filters = reactive(initial.filters)
const sort = ref(initial.sort)
const openId = ref(initial.packageId)
// O painel lateral foi aberto por um clique aqui (entrada nova no histórico): fechar volta no histórico.
let pushedOpen = false
const page = ref(1)
const pageSize = ref(50)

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
// Embaixo da melhor oferta: o valor original (outra moeda), a empresa e oferta ÷ estimativa.
const ratioText = (p) => (p.offerRatio === null ? '' : `${f.num(p.offerRatio, 2)}x`)
// Balão do "i" da melhor oferta: o valor como a empresa propôs, a empresa e a oferta ÷ estimativa.
function offerTip(p) {
  const o = p.bestOffer
  return [
    t('sales.offerTip.original', { value: f.money(o.amount, o.currency) }),
    t('sales.offerTip.company', { name: o.company.name }),
    p.offerRatio !== null ? t('sales.cols.ratioShort', { ratio: ratioText(p) }) : null
  ]
    .filter(Boolean)
    .join('\n')
}
const usdText = (m) => (m.usd === null ? f.money(m.amount, m.currency) : f.money(m.usd, 'USD'))
const rateText = (v, currency) => new Intl.NumberFormat(intlLocale(locale.value), { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(v)
const people = computed(() => responsibles(packages.value))
const phaseOptions = computed(() => phases(packages.value).map((p) => ({ value: p, label: p === '-' ? t('sales.noPhase') : p })))
// Situações que aparecem nos pacotes, com a contagem pelos outros filtros (não pela própria situação).
const statusOptions = computed(() => {
  const base = filterPackages(packages.value, { ...filters, statuses: null, myId: myId.value })
  return STATUS_ORDER.filter((s) => packages.value.some((p) => p.status === s)).map((s) => ({ value: s, label: t(`enums.status.${s}`), count: base.filter((p) => p.status === s).length }))
})
function toggleStatus(s) {
  filters.statuses = filters.statuses.includes(s) ? filters.statuses.filter((x) => x !== s) : [...filters.statuses, s]
}
const list = computed(() => sortItems(filterPackages(packages.value, { ...filters, myId: myId.value }), sort.value, locale.value))
const pageItems = computed(() => slicePage(list.value, page.value, pageSize.value))

// Cards: números da lista com os filtros (os links acessados são de todos os pacotes). "Atrasados" liga o filtro.
const cardList = computed(() => {
  const c = dashboardCards(list.value, data.value?.rows || [])
  const usd = (v) => (v ? f.money(v, 'USD') : '—')
  return [
    { key: 'packages', label: t('sales.cards.packages'), value: c.packages },
    { key: 'companies', label: t('sales.cards.companies'), value: c.companies },
    { key: 'proposals', label: t('sales.cards.proposals'), value: c.proposals },
    {
      key: 'best',
      label: t('sales.cards.bestOffers'),
      value: usd(c.bestOffers),
      sub: [c.estimates ? t('sales.cards.estimates', { value: usd(c.estimates) }) : null, c.ratio === null ? null : t('sales.cards.ratio', { ratio: `${f.num(c.ratio, 2)}x` })].filter(Boolean).join(' · ') || null
    },
    { key: 'late', label: t('sales.cards.late'), value: c.late, cls: c.late ? 'text-danger' : '', sub: t(filters.late ? 'sales.cards.lateOn' : 'sales.cards.lateHint'), toggle: true },
    { key: 'links', label: t('sales.cards.recentLinks'), value: data.value.totals.recentLinks }
  ]
})

watch(filters, () => (page.value = 1))
// Filtros e ordem vão para o endereço sem criar entrada no histórico.
watch([filters, sort], () => router.replace({ query: dashboardQuery(filters, sort.value, openId.value) }), { deep: true })
// "Voltar" do navegador (ou um endereço com outro pacote): o painel lateral segue o endereço.
watch(
  () => route.query.package,
  (id) => {
    const lastOpen = openId.value
    openId.value = (Array.isArray(id) ? id[0] : id) || null
    if (openId.value) return
    pushedOpen = false
    // O foco do teclado volta para o pacote que estava aberto.
    if (lastOpen) nextTick(() => document.querySelector(`[data-pkg="${lastOpen}"]`)?.focus())
    // Voltar pode trazer filtros antigos no endereço: ele volta a dizer o que a tela mostra.
    router.replace({ query: dashboardQuery(filters, sort.value, null) })
  }
)

// Painel lateral: o pacote aberto, as empresas dele e a posição na lista filtrada (para anterior/próximo).
const openPkg = computed(() => (openId.value && packages.value.find((p) => p.id === openId.value)) || null)
const openRows = computed(() => (data.value?.rows || []).filter((r) => r.package.id === openId.value))
const openIndex = computed(() => list.value.findIndex((p) => p.id === openId.value))
function openDrawer(p) {
  if (p.id === openId.value) return
  const query = dashboardQuery(filters, sort.value, p.id)
  if (openId.value) router.replace({ query })
  else {
    pushedOpen = true
    router.push({ query })
  }
}
function step(delta) {
  const next = list.value[openIndex.value + delta]
  if (!next) return
  router.replace({ query: dashboardQuery(filters, sort.value, next.id) })
  // A página da tabela acompanha o pacote aberto.
  page.value = Math.floor((openIndex.value + delta) / pageSize.value) + 1
}
function closeDrawer() {
  if (pushedOpen) router.back()
  else router.replace({ query: dashboardQuery(filters, sort.value, null) })
}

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
