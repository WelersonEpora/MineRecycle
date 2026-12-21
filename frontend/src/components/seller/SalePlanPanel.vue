<template>
  <!-- Plano de venda do pacote (etapa 2a, 2026-12-21): o que a aba Summary da planilha do cliente tem por venda. Só a
       equipe vê; os valores nunca vão para o catálogo nem para o link do comprador. A aba só mostra; "Editar" abre um
       modal persistente, como os detalhes do pacote. -->
  <div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <section class="mr-card p-3 d-flex flex-column-reverse flex-sm-row align-items-sm-start gap-2" style="max-width: 860px">
      <div class="flex-grow-1">
        <p v-if="loading" class="small text-secondary mb-0">{{ t('common.loading') }}</p>
        <template v-else-if="plan">
          <p v-if="!plan.exists" class="small text-secondary">{{ t('salePlan.empty') }}</p>
          <dl class="row small mb-0">
            <dt class="col-sm-4">{{ t('salePlan.estimate') }}</dt>
            <dd class="col-sm-8">{{ moneyText(plan.estimate) }}</dd>
            <dt class="col-sm-4">{{ t('salePlan.replacement') }}</dt>
            <dd class="col-sm-8">{{ moneyText(plan.replacement) }}</dd>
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
          <p v-if="plan.updatedAt" class="small text-secondary mt-2 mb-0">{{ t('salePlan.updated', { date: f.dateTime(plan.updatedAt), name: plan.updatedBy?.name || '—' }) }}</p>
          <p class="small text-secondary mt-1 mb-0"><i class="bi bi-lock"></i> {{ t('salePlan.teamOnly') }}</p>
        </template>
      </div>
      <button class="btn btn-sm btn-outline-dark align-self-sm-start" :disabled="loading" @click="openEdit"><i class="bi bi-pencil"></i> {{ t('common.edit') }}</button>
    </section>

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
      </div>
      <div v-if="saveError" class="alert alert-danger py-2 small mt-3 mb-0">{{ saveError }}</div>
      <template #footer>
        <button class="btn btn-outline-secondary btn-sm" :disabled="saving" @click="editing = false">{{ t('common.cancel') }}</button>
        <button class="btn btn-accent btn-sm" :disabled="saving || invalid.estimate || invalid.replacement" @click="save">{{ t('common.save') }}</button>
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

const CURRENCIES = ['USD', 'BRL', 'EUR']
const props = defineProps({ packageId: { type: String, required: true } })
const f = useFormat()
const t = f.t
const { locale } = useI18n()
const intl = computed(() => intlLocale(locale.value))

const plan = ref(null)
const loading = ref(true)
const error = ref('')
const editing = ref(false)
const saving = ref(false)
const saveError = ref('')
const blankMoney = () => ({ amount: '', currency: 'USD' })
const form = reactive({ estimate: blankMoney(), replacement: blankMoney(), plannedOn: '', expectedOn: '', approvedOn: '', statusNote: '', nextStep: '' })

const amountOf = (m) => parseLocaleNumber(m.amount, intl.value)
const invalid = computed(() => ({
  estimate: Number.isNaN(amountOf(form.estimate)) || amountOf(form.estimate) < 0,
  replacement: Number.isNaN(amountOf(form.replacement)) || amountOf(form.replacement) < 0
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
      plannedOn: form.plannedOn || null,
      expectedOn: form.expectedOn || null,
      approvedOn: form.approvedOn || null,
      statusNote: form.statusNote.trim() || null,
      nextStep: form.nextStep.trim() || null
    })
    editing.value = false
  } catch (err) {
    saveError.value = f.errorMessage(err)
  } finally {
    saving.value = false
  }
}
</script>
