<template>
  <!-- Aba Compradores do pacote (2026-12-20): as empresas deste pacote, cada uma na sua etapa. "Link enviado" e
       "Viu o material" o sistema marca; o resto, o vendedor, no modal da linha. -->
  <div>
    <p class="small text-secondary">{{ t('buyers.panelIntro') }}</p>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <DataTableCard :paginated="false" :loading="loading" :empty="!visible.length" :empty-text="t('buyers.emptyFunnel')" refreshable clickable @refresh="load">
      <template #filters>
        <ChipGroup id="buyer-stage" v-model="stage" :label="t('buyers.stage')" :all-label="t('filters.all')" :all-count="counts.total || 0" :options="stageOptions" />
        <div class="d-flex flex-wrap gap-2 ms-auto">
          <button class="btn btn-sm btn-outline-secondary" @click="openAdd"><i class="bi bi-person-plus"></i> {{ t('buyers.addCompanies') }}</button>
          <button class="btn btn-sm btn-accent" :disabled="!selected.length || !shareable || linking" :title="shareable ? '' : t('links.noEligible')" @click="generateLinks">
            <i class="bi bi-link-45deg"></i> {{ t('buyers.linkSelected', { n: selected.length }) }}
          </button>
        </div>
      </template>
      <template #head>
        <tr>
          <th style="width: 2rem">
            <input class="form-check-input" type="checkbox" :checked="allChecked" :aria-label="t('buyers.selectAll')" @change="toggleAll" />
          </th>
          <th>{{ t('buyers.company') }}</th>
          <th>{{ t('buyers.stage') }}</th>
          <th>{{ t('proposals.column') }}</th>
          <th>{{ t('buyers.linkAccess') }}</th>
          <th>{{ t('buyers.visit') }}</th>
          <th>{{ t('buyers.lastContact') }}</th>
          <th>{{ t('buyers.nextStep') }}</th>
        </tr>
      </template>
      <tr v-for="r in visible" :key="r.id" :class="{ 'table-active': selected.includes(r.company.id), 'mr-rec-row': r.recommendation }" @click="openRow(r)">
        <td @click.stop>
          <input class="form-check-input" type="checkbox" :checked="selected.includes(r.company.id)" :aria-label="r.company.name" @change="toggle(r.company.id)" />
        </td>
        <td>
          <div v-if="r.recommendation" class="mb-1"><RecommendedBadge :recommendation="r.recommendation" /></div><div class="fw-medium">{{ r.company.name }} <DealBadges :nda="{ status: r.company.ndaStatus, date: r.company.ndaDate }" :contract="r.contract" class="ms-1" /></div>
          <div class="small text-secondary">{{ [r.company.contactName, r.company.email].filter(Boolean).join(' · ') }}</div>
        </td>
        <td><StageBadge :stage="r.stage" /></td>
        <td class="small"><ProposalCell :proposal="r.proposal" /></td>
        <td class="small">
          <template v-if="r.link">{{ f.date(r.link.latest.createdAt) }}<span v-if="r.link.latest.state !== 'valid'" class="text-secondary"> · {{ t(`enums.linkState.${r.link.latest.state}`) }}</span></template>
          <span v-else class="text-secondary">—</span>
          <div v-if="r.link" class="text-secondary">{{ r.views ? t('buyers.viewed', { n: r.views.count, date: f.date(r.views.last) }, r.views.count) : t('buyers.notViewed') }}</div>
        </td>
        <td class="small text-nowrap">
          <template v-if="r.visited"><i class="bi bi-check2"></i> {{ r.visitedOn ? f.day(r.visitedOn) : '' }}</template>
        </td>
        <td class="small text-nowrap">{{ r.lastContactOn ? f.day(r.lastContactOn) : '' }}</td>
        <td class="small">{{ r.nextStep }}</td>
      </tr>
    </DataTableCard>

    <OpportunityModal v-model:show="opp.show" :opportunity-id="opp.id" @changed="changed" />

    <!-- Adicionar empresas ao pacote: escolhe no cadastro ou cria uma nova. Entram como "Mapeado". -->
    <ModalDialog v-model:show="add.show" :title="t('buyers.addCompanies')" size="lg" scrollable>
      <div class="d-flex gap-2 mb-2">
        <input v-model="add.q" class="form-control form-control-sm" :placeholder="t('buyers.searchCompany')" />
        <button class="btn btn-sm btn-outline-secondary text-nowrap" @click="companyForm = true"><i class="bi bi-plus-lg"></i> {{ t('buyers.newCompany') }}</button>
      </div>
      <p v-if="!addable.length" class="small text-secondary">{{ t('buyers.noCompaniesToAdd') }}</p>
      <div v-else class="border rounded" style="max-height: 50vh; overflow-y: auto">
        <label v-for="c in addable" :key="c.id" class="d-flex gap-2 align-items-center px-2 py-1 border-bottom small">
          <input v-model="add.ids" class="form-check-input mt-0" type="checkbox" :value="c.id" />
          <span class="flex-grow-1">{{ c.name }}<span v-if="c.kind" class="text-secondary"> · {{ c.kind }}</span></span>
          <span class="text-secondary">{{ t('buyers.inPackages', { n: c.packageCount }, c.packageCount) }}</span>
        </label>
      </div>
      <div v-if="add.error" class="alert alert-danger py-2 small mt-2 mb-0">{{ add.error }}</div>
      <template #footer>
        <button class="btn btn-outline-secondary btn-sm" @click="add.show = false">{{ t('common.cancel') }}</button>
        <button class="btn btn-accent btn-sm" :disabled="!add.ids.length || add.busy" @click="confirmAdd">{{ t('buyers.addN', { n: add.ids.length }) }}</button>
      </template>
    </ModalDialog>
    <CompanyFormModal v-model:show="companyForm" @saved="companyCreated" />

    <!-- Links gerados: um por empresa, só este pacote, 30 dias. As URLs só aparecem aqui (o banco guarda o hash). -->
    <ModalDialog v-model:show="created.show" :title="t('buyers.linksCreated')" size="lg">
      <p class="small">{{ t('buyers.linksCreatedInfo') }}</p>
      <table class="table table-sm small mb-0">
        <tbody>
          <tr v-for="l in created.items" :key="l.url">
            <th class="fw-medium">{{ l.name }}<div class="text-secondary fw-normal">{{ l.email }}</div></th>
            <td><input class="form-control form-control-sm mr-mono" :value="l.url" readonly @focus="$event.target.select()" /></td>
            <td class="text-end"><button class="btn btn-sm btn-outline-dark" @click="copy(l)">{{ l.copied ? t('common.copied') : t('common.copy') }}</button></td>
          </tr>
        </tbody>
      </table>
      <div v-if="created.errors.length" class="alert alert-danger py-2 small mt-2 mb-0">
        <div v-for="e in created.errors" :key="e">{{ e }}</div>
      </div>
    </ModalDialog>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useFormat } from '../../../composables/useFormat.js'
import { api } from '../../../services/api.js'
import { dateInputValue, endOfDayIso } from '../../../utils/format.js'
import DataTableCard from '../../table/DataTableCard.vue'
import ChipGroup from '../../ChipGroup.vue'
import ModalDialog from '../../ModalDialog.vue'
import StageBadge from './StageBadge.vue'
import DealBadges from './DealBadges.vue'
import RecommendedBadge from './RecommendedBadge.vue'
import ProposalCell from './ProposalCell.vue'
import OpportunityModal from './OpportunityModal.vue'
import CompanyFormModal from './CompanyFormModal.vue'
import { OPEN_STAGES, filterByStage, byRecommendation } from './stages.js'

const props = defineProps({ pkg: { type: Object, required: true } })
const emit = defineEmits(['changed'])
const f = useFormat()
const t = f.t

const rows = ref([])
const counts = ref({})
const loading = ref(true)
const error = ref('')
const stage = ref('')
const selected = ref([])
const linking = ref(false)
const opp = reactive({ show: false, id: null })
const add = reactive({ show: false, q: '', ids: [], companies: [], busy: false, error: '' })
const companyForm = ref(false)
const created = reactive({ show: false, items: [], errors: [] })

// Rascunho e inativo não vão em link (BUYER_HIDDEN_STATUSES no backend).
const shareable = computed(() => !['draft', 'inactive'].includes(props.pkg.status))
const stageOptions = computed(() => [
  ...OPEN_STAGES.map((s) => ({ value: s, label: t(`enums.stage.${s}`), count: counts.value[s] || 0 })),
  { value: 'closed', label: t('buyers.closed'), count: counts.value.closed || 0 }
])
// Indicadas primeiro, na ordem da indicação (2026-12-30); as outras por nome.
const visible = computed(() => [...filterByStage(rows.value, stage.value)].sort(byRecommendation))
const allChecked = computed(() => visible.value.length > 0 && visible.value.every((r) => selected.value.includes(r.company.id)))
const inFunnel = computed(() => new Set(rows.value.map((r) => r.company.id)))
const addable = computed(() => {
  const q = add.q.trim().toLowerCase()
  return add.companies.filter((c) => !inFunnel.value.has(c.id) && (!q || c.name.toLowerCase().includes(q)))
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.packageBuyers(props.pkg.id)
    rows.value = data.rows
    counts.value = data.counts
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    loading.value = false
  }
}

function changed() {
  load()
  emit('changed')
}

watch(stage, () => (selected.value = []))
watch(() => props.pkg.id, load, { immediate: true })

function toggle(id) {
  selected.value = selected.value.includes(id) ? selected.value.filter((x) => x !== id) : [...selected.value, id]
}
function toggleAll() {
  const ids = visible.value.map((r) => r.company.id)
  selected.value = allChecked.value ? selected.value.filter((id) => !ids.includes(id)) : [...new Set([...selected.value, ...ids])]
}
function openRow(r) {
  Object.assign(opp, { show: true, id: r.id })
}

async function openAdd() {
  Object.assign(add, { show: true, q: '', ids: [], error: '' })
  try {
    add.companies = await api.buyers()
  } catch (err) {
    add.error = f.errorMessage(err)
  }
}

async function companyCreated(company) {
  add.companies = await api.buyers()
  add.ids = [...add.ids, company.id]
}

async function confirmAdd() {
  add.busy = true
  add.error = ''
  try {
    const data = await api.addPackageBuyers(props.pkg.id, add.ids)
    rows.value = data.rows
    counts.value = data.counts
    add.show = false
    emit('changed')
  } catch (err) {
    add.error = f.errorMessage(err)
  } finally {
    add.busy = false
  }
}

// Um link por empresa selecionada, com este pacote e validade de 30 dias.
async function generateLinks() {
  linking.value = true
  const items = []
  const errors = []
  for (const id of selected.value) {
    const row = rows.value.find((r) => r.company.id === id)
    try {
      const link = await api.createAccessLink({ companyId: id, packageIds: [props.pkg.id], expiresAt: endOfDayIso(dateInputValue(30)) })
      items.push({ name: row.company.name, email: link.buyerEmail, url: link.url, copied: false })
    } catch (err) {
      errors.push(`${row.company.name}: ${f.errorMessage(err)}`)
    }
  }
  linking.value = false
  selected.value = []
  Object.assign(created, { show: true, items, errors })
  changed()
}

async function copy(l) {
  try {
    await navigator.clipboard.writeText(l.url)
    l.copied = true
  } catch (_err) {
    l.copied = false
  }
}
</script>
