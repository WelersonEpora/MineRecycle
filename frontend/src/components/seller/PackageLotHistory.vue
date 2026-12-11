<template>
  <!-- Histórico de inclusões e retiradas de lotes do pacote (ESP-12, 2026-12-11), mais recente primeiro. Fechado por
       padrão: é consulta, não tarefa do dia a dia. -->
  <details class="mr-card p-3" @toggle="onToggle">
    <summary class="small fw-medium">
      <i class="bi bi-clock-history"></i> {{ t('seller.lotHistory') }}<template v-if="events"> ({{ events.length }})</template>
    </summary>
    <p class="small text-secondary mt-2 mb-2">{{ t('seller.lotHistoryHint') }}</p>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <p v-else-if="!events" class="small text-secondary mb-0">{{ t('common.loading') }}</p>
    <p v-else-if="!events.length" class="small text-secondary mb-0">{{ t('seller.lotHistoryEmpty') }}</p>
    <ul v-else class="list-unstyled small mb-0">
      <li v-for="e in events" :key="e.id" class="py-1 border-top">
        <i class="bi" :class="e.action === 'add' ? 'bi-plus-circle text-success' : 'bi-dash-circle text-danger'"></i>
        <span class="text-secondary ms-1">{{ f.dateTime(e.createdAt) }}</span> ·
        {{ t(e.action === 'add' ? 'seller.lotHistoryAdd' : 'seller.lotHistoryRemove', { name: e.userName || t('seller.lotHistoryUnknown'), n: e.lotNumbers.length }, e.lotNumbers.length) }}:
        <span class="mr-mono">{{ e.lotNumbers.join(', ') }}</span>
      </li>
    </ul>
  </details>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useFormat } from '../../composables/useFormat.js'
import { api } from '../../services/api.js'

// `version` muda a cada inclusão ou retirada: se o histórico já foi aberto, recarrega.
const props = defineProps({ packageId: { type: String, required: true }, version: { type: Number, default: 0 } })
const f = useFormat()
const t = f.t

const events = ref(null)
const error = ref('')
let open = false

async function load() {
  error.value = ''
  try {
    events.value = await api.packageLotEvents(props.packageId)
  } catch (err) {
    error.value = f.errorMessage(err)
  }
}

// Só carrega quando aberto.
function onToggle(e) {
  open = e.target.open
  if (open && !events.value) load()
}

watch(
  () => [props.packageId, props.version],
  () => {
    events.value = null
    if (open) load()
  }
)
</script>
