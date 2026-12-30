<template>
  <!-- Resumo da venda (2026-12-30): tudo o que o sistema sabe da venda do pacote, em Markdown, para o vendedor pedir a
       uma IA o relatório para o cliente (o sistema não faz o relatório). Duas abas: "Visualizar" (formatado, para ler) e
       "Markdown" (o texto cru); Copiar e Baixar (.md) levam sempre o Markdown, que é o que a IA usa. Gerado na hora,
       nada gravado; sem contatos pessoais dos compradores. -->
  <ModalDialog :show="show" :title="t('saleSummary.title')" size="xl" scrollable @update:show="emit('update:show', $event)">
    <p class="small text-secondary mb-2">{{ t('saleSummary.intro') }}</p>
    <p class="small mb-2"><i class="bi bi-lock"></i> {{ t('saleSummary.confidential') }}</p>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <p v-if="loading" class="small text-secondary">{{ t('common.loading') }}</p>
    <template v-else-if="summary">
      <ul class="nav nav-tabs mb-0" role="tablist">
        <li v-for="v in VIEWS" :key="v" class="nav-item" role="presentation">
          <button type="button" class="nav-link py-1" :class="{ active: view === v }" role="tab" :aria-selected="view === v" @click="view = v">{{ t(`saleSummary.views.${v}`) }}</button>
        </li>
      </ul>
      <!-- O HTML vem do Markdown e passa pelo DOMPurify (o resumo tem texto digitado pela equipe). -->
      <!-- eslint-disable-next-line vue/no-v-html -->
      <div v-if="view === 'preview'" class="mr-summary mr-summary-doc border border-top-0 rounded-bottom p-3" v-html="html"></div>
      <pre v-else class="mr-summary border border-top-0 rounded-bottom p-3 small mb-0">{{ summary.markdown }}</pre>
    </template>
    <template #footer>
      <span v-if="copied" class="small text-success me-auto"><i class="bi bi-check2"></i> {{ t('saleSummary.copied') }}</span>
      <button class="btn btn-outline-secondary btn-sm" @click="emit('update:show', false)">{{ t('common.close') }}</button>
      <button class="btn btn-outline-dark btn-sm" :disabled="!summary" @click="download"><i class="bi bi-download"></i> {{ t('saleSummary.download') }}</button>
      <button class="btn btn-accent btn-sm" :disabled="!summary" @click="copy"><i class="bi bi-clipboard"></i> {{ t('saleSummary.copy') }}</button>
    </template>
  </ModalDialog>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '../../composables/useFormat.js'
import { api } from '../../services/api.js'
import ModalDialog from '../ModalDialog.vue'

const VIEWS = ['preview', 'markdown']
const props = defineProps({
  show: { type: Boolean, default: false },
  packageId: { type: String, required: true }
})
const emit = defineEmits(['update:show'])
const f = useFormat()
const t = f.t
const { locale } = useI18n()
const summary = ref(null)
const html = ref('')
const view = ref('preview')
const loading = ref(false)
const error = ref('')
const copied = ref(false)

// Markdown → HTML limpo. As bibliotecas só carregam quando o resumo abre.
async function render(markdown) {
  const [{ marked }, { default: DOMPurify }] = await Promise.all([import('marked'), import('dompurify')])
  return DOMPurify.sanitize(marked.parse(markdown, { gfm: true }))
}

// Gerado de novo a cada abertura: o resumo reflete o que está gravado agora.
watch(
  () => props.show,
  async (open) => {
    if (!open) return
    summary.value = null
    error.value = ''
    copied.value = false
    view.value = 'preview'
    loading.value = true
    try {
      const data = await api.saleSummary(props.packageId, locale.value)
      html.value = await render(data.markdown)
      summary.value = data
    } catch (err) {
      error.value = f.errorMessage(err)
    } finally {
      loading.value = false
    }
  },
  { immediate: true }
)

async function copy() {
  try {
    await navigator.clipboard.writeText(summary.value.markdown)
    copied.value = true
  } catch (err) {
    error.value = f.errorMessage(err)
  }
}

function download() {
  const blob = new Blob([summary.value.markdown], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = summary.value.fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
</script>

<style scoped>
.mr-summary {
  max-height: 60vh;
  overflow: auto;
  background: var(--bs-body-bg);
}
pre.mr-summary {
  white-space: pre-wrap;
}
/* Documento formatado: títulos menores que os da página e tabelas compactas, que rolam para o lado quando largas. */
.mr-summary-doc {
  font-size: 0.875rem;
}
.mr-summary-doc :deep(h1) {
  font-size: 1.25rem;
}
.mr-summary-doc :deep(h2) {
  font-size: 1.1rem;
  margin-top: 1.5rem;
  padding-bottom: 0.25rem;
  border-bottom: 1px solid var(--bs-border-color);
}
.mr-summary-doc :deep(h3) {
  font-size: 1rem;
  margin-top: 1.25rem;
}
.mr-summary-doc :deep(h4) {
  font-size: 0.9rem;
  margin-top: 1rem;
  color: var(--bs-secondary-color);
}
.mr-summary-doc :deep(table) {
  display: block;
  max-width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
  margin-bottom: 1rem;
  font-size: 0.8rem;
}
.mr-summary-doc :deep(th),
.mr-summary-doc :deep(td) {
  border: 1px solid var(--bs-border-color);
  padding: 0.2rem 0.45rem;
  vertical-align: top;
}
.mr-summary-doc :deep(th) {
  background: var(--bs-tertiary-bg);
  white-space: nowrap;
}
.mr-summary-doc :deep(ul),
.mr-summary-doc :deep(ol) {
  padding-left: 1.25rem;
}
</style>
