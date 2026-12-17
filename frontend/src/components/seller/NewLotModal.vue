<template>
  <!-- Novo lote criado no sistema (ESP-13, 2026-12-11). Mesmos campos de "Editar lote"; o nº vem do servidor.
       Persistente, como os outros modais de edição: clique fora e Esc não fecham. -->
  <ModalDialog v-model:show="show" :title="t('lots.newLot')" size="lg" persistent scrollable>
    <p class="small text-secondary">{{ t('lots.newLotIntro') }}</p>
    <label class="form-label small fw-medium" for="mr-new-lot-title">{{ t('lots.title') }} *</label>
    <textarea id="mr-new-lot-title" v-model="fields.title" rows="2" class="form-control" :class="{ 'is-invalid': tried && !fields.title.trim() }" maxlength="5000"></textarea>
    <div class="invalid-feedback">{{ t('errors.LOT_TITLE_REQUIRED') }}</div>
    <div class="row g-3 mt-0">
      <div v-for="field in LIST_FIELDS" :key="field" class="col-md-6">
        <label class="form-label small fw-medium" :for="`mr-new-lot-${field}`">{{ t(FIELD_LABELS[field]) }}<template v-if="field === 'linkedSystem'"> *</template></label>
        <ValueCombobox :id="`mr-new-lot-${field}`" v-model="fields[field]" :options="fieldValues[field] || []" :maxlength="LOT_FIELD_MAX[field]" />
        <div v-if="field === 'linkedSystem' && tried && !fields.linkedSystem.trim()" class="small text-danger mt-1">{{ t('errors.LOT_LINKED_SYSTEM_REQUIRED') }}</div>
      </div>
    </div>
    <hr />
    <fieldset>
      <legend class="form-label small fw-medium mb-1">{{ t('lots.status') }}</legend>
      <div class="d-flex flex-wrap gap-3">
        <div v-for="s in STATUSES" :key="s" class="form-check">
          <input :id="`mr-new-lot-st-${s}`" v-model="status" class="form-check-input" type="radio" name="mr-new-lot-status" :value="s" />
          <label class="form-check-label" :for="`mr-new-lot-st-${s}`">{{ f.lotStatusLabel(s) }}</label>
        </div>
      </div>
      <div class="small text-secondary mt-1">{{ t('lots.newLotStatusHint') }}</div>
    </fieldset>
    <label class="form-label small fw-medium mt-3" for="mr-new-lot-note">{{ t('lots.statusNote') }}<HelpTip :text="t('lots.statusNoteHint')" :label="t('seller.fields.help', { field: t('lots.statusNote') })" /></label>
    <textarea id="mr-new-lot-note" v-model="note" rows="2" class="form-control" maxlength="2000"></textarea>
    <hr />
    <label class="form-label small fw-medium" for="mr-new-lot-desc">{{ t('lots.description') }}<HelpTip :text="t('lots.descriptionHint')" :label="t('seller.fields.help', { field: t('lots.description') })" /></label>
    <textarea id="mr-new-lot-desc" v-model="description" rows="5" class="form-control"></textarea>
    <label class="form-label small fw-medium mt-3" for="mr-new-lot-storage">{{ t('lots.storage') }}</label>
    <input id="mr-new-lot-storage" v-model="storage" type="text" class="form-control" maxlength="60" list="mr-new-lot-storage-options" autocomplete="off" style="max-width: 20rem" />
    <datalist id="mr-new-lot-storage-options">
      <option v-for="s in suggestions" :key="s" :value="s"></option>
    </datalist>
    <label class="form-label small fw-medium mt-3" for="mr-new-lot-priority">{{ t('lots.priority') }}<HelpTip :text="t('lots.priorityEditIntro')" :label="t('seller.fields.help', { field: t('lots.priority') })" /></label>
    <input id="mr-new-lot-priority" v-model="priority" type="number" min="1" max="99" step="1" class="form-control" style="max-width: 8rem" />
    <p class="small text-secondary mt-3 mb-0"><i class="bi bi-info-circle"></i> {{ t('lots.newLotPackagesHint') }}</p>
    <div v-if="error" class="alert alert-danger py-2 small mt-3">{{ error }}</div>
    <template #footer>
      <button class="btn btn-outline-secondary btn-sm" :disabled="busy" @click="show = false">{{ t('common.cancel') }}</button>
      <button class="btn btn-accent btn-sm" :disabled="busy" @click="save">{{ busy ? t('common.saving') : t('common.save') }}</button>
    </template>
  </ModalDialog>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import { useFormat } from '../../composables/useFormat.js'
import { api } from '../../services/api.js'
import HelpTip from '../HelpTip.vue'
import ModalDialog from '../ModalDialog.vue'
import ValueCombobox from './ValueCombobox.vue'

const show = defineModel('show', { type: Boolean, default: false })
const props = defineProps({ storageSuggestions: { type: Array, default: () => [] } })
const emit = defineEmits(['created'])
const f = useFormat()
const t = f.t

// Mesmos limites e rótulos de "Editar lote" (LotView.vue e domain/lot-edit.js no backend).
const LOT_FIELD_MAX = { masterSupplier: 200, siteName: 120, linkedSystem: 200, commercialFamily: 200 }
const LIST_FIELDS = ['linkedSystem', 'commercialFamily', 'masterSupplier', 'siteName']
const FIELD_LABELS = { masterSupplier: 'lots.supplier', siteName: 'lots.site', linkedSystem: 'lots.linkedSystem', commercialFamily: 'lots.family' }
const STATUSES = ['unavailable', 'available', 'sold']

const fields = reactive({ title: '', linkedSystem: '', commercialFamily: '', masterSupplier: '', siteName: '' })
const status = ref('unavailable')
const note = ref('')
const description = ref('')
const storage = ref('')
const priority = ref('')
const fieldValues = ref({})
const busy = ref(false)
const error = ref('')
const tried = ref(false)
const suggestions = ref([])

// Cada abertura começa vazia, com a situação padrão Indisponível.
watch(show, async (open) => {
  if (!open) return
  for (const k of Object.keys(fields)) fields[k] = ''
  status.value = 'unavailable'
  note.value = ''
  description.value = ''
  storage.value = ''
  priority.value = ''
  error.value = ''
  tried.value = false
  suggestions.value = props.storageSuggestions
  fieldValues.value = await api.lotFieldValues().catch(() => ({}))
})

// Campo numérico: vazio vai como null (sem prioridade); o servidor valida (1 a 99).
function priorityValue(v) {
  return v === '' || v === null || v === undefined ? null : String(v)
}

async function save() {
  tried.value = true
  if (!fields.title.trim() || !fields.linkedSystem.trim()) return
  busy.value = true
  error.value = ''
  try {
    const lot = await api.createLot({ ...fields, status: status.value, note: note.value, description: description.value, storage: storage.value, priority: priorityValue(priority.value) })
    show.value = false
    emit('created', lot)
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>
