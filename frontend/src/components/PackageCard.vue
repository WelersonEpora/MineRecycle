<template>
  <RouterLink :to="{ name: 'package', params: { number: pkg.number } }" class="text-decoration-none text-reset">
    <article class="mr-card mr-package-card h-100 d-flex flex-column">
      <!-- Selo da situação sobre a foto, só quando o pacote não está ativo (2026-12-28): o cartão não ganha linha. -->
      <div class="position-relative mr-cover-frame">
        <img v-if="pkg.coverUrl" :src="pkg.coverUrl" class="mr-cover" :alt="pkg.name" loading="lazy" />
        <!-- Sem foto pública: etiqueta de inventário (cor e ícone da categoria, número de lotes em destaque). -->
        <div v-else class="mr-cover-tag" :class="`mr-cat-${category}`" role="img" :aria-label="coverLabel">
          <span class="mr-cover-water"><CategoryIcon :category="category" /></span>
          <span class="mr-cover-stencil">{{ f.categoryLabel(category) }}</span>
          <template v-if="highlight">
            <span class="mr-cover-num">{{ highlight.value }}</span>
            <span class="mr-cover-lbl">{{ highlight.label }}</span>
          </template>
        </div>
        <StatusBadge v-if="pkg.status !== 'active'" :status="pkg.status" class="mr-cover-status" />
      </div>
      <div class="p-3 d-flex flex-column flex-grow-1">
        <!-- Sem o agrupamento (família etc.) desde 2026-11-30: no cartão parecia dizer algo do pacote em si. O nº do
             pacote fica no rodapé, junto do site (2026-12-28; antes tinha uma linha própria acima do nome). -->
        <h3 class="h6 mb-2">{{ pkg.name }}</h3>
        <div class="mt-auto small text-secondary d-flex justify-content-between gap-2">
          <span>
            <span class="mr-mono" :title="t('catalog.packageId')">#{{ pkg.number }}</span>
            <template v-if="pkg.sites?.length"> · <i class="bi bi-geo-alt"></i> {{ pkg.sites.join(' · ') }}</template>
          </span>
          <span class="ms-auto text-end text-nowrap">
            {{ t('catalog.lots', pkg.lotCount) }}
            <span v-if="pkg.soldCount" class="d-block">{{ t('catalog.soldOf', { sold: pkg.soldCount, total: pkg.lotCount }) }}</span>
          </span>
        </div>
      </div>
    </article>
  </RouterLink>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat, CATEGORIES } from '../composables/useFormat.js'
import StatusBadge from './StatusBadge.vue'
import CategoryIcon from './CategoryIcon.vue'

const props = defineProps({ pkg: { type: Object, required: true } })
const { t } = useI18n()
const f = useFormat()

const category = computed(() => (CATEGORIES.includes(props.pkg.category) ? props.pkg.category : 'other'))

// Número em destaque: os lotes do pacote (desde 2026-11-19 a planilha não traz peso nem quantidade).
const highlight = computed(() => (props.pkg.lotCount ? { value: f.num(props.pkg.lotCount), label: t('catalog.highlight.lots', props.pkg.lotCount) } : null))
const coverLabel = computed(() => [f.categoryLabel(category.value), highlight.value && `${highlight.value.value} ${highlight.value.label}`].filter(Boolean).join(': '))
</script>
