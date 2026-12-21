<template>
  <!-- Situação do pacote como uma bolinha na cor do selo (StatusBadge), com o nome no balão e para leitores de tela.
       Para tabelas largas (Painel de vendas, 2026-12-21). -->
  <span class="mr-status-dot" :class="cls" :title="label" role="img" :aria-label="label"></span>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({ status: { type: String, required: true } })
const { t } = useI18n()
const label = computed(() => t(`enums.status.${props.status}`))

// Mesmas cores do StatusBadge.
const cls = computed(
  () =>
    ({
      draft: 'bg-secondary',
      awaiting_release: 'bg-info',
      active: 'bg-success',
      under_negotiation: 'bg-warning',
      sold: 'bg-dark',
      inactive: 'bg-white border border-secondary'
    })[props.status] || 'bg-secondary'
)
</script>
