<template>
  <!-- Importação da planilha de acompanhamento (Sales Map), 2026-12-20, só admin. Prévia sem gravar: correspondência
       dos pacotes da planilha (e das vendas do Summary) com os do sistema, empresas que talvez sejam a mesma e as outras
       divergências. Só cria empresas, empresas nos pacotes e planos de venda (2026-12-21) que ainda não existem; na
       etapa 2b, as propostas (só em linha sem proposta) e o preço pedido e as formas de venda da P3 (só campo vazio). -->
  <ModalDialog :show="show" :title="t('salesMap.title')" size="xl" persistent scrollable @update:show="close">
    <p class="small text-secondary">{{ t('salesMap.intro') }}</p>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <input ref="fileInput" type="file" accept=".xlsx,.xlsm,.xls" class="d-none" @change="onPick" />
      <button class="btn btn-sm btn-outline-secondary" :disabled="busy || done" @click="fileInput?.click()"><i class="bi bi-file-earmark-spreadsheet"></i> {{ t('lotImport.chooseFile') }}</button>
      <span v-if="fileName" class="small">{{ fileName }}</span>
      <span v-if="busy" class="spinner-border spinner-border-sm" aria-hidden="true"></span>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <div v-if="done" class="alert alert-success small">
      {{ t('salesMap.done', { companies: done.companiesNew, rows: done.opportunitiesNew, plans: (done.plansNew || 0) + (done.plansFilled || 0), proposals: done.proposalsNew || 0 }) }}
    </div>

    <template v-else-if="report">
      <div class="row g-2 mb-3 small">
        <div v-for="c in counters" :key="c.key" class="col-6 col-md-3">
          <div class="mr-card p-2 h-100">
            <div class="fs-5 fw-semibold">{{ c.value }}</div>
            <div class="text-secondary">{{ t(`salesMap.counters.${c.key}`) }}</div>
          </div>
        </div>
      </div>

      <h3 class="h6">{{ t('salesMap.packagesTitle') }}</h3>
      <p class="small text-secondary mb-1">{{ t('salesMap.packagesHint') }}</p>
      <div class="table-responsive mb-3">
        <table class="table table-sm align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>{{ t('salesMap.sheetPackage') }}</th>
              <th class="mr-num">{{ t('salesMap.rows') }}</th>
              <th>{{ t('salesMap.systemPackage') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in report.packages" :key="p.key" :class="{ 'table-warning': !p.packageId }">
              <td>
                {{ p.name }}<span v-if="p.inSummary" class="badge text-bg-light border ms-1">{{ t('salesMap.inSummary', { phase: p.phase ?? '?' }) }}</span
                ><span v-if="p.inSellingPlan" class="badge text-bg-light border ms-1">{{ t('salesMap.inSellingPlan') }}</span>
                <div class="text-secondary">{{ p.sheets.join(', ') }}</div>
              </td>
              <td class="mr-num">{{ p.rows || '' }}<span v-if="!p.rows" class="text-secondary">{{ t('salesMap.onlySummary') }}</span></td>
              <td>
                <select class="form-select form-select-sm" :value="p.packageId || ''" :disabled="busy" :aria-label="p.name" @change="choosePackage(p.key, $event.target.value)">
                  <option value="">{{ t('salesMap.skip') }}</option>
                  <option v-for="s in report.systemPackages" :key="s.id" :value="s.id">{{ s.number }} · {{ s.name }} ({{ f.statusLabel(s.status) }})</option>
                </select>
                <span v-if="p.packageId && !p.chosen && p.suggestion" class="text-secondary">{{ t(`salesMap.suggested.${p.suggestion.by}`) }}</span>
                <!-- Sem sugestão única: os pacotes mais parecidos, para escolher com um clique (nada é escolhido sozinho). -->
                <div v-if="!p.packageId && p.candidates?.length" class="d-flex flex-wrap align-items-center gap-1 mt-1">
                  <span class="text-secondary">{{ t('salesMap.recommended', p.candidates.length) }}</span>
                  <button v-for="c in p.candidates" :key="c.id" type="button" class="btn btn-sm btn-outline-primary py-0 px-2" :disabled="busy" :title="t('salesMap.useRecommendation')" @click="choosePackage(p.key, c.id)">
                    {{ c.number }} · {{ c.name }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3 class="h6">{{ t('salesMap.divergencesTitle') }} ({{ report.divergences.total }})</h3>
      <p v-if="!report.divergences.total" class="small text-secondary">{{ t('salesMap.noDivergences') }}</p>
      <div v-if="merges.length" class="alert alert-light border small py-2">
        <div class="fw-medium">{{ t('salesMap.merged') }}</div>
        <div v-for="(m, i) in merges" :key="i">
          {{ m.names[0] }} = {{ m.names[1] }} <button class="btn btn-link btn-sm p-0 ms-2" :disabled="busy" @click="unmerge(i)">{{ t('salesMap.unmerge') }}</button>
        </div>
      </div>
      <details v-for="g in groups" :key="g.code" class="mb-2" :open="g.open">
        <summary class="small fw-medium">{{ t(`salesMap.div.${g.code}.title`) }} ({{ g.items.length }})</summary>
        <p class="small text-secondary mb-1">{{ t(`salesMap.div.${g.code}.hint`) }}</p>
        <ul class="small mb-0">
          <li v-for="(d, i) in g.items" :key="i">
            <template v-if="g.code === 'POSSIBLE_SAME_COMPANY'">
              {{ d.a.name }} · {{ d.b.name }}
              <button class="btn btn-link btn-sm p-0 ms-2" :disabled="busy" @click="merge(d)">{{ t('salesMap.merge') }}</button>
            </template>
            <template v-else>{{ divergenceText(d) }}</template>
          </li>
        </ul>
      </details>

      <details class="mb-2">
        <summary class="small fw-medium">{{ t('salesMap.companiesNew') }} ({{ report.companies.create.total }})</summary>
        <ul class="small mb-0">
          <li v-for="c in report.companies.create.items" :key="c.key">
            {{ c.name }}<span class="text-secondary"> · {{ [c.contactName, c.email].filter(Boolean).join(' · ') }} · {{ t('buyers.fields.nda') }}: {{ t(`enums.nda.${c.ndaStatus}`) }}</span>
          </li>
        </ul>
      </details>
      <details class="mb-2">
        <summary class="small fw-medium">{{ t('salesMap.rowsNew') }} ({{ report.opportunities.create.total }})</summary>
        <table class="table table-sm small mb-0">
          <tbody>
            <tr v-for="(o, i) in report.opportunities.create.items" :key="i">
              <td>{{ o.company }}</td>
              <td><span class="mr-number fw-normal me-1">{{ o.packageNumber }}</span>{{ o.packageName }}</td>
              <td><StageBadge :stage="o.stage" /></td>
              <td class="text-secondary">{{ refs(o.refs) }}</td>
            </tr>
          </tbody>
        </table>
      </details>
      <details v-if="report.plans.create.total" class="mb-2">
        <summary class="small fw-medium">{{ t('salesMap.plansNew') }} ({{ report.plans.create.total }})</summary>
        <table class="table table-sm small mb-0">
          <tbody>
            <tr v-for="(p, i) in report.plans.create.items" :key="i">
              <td>{{ p.sale }}</td>
              <td><span class="mr-number fw-normal me-1">{{ p.packageNumber }}</span>{{ p.packageName }}</td>
              <td class="text-end text-nowrap">{{ p.estimate ? f.money(p.estimate.amount, p.estimate.currency) : '' }}</td>
              <td class="text-nowrap">{{ [p.plannedOn, p.expectedOn].map((d) => (d ? f.day(d) : '—')).join(' → ') }}</td>
              <td class="text-secondary">{{ refs(p.refs) }}</td>
            </tr>
          </tbody>
        </table>
      </details>
      <details v-if="report.phases?.fill.total" class="mb-2">
        <summary class="small fw-medium">{{ t('salesMap.phasesFilled') }} ({{ report.phases.fill.total }})</summary>
        <ul class="small mb-0">
          <li v-for="(x, i) in report.phases.fill.items" :key="i">{{ x.packageNumber }} {{ x.packageName }}: {{ t('sales.phase') }} {{ x.phase }}</li>
        </ul>
      </details>
      <details v-if="report.contracts?.fill.total" class="mb-2">
        <summary class="small fw-medium">{{ t('salesMap.contractsFilled') }} ({{ report.contracts.fill.total }})</summary>
        <ul class="small mb-0">
          <li v-for="(c, i) in report.contracts.fill.items" :key="i">{{ c.company }} · {{ c.packageNumber }} {{ c.packageName }}</li>
        </ul>
      </details>
      <details v-if="report.plans.fill.total" class="mb-2">
        <summary class="small fw-medium">{{ t('salesMap.plansFilled') }} ({{ report.plans.fill.total }})</summary>
        <ul class="small mb-0">
          <li v-for="(p, i) in report.plans.fill.items" :key="i">
            {{ p.sale }} · {{ p.packageNumber }} {{ p.packageName }}:
            <span class="text-secondary">{{ p.fields.map((k) => t(`salesMap.planFields.${k}`)).join(', ') }} ({{ refs(p.refs) }})</span>
          </li>
        </ul>
      </details>
      <details v-if="report.proposals.create.total" class="mb-2">
        <summary class="small fw-medium">{{ t('salesMap.proposalsNew') }} ({{ report.proposals.create.total }})</summary>
        <table class="table table-sm small mb-0">
          <tbody>
            <tr v-for="(x, i) in report.proposals.create.items" :key="i">
              <td>{{ x.company }}<span v-if="x.existing" class="text-secondary"> · {{ t('salesMap.existingRow') }}</span></td>
              <td><span class="mr-number fw-normal me-1">{{ x.packageNumber }}</span>{{ x.packageName }}</td>
              <td class="text-nowrap">{{ x.versions.map((v, j) => `v${j + 1} ${priceText(v, fmt)}`).join(' → ') }}</td>
              <td class="text-secondary">{{ refs(x.versions.map((v) => v.ref)) }}</td>
            </tr>
          </tbody>
        </table>
      </details>
      <details v-if="report.proposals.skip.total" class="mb-2">
        <summary class="small fw-medium">{{ t('salesMap.proposalsSkipped') }} ({{ report.proposals.skip.total }})</summary>
        <ul class="small mb-0">
          <li v-for="(x, i) in report.proposals.skip.items" :key="i">{{ x.company }} · {{ x.packageNumber }} {{ x.packageName }}</li>
        </ul>
      </details>
      <details v-if="report.plans.skip.total" class="mb-2">
        <summary class="small fw-medium">{{ t('salesMap.plansSkipped') }} ({{ report.plans.skip.total }})</summary>
        <ul class="small mb-0">
          <li v-for="(p, i) in report.plans.skip.items" :key="i">{{ p.sale }} · {{ p.packageNumber }} {{ p.packageName }}</li>
        </ul>
      </details>
      <details v-if="report.opportunities.skip.total" class="mb-2">
        <summary class="small fw-medium">{{ t('salesMap.rowsSkipped') }} ({{ report.opportunities.skip.total }})</summary>
        <ul class="small mb-0">
          <li v-for="(o, i) in report.opportunities.skip.items" :key="i">{{ o.company }} · {{ o.packageNumber }} {{ o.packageName }}</li>
        </ul>
      </details>
    </template>

    <template #footer>
      <button class="btn btn-outline-secondary btn-sm" :disabled="busy" @click="close">{{ done ? t('common.close') : t('common.cancel') }}</button>
      <button v-if="!done" class="btn btn-accent btn-sm" :disabled="busy || !report || !(report.summary.opportunitiesNew || report.summary.plansNew || report.summary.plansFilled || report.summary.proposalsNew || report.summary.contractsFilled || report.summary.phasesFilled)" @click="commit">{{ t('salesMap.confirm') }}</button>
    </template>
  </ModalDialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useFormat } from '../../../composables/useFormat.js'
import { api } from '../../../services/api.js'
import ModalDialog from '../../ModalDialog.vue'
import StageBadge from './StageBadge.vue'
import { priceText } from './proposal.js'

const props = defineProps({ show: { type: Boolean, default: false } })
const emit = defineEmits(['update:show', 'done'])
const f = useFormat()
const t = f.t

const fileInput = ref(null)
const fileName = ref('')
const report = ref(null)
const busy = ref(false)
const error = ref('')
const done = ref(null)
// Escolhas do vendedor: pacote da planilha → pacote do sistema (null = não importar); empresas juntadas.
const mapping = ref({})
const merges = ref([])

const ORDER = ['PACKAGE_UNMAPPED', 'SUMMARY_SAME_PACKAGE', 'PACKAGE_LOOKS_LIKE_COMPANY', 'POSSIBLE_SAME_COMPANY', 'PLAN_PHASE_DIFFERS', 'PLAN_EXPECTED_BEFORE_PLANNED', 'PACKAGE_NOT_SHAREABLE', 'NDA_SENT', 'OFFER_WITHOUT_PROPOSAL', 'DECLINED_AFTER_PROPOSAL', 'UNIT_PRICES_PER_KG', 'DUPLICATE_ROW', 'REPEATED_IN_SHEETS']
const fmt = { money: f.money, price: f.price, unit: (u) => t(`enums.unit.${u}`) }
const groups = computed(() => {
  const items = report.value?.divergences.items || []
  return ORDER.map((code) => ({ code, items: items.filter((d) => d.code === code), open: !['REPEATED_IN_SHEETS', 'DUPLICATE_ROW'].includes(code) })).filter((g) => g.items.length)
})
const counters = computed(() => {
  const s = report.value.summary
  return [
    { key: 'rows', value: s.rows },
    { key: 'packages', value: `${s.mappedPackages}/${s.sheetPackages}` },
    { key: 'companiesNew', value: s.companiesNew },
    { key: 'companiesExisting', value: s.companiesExisting },
    { key: 'rowsNew', value: s.opportunitiesNew },
    { key: 'rowsSkipped', value: s.opportunitiesSkipped },
    { key: 'plansNew', value: s.plansNew || 0 },
    { key: 'plansFilled', value: s.plansFilled || 0 },
    { key: 'proposalsNew', value: s.proposalsNew || 0 },
    { key: 'proposalsSkipped', value: s.proposalsSkipped || 0 },
    { key: 'contractsAgreed', value: s.contractsAgreed || 0 },
    { key: 'phasesFilled', value: s.phasesFilled || 0 }
  ]
})

const body = () => ({ packages: mapping.value, sameCompanies: merges.value.map((m) => m.keys) })
const refs = (list) => (list || []).map((r) => `${r.sheet}:${r.row}`).join(', ')

watch(
  () => props.show,
  (open) => {
    if (open) {
      fileName.value = ''
      report.value = null
      done.value = null
      error.value = ''
      mapping.value = {}
      merges.value = []
    }
  }
)

async function run(call) {
  busy.value = true
  error.value = ''
  try {
    report.value = await call()
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}

async function onPick(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  if (report.value) api.cancelSalesMapImport(report.value.importId).catch(() => {})
  fileName.value = file.name
  mapping.value = {}
  merges.value = []
  await run(() => api.startSalesMapImport(file))
}

const preview = () => run(() => api.salesMapPreview(report.value.importId, body()))

function choosePackage(key, value) {
  mapping.value = { ...mapping.value, [key]: value || null }
  preview()
}
function merge(d) {
  merges.value = [...merges.value, { keys: [d.a.key, d.b.key], names: [d.a.name, d.b.name] }]
  preview()
}
function unmerge(i) {
  merges.value = merges.value.filter((_, j) => j !== i)
  preview()
}

function divergenceText(d) {
  const where = d.refs ? ` (${refs(d.refs)})` : ''
  switch (d.code) {
    case 'PACKAGE_UNMAPPED':
      return d.rows ? t('salesMap.div.PACKAGE_UNMAPPED.item', { name: d.package, n: d.rows }) : t('salesMap.div.PACKAGE_UNMAPPED.itemSummary', { name: d.package })
    case 'SUMMARY_SAME_PACKAGE':
      return `${d.package} → ${d.packageNumber} ${d.packageName}${where}`
    case 'PLAN_PHASE_DIFFERS':
      return t('salesMap.div.PLAN_PHASE_DIFFERS.item', { name: d.package, pkg: d.packageNumber, phase: d.phase, packagePhase: d.packagePhase })
    case 'PLAN_EXPECTED_BEFORE_PLANNED':
      return t('salesMap.div.PLAN_EXPECTED_BEFORE_PLANNED.item', { name: d.package, pkg: d.packageNumber, expected: f.day(d.expectedOn), planned: f.day(d.plannedOn) })
    case 'PACKAGE_LOOKS_LIKE_COMPANY':
      return `${d.package} (${d.sheets.join(', ')})`
    case 'PACKAGE_NOT_SHAREABLE':
      return `${d.package} → ${d.packageNumber} ${d.packageName} (${f.statusLabel(d.status)})`
    case 'NDA_SENT':
      return `${d.company}${where}`
    case 'UNIT_PRICES_PER_KG':
      return t('salesMap.div.UNIT_PRICES_PER_KG.item', { sheets: d.sheets.join(', '), n: d.rows })
    default:
      return `${d.company}${d.packageNumber ? ` · ${d.packageNumber}` : ''}${where}`
  }
}

async function commit() {
  busy.value = true
  error.value = ''
  try {
    const res = await api.salesMapCommit(report.value.importId, { ...body(), fingerprint: report.value.fingerprint })
    done.value = res.summary
    emit('done')
  } catch (err) {
    error.value = f.errorMessage(err)
    if (err.response?.data?.error?.code === 'IMPORT_STALE') await preview()
  } finally {
    busy.value = false
  }
}

function close() {
  if (busy.value) return
  if (report.value && !done.value) api.cancelSalesMapImport(report.value.importId).catch(() => {})
  emit('update:show', false)
}
</script>
