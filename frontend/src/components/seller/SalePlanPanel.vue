<template>
  <!-- Plano de venda do pacote (etapa 2a, 2026-12-21): o que a aba Summary da planilha do cliente tem por venda; na
       etapa 2b, o preço pedido, a quantidade de referência (para o total das propostas por unidade) e as formas de
       venda, do topo da P3. Só a equipe vê; os valores nunca vão para o catálogo nem para o link do comprador. A aba só
       mostra; "Editar" abre um modal persistente, como os detalhes do pacote. -->
  <div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <section class="mr-card p-3 d-flex gap-2" :class="compact ? 'flex-column-reverse' : 'flex-column-reverse flex-sm-row align-items-sm-start'" :style="compact ? null : { maxWidth: '860px' }">
      <div class="flex-grow-1">
        <p v-if="loading" class="small text-secondary mb-0">{{ t('common.loading') }}</p>
        <template v-else-if="plan">
          <p v-if="!plan.exists" class="small text-secondary">{{ t('salePlan.empty') }}</p>
          <dl class="row small mb-0">
            <dt class="col-sm-4">{{ t('salePlan.estimate') }}</dt>
            <dd class="col-sm-8">{{ moneyText(plan.estimate) }}</dd>
            <dt class="col-sm-4">{{ t('salePlan.replacement') }}</dt>
            <dd class="col-sm-8">{{ moneyText(plan.replacement) }}</dd>
            <dt class="col-sm-4">{{ t('salePlan.asking') }}</dt>
            <dd class="col-sm-8">{{ moneyText(plan.asking) }}</dd>
            <dt class="col-sm-4">{{ t('salePlan.reference') }}</dt>
            <dd class="col-sm-8">
              <template v-if="plan.reference">{{ f.num(plan.reference.quantity, 3) }} {{ t(`enums.unit.${plan.reference.unit}`) }} <span class="text-secondary">{{ t('salePlan.referenceHint') }}</span></template>
              <template v-else>—</template>
            </dd>
            <dt class="col-sm-4">{{ t('salePlan.plannedOn') }}</dt>
            <dd class="col-sm-8">{{ dayText(plan.plannedOn) }}</dd>
            <dt class="col-sm-4">{{ t('salePlan.expectedOn') }}</dt>
            <dd class="col-sm-8">{{ dayText(plan.expectedOn) }}</dd>
            <dt class="col-sm-4">{{ t('salePlan.delay') }}</dt>
            <dd class="col-sm-8" :class="{ 'text-danger': plan.delayDays > 0 }">{{ plan.delayDays === null ? '—' : t('salePlan.days', { n: plan.delayDays }, Math.abs(plan.delayDays)) }}</dd>
            <dt class="col-sm-4">{{ t('salePlan.approvedOn') }}</dt>
            <dd class="col-sm-8">{{ dayText(plan.approvedOn) }}</dd>
            <dt class="col-sm-4">{{ t('salePlan.statusNote') }}</dt>
            <dd class="col-sm-8" style="white-space: pre-wrap">{{ plan.statusNote || '—' }}</dd>
            <dt class="col-sm-4">{{ t('salePlan.nextStep') }}</dt>
            <dd class="col-sm-8">{{ plan.nextStep || '—' }}</dd>
          </dl>
          <h3 class="h6 mt-3">{{ t('salePlan.options') }}</h3>
          <table class="table table-sm small mb-1" style="max-width: 720px">
            <thead>
              <tr>
                <th>{{ t('salePlan.option') }}</th>
                <th>{{ t('salePlan.chance') }}</th>
                <th>{{ t('salePlan.comment') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="k in SALE_OPTIONS" :key="k">
                <th class="fw-normal">{{ t(`enums.saleOption.${k}`) }}</th>
                <td><span v-if="plan.options[k].chance" class="badge" :class="CHANCE_CLASS[plan.options[k].chance]">{{ t(`enums.chance.${plan.options[k].chance}`) }}</span><span v-else class="text-secondary">—</span></td>
                <td>{{ plan.options[k].comment || '' }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="plan.optionsNote" class="small mb-0" style="white-space: pre-wrap">{{ plan.optionsNote }}</p>
          <p v-if="plan.updatedAt" class="small text-secondary mt-2 mb-0">{{ t('salePlan.updated', { date: f.dateTime(plan.updatedAt), name: plan.updatedBy?.name || '—' }) }}</p>
          <p class="small text-secondary mt-1 mb-0"><i class="bi bi-lock"></i> {{ t('salePlan.teamOnly') }}</p>
        </template>
      </div>
      <div class="d-flex gap-2 flex-wrap" :class="compact ? 'align-self-end' : 'align-self-sm-start flex-sm-column align-items-sm-stretch'">
        <button class="btn btn-sm btn-outline-dark" :disabled="loading" @click="openEdit"><i class="bi bi-pencil"></i> {{ t('common.edit') }}</button>
        <button class="btn btn-sm btn-outline-dark" :title="t('saleSummary.hint')" @click="summaryOpen = true"><i class="bi bi-file-earmark-text"></i> {{ t('saleSummary.button') }}</button>
      </div>
    </section>
    <SaleSummaryModal v-if="summaryOpen" v-model:show="summaryOpen" :package-id="packageId" />

    <ModalDialog v-model:show="editing" :title="t('salePlan.editTitle')" size="lg" persistent scrollable>
      <div class="row g-3">
        <div v-for="m in ['estimate', 'replacement']" :key="m" class="col-sm-6">
          <label class="form-label" :for="`sp-${m}`">{{ t(`salePlan.${m}`) }}</label>
          <div class="input-group input-group-sm">
            <select v-model="form[m].currency" class="form-select" style="max-width: 6rem" :aria-label="t('salePlan.currency')">
              <option v-for="c in CURRENCIES" :key="c" :value="c">{{ c }}</option>
            </select>
            <input :id="`sp-${m}`" v-model="form[m].amount" class="form-control" inputmode="decimal" :class="{ 'is-invalid': invalid[m] }" />
          </div>
          <div v-if="invalid[m]" class="invalid-feedback d-block">{{ t('salePlan.invalidAmount') }}</div>
        </div>
        <div class="col-sm-6">
          <label class="form-label" for="sp-asking">{{ t('salePlan.asking') }}</label>
          <div class="input-group input-group-sm">
            <select v-model="form.asking.currency" class="form-select" style="max-width: 6rem" :aria-label="t('salePlan.currency')">
              <option v-for="c in CURRENCIES" :key="c" :value="c">{{ c }}</option>
            </select>
            <input id="sp-asking" v-model="form.asking.amount" class="form-control" inputmode="decimal" :class="{ 'is-invalid': invalid.asking }" />
          </div>
          <div v-if="invalid.asking" class="invalid-feedback d-block">{{ t('salePlan.invalidAmount') }}</div>
        </div>
        <div class="col-sm-6">
          <label class="form-label" for="sp-reference">{{ t('salePlan.reference') }}</label>
          <div class="input-group input-group-sm">
            <input id="sp-reference" v-model="form.reference.quantity" class="form-control" inputmode="decimal" :class="{ 'is-invalid': invalid.reference }" />
            <select v-model="form.reference.unit" class="form-select" style="max-width: 7rem" :aria-label="t('proposals.unit')">
              <option v-for="u in UNITS" :key="u" :value="u">{{ t(`enums.unit.${u}`) }}</option>
            </select>
          </div>
          <div class="form-text">{{ t('salePlan.referenceHint') }}</div>
        </div>
        <div class="col-sm-4">
          <label class="form-label" for="sp-planned">{{ t('salePlan.plannedOn') }}</label>
          <input id="sp-planned" v-model="form.plannedOn" type="date" class="form-control form-control-sm" />
        </div>
        <div class="col-sm-4">
          <label class="form-label" for="sp-expected">{{ t('salePlan.expectedOn') }}</label>
          <input id="sp-expected" v-model="form.expectedOn" type="date" class="form-control form-control-sm" />
        </div>
        <div class="col-sm-4">
          <label class="form-label" for="sp-approved">{{ t('salePlan.approvedOn') }}</label>
          <input id="sp-approved" v-model="form.approvedOn" type="date" class="form-control form-control-sm" />
        </div>
        <div class="col-12">
          <label class="form-label" for="sp-status">{{ t('salePlan.statusNote') }}</label>
          <textarea id="sp-status" v-model="form.statusNote" class="form-control form-control-sm" rows="3" maxlength="500"></textarea>
        </div>
        <div class="col-12">
          <label class="form-label" for="sp-next">{{ t('salePlan.nextStep') }}</label>
          <input id="sp-next" v-model="form.nextStep" class="form-control form-control-sm" maxlength="300" />
        </div>
        <div class="col-12">
          <div class="form-label mb-1">{{ t('salePlan.options') }}</div>
          <div v-for="k in SALE_OPTIONS" :key="k" class="row g-2 mb-1 align-items-center">
            <div class="col-sm-3 small">{{ t(`enums.saleOption.${k}`) }}</div>
            <div class="col-sm-3">
              <select v-model="form.options[k].chance" class="form-select form-select-sm" :aria-label="`${t(`enums.saleOption.${k}`)}: ${t('salePlan.chance')}`">
                <option value="">—</option>
                <option v-for="c in CHANCES" :key="c" :value="c">{{ t(`enums.chance.${c}`) }}</option>
              </select>
            </div>
            <div class="col-sm-6">
              <input v-model="form.options[k].comment" class="form-control form-control-sm" maxlength="300" :placeholder="t('salePlan.comment')" :aria-label="`${t(`enums.saleOption.${k}`)}: ${t('salePlan.comment')}`" />
            </div>
          </div>
        </div>
        <div class="col-12">
          <label class="form-label" for="sp-options-note">{{ t('salePlan.optionsNote') }}</label>
          <textarea id="sp-options-note" v-model="form.optionsNote" class="form-control form-control-sm" rows="2" maxlength="500"></textarea>
        </div>
      </div>
      <div v-if="saveError" class="alert alert-danger py-2 small mt-3 mb-0">{{ saveError }}</div>
      <template #footer>
        <button class="btn btn-outline-secondary btn-sm" :disabled="saving" @click="editing = false">{{ t('common.cancel') }}</button>
        <button class="btn btn-accent btn-sm" :disabled="saving || invalid.estimate || invalid.replacement || invalid.asking || invalid.reference" @click="save">{{ t('common.save') }}</button>
      </template>
    </ModalDialog>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '../../composables/useFormat.js'
import { api } from '../../services/api.js'
import { intlLocale } from '../../i18n/locale.js'
import { numberInputValue, parseLocaleNumber } from '../../utils/format.js'
import ModalDialog from '../ModalDialog.vue'
import SaleSummaryModal from './SaleSummaryModal.vue'

const CURRENCIES = ['USD', 'BRL', 'EUR']
const UNITS = ['kg', 't', 'piece']
const SALE_OPTIONS = ['complete', 'components', 'closedGate']
const CHANCES = ['likely', 'medium', 'hard', 'not_applicable']
const CHANCE_CLASS = { likely: 'text-bg-success', medium: 'text-bg-warning', hard: 'text-bg-danger', not_applicable: 'text-bg-light border' }
const props = defineProps({
  packageId: { type: String, required: true },
  // Em espaço estreito (painel lateral do Painel de vendas): sem largura máxima, "Editar" em cima.
  compact: { type: Boolean, default: false }
})
const emit = defineEmits(['saved'])
const f = useFormat()
const t = f.t
const { locale } = useI18n()
const intl = computed(() => intlLocale(locale.value))

const plan = ref(null)
const summaryOpen = ref(false)
const loading = ref(true)
const error = ref('')
const editing = ref(false)
const saving = ref(false)
const saveError = ref('')
const blankMoney = () => ({ amount: '', currency: 'USD' })
const blankOptions = () => Object.fromEntries(SALE_OPTIONS.map((k) => [k, { chance: '', comment: '' }]))
const form = reactive({
  estimate: blankMoney(),
  replacement: blankMoney(),
  asking: blankMoney(),
  reference: { quantity: '', unit: 't' },
  options: blankOptions(),
  optionsNote: '',
  plannedOn: '',
  expectedOn: '',
  approvedOn: '',
  statusNote: '',
  nextStep: ''
})

const amountOf = (m) => parseLocaleNumber(m.amount, intl.value)
const invalid = computed(() => ({
  estimate: Number.isNaN(amountOf(form.estimate)) || amountOf(form.estimate) < 0,
  replacement: Number.isNaN(amountOf(form.replacement)) || amountOf(form.replacement) < 0,
  asking: Number.isNaN(amountOf(form.asking)) || amountOf(form.asking) < 0,
  reference: Number.isNaN(parseLocaleNumber(form.reference.quantity, intl.value)) || parseLocaleNumber(form.reference.quantity, intl.value) <= 0
}))

// "R$ 8.500.000 (US$ 1.517.857)": o valor na moeda dele e, se não for dólar, convertido pelo câmbio.
function moneyText(m) {
  if (!m) return '—'
  const main = f.money(m.amount, m.currency)
  return m.currency !== 'USD' && m.usd !== null ? `${main} (${f.money(m.usd, 'USD')})` : main
}
const dayText = (v) => (v ? f.day(v) : '—')

async function load() {
  loading.value = true
  error.value = ''
  try {
    plan.value = await api.salePlan(props.packageId)
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    loading.value = false
  }
}
watch(() => props.packageId, load, { immediate: true })

// Cada abertura parte do que está gravado.
function openEdit() {
  const p = plan.value || {}
  const money = (m) => (m ? { amount: numberInputValue(m.amount, intl.value), currency: m.currency } : blankMoney())
  Object.assign(form, {
    estimate: money(p.estimate),
    replacement: money(p.replacement),
    asking: money(p.asking),
    reference: p.reference ? { quantity: numberInputValue(p.reference.quantity, intl.value), unit: p.reference.unit } : { quantity: '', unit: 't' },
    options: Object.fromEntries(SALE_OPTIONS.map((k) => [k, { chance: p.options?.[k]?.chance || '', comment: p.options?.[k]?.comment || '' }])),
    optionsNote: p.optionsNote || '',
    plannedOn: p.plannedOn || '',
    expectedOn: p.expectedOn || '',
    approvedOn: p.approvedOn || '',
    statusNote: p.statusNote || '',
    nextStep: p.nextStep || ''
  })
  saveError.value = ''
  editing.value = true
}

async function save() {
  saving.value = true
  saveError.value = ''
  const money = (m) => {
    const amount = amountOf(m)
    return amount === null ? null : { amount, currency: m.currency }
  }
  try {
    plan.value = await api.updateSalePlan(props.packageId, {
      estimate: money(form.estimate),
      replacement: money(form.replacement),
      asking: money(form.asking),
      reference: (() => {
        const q = parseLocaleNumber(form.reference.quantity, intl.value)
        return q === null ? null : { quantity: q, unit: form.reference.unit }
      })(),
      options: Object.fromEntries(SALE_OPTIONS.map((k) => [k, { chance: form.options[k].chance || null, comment: form.options[k].comment.trim() || null }])),
      optionsNote: form.optionsNote.trim() || null,
      plannedOn: form.plannedOn || null,
      expectedOn: form.expectedOn || null,
      approvedOn: form.approvedOn || null,
      statusNote: form.statusNote.trim() || null,
      nextStep: form.nextStep.trim() || null
    })
    editing.value = false
    emit('saved')
  } catch (err) {
    saveError.value = f.errorMessage(err)
  } finally {
    saving.value = false
  }
}
</script>
