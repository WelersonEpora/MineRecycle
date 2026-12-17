<template>
  <div v-if="error && !lot" class="alert alert-danger">{{ error }}</div>
  <p v-else-if="!lot" class="text-secondary">{{ t('common.loading') }}</p>
  <template v-else>
    <nav class="small mb-2">
      <a href="#" @click.prevent="back"><i class="bi bi-arrow-left"></i> {{ t('lots.back') }}</a>
    </nav>
    <div class="d-flex flex-wrap align-items-start gap-2 mb-3">
      <div class="flex-grow-1">
        <div class="mr-number small">
          {{ t('lots.lotNumber') }} <span class="mr-mono">{{ lot.lotNumber }}</span><template v-if="lot.siteName"> · {{ lot.siteName }}</template>
        </div>
        <h1 class="h4 mb-1">{{ lot.title }}</h1>
        <LotStatusBadge :status="lot.status" :withdrawn="Boolean(lot.withdrawnAt)" />
        <span v-if="isSystem" class="badge text-bg-light border ms-2"><i class="bi bi-plus-square"></i> {{ t('lots.createdInSystem') }}</span>
        <span v-if="lot.manualStatus && !isSystem" class="small text-secondary ms-2"><i class="bi bi-hand-index"></i> {{ manualLine }}</span>
        <span v-else-if="lot.soldBySheet" class="small text-secondary ms-2">{{ t('lots.soldBySheet') }}</span>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <!-- Mesmo arranjo da página do pacote: abas, com a aba aberta no endereço. -->
    <ul class="nav nav-tabs mb-3">
      <li v-for="tb in tabs" :key="tb.key" class="nav-item">
        <button class="nav-link" :class="{ active: tab === tb.key }" @click="setTab(tb.key)">
          {{ t(`seller.tabs.${tb.key}`) }} <span v-if="tb.count !== undefined" class="badge text-bg-light border">{{ tb.count }}</span>
        </button>
      </li>
    </ul>

    <!-- Dados: só leitura. "Editar" (campos da planilha, descrição do vendedor e armazenamento) e o ajuste da situação
         abrem num modal. -->
    <template v-if="tab === 'details'">
    <!-- Situação no sistema e o ajuste manual (2026-11-24). -->
    <section class="mr-card p-3 mb-3 d-flex flex-column-reverse flex-sm-row align-items-sm-start gap-2" style="max-width: 860px">
      <div class="flex-grow-1">
        <dl class="mr-details mb-0">
          <dt>{{ t('lots.systemStatus') }}</dt>
          <dd>
            <LotStatusBadge :status="lot.status" :withdrawn="Boolean(lot.withdrawnAt)" />
            <div v-if="lot.manualStatus" class="small text-secondary mt-1">
              {{ manualLine }}.<template v-if="!isSystem"> {{ t('lots.manualHint') }}</template>
              <div v-if="lot.manualStatusNote" class="fst-italic" style="white-space: pre-line">“{{ lot.manualStatusNote }}”</div>
            </div>
            <div v-else-if="soldByPackage" class="small text-secondary mt-1">{{ t('lots.soldByPackageBlock') }}</div>
          </dd>
        </dl>
      </div>
      <button v-if="!lot.withdrawnAt" class="btn btn-outline-secondary btn-sm align-self-end align-self-sm-start text-nowrap" @click="openStatus">
        <i class="bi bi-sliders"></i> {{ t('lots.adjustStatus') }}
      </button>
    </section>
    <section class="mr-card p-3 d-flex flex-column-reverse flex-sm-row align-items-sm-start gap-2" style="max-width: 860px">
      <div class="flex-grow-1">
        <!-- Campos do vendedor (editados em "Editar"). Armazenamento (2026-11-30): o valor que vale; a edição dura até a
             planilha mudar o valor deste lote. -->
        <dl class="mr-details">
          <dt>{{ t('lots.description') }}</dt>
          <dd style="white-space: pre-line">{{ lot.description || '—' }}</dd>
          <dt>{{ t('lots.storage') }}</dt>
          <dd>
            {{ lot.storage || '—' }}
            <div v-if="lot.storageEditedAt" class="small text-secondary">
              {{ storageLine }}. {{ t('lots.storageSheet', { value: lot.sheetStorage || t('lots.emptyValue') }) }}.
            </div>
          </dd>
          <!-- Prioridade de venda (2026-12-17): só a equipe; mesma regra do armazenamento. -->
          <dt>{{ t('lots.priority') }}</dt>
          <dd>
            {{ lot.priority ?? '—' }}
            <div v-if="lot.priorityEditedAt" class="small text-secondary">
              {{ priorityLine }}. {{ t('lots.storageSheet', { value: lot.sheetPriority ?? t('lots.emptyValue') }) }}.
            </div>
          </dd>
        </dl>
        <h2 class="h6 text-secondary mt-3">{{ t(isSystem ? 'lots.lotData' : 'lots.fromSheet') }}</h2>
        <!-- Lote criado no sistema (ESP-13): quem criou e quando; a planilha não mexe nele. -->
        <p v-if="isSystem" class="small text-secondary mb-2"><i class="bi bi-plus-square"></i> {{ createdLine }}. {{ t('lots.systemLotHint') }}</p>
        <!-- Campos da planilha (ESP-06, 2026-12-04): editáveis em "Editar"; a edição de cada campo vale até a importação
             trazer outro valor para ele. -->
        <p v-if="lot.dataEditedAt && !isSystem" class="small text-secondary mb-2"><i class="bi bi-pencil"></i> {{ dataLine }}. {{ t('lots.fieldsEditedHint') }}</p>
        <dl class="mr-details mb-0">
          <dt>{{ t('lots.lotNumber') }}</dt>
          <dd class="mr-mono">{{ lot.lotNumber }}</dd>
          <template v-for="row in sheetRows" :key="row.field">
            <dt>{{ t(row.label) }}</dt>
            <dd>
              {{ row.value || '—' }}
              <div v-if="row.edited" class="small text-secondary">
                <span class="badge text-bg-light border">{{ t('lots.edited') }}</span>
                {{ t('lots.storageSheet', { value: row.sheet || t('lots.emptyValue') }) }}
              </div>
            </dd>
          </template>
          <template v-if="!isSystem">
            <dt>{{ t('lots.sheetStatus') }}</dt>
            <dd>{{ f.lotStatusLabel(lot.sheetStatus) }}</dd>
            <dt>{{ t('lots.imported') }}</dt>
            <dd>{{ lot.importedAt ? f.dateTime(lot.importedAt) : '—' }}</dd>
          </template>
          <template v-else-if="lot.dataEditedAt">
            <dt>{{ t('seller.updated') }}</dt>
            <dd>{{ dataLine }}</dd>
          </template>
        </dl>
      </div>
      <button class="btn btn-accent btn-sm align-self-end align-self-sm-start text-nowrap" @click="openEdit"><i class="bi bi-pencil"></i> {{ t('common.edit') }}</button>
    </section>
    </template>

    <!-- Pacotes em que o lote está. -->
    <section v-else-if="tab === 'packages'">
      <DataTableCard :paginated="false" :empty="!lot.packages.length" :empty-text="t('lots.noPackages')" clickable>
        <template #filters>
          <span class="small text-secondary">{{ t('lots.packagesHint') }}</span>
          <button class="btn btn-accent btn-sm ms-auto" :disabled="busy" @click="createPackage"><i class="bi bi-box-seam"></i> {{ t('lots.createPackage') }}</button>
        </template>
        <template #head>
          <tr>
            <th class="text-nowrap" style="width: 1%">{{ t('seller.fields.number') }}</th>
            <th>{{ t('seller.fields.name') }}</th>
            <th>{{ t('seller.level') }}</th>
            <th>{{ t('catalog.status') }}</th>
            <th></th>
          </tr>
        </template>
        <tr v-for="p in lot.packages" :key="p.id" @click="openPackage(p)">
          <td class="mr-number fw-normal text-nowrap">{{ p.number }}</td>
          <td class="fw-medium">{{ p.name }}</td>
          <td class="small text-nowrap">{{ f.sourceLabel(p.source) }}</td>
          <td><StatusBadge :status="p.status" /></td>
          <td class="small text-secondary">{{ p.soldThisLot ? t('lots.soldByPackage') : '' }}</td>
        </tr>
      </DataTableCard>
    </section>

    <section v-else-if="tab === 'attachments'">
      <AttachmentsPanel :owner="{ lotId: lot.id }" @changed="load" />
    </section>

    <!-- "Editar lote": campos da planilha (ESP-06), descrição do vendedor e armazenamento, numa gravação só.
         Persistente: clique fora e Esc não fecham, para não perder o que foi digitado. -->
    <ModalDialog v-model:show="editing" :title="t('lots.editLot')" size="lg" persistent scrollable>
      <p class="small text-secondary">{{ t(isSystem ? 'lots.systemEditIntro' : 'lots.fieldsEditIntro') }}</p>
      <label class="form-label small fw-medium" for="mr-lot-title">{{ t('lots.title') }} *</label>
      <textarea id="mr-lot-title" v-model="fields.title" rows="2" class="form-control" :class="{ 'is-invalid': titleMissing }" maxlength="5000"></textarea>
      <div v-if="titleMissing" class="invalid-feedback">{{ t('errors.LOT_TITLE_REQUIRED') }}</div>
      <SheetHint field="title" />
      <div class="row g-3 mt-0">
        <div v-for="field in LIST_FIELDS" :key="field" class="col-md-6">
          <label class="form-label small fw-medium" :for="`mr-lot-${field}`">{{ t(FIELD_LABELS[field]) }}<template v-if="field === 'linkedSystem'"> *</template></label>
          <!-- Valores da base ou um novo; a grafia existente vence (decisão de 2026-12-07). -->
          <ValueCombobox :id="`mr-lot-${field}`" v-model="fields[field]" :options="optionsFor(field)" :maxlength="LOT_FIELD_MAX[field]" />
          <div v-if="field === 'linkedSystem' && systemMissing" class="small text-danger mt-1">{{ t('errors.LOT_LINKED_SYSTEM_REQUIRED') }}</div>
          <SheetHint :field="field" />
        </div>
      </div>
      <hr />
      <label class="form-label small fw-medium" for="mr-lot-desc">{{ t('lots.description') }}<HelpTip :text="t('lots.descriptionHint')" :label="t('seller.fields.help', { field: t('lots.description') })" /></label>
      <textarea id="mr-lot-desc" v-model="description" rows="8" class="form-control"></textarea>
      <label class="form-label small fw-medium mt-3" for="mr-lot-storage">{{ t('lots.storage') }}<HelpTip :text="t('lots.storageEditIntro')" :label="t('seller.fields.help', { field: t('lots.storage') })" /></label>
      <!-- Texto com sugestões dos valores já usados, para não surgirem variações do mesmo valor. -->
      <input id="mr-lot-storage" v-model="storage" type="text" class="form-control" maxlength="60" list="mr-lot-storage-options" autocomplete="off" style="max-width: 20rem" />
      <datalist id="mr-lot-storage-options">
        <option v-for="s in storageSuggestions" :key="s" :value="s"></option>
      </datalist>
      <div v-if="!isSystem" class="small text-secondary mt-1">
        {{ t('lots.storageSheet', { value: lot.sheetStorage || t('lots.emptyValue') }) }}
        <button v-if="(lot.sheetStorage || '') !== storage.trim()" type="button" class="btn btn-link btn-sm p-0 align-baseline ms-1" @click="storage = lot.sheetStorage || ''">
          {{ t('lots.storageUseSheet') }}
        </button>
      </div>
      <label class="form-label small fw-medium mt-3" for="mr-lot-priority">{{ t('lots.priority') }}<HelpTip :text="t('lots.priorityEditIntro')" :label="t('seller.fields.help', { field: t('lots.priority') })" /></label>
      <input id="mr-lot-priority" v-model="priority" type="number" min="1" max="99" step="1" class="form-control" style="max-width: 8rem" />
      <div v-if="!isSystem" class="small text-secondary mt-1">
        {{ t('lots.storageSheet', { value: lot.sheetPriority ?? t('lots.emptyValue') }) }}
        <button v-if="String(lot.sheetPriority ?? '') !== String(priority ?? '')" type="button" class="btn btn-link btn-sm p-0 align-baseline ms-1" @click="priority = lot.sheetPriority ?? ''">
          {{ t('lots.storageUseSheet') }}
        </button>
      </div>
      <div v-if="editError" class="alert alert-danger py-2 small mt-3">{{ editError }}</div>
      <template #footer>
        <button class="btn btn-outline-secondary btn-sm" :disabled="busy" @click="editing = false">{{ t('common.cancel') }}</button>
        <button class="btn btn-accent btn-sm" :disabled="busy || titleMissing || systemMissing" @click="saveLot">{{ busy ? t('common.saving') : t('common.save') }}</button>
      </template>
    </ModalDialog>
    <!-- Ajuste manual da situação. Persistente, como a edição do lote. -->
    <ModalDialog v-model:show="adjusting" :title="t('lots.adjustStatusTitle')" persistent scrollable>
      <p class="small text-secondary">{{ t(isSystem ? 'lots.systemStatusIntro' : 'lots.adjustStatusIntro') }}</p>
      <div v-if="soldByPackage" class="alert alert-warning py-2 small">{{ t('lots.soldByPackageBlock') }}</div>
      <template v-else>
        <div v-for="opt in statusOptions" :key="opt.value ?? 'sheet'" class="form-check mb-2">
          <input :id="`mr-lot-st-${opt.value ?? 'sheet'}`" v-model="statusChoice" class="form-check-input" type="radio" name="mr-lot-status" :value="opt.value" />
          <label class="form-check-label" :for="`mr-lot-st-${opt.value ?? 'sheet'}`">
            {{ opt.label }}
            <span v-if="opt.hint" class="d-block small text-secondary">{{ opt.hint }}</span>
          </label>
        </div>
        <label class="form-label small fw-medium mt-2" for="mr-lot-st-note">{{ t('lots.statusNote') }}<HelpTip :text="t('lots.statusNoteHint')" :label="t('seller.fields.help', { field: t('lots.statusNote') })" /></label>
        <textarea id="mr-lot-st-note" v-model="statusNote" rows="3" class="form-control" :disabled="statusChoice === null" maxlength="2000"></textarea>
      </template>
      <div v-if="statusError" class="alert alert-danger py-2 small mt-3">{{ statusError }}</div>
      <template #footer>
        <button class="btn btn-outline-secondary btn-sm" :disabled="busy" @click="adjusting = false">{{ t('common.cancel') }}</button>
        <button v-if="!soldByPackage" class="btn btn-accent btn-sm" :disabled="busy" @click="saveStatus">{{ busy ? t('common.saving') : t('common.save') }}</button>
      </template>
    </ModalDialog>
  </template>
</template>

<script setup>
import { computed, h, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useFormat } from '../../composables/useFormat.js'
import { notify } from '../../composables/useDialog.js'
import { api } from '../../services/api.js'
import HelpTip from '../../components/HelpTip.vue'
import StatusBadge from '../../components/StatusBadge.vue'
import LotStatusBadge from '../../components/LotStatusBadge.vue'
import ModalDialog from '../../components/ModalDialog.vue'
import DataTableCard from '../../components/table/DataTableCard.vue'
import AttachmentsPanel from '../../components/seller/AttachmentsPanel.vue'
import ValueCombobox from '../../components/seller/ValueCombobox.vue'
import { mergeOptions } from '../../utils/value-options.js'

// Página do lote, no mesmo arranjo da página do pacote: Dados (situação, campos da planilha, editáveis desde 2026-12-04,
// e descrição do vendedor), Pacotes em
// que o lote está e Fotos e arquivos do lote (acompanham o lote em todos os pacotes).
const f = useFormat()
const t = f.t
const route = useRoute()
const router = useRouter()

const TAB_KEYS = ['details', 'packages', 'attachments']
const lot = ref(null)
const error = ref('')
const busy = ref(false)
const editing = ref(false)
const editError = ref('')
const description = ref('')
const adjusting = ref(false)
const statusChoice = ref(null)
const statusNote = ref('')
const statusError = ref('')
const storage = ref('')
const storageSuggestions = ref([])
const priority = ref('')
// Campos da planilha no formulário (ESP-06) e os valores existentes para os selects.
// Tamanho máximo, como no backend (domain/lot-edit.js).
const LOT_FIELD_MAX = { masterSupplier: 200, siteName: 120, linkedSystem: 200, commercialFamily: 200 }
const EDIT_FIELDS = ['title', 'masterSupplier', 'siteName', 'linkedSystem', 'commercialFamily']
const LIST_FIELDS = EDIT_FIELDS.slice(1)
const FIELD_LABELS = {
  title: 'lots.title',
  masterSupplier: 'lots.supplier',
  siteName: 'lots.site',
  linkedSystem: 'lots.linkedSystem',
  commercialFamily: 'lots.family'
}
const fields = reactive(Object.fromEntries(EDIT_FIELDS.map((f) => [f, ''])))
const fieldValues = ref({})
const titleMissing = computed(() => editing.value && !fields.title.trim())
// Sistema vinculado obrigatório em qualquer edição (ESP-13, 2026-12-11).
const systemMissing = computed(() => editing.value && !fields.linkedSystem.trim())
// Lote criado no sistema (ESP-13): sem planilha a seguir.
const isSystem = computed(() => lot.value?.source === 'system')
const createdLine = computed(() => {
  const l = lot.value
  if (!l) return ''
  const date = f.dateTime(l.createdAt)
  return l.createdByName ? t('lots.createdBy', { name: l.createdByName, date }) : t('lots.createdByUnknown', { date })
})
const tab = ref(TAB_KEYS.includes(route.query.tab) ? route.query.tab : 'details')

const tabs = computed(() => [
  { key: 'details' },
  { key: 'packages', count: lot.value?.packages.length },
  { key: 'attachments', count: lot.value?.attachments.length }
])

// Lote vendido por pacote não aceita ajuste (desfazer a venda do pacote).
const soldByPackage = computed(() => Boolean(lot.value?.packages.some((p) => p.soldThisLot)))

const manualLine = computed(() => {
  const l = lot.value
  if (!l?.manualStatus) return ''
  const date = f.dateTime(l.manualStatusAt)
  if (l.source === 'system') return l.manualStatusByName ? t('lots.statusSetBy', { name: l.manualStatusByName, date }) : t('lots.statusSetByUnknown', { date })
  return l.manualStatusByName ? t('lots.manualBy', { name: l.manualStatusByName, date }) : t('lots.manualByUnknown', { date })
})

// O que a planilha diz do campo (o guardado, se o campo foi editado).
const sheetValue = (field) => (lot.value && Object.hasOwn(lot.value.sheetValues || {}, field) ? lot.value.sheetValues[field] : lot.value?.[field]) ?? null

// Linhas da seção da planilha na aba Dados (o armazenamento da planilha fica no meio, como na planilha).
const sheetRows = computed(() => {
  const rows = EDIT_FIELDS.map((field) => ({
    field,
    label: FIELD_LABELS[field],
    value: lot.value[field],
    edited: Object.hasOwn(lot.value.sheetValues || {}, field),
    sheet: sheetValue(field)
  }))
  if (!isSystem.value) {
    rows.splice(3, 0, { field: 'storage', label: 'lots.storage', value: lot.value.sheetStorage, edited: false })
    rows.splice(4, 0, { field: 'priority', label: 'lots.priority', value: lot.value.sheetPriority, edited: false })
  }
  return rows
})

const dataLine = computed(() => {
  const l = lot.value
  if (!l?.dataEditedAt) return ''
  const date = f.dateTime(l.dataEditedAt)
  return l.dataEditedByName ? t('lots.storageEditedBy', { name: l.dataEditedByName, date }) : t('lots.storageEditedByUnknown', { date })
})

// Sugestões do campo: valores da base (com quantos lotes usam), mais o atual e o da planilha (para poder voltar a eles).
function optionsFor(field) {
  return mergeOptions(fieldValues.value[field] || [], [lot.value?.[field], sheetValue(field)])
}

// "Na planilha: X" e o atalho para voltar ao valor da planilha, quando o campo difere dela.
const SheetHint = (p) => {
  if (isSystem.value) return null
  const sheet = sheetValue(p.field) ?? ''
  if ((fields[p.field] || '').trim() === sheet) return null
  return h('div', { class: 'small text-secondary mt-1' }, [
    t('lots.storageSheet', { value: sheet || t('lots.emptyValue') }),
    ' ',
    h('button', { type: 'button', class: 'btn btn-link btn-sm p-0 align-baseline ms-1', onClick: () => (fields[p.field] = sheet) }, t('lots.storageUseSheet'))
  ])
}
SheetHint.props = ['field']

const priorityLine = computed(() => {
  const l = lot.value
  if (!l?.priorityEditedAt) return ''
  const date = f.dateTime(l.priorityEditedAt)
  return l.priorityEditedByName ? t('lots.storageEditedBy', { name: l.priorityEditedByName, date }) : t('lots.storageEditedByUnknown', { date })
})

const storageLine = computed(() => {
  const l = lot.value
  if (!l?.storageEditedAt) return ''
  const date = f.dateTime(l.storageEditedAt)
  return l.storageEditedByName ? t('lots.storageEditedBy', { name: l.storageEditedByName, date }) : t('lots.storageEditedByUnknown', { date })
})

// null = seguir a planilha (sem ajuste). Lote criado no sistema não tem essa opção.
const statusOptions = computed(() => [
  ...(isSystem.value ? [] : [{ value: null, label: t('lots.followSheet'), hint: `${t('lots.followSheetHint')} ${t('lots.sheetStatus')}: ${f.lotStatusLabel(lot.value?.sheetStatus)}${lot.value?.soldBySheet ? ` (${t('lots.soldBySheet').toLowerCase()})` : ''}.` }]),
  ...['available', 'sold', 'unavailable'].map((value) => ({ value, label: f.lotStatusLabel(value) }))
])

function setTab(key) {
  tab.value = key
  router.replace({ query: { ...route.query, tab: key } })
}

async function load() {
  error.value = ''
  try {
    lot.value = await api.lot(route.params.id)
  } catch (err) {
    error.value = f.errorMessage(err)
  }
}

// Cada abertura parte do que está gravado.
// Sugestões de armazenamento: os valores já usados nos lotes.
async function openEdit() {
  for (const field of EDIT_FIELDS) fields[field] = lot.value[field] || ''
  description.value = lot.value.description || ''
  storage.value = lot.value.storage || ''
  priority.value = lot.value.priority ?? ''
  editError.value = ''
  editing.value = true
  const [facets, values] = await Promise.all([api.lotFacets().catch(() => null), api.lotFieldValues().catch(() => ({}))])
  storageSuggestions.value = (facets?.storage || []).map((o) => o.value).filter(Boolean)
  fieldValues.value = values
}

// Igual ao gravado não muda nada (nem marca o armazenamento como editado).
async function saveLot() {
  busy.value = true
  editError.value = ''
  try {
    // Prioridade: campo numérico; vazio vai como null (sem prioridade). O servidor valida (1 a 99).
    const p = priority.value === '' || priority.value === null ? null : String(priority.value)
    await api.updateLot(lot.value.id, { ...fields, description: description.value, storage: storage.value, priority: p })
    await load()
    editing.value = false
    notify(t('seller.saved'))
  } catch (err) {
    editError.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}

// Cada abertura parte do que está gravado.
function openStatus() {
  statusChoice.value = lot.value.manualStatus ?? null
  statusNote.value = lot.value.manualStatusNote || ''
  statusError.value = ''
  adjusting.value = true
}

async function saveStatus() {
  busy.value = true
  statusError.value = ''
  try {
    await api.setLotStatus(lot.value.id, { status: statusChoice.value, note: statusChoice.value === null ? null : statusNote.value })
    await load()
    adjusting.value = false
    notify(t('seller.saved'))
  } catch (err) {
    statusError.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}

async function createPackage() {
  busy.value = true
  error.value = ''
  try {
    const p = await api.packageFromLot(lot.value.id)
    router.push({ name: 'seller-package', params: { id: p.id } })
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}

function openPackage(p) {
  router.push({ name: 'seller-package', params: { id: p.id } })
}

// Volta para onde veio (lista filtrada ou pacote); aberto direto pelo link, vai para a lista de lotes.
function back() {
  if (window.history.state?.back) router.back()
  else router.push({ name: 'seller-lots' })
}

watch(
  () => route.params.id,
  () => {
    lot.value = null
    load()
  },
  { immediate: true }
)
</script>
