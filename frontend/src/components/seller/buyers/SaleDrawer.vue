<template>
  <!-- Detalhes da venda (2026-12-21): painel lateral do Painel de vendas. Clicar numa linha abre aqui o que a venda do
       pacote tem (até onde as empresas chegaram, melhor oferta, plano de venda e as empresas), sem sair do Painel: a
       tela atrás escurece (leve) e clicar fora fecha; a página atrás não rola e o foco do
       teclado fica no painel (volta ao nome do pacote ao fechar). Anterior/próximo seguem a ordem e os filtros da tabela (também ← e →);
       Esc fecha. Uma empresa abre a janela que já existe (etapa, contato, propostas). Só a equipe vê. -->
  <Teleport to="body">
    <div v-if="pkg" class="mr-drawer-backdrop" @mousedown.self="emit('close')"></div>
    <aside v-if="pkg" ref="panel" class="mr-drawer" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1">
      <header class="mr-drawer-head border-bottom px-3 py-2">
        <div class="d-flex align-items-center gap-1 mb-1">
          <span class="small text-secondary flex-grow-1">{{ t('sales.drawer.title') }}<template v-if="position"> · {{ t('sales.drawer.position', position) }}</template></span>
          <button type="button" class="btn btn-sm btn-link text-secondary px-1" :disabled="!hasPrev" :title="t('sales.drawer.prev')" :aria-label="t('sales.drawer.prev')" @click="emit('prev')"><i class="bi bi-chevron-left"></i></button>
          <button type="button" class="btn btn-sm btn-link text-secondary px-1" :disabled="!hasNext" :title="t('sales.drawer.next')" :aria-label="t('sales.drawer.next')" @click="emit('next')"><i class="bi bi-chevron-right"></i></button>
          <button type="button" class="btn-close ms-1" :aria-label="t('common.close')" @click="emit('close')"></button>
        </div>
        <h2 :id="titleId" class="h5 mb-1"><span class="text-secondary mr-mono fw-normal">#{{ pkg.number }}</span> {{ pkg.name }}</h2>
        <div class="d-flex flex-wrap align-items-center gap-2 small">
          <StatusBadge :status="pkg.status" />
          <span v-if="pkg.phase" class="text-secondary">{{ t('sales.phase') }} {{ pkg.phase }}</span>
          <span class="text-secondary">{{ t('seller.fields.responsible') }}: {{ pkg.responsible?.name || '—' }}</span>
          <button type="button" class="btn btn-sm btn-outline-dark ms-auto py-0" :title="t('saleSummary.hint')" @click="summaryOpen = true"><i class="bi bi-file-earmark-text"></i> {{ t('saleSummary.button') }}</button>
          <RouterLink class="btn btn-sm btn-outline-dark py-0" :to="packageTo"><i class="bi bi-box-arrow-up-right"></i> {{ t('sales.drawer.openPackage') }}</RouterLink>
        </div>
      </header>

      <div class="mr-drawer-body p-3">
        <!-- Até onde as empresas chegaram (o que era do modo "Detalhado") e a melhor oferta. -->
        <div class="row g-2 mb-3 text-center">
          <div v-for="c in counts" :key="c.key" class="col">
            <div class="mr-card py-2 h-100">
              <div class="fs-5 fw-semibold lh-sm">{{ c.value }}</div>
              <div class="small text-secondary">{{ c.label }}</div>
            </div>
          </div>
        </div>
        <section class="mr-card p-2 mb-3 small">
          <div class="d-flex flex-wrap gap-3">
            <div>
              <div class="text-secondary">{{ t('sales.cols.bestOffer') }}</div>
              <template v-if="pkg.bestOffer">
                <div class="fs-6 fw-semibold">{{ usdText(pkg.bestOffer) }}</div>
                <div class="text-secondary"><template v-if="pkg.bestOffer.currency !== 'USD'">{{ f.money(pkg.bestOffer.amount, pkg.bestOffer.currency) }} · </template>{{ pkg.bestOffer.company.name }} · v{{ pkg.bestOffer.version }}</div>
              </template>
              <div v-else-if="pkg.offers" class="text-secondary" :title="t('sales.noTotalHint')">{{ t('sales.offersNoTotal', { n: pkg.offers }, pkg.offers) }}</div>
              <div v-else>—</div>
            </div>
            <div>
              <div class="text-secondary">{{ t('sales.cols.offerRatio') }}</div>
              <div class="fs-6 fw-semibold">{{ pkg.offerRatio === null ? '—' : `${f.num(pkg.offerRatio, 2)}x` }}</div>
            </div>
            <div>
              <div class="text-secondary">{{ t('buyers.lastContact') }}</div>
              <div class="fs-6 fw-semibold">{{ pkg.lastContactOn ? f.day(pkg.lastContactOn) : '—' }}</div>
            </div>
          </div>
        </section>

        <h3 class="h6">{{ t('sales.drawer.companies', { n: companies.length }) }}</h3>
        <p v-if="!companies.length" class="small text-secondary">{{ t('sales.drawer.noCompanies') }}</p>
        <!-- Filtro de etapa (2026-12-30): como a situação do Mapa, cada chip liga e desliga; começa com todas. -->
        <div v-if="stageOptions.length > 1" class="mr-chip-group mr-chip-group--small mb-2">
          <span id="mr-chips-drawer-stage" class="mr-chip-label">{{ t('buyers.stage') }}</span>
          <div class="mr-chips" role="group" aria-labelledby="mr-chips-drawer-stage">
            <button v-for="s in stageOptions" :key="s.value" type="button" class="mr-chip-toggle" :aria-pressed="String(!hiddenStages.includes(s.value))" @click="toggleStage(s.value)">
              {{ s.label }}<span class="mr-chip-count">{{ s.count }}</span>
            </button>
          </div>
        </div>
        <p v-if="companies.length && !shownCompanies.length" class="small text-secondary">{{ t('sales.drawer.noStage') }}</p>
        <div v-if="shownCompanies.length" class="table-responsive mb-3 mr-drawer-companies-frame">
          <table class="table table-sm small align-middle mb-0 mr-drawer-companies">
            <thead>
              <tr>
                <th>{{ t('buyers.company') }}</th>
                <th>{{ t('buyers.stage') }}</th>
                <th class="text-end">{{ t('proposals.column') }}</th>
                <th>{{ t('buyers.linkAccess') }}</th>
                <th>{{ t('buyers.lastContact') }}</th>
              </tr>
            </thead>
            <tbody v-for="r in shownCompanies" :key="r.id" class="mr-row-click" tabindex="0" @click="openRow(r)" @keydown.enter="openRow(r)">
              <tr :class="{ 'mr-has-note': r.note, 'mr-rec-row': r.recommendation }">
                <td class="fw-medium">
                  <div v-if="r.recommendation" class="mb-1"><RecommendedBadge :recommendation="r.recommendation" /></div>{{ r.company.name }} <DealBadges :nda="{ status: r.company.ndaStatus, date: r.company.ndaDate }" :contract="r.contract" class="ms-1" />
                  <div v-if="r.nextStep" class="text-secondary fw-normal">{{ r.nextStep }}</div>
                </td>
                <td><StageBadge :stage="r.stage" /><div v-if="r.visited" class="text-secondary"><i class="bi bi-check2"></i> {{ t('buyers.visited') }}</div></td>
                <td class="text-end text-nowrap">
                  <template v-if="r.proposal">
                    <template v-if="r.proposal.total">{{ usdText(r.proposal.total) }}</template>
                    <template v-else>{{ priceText(r.proposal, fmt) }}</template>
                    <div class="text-secondary">
                      <template v-if="r.proposal.quantity">{{ f.num(r.proposal.quantity, 3) }} {{ t(`enums.unit.${r.proposal.unit || 'kg'}`) }} · </template>v{{ r.proposal.version }}
                    </div>
                  </template>
                </td>
                <td>
                  <template v-if="r.hasLink">{{ r.views ? t('buyers.viewed', { n: r.views.count, date: f.date(r.views.last) }, r.views.count) : t('buyers.notViewed') }}</template>
                  <span v-else class="text-secondary">{{ t('buyers.noLink') }}</span>
                </td>
                <td class="text-nowrap">{{ r.lastContactOn ? f.day(r.lastContactOn) : '' }}</td>
              </tr>
              <tr v-if="r.note" class="mr-note-row" :class="{ 'mr-rec-row': r.recommendation }">
                <td colspan="5">
                  <div class="mr-note-box">
                    <div class="mr-note-clamp" :title="r.note">{{ r.note }}</div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <h3 class="h6">{{ t('seller.tabs.salePlan') }}</h3>
        <SalePlanPanel :package-id="pkg.id" compact @saved="emit('changed')" />
      </div>
    </aside>
  </Teleport>
  <OpportunityModal v-model:show="opp.show" :opportunity-id="opp.id" @changed="emit('changed')" />
  <SaleSummaryModal v-if="summaryOpen && pkg" v-model:show="summaryOpen" :package-id="pkg.id" />
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useFormat } from '../../../composables/useFormat.js'
import StatusBadge from '../../StatusBadge.vue'
import StageBadge from './StageBadge.vue'
import DealBadges from './DealBadges.vue'
import RecommendedBadge from './RecommendedBadge.vue'
import OpportunityModal from './OpportunityModal.vue'
import SalePlanPanel from '../SalePlanPanel.vue'
import SaleSummaryModal from '../SaleSummaryModal.vue'
import { STAGE_ORDER, byRecommendation } from './stages.js'
import { priceText } from './proposal.js'

const props = defineProps({
  // Pacote como vem do Painel (GET /seller/sales-dashboard); null fecha.
  pkg: { type: Object, default: null },
  // Linhas empresa × pacote deste pacote.
  rows: { type: Array, default: () => [] },
  hasPrev: { type: Boolean, default: false },
  hasNext: { type: Boolean, default: false },
  // { n, total } na lista filtrada, ou null.
  position: { type: Object, default: null }
})
const emit = defineEmits(['close', 'prev', 'next', 'changed'])
const f = useFormat()
const t = f.t
const titleId = 'mr-sale-drawer-title'
const panel = ref(null)
const opp = reactive({ show: false, id: null })
const summaryOpen = ref(false)

const fmt = { money: f.money, price: f.price, unit: (u) => t(`enums.unit.${u}`) }
const usdText = (m) => (m.usd === null ? f.money(m.amount, m.currency) : f.money(m.usd, 'USD'))
// Indicadas primeiro, na ordem da indicação (2026-12-30); as outras por nome.
const companies = computed(() => [...props.rows].sort(byRecommendation))
// Filtro por etapa (só as etapas que o pacote tem; chips só com mais de uma): guarda as etapas desligadas, assim etapa
// que aparece depois já vem ligada. Volta a mostrar todas ao trocar de pacote.
const hiddenStages = ref([])
function toggleStage(s) {
  hiddenStages.value = hiddenStages.value.includes(s) ? hiddenStages.value.filter((x) => x !== s) : [...hiddenStages.value, s]
}
const stageOptions = computed(() =>
  STAGE_ORDER.map((s) => ({ value: s, label: t(`enums.stage.${s}`), count: props.rows.filter((r) => r.stage === s).length })).filter((o) => o.count)
)
const shownCompanies = computed(() => companies.value.filter((r) => !hiddenStages.value.includes(r.stage)))
watch(
  () => props.pkg?.id,
  () => (hiddenStages.value = [])
)
const counts = computed(() => [
  { key: 'companies', label: t('sales.cols.companies'), value: props.pkg.companies || 0 },
  { key: 'linked', label: t('sales.cols.linked'), value: props.pkg.linked || 0 },
  { key: 'viewed', label: t('sales.cols.viewed'), value: props.pkg.viewed || 0 },
  { key: 'visited', label: t('sales.cols.visited'), value: props.pkg.visited || 0 },
  { key: 'proposals', label: t('sales.cols.proposals'), value: props.pkg.proposals || 0 }
])
const packageTo = computed(() => ({ name: 'seller-package', params: { id: props.pkg.id } }))

function openRow(r) {
  Object.assign(opp, { show: true, id: r.id })
}

// Tab circula só dentro do painel.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
function trapTab(e) {
  const items = [...panel.value.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null)
  if (!items.length) return
  const first = items[0]
  const last = items[items.length - 1]
  const inside = panel.value.contains(document.activeElement)
  if (e.shiftKey && (!inside || document.activeElement === first || document.activeElement === panel.value)) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
    e.preventDefault()
    first.focus()
  }
}

// Teclado: Esc fecha, ← e → passam de pacote. Nada disso enquanto uma janela (empresa, editar plano) está aberta ou
// o foco está num campo.
function onKey(e) {
  if (!props.pkg || !panel.value || document.querySelector('.mr-modal-backdrop')) return
  if (e.key === 'Tab') return trapTab(e)
  const tag = e.target?.tagName
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.target?.isContentEditable) return
  if (e.key === 'Escape') emit('close')
  else if (e.target?.closest?.('[role="radiogroup"]')) return // setas dos chips mudam o filtro, não o pacote
  else if (e.key === 'ArrowLeft' && props.hasPrev) emit('prev')
  else if (e.key === 'ArrowRight' && props.hasNext) emit('next')
  else return
  e.preventDefault()
}
watch(
  () => props.pkg?.id,
  async (id, before) => {
    if (id && !before) {
      document.addEventListener('keydown', onKey)
      document.body.classList.add('mr-drawer-open')
      await nextTick()
      panel.value?.focus()
    } else if (!id) release()
  },
  { immediate: true }
)
function release() {
  document.removeEventListener('keydown', onKey)
  document.body.classList.remove('mr-drawer-open')
}
onBeforeUnmount(release)
</script>
