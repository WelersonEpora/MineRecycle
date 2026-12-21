<template>
  <!-- NDA da empresa e minuta de contrato da empresa no pacote (2026-12-22), em selos pequenos: cinza = não, amarelo =
       enviado, verde = assinado / de acordo; o detalhe (com a data) no balão e para leitor de tela. -->
  <span class="d-inline-flex gap-1 align-items-center">
    <span v-if="nda" class="badge mr-deal-badge" :class="cls(nda.status === 'signed', nda.status === 'sent')" :title="ndaText" role="img" :aria-label="ndaText">{{ t('buyers.ndaShort') }}</span>
    <span v-if="contract" class="badge mr-deal-badge" :class="cls(contract.status === 'agreed', contract.status === 'sent')" :title="contractText" role="img" :aria-label="contractText">{{ t('buyers.contractShort') }}</span>
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { useFormat } from '../../../composables/useFormat.js'

// nda = { status, date }; contract = { status, sentOn, agreedOn }. Qualquer um pode faltar.
const props = defineProps({ nda: { type: Object, default: null }, contract: { type: Object, default: null } })
const f = useFormat()
const t = f.t

const cls = (done, half) => (done ? 'text-bg-success' : half ? 'text-bg-warning' : 'text-bg-light border text-secondary')
const day = (d) => (d ? ` (${f.day(d)})` : '')
const ndaText = computed(() => props.nda && `${t('buyers.fields.nda')}: ${t(`enums.nda.${props.nda.status}`)}${day(props.nda.date)}`)
const contractText = computed(() => {
  const c = props.contract
  if (!c) return ''
  const date = c.status === 'agreed' ? c.agreedOn : c.status === 'sent' ? c.sentOn : null
  return `${t('buyers.contract')}: ${t(`enums.contract.${c.status}`)}${day(date)}`
})
</script>
