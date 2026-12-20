<template>
  <!-- Empresa compradora (2026-12-20): nova ou edição. Persistente, como os outros formulários. -->
  <ModalDialog :show="show" :title="company ? t('buyers.editCompany') : t('buyers.newCompany')" size="lg" persistent scrollable @update:show="emit('update:show', $event)">
    <div class="row g-3">
      <div class="col-md-8">
        <label class="form-label small" for="mr-co-name">{{ t('buyers.fields.name') }}</label>
        <input id="mr-co-name" v-model="form.name" class="form-control" maxlength="200" />
      </div>
      <div class="col-md-4">
        <label class="form-label small" for="mr-co-kind">{{ t('buyers.fields.kind') }} <span class="text-secondary">({{ t('common.optional') }})</span></label>
        <input id="mr-co-kind" v-model="form.kind" class="form-control" maxlength="60" :placeholder="t('buyers.kindPlaceholder')" />
      </div>
      <div class="col-md-4">
        <label class="form-label small" for="mr-co-contact">{{ t('buyers.fields.contactName') }}</label>
        <input id="mr-co-contact" v-model="form.contactName" class="form-control" maxlength="200" />
      </div>
      <div class="col-md-4">
        <label class="form-label small" for="mr-co-email">{{ t('buyers.fields.email') }}</label>
        <input id="mr-co-email" v-model="form.email" type="email" class="form-control" maxlength="255" />
      </div>
      <div class="col-md-4">
        <label class="form-label small" for="mr-co-phone">{{ t('buyers.fields.phone') }}</label>
        <input id="mr-co-phone" v-model="form.phone" class="form-control" maxlength="60" />
      </div>
      <div class="col-md-4">
        <label class="form-label small" for="mr-co-origin">{{ t('buyers.fields.origin') }} <span class="text-secondary">({{ t('common.optional') }})</span></label>
        <input id="mr-co-origin" v-model="form.origin" class="form-control" maxlength="60" list="mr-co-origins" />
        <datalist id="mr-co-origins">
          <option v-for="o in ORIGIN_SUGGESTIONS" :key="o" :value="t(`buyers.origins.${o}`)"></option>
        </datalist>
      </div>
      <div class="col-md-4">
        <label class="form-label small" for="mr-co-nda">{{ t('buyers.fields.nda') }} <HelpTip :text="t('buyers.ndaHelp')" /></label>
        <select id="mr-co-nda" v-model="form.ndaStatus" class="form-select">
          <option v-for="n in NDA_STATUSES" :key="n" :value="n">{{ t(`enums.nda.${n}`) }}</option>
        </select>
      </div>
      <div v-if="form.ndaStatus !== 'none'" class="col-md-4">
        <label class="form-label small" for="mr-co-nda-date">{{ t('buyers.fields.ndaDate') }} <span class="text-secondary">({{ t('common.optional') }})</span></label>
        <input id="mr-co-nda-date" v-model="form.ndaDate" type="date" class="form-control" />
      </div>
      <div class="col-12">
        <label class="form-label small" for="mr-co-notes">{{ t('buyers.fields.notes') }} <span class="text-secondary">({{ t('common.optional') }})</span></label>
        <textarea id="mr-co-notes" v-model="form.notes" class="form-control" rows="3" maxlength="4000"></textarea>
      </div>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small mt-3 mb-0">{{ error }}</div>
    <template #footer>
      <button class="btn btn-outline-secondary btn-sm" :disabled="busy" @click="emit('update:show', false)">{{ t('common.cancel') }}</button>
      <button class="btn btn-accent btn-sm" :disabled="busy" @click="save">{{ busy ? t('common.saving') : t('common.save') }}</button>
    </template>
  </ModalDialog>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import { useFormat } from '../../../composables/useFormat.js'
import { api } from '../../../services/api.js'
import ModalDialog from '../../ModalDialog.vue'
import HelpTip from '../../HelpTip.vue'
import { NDA_STATUSES, ORIGIN_SUGGESTIONS } from './stages.js'

const props = defineProps({
  show: { type: Boolean, default: false },
  // Empresa a editar; vazio = nova.
  company: { type: Object, default: null }
})
const emit = defineEmits(['update:show', 'saved'])
const f = useFormat()
const t = f.t
const FIELDS = ['name', 'kind', 'origin', 'contactName', 'email', 'phone', 'ndaStatus', 'ndaDate', 'notes']
const form = reactive({})
const busy = ref(false)
const error = ref('')

// Cada abertura parte do que está gravado.
watch(
  () => props.show,
  (open) => {
    if (!open) return
    for (const k of FIELDS) form[k] = props.company?.[k] ?? (k === 'ndaStatus' ? 'none' : '')
    error.value = ''
  },
  { immediate: true }
)

async function save() {
  busy.value = true
  error.value = ''
  const body = Object.fromEntries(FIELDS.map((k) => [k, form[k] === '' ? null : form[k]]))
  try {
    const saved = props.company ? await api.updateBuyer(props.company.id, body) : await api.createBuyer(body)
    emit('saved', saved)
    emit('update:show', false)
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>
