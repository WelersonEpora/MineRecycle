<template>
  <!-- Uma empresa num pacote (2026-12-20): etapa, encerramento, visita, próximo passo, nota, contatos e
       histórico. As etapas automáticas aparecem marcadas; o vendedor também pode escolhê-las para corrigir.
       NDA (da empresa, vale para todos os pacotes) e minuta de contrato (desta empresa neste pacote; o "CT" da
       planilha), 2026-12-22: marcar "Vencedora" sem a minuta de acordo pede confirmação. -->
  <ModalDialog :show="show" :title="o ? o.company.name : t('common.loading')" size="lg" scrollable @update:show="emit('update:show', $event)">
    <p v-if="!o && !error" class="text-secondary small">{{ t('common.loading') }}</p>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <template v-if="o">
      <div class="d-flex flex-wrap align-items-start gap-2 mb-3">
        <div class="flex-grow-1 small text-secondary">
          <div>{{ t('seller.fields.number') }} {{ o.package.number }} · {{ o.package.name }}</div>
          <div>
            {{ [o.company.contactName, o.company.email, o.company.phone].filter(Boolean).join(' · ') || t('buyers.noContact') }}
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

      <!-- Indicação à gestão (2026-12-30): a equipe recomenda a proposta à gestão do cliente, em ordem. Só com proposta
           e se a empresa não saiu; a ordem das outras indicadas do pacote se ajusta sozinha. -->
      <section class="border rounded p-2 mb-3" :class="o.recommendation ? 'border-primary' : ''">
        <h3 class="h6 mb-1"><i class="bi bi-star" :class="{ 'bi-star-fill text-primary': o.recommendation }"></i> {{ t('recommend.title') }}<HelpTip :text="t('recommend.help')" :label="t('seller.fields.help', { field: t('recommend.title') })" /></h3>
        <p v-if="recommendBlock" class="small text-secondary mb-0">{{ t(`recommend.blocked.${recommendBlock}`) }}</p>
        <div v-else class="d-flex flex-wrap gap-2 align-items-start">
          <select v-model="rec.rank" class="form-select form-select-sm" style="max-width: 12rem" :aria-label="t('recommend.rank')">
            <option :value="null">{{ t('recommend.none') }}</option>
            <option v-for="n in rankOptions" :key="n" :value="n">{{ t('recommend.badge', { rank: n }) }}</option>
          </select>
          <input v-if="rec.rank" v-model="rec.note" class="form-control form-control-sm flex-grow-1" style="min-width: 220px" maxlength="500" :placeholder="t('recommend.notePlaceholder')" :aria-label="t('recommend.note')" />
          <button class="btn btn-sm btn-outline-primary" :disabled="busy || !recDirty" @click="saveRecommendation">{{ t('recommend.save') }}</button>
        </div>
      </section>

      <div class="row g-3 mb-3">
        <div class="col-sm-5">
          <label class="form-label small mb-1" for="mr-opp-nda">{{ t('buyers.fields.nda') }} <span class="text-secondary">· {{ t('buyers.ndaAllPackagesShort') }}</span></label>
          <div class="d-flex gap-2">
            <select id="mr-opp-nda" v-model="form.ndaStatus" class="form-select form-select-sm">
              <option v-for="n in NDA_STATUSES" :key="n" :value="n">{{ t(`enums.nda.${n}`) }}</option>
            </select>
            <input v-if="form.ndaStatus !== 'none'" v-model="form.ndaDate" type="date" class="form-control form-control-sm" :aria-label="t('buyers.fields.ndaDate')" :title="t('buyers.fields.ndaDate')" />
          </div>
        </div>
        <div class="col-sm-7">
          <label class="form-label small mb-1" for="mr-opp-contract">{{ t('buyers.contract') }}<HelpTip :text="t('buyers.contractHelp')" :label="t('seller.fields.help', { field: t('buyers.contract') })" /></label>
          <div class="d-flex flex-wrap gap-2">
            <select id="mr-opp-contract" v-model="form.contractStatus" class="form-select form-select-sm" style="max-width: 11rem">
              <option v-for="c in CONTRACT_STATUSES" :key="c" :value="c">{{ t(`enums.contract.${c}`) }}</option>
            </select>
            <label v-if="form.contractStatus !== 'none'" class="d-flex align-items-center gap-1 small text-secondary mb-0">
              {{ t('buyers.contractSentOn') }}
              <input v-model="form.contractSentOn" type="date" class="form-control form-control-sm" style="max-width: 10rem" />
            </label>
            <label v-if="form.contractStatus === 'agreed'" class="d-flex align-items-center gap-1 small text-secondary mb-0">
              {{ t('buyers.contractAgreedOn') }}
              <input v-model="form.contractAgreedOn" type="date" class="form-control form-control-sm" style="max-width: 10rem" />
            </label>
          </div>
        </div>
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
import HelpTip from '../../HelpTip.vue'
import { OPEN_STAGES, CLOSED_STAGES, AUTO_STAGES, NDA_STATUSES, CONTRACT_STATUSES } from './stages.js'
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
const form = reactive({ visited: false, visitedOn: '', nextStep: '', note: '', ndaStatus: 'none', ndaDate: '', contractStatus: 'none', contractSentOn: '', contractAgreedOn: '' })
const contact = reactive({ on: dateInputValue(0), text: '' })
const rec = reactive({ rank: null, note: '' })

// Indicação à gestão: igual à regra do backend (recommendBlock em domain/buyer-funnel.js).
const recommendBlock = computed(() => {
  if (!o.value) return null
  if (['declined', 'withdrew', 'not_considered'].includes(o.value.stage)) return 'closed'
  if (!o.value.proposals?.length) return 'no_proposal'
  return null
})
// Posições possíveis: as já ocupadas e, para quem ainda não é indicada, mais uma no fim.
const rankOptions = computed(() => {
  const n = (o.value?.recommendedCount || 0) + (o.value?.recommendation ? 0 : 1)
  return Array.from({ length: Math.max(n, 1) }, (_, i) => i + 1)
})
const recDirty = computed(() => {
  const r = o.value?.recommendation
  if (!r) return rec.rank !== null
  return rec.rank !== r.rank || (rec.rank !== null && (rec.note || null) !== (r.note || null))
})
function fillRecommendation(data) {
  Object.assign(rec, { rank: data.recommendation?.rank ?? null, note: data.recommendation?.note || '' })
}
const saveRecommendation = () => run(() => api.updateOpportunity(o.value.id, { recommendation: rec.rank ? { rank: rec.rank, note: rec.note || null } : null }))

const passed = (s) => o.value && OPEN_STAGES.indexOf(s) < OPEN_STAGES.indexOf(o.value.stage)
const ndaDirty = computed(() => o.value && (form.ndaStatus !== o.value.company.ndaStatus || (form.ndaStatus !== 'none' && (form.ndaDate || null) !== (o.value.company.ndaDate || null))))
const contractDirty = computed(() => {
  const c = o.value?.contract
  if (!c) return false
  if (form.contractStatus !== c.status) return true
  if (c.status === 'none') return false
  return (form.contractSentOn || null) !== c.sentOn || (c.status === 'agreed' && (form.contractAgreedOn || null) !== c.agreedOn)
})
const dirty = computed(
  () =>
    o.value &&
    (form.visited !== o.value.visited ||
      (form.visitedOn || null) !== o.value.visitedOn ||
      (form.nextStep || null) !== o.value.nextStep ||
      (form.note || null) !== o.value.note ||
      ndaDirty.value ||
      contractDirty.value)
)

function fill(data) {
  o.value = data
  fillRecommendation(data)
  Object.assign(form, {
    visited: data.visited,
    visitedOn: data.visitedOn || '',
    nextStep: data.nextStep || '',
    note: data.note || '',
    ndaStatus: data.company.ndaStatus,
    ndaDate: data.company.ndaDate || '',
    contractStatus: data.contract.status,
    contractSentOn: data.contract.sentOn || '',
    contractAgreedOn: data.contract.agreedOn || ''
  })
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
  fillRecommendation(data)
  emit('changed')
}

// Vencedora sem a minuta de contrato de acordo: confirma (o vendedor deve apresentar a minuta antes de fechar).
async function setStage(stage) {
  if (stage === o.value.stage) return
  if (stage === 'winner' && o.value.contract.status !== 'agreed') {
    const ok = await confirmDialog({
      title: t('buyers.winnerNoContractTitle'),
      message: t('buyers.winnerNoContract', { status: t(`enums.contract.${o.value.contract.status}`) }),
      confirmLabel: t('buyers.winnerAnyway')
    })
    if (!ok) return
  }
  await run(() => api.updateOpportunity(o.value.id, { stage }))
}
// O NDA é da empresa (vale para todos os pacotes): grava na empresa e depois a linha.
const save = () =>
  run(async () => {
    if (ndaDirty.value) await api.updateBuyer(o.value.company.id, { ndaStatus: form.ndaStatus, ndaDate: form.ndaStatus === 'none' ? null : form.ndaDate || null })
    const body = { visited: form.visited, visitedOn: form.visited ? form.visitedOn || null : null, nextStep: form.nextStep, note: form.note }
    if (contractDirty.value) {
      body.contract = { status: form.contractStatus, sentOn: form.contractSentOn || null, agreedOn: form.contractStatus === 'agreed' ? form.contractAgreedOn || null : null }
    }
    return api.updateOpportunity(o.value.id, body)
  })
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
  if (e.kind === 'indicate') return e.text ? t('buyers.events.indicate', { rank: t('recommend.badge', { rank: Number(e.text) }) }) : t('buyers.events.unindicate')
  if (e.kind === 'contract') return t('buyers.events.contract', { status: t(`enums.contract.${e.text}`) })
  return t('buyers.events.contact', { text: e.text })
}
</script>
