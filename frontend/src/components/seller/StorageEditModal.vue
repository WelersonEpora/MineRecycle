<template>
  <!-- Armazenamento de vários lotes (2026-11-30, seleção na lista de Lotes; um lote só é editado em "Editar lote"). Persistente,
       como os outros modais de edição: clique fora e Esc não fecham. -->
  <ModalDialog v-model:show="show" :title="t('lots.storageBulkTitle')" persistent scrollable>
    <p class="small text-secondary">
      {{ t('lots.storageBulkIntro', { n: lotIds.length }, lotIds.length) }}
      {{ t('lots.storageEditIntro') }}
    </p>
    <label class="form-label small fw-medium" for="mr-storage-value">{{ t('lots.storage') }}</label>
    <input id="mr-storage-value" v-model="value" type="text" class="form-control" maxlength="60" list="mr-storage-options" autocomplete="off" />
    <!-- Sugere os valores já usados, para não surgirem variações do mesmo valor. -->
    <datalist id="mr-storage-options">
      <option v-for="s in suggestions" :key="s" :value="s"></option>
    </datalist>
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
const props = defineProps({
  lotIds: { type: Array, required: true },
  suggestions: { type: Array, default: () => [] }
})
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

async function save() {
  busy.value = true
  error.value = ''
  try {
    const result = await api.setLotsStorage(props.lotIds, value.value)
    show.value = false
    emit('saved', result)
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>
