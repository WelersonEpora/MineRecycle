<template>
  <!-- Câmbio do painel de vendas (etapa 2a, 2026-12-21): quantos reais vale 1 dólar e quantos dólares vale 1 euro,
       como no Summary da planilha do cliente. Qualquer vendedor atualiza; guarda quem e quando. -->
  <section class="mr-card p-3 mb-4" style="max-width: 820px">
    <h2 class="h6 mb-1">{{ t('rates.title') }}</h2>
    <p class="small text-secondary">{{ t('rates.help') }}</p>
    <form class="row g-2 align-items-end" @submit.prevent="save">
      <div class="col-sm-4">
        <label class="form-label small" for="mr-rate-usd">{{ t('rates.usdBrl') }}</label>
        <input id="mr-rate-usd" v-model="form.usdBrl" class="form-control" inputmode="decimal" :class="{ 'is-invalid': bad.usdBrl }" />
      </div>
      <div class="col-sm-4">
        <label class="form-label small" for="mr-rate-eur">{{ t('rates.eurUsd') }}</label>
        <input id="mr-rate-eur" v-model="form.eurUsd" class="form-control" inputmode="decimal" :class="{ 'is-invalid': bad.eurUsd }" />
      </div>
      <div class="col-sm-4">
        <button class="btn btn-accent btn-sm" type="submit" :disabled="busy || bad.usdBrl || bad.eurUsd">{{ t('common.save') }}</button>
      </div>
      <div v-if="error" class="col-12"><div class="alert alert-danger py-2 small mb-0">{{ error }}</div></div>
      <div class="col-12 small text-secondary">
        <template v-if="rates">{{ t('rates.updated', { date: f.dateTime(rates.updatedAt), name: rates.updatedBy?.name || '—' }) }}</template>
        <template v-else>{{ t('rates.none') }}</template>
      </div>
    </form>
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '../../composables/useFormat.js'
import { notify } from '../../composables/useDialog.js'
import { api } from '../../services/api.js'
import { intlLocale } from '../../i18n/locale.js'
import { numberInputValue, parseLocaleNumber } from '../../utils/format.js'

const f = useFormat()
const t = f.t
const { locale } = useI18n()
const intl = computed(() => intlLocale(locale.value))
const rates = ref(null)
const form = reactive({ usdBrl: '', eurUsd: '' })
const busy = ref(false)
const error = ref('')

const value = (k) => parseLocaleNumber(form[k], intl.value)
const bad = computed(() => ({
  usdBrl: !(value('usdBrl') > 0),
  eurUsd: !(value('eurUsd') > 0)
}))

function fill(r) {
  rates.value = r
  form.usdBrl = r ? numberInputValue(r.usdBrl, intl.value) : ''
  form.eurUsd = r ? numberInputValue(r.eurUsd, intl.value) : ''
}

onMounted(async () => {
  try {
    fill(await api.exchangeRates())
  } catch (err) {
    error.value = f.errorMessage(err)
  }
})

async function save() {
  busy.value = true
  error.value = ''
  try {
    fill(await api.setExchangeRates({ usdBrl: value('usdBrl'), eurUsd: value('eurUsd') }))
    notify(t('rates.saved'))
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>
