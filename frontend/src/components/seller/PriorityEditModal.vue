<template>
  <!-- Prioridade de venda de vários lotes (2026-12-17, seleção na lista de Lotes; um lote só é editado em "Editar lote").
       Persistente, como os outros modais de edição: clique fora e Esc não fecham. -->
  <ModalDialog v-model:show="show" :title="t('lots.priorityBulkTitle')" persistent scrollable>
    <p class="small text-secondary">
      {{ t('lots.priorityBulkIntro', { n: lotIds.length }, lotIds.length) }}
      {{ t('lots.priorityEditIntro') }}
    </p>
    <label class="form-label small fw-medium" for="mr-priority-value">{{ t('lots.priority') }}</label>
    <input id="mr-priority-value" v-model="value" type="number" min="1" max="99" step="1" class="form-control" style="max-width: 8rem" />
    <div v-if="error" class="alert alert-danger py-2 small mt-3">{{ error }}</div>
    <template #footer>
      <button class="btn btn-outline-secondary btn-sm" :disabled="busy" @click="show = false">{{ t('common.cancel') }}</button>
      <button class="btn btn-accent btn-sm" :disabled="busy" @click="save">{{ busy ? t('common.saving') : t('common.save') }}</button>
    </template>
  </ModalDialog>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useFormat } from '../../composables/useFormat.js'
import { api } from '../../services/api.js'
import ModalDialog from '../ModalDialog.vue'

const show = defineModel('show', { type: Boolean, default: false })
const props = defineProps({ lotIds: { type: Array, required: true } })
const emit = defineEmits(['saved'])
const f = useFormat()
const t = f.t

const value = ref('')
const busy = ref(false)
const error = ref('')

// Cada abertura começa vazia (os lotes marcados podem ter valores diferentes).
watch(show, (open) => {
  if (!open) return
  value.value = ''
  error.value = ''
})

// Vazio = sem prioridade; o servidor valida (inteiro de 1 a 99).
async function save() {
  busy.value = true
  error.value = ''
  try {
    const priority = value.value === '' || value.value === null ? null : String(value.value)
    const result = await api.setLotsPriority(props.lotIds, priority)
    show.value = false
    emit('saved', result)
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>
