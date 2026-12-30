<template>
  <!-- Resumo da venda (2026-12-30): tudo o que o sistema sabe da venda do pacote, em Markdown, para o vendedor pedir a
       uma IA o relatório à gestão do cliente (o sistema não faz o relatório). Copiar ou baixar (.md). Gerado na hora,
       nada gravado; sem contatos pessoais dos compradores. -->
  <ModalDialog :show="show" :title="t('saleSummary.title')" size="xl" scrollable @update:show="emit('update:show', $event)">
    <p class="small text-secondary mb-2">{{ t('saleSummary.intro') }}</p>
    <p class="small mb-2"><i class="bi bi-lock"></i> {{ t('saleSummary.confidential') }}</p>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <p v-if="loading" class="small text-secondary">{{ t('common.loading') }}</p>
    <pre v-else-if="summary" class="mr-summary border rounded p-3 small mb-0">{{ summary.markdown }}</pre>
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

const props = defineProps({
  show: { type: Boolean, default: false },
  packageId: { type: String, required: true }
})
const emit = defineEmits(['update:show'])
const f = useFormat()
const t = f.t
const { locale } = useI18n()
const summary = ref(null)
const loading = ref(false)
const error = ref('')
const copied = ref(false)

// Gerado de novo a cada abertura: o resumo reflete o que está gravado agora.
watch(
  () => props.show,
  async (open) => {
    if (!open) return
    summary.value = null
    error.value = ''
    copied.value = false
    loading.value = true
    try {
      summary.value = await api.saleSummary(props.packageId, locale.value)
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
  white-space: pre-wrap;
  background: var(--bs-body-bg);
}
</style>
