<template>
  <!-- NDA da empresa e minuta de contrato da empresa no pacote (2026-12-22), em selos pequenos: cinza = não, amarelo =
       enviado, verde = assinado / de acordo; o detalhe (com a data) no balão e para leitor de tela. -->
  <span class="d-inline-flex gap-1 align-items-center">
    <!-- Indicada à gestão (2026-12-30), com a ordem; a justificativa no balão. -->
    <span v-if="recommendation" class="badge text-bg-primary mr-deal-badge" :title="recommendationText" role="img" :aria-label="recommendationText"><i class="bi bi-star-fill"></i> {{ t('recommend.short', { rank: recommendation.rank }) }}</span>
    <span v-if="nda" class="badge mr-deal-badge" :class="cls(nda.status === 'signed', nda.status === 'sent')" :title="ndaText" role="img" :aria-label="ndaText">{{ t('buyers.ndaShort') }}</span>
    <span v-if="contract" class="badge mr-deal-badge" :class="cls(contract.status === 'agreed', contract.status === 'sent')" :title="contractText" role="img" :aria-label="contractText">{{ t('buyers.contractShort') }}</span>
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { useFormat } from '../../../composables/useFormat.js'

// nda = { status, date }; contract = { status, sentOn, agreedOn }. Qualquer um pode faltar.
// recommendation = { rank, note } (indicada à gestão, 2026-12-30).
const props = defineProps({ nda: { type: Object, default: null }, contract: { type: Object, default: null }, recommendation: { type: Object, default: null } })
const f = useFormat()
const t = f.t

const cls = (done, half) => (done ? 'text-bg-success' : half ? 'text-bg-warning' : 'text-bg-light border text-secondary')
const day = (d) => (d ? ` (${f.day(d)})` : '')
const ndaText = computed(() => props.nda && `${t('buyers.fields.nda')}: ${t(`enums.nda.${props.nda.status}`)}${day(props.nda.date)}`)
const recommendationText = computed(() => {
  const r = props.recommendation
  if (!r) return ''
  const head = t('recommend.badge', { rank: r.rank })
  return r.note ? `${head}: ${r.note}` : head
})
const contractText = computed(() => {
  const c = props.contract
  if (!c) return ''
  const date = c.status === 'agreed' ? c.agreedOn : c.status === 'sent' ? c.sentOn : null
  return `${t('buyers.contract')}: ${t(`enums.contract.${c.status}`)}${day(date)}`
})
</script>
