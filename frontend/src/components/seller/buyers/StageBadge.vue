<template>
  <span v-if="stage" class="badge" :class="cls">{{ t(`enums.stage.${stage}`) }}</span>
  <span v-else class="text-secondary">—</span>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

// Etapa do funil de compradores (2026-12-20).
const props = defineProps({ stage: { type: String, default: null } })
const { t } = useI18n()
const CLASSES = {
  mapped: 'text-bg-light border',
  contacted: 'text-bg-secondary',
  link_sent: 'text-bg-info',
  viewed: 'text-bg-primary',
  visited: 'text-bg-warning',
  proposal: 'text-bg-success',
  winner: 'text-bg-success',
  declined: 'text-bg-dark',
  withdrew: 'text-bg-dark',
  not_considered: 'text-bg-dark'
}
const cls = computed(() => CLASSES[props.stage] || 'text-bg-light border')
</script>
