<template>
  <!-- Proposta indicada (2026-12-30): selo antes do nome da empresa, com estrela dourada e a posição ("1ª"). Fundo
       amarelo bem claro e contorno escuro, para não se confundir com o amarelo cheio de "pendente" do NDA e da minuta.
       A justificativa vai no balão e para leitor de tela. -->
  <span v-if="recommendation" class="badge mr-rec-badge" :title="text" role="img" :aria-label="text"><i class="bi bi-star-fill"></i> {{ t('recommend.short', { rank: recommendation.rank }) }}</span>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

// recommendation = { rank, note } ou null.
const props = defineProps({ recommendation: { type: Object, default: null } })
const { t } = useI18n()
const text = computed(() => {
  const r = props.recommendation
  if (!r) return ''
  const head = t('recommend.badge', { rank: r.rank })
  return r.note ? `${head}: ${r.note}` : head
})
</script>

<style scoped>
.mr-rec-badge {
  background: #fff6d6;
  color: #212529;
  border: 1px solid #212529;
  font-weight: 600;
}
.mr-rec-badge .bi {
  color: #d39e00;
}
</style>
