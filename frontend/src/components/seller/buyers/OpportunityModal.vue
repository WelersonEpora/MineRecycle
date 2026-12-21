<template>
  <!-- Uma empresa num pacote (2026-12-20): etapa, encerramento, visita, próximo passo, nota, contatos e
       histórico. As etapas automáticas aparecem marcadas; o vendedor também pode escolhê-las para corrigir. -->
  <ModalDialog :show="show" :title="o ? o.company.name : t('common.loading')" size="lg" scrollable @update:show="emit('update:show', $event)">
    <p v-if="!o && !error" class="text-secondary small">{{ t('common.loading') }}</p>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <template v-if="o">
      <div class="d-flex flex-wrap align-items-start gap-2 mb-3">
        <div class="flex-grow-1 small text-secondary">
          <div>{{ t('seller.fields.number') }} {{ o.package.number }} · {{ o.package.name }}</div>
          <div>
            {{ [o.company.contactName, o.company.email, o.company.phone].filter(Boolean).join(' · ') || t('buyers.noContact') }}
            · {{ t('buyers.fields.nda') }}: {{ t(`enums.nda.${o.company.ndaStatus}`) }}<template v-if="o.company.ndaDate"> ({{ f.day(o.company.ndaDate) }})</template>
          </div>
        </div>
        <RouterLink class="btn btn-sm btn-outline-secondary" :to="{ name: 'seller-buyer', params: { id: o.company.id } }" @click="emit('update:show', false)">{{ t('buyers.companyPage') }}</RouterLink>
      </div>

      <h3 class="h6">{{ t('buyers.stage') }}</h3>
      <div class="d-flex flex-wrap gap-1 mb-2" role="group" :aria-label="t('buyers.stage')">
        <button v-for="s in OPEN_STAGES" :key="s" type="button" class="btn btn-sm" :class="o.stage === s ? 'btn-dark' : passed(s) ? 'btn-outline-dark' : 'btn-outline-secondary'" :disabled="busy" @click="setStage(s)">
          {{ t(`enums.stage.${s}`) }}<i v-if="AUTO_STAGES.includes(s)" class="bi bi-lightning-charge ms-1" :title="t('buyers.autoStage')"></i>
        </button>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-1 mb-1">
        <span class="small text-secondary me-1">{{ t('buyers.close') }}:</span>
        <button v-for="s in CLOSED_STAGES" :key="s" type="button" class="btn btn-sm" :class="o.stage === s ? 'btn-dark' : 'btn-outline-secondary'" :disabled="busy" @click="setStage(s)">{{ t(`enums.stage.${s}`) }}</button>
      </div>
      <p class="small text-secondary">{{ t('buyers.stageHint') }}</p>

      <div class="row g-3 mb-3">
        <div class="col-sm-4">
          <div class="small text-secondary">{{ t('buyers.linkAccess') }}</div>
          <div class="small">
            <template v-if="o.link">{{ t('buyers.linkSentOn', { date: f.date(o.link.latest.createdAt) }) }} · {{ t(`enums.linkState.${o.link.latest.state}`) }}</template>
            <template v-else>{{ t('buyers.noLink') }}</template>
          </div>
          <div class="small text-secondary">{{ viewsText(o) }}</div>
        </div>
        <div class="col-sm-4">
          <label class="form-label small mb-1" for="mr-opp-visit">{{ t('buyers.visit') }}</label>
          <div class="d-flex gap-2 align-items-center">
            <input id="mr-opp-visited" v-model="form.visited" class="form-check-input mt-0" type="checkbox" :aria-label="t('buyers.visited')" />
            <input id="mr-opp-visit" v-model="form.visitedOn" type="date" class="form-control form-control-sm" />
          </div>
        </div>
        <div class="col-sm-4">
          <div class="small text-secondary">{{ t('buyers.lastContact') }}</div>
          <div class="small">{{ o.lastContactOn ? f.day(o.lastContactOn) : '—' }}</div>
        </div>
        <div class="col-12">
          <label class="form-label small mb-1" for="mr-opp-next">{{ t('buyers.nextStep') }}</label>
          <input id="mr-opp-next" v-model="form.nextStep" class="form-control form-control-sm" maxlength="300" />
        </div>
        <div class="col-12">
          <label class="form-label small mb-1" for="mr-opp-note">{{ t('buyers.note') }}</label>
          <textarea id="mr-opp-note" v-model="form.note" class="form-control form-control-sm" rows="3" maxlength="4000"></textarea>
        </div>
        <div class="col-12 d-flex justify-content-end">
          <button class="btn btn-accent btn-sm" :disabled="busy || !dirty" @click="save">{{ busy ? t('common.saving') : t('common.save') }}</button>
        </div>
      </div>

      <ProposalsSection :o="o" class="mb-3" @updated="onProposals" />

      <h3 class="h6">{{ t('buyers.registerContact') }}</h3>
      <div class="d-flex flex-wrap gap-2 mb-3">
        <input v-model="contact.on" type="date" class="form-control form-control-sm" style="max-width: 160px" :aria-label="t('buyers.contactDate')" />
        <input v-model="contact.text" class="form-control form-control-sm flex-grow-1" style="min-width: 220px" maxlength="2000" :placeholder="t('buyers.contactPlaceholder')" @keydown.enter="addContact" />
        <button class="btn btn-sm btn-outline-dark" :disabled="busy || !contact.text.trim()" @click="addContact">{{ t('buyers.addContact') }}</button>
      </div>

      <h3 class="h6">{{ t('buyers.history') }}</h3>
      <ul class="list-unstyled small mb-0">
        <li v-for="e in o.events" :key="e.id" class="border-bottom py-1 d-flex gap-2">
          <span class="text-secondary text-nowrap">{{ f.dateTime(e.at) }}</span>
          <span class="flex-grow-1">{{ eventText(e) }}</span>
          <span class="text-secondary text-nowrap">{{ e.bySystem ? t('buyers.bySystem') : e.user?.name || '' }}</span>
        </li>
      </ul>
    </template>
    <template #footer>
      <button v-if="o" class="btn btn-outline-danger btn-sm me-auto" :disabled="busy" @click="remove">{{ t('buyers.removeFromFunnel') }}</button>
      <button class="btn btn-outline-secondary btn-sm" @click="emit('update:show', false)">{{ t('common.close') }}</button>
    </template>
  </ModalDialog>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useFormat } from '../../../composables/useFormat.js'
import { confirmDialog } from '../../../composables/useDialog.js'
import { api } from '../../../services/api.js'
import { dateInputValue } from '../../../utils/format.js'
import ModalDialog from '../../ModalDialog.vue'
import { OPEN_STAGES, CLOSED_STAGES, AUTO_STAGES } from './stages.js'
import ProposalsSection from './ProposalsSection.vue'

const props = defineProps({
  show: { type: Boolean, default: false },
  opportunityId: { type: String, default: null }
})
const emit = defineEmits(['update:show', 'changed'])
const f = useFormat()
const t = f.t
const o = ref(null)
const error = ref('')
const busy = ref(false)
const form = reactive({ visited: false, visitedOn: '', nextStep: '', note: '' })
const contact = reactive({ on: dateInputValue(0), text: '' })

const passed = (s) => o.value && OPEN_STAGES.indexOf(s) < OPEN_STAGES.indexOf(o.value.stage)
const dirty = computed(
  () =>
    o.value &&
    (form.visited !== o.value.visited || (form.visitedOn || null) !== o.value.visitedOn || (form.nextStep || null) !== o.value.nextStep || (form.note || null) !== o.value.note)
)

function fill(data) {
  o.value = data
  Object.assign(form, { visited: data.visited, visitedOn: data.visitedOn || '', nextStep: data.nextStep || '', note: data.note || '' })
}

async function load() {
  o.value = null
  error.value = ''
  try {
    fill(await api.opportunity(props.opportunityId))
  } catch (err) {
    error.value = f.errorMessage(err)
  }
}

watch(
  () => [props.show, props.opportunityId],
  ([open]) => {
    if (open && props.opportunityId) {
      contact.text = ''
      contact.on = dateInputValue(0)
      load()
    }
  },
  { immediate: true }
)

async function run(call) {
  busy.value = true
  error.value = ''
  try {
    fill(await call())
    emit('changed')
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}

// Proposta registrada, corrigida ou excluída: a linha volta atualizada (etapa e último contato podem ter mudado). O
// formulário da linha não é refeito, para não perder o que estiver sendo digitado nele.
function onProposals(data) {
  o.value = data
  emit('changed')
}

const setStage = (stage) => stage !== o.value.stage && run(() => api.updateOpportunity(o.value.id, { stage }))
const save = () =>
  run(() => api.updateOpportunity(o.value.id, { visited: form.visited, visitedOn: form.visited ? form.visitedOn || null : null, nextStep: form.nextStep, note: form.note }))
async function addContact() {
  if (!contact.text.trim()) return
  await run(() => api.addOpportunityContact(o.value.id, { on: contact.on || null, text: contact.text }))
  contact.text = ''
}

async function remove() {
  const ok = await confirmDialog({
    title: t('buyers.removeFromFunnel'),
    message: t('buyers.removeConfirm', { company: o.value.company.name, pkg: o.value.package.name }),
    confirmLabel: t('buyers.removeFromFunnel')
  })
  if (!ok) return
  try {
    await api.deleteOpportunity(o.value.id)
    emit('changed')
    emit('update:show', false)
  } catch (err) {
    error.value = f.errorMessage(err)
  }
}

function viewsText(row) {
  if (!row.views) return row.link ? t('buyers.notViewed') : ''
  return t('buyers.viewed', { n: row.views.count, date: f.date(row.views.last) }, row.views.count)
}

function eventText(e) {
  const stage = (s) => (s ? t(`enums.stage.${s}`) : '')
  if (e.kind === 'stage') return e.fromStage ? t('buyers.events.stageChange', { from: stage(e.fromStage), to: stage(e.toStage) }) : t('buyers.events.entered', { to: stage(e.toStage) })
  if (e.kind === 'import') return t('buyers.events.imported', { to: stage(e.toStage), rows: e.text || '' })
  if (e.kind === 'proposal') return t('buyers.events.proposal', { version: e.text || '' })
  return t('buyers.events.contact', { text: e.text })
}
</script>
