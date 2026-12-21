<template>
  <!-- Propostas da empresa neste pacote (etapa 2b, 2026-12-21), em versões: a nova vira a seguinte e é a que vale.
       Preço por unidade × quantidade (vazia = a quantidade de referência do plano de venda) ou valor fechado, com
       escopo e condições. O formulário abre aqui mesmo (já estamos num modal). Só a equipe vê.
       Documentos da proposta (2026-12-22): o arquivo que a empresa mandou (PDF, Word, e-mail salvo...), em cada versão;
       sempre internos (nunca para o comprador nem para o público). -->
  <section>
    <div class="d-flex align-items-center gap-2 mb-2">
      <h3 class="h6 mb-0 flex-grow-1">{{ t('proposals.title') }}</h3>
      <button v-if="!editing" type="button" class="btn btn-sm btn-outline-dark" :disabled="busy" @click="openNew"><i class="bi bi-plus-lg"></i> {{ t('proposals.add') }}</button>
    </div>

    <div v-if="editing" class="border rounded p-3 mb-3 bg-light">
      <div class="small fw-semibold mb-2">{{ editing === 'new' ? t('proposals.newVersion', { n: nextVersion }) : t('proposals.editVersion', { n: editing.version }) }}</div>
      <div class="row g-2">
        <div class="col-sm-4">
          <label class="form-label small mb-1" for="pp-type">{{ t('proposals.priceType') }}</label>
          <select id="pp-type" v-model="form.priceType" class="form-select form-select-sm">
            <option v-for="v in PRICE_TYPES" :key="v" :value="v">{{ t(`enums.priceType.${v}`) }}</option>
          </select>
        </div>
        <div class="col-sm-5">
          <label class="form-label small mb-1" for="pp-amount">{{ form.priceType === 'unit' ? t('proposals.unitPrice') : t('proposals.amount') }}</label>
          <div class="input-group input-group-sm">
            <select v-model="form.currency" class="form-select" style="max-width: 5.5rem" :aria-label="t('salePlan.currency')">
              <option v-for="c in CURRENCIES" :key="c" :value="c">{{ c }}</option>
            </select>
            <input id="pp-amount" v-model="form.amount" class="form-control" inputmode="decimal" :class="{ 'is-invalid': invalid.includes('amount') }" />
            <select v-if="form.priceType === 'unit'" v-model="form.unit" class="form-select" style="max-width: 6.5rem" :aria-label="t('proposals.unit')">
              <option v-for="u in UNITS" :key="u" :value="u">{{ t('proposals.per', { unit: unitLabel(u) }) }}</option>
            </select>
          </div>
        </div>
        <div class="col-sm-3">
          <label class="form-label small mb-1" for="pp-received">{{ t('proposals.receivedOn') }}</label>
          <input id="pp-received" v-model="form.receivedOn" type="date" class="form-control form-control-sm" />
        </div>
        <div v-if="form.priceType === 'unit'" class="col-sm-6">
          <label class="form-label small mb-1" for="pp-qty">{{ t('proposals.quantity') }} ({{ unitLabel(form.unit) }})</label>
          <input id="pp-qty" v-model="form.quantity" class="form-control form-control-sm" inputmode="decimal" :placeholder="referencePlaceholder" :class="{ 'is-invalid': invalid.includes('quantity') }" />
          <div class="form-text">{{ t('proposals.quantityHint') }}</div>
        </div>
        <div class="col-sm-6">
          <label class="form-label small mb-1" for="pp-scope">{{ t('proposals.scope') }}</label>
          <select id="pp-scope" v-model="form.scope" class="form-select form-select-sm">
            <option value="whole">{{ t('enums.scope.whole') }}</option>
            <option value="partial">{{ t('enums.scope.partial') }}</option>
          </select>
          <input v-if="form.scope === 'partial'" v-model="form.scopeNote" class="form-control form-control-sm mt-1" maxlength="500" :placeholder="t('proposals.scopeNote')" :aria-label="t('proposals.scopeNote')" />
        </div>
        <div class="col-sm-4">
          <label class="form-label small mb-1" for="pp-valid">{{ t('proposals.validUntil') }}</label>
          <input id="pp-valid" v-model="form.validUntil" type="date" class="form-control form-control-sm" />
        </div>
        <div class="col-sm-4">
          <label class="form-label small mb-1" for="pp-advance">{{ t('proposals.advance') }} ({{ form.currency }})</label>
          <input id="pp-advance" v-model="form.advanceAmount" class="form-control form-control-sm" inputmode="decimal" :class="{ 'is-invalid': invalid.includes('advanceAmount') }" />
        </div>
        <div class="col-sm-4">
          <label class="form-label small mb-1" for="pp-pickup">{{ t('proposals.pickupTerm') }}</label>
          <input id="pp-pickup" v-model="form.pickupTerm" class="form-control form-control-sm" maxlength="120" :placeholder="t('proposals.pickupPlaceholder')" />
        </div>
        <div v-for="k in ['taxesBy', 'freightBy']" :key="k" class="col-sm-6">
          <label class="form-label small mb-1" :for="`pp-${k}`">{{ t(`proposals.${k}`) }}</label>
          <select :id="`pp-${k}`" v-model="form[k]" class="form-select form-select-sm">
            <option value="">—</option>
            <option v-for="v in PARTIES" :key="v" :value="v">{{ t(`enums.party.${v}`) }}</option>
          </select>
        </div>
        <div class="col-12">
          <label class="form-label small mb-1" for="pp-terms">{{ t('proposals.terms') }}</label>
          <textarea id="pp-terms" v-model="form.terms" class="form-control form-control-sm" rows="2" maxlength="4000"></textarea>
        </div>
        <div class="col-12">
          <label class="form-label small mb-1" for="pp-files">{{ t('proposals.documentsAdd') }}</label>
          <input id="pp-files" type="file" multiple class="form-control form-control-sm" :disabled="busy" @change="pendingFiles = [...$event.target.files]" />
          <div class="form-text"><i class="bi bi-lock"></i> {{ t('proposals.documentsHint') }}</div>
        </div>
      </div>
      <div v-if="error" class="alert alert-danger py-1 px-2 small mt-2 mb-0">{{ error }}</div>
      <div class="d-flex justify-content-end gap-2 mt-2">
        <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="busy" @click="editing = null">{{ t('common.cancel') }}</button>
        <button type="button" class="btn btn-sm btn-accent" :disabled="busy" @click="save">{{ busy ? t('common.saving') : t('common.save') }}</button>
      </div>
    </div>

    <p v-if="!o.proposals.length && !editing" class="small text-secondary">{{ t('proposals.none') }}</p>
    <div v-if="o.proposals.length" class="table-responsive">
      <table class="table table-sm small align-middle mb-1">
        <thead>
          <tr>
            <th>{{ t('proposals.version') }}</th>
            <th>{{ t('proposals.price') }}</th>
            <th>{{ t('proposals.quantity') }}</th>
            <th class="text-end">{{ t('proposals.total') }}</th>
            <th>{{ t('proposals.scope') }}</th>
            <th>{{ t('proposals.validUntil') }}</th>
            <th class="text-center"><i class="bi bi-paperclip" :title="t('proposals.documents')" aria-hidden="true"></i><span class="visually-hidden">{{ t('proposals.documents') }}</span></th>
            <th><span class="visually-hidden">{{ t('common.actions') }}</span></th>
          </tr>
        </thead>
        <tbody>
          <template v-for="(p, i) in o.proposals" :key="p.id">
            <tr :class="{ 'text-secondary': i > 0 }">
              <td class="text-nowrap">
                v{{ p.version }}<span v-if="p.receivedOn"> · {{ f.day(p.receivedOn) }}</span>
                <span v-if="i === 0" class="badge text-bg-light border ms-1">{{ t('proposals.current') }}</span>
              </td>
              <td class="text-nowrap">{{ priceText(p, fmt) }}</td>
              <td class="text-nowrap">
                <template v-if="p.total && p.total.quantity !== null">{{ f.num(p.total.quantity, 3) }} {{ unitLabel(p.total.unit) }}<span v-if="p.total.fromReference" class="text-secondary"> ({{ t('proposals.reference') }})</span></template>
                <template v-else>—</template>
              </td>
              <td class="text-end text-nowrap">
                <template v-if="p.total">{{ f.money(p.total.amount, p.total.currency) }}<div v-if="p.total.currency !== 'USD' && p.total.usd !== null" class="text-secondary">{{ f.money(p.total.usd, 'USD') }}</div></template>
                <span v-else class="text-secondary" :title="t('proposals.noTotal')">—</span>
              </td>
              <td>{{ t(`enums.scope.${p.scope}`) }}<div v-if="p.scopeNote" class="text-secondary">{{ p.scopeNote }}</div></td>
              <td class="text-nowrap">{{ p.validUntil ? f.day(p.validUntil) : '—' }}</td>
              <td class="text-center text-nowrap">
                <button
                  type="button"
                  class="btn btn-link btn-sm p-0"
                  :class="{ 'text-secondary': !p.documents.length }"
                  :aria-expanded="String(openDocs.includes(p.id))"
                  :title="t('proposals.documentsCount', { n: p.documents.length }, p.documents.length)"
                  @click="toggleDocs(p)"
                >
                  <i class="bi bi-paperclip"></i><span v-if="p.documents.length">{{ p.documents.length }}</span><span class="visually-hidden">{{ t('proposals.documentsCount', { n: p.documents.length }, p.documents.length) }}</span>
                </button>
              </td>
              <td class="text-end text-nowrap">
                <button type="button" class="btn btn-link btn-sm p-0 me-2" :disabled="busy" :title="t('common.edit')" :aria-label="t('common.edit')" @click="openEdit(p)"><i class="bi bi-pencil"></i></button>
                <button type="button" class="btn btn-link btn-sm p-0 text-danger" :disabled="busy" :title="t('common.delete')" :aria-label="t('common.delete')" @click="remove(p)"><i class="bi bi-trash"></i></button>
              </td>
            </tr>
            <tr v-if="conditions(p)" :class="{ 'text-secondary': i > 0 }">
              <td colspan="8" class="border-top-0 pt-0" style="white-space: pre-wrap">{{ t('proposals.conditions') }}: {{ conditions(p) }}</td>
            </tr>
            <tr v-if="openDocs.includes(p.id)">
              <td colspan="8" class="border-top-0 pt-0">
                <div class="border rounded p-2 bg-light">
                  <ul v-if="p.documents.length" class="list-unstyled mb-2">
                    <li v-for="d in p.documents" :key="d.id" class="d-flex align-items-center gap-2 py-1">
                      <i class="bi bi-file-earmark-text text-secondary" aria-hidden="true"></i>
                      <a :href="d.url" target="_blank" rel="noopener" class="text-break">{{ d.title || d.originalName }}</a>
                      <span class="text-secondary text-nowrap">{{ f.bytes(d.sizeBytes) }} · {{ f.date(d.createdAt) }}</span>
                      <button type="button" class="btn btn-link btn-sm p-0 ms-auto text-danger" :disabled="busy" :title="t('common.delete')" :aria-label="t('proposals.documentDelete', { name: d.originalName })" @click="removeDoc(d)"><i class="bi bi-x-lg"></i></button>
                    </li>
                  </ul>
                  <p v-else class="text-secondary mb-2">{{ t('proposals.documentsNone') }}</p>
                  <label class="btn btn-sm btn-outline-dark mb-0" :class="{ disabled: busy }">
                    <i class="bi bi-upload"></i> {{ t('proposals.documentsAddTo', { n: p.version }) }}
                    <input type="file" multiple class="d-none" :disabled="busy" @change="addDocs(p, $event)" />
                  </label>
                  <span class="text-secondary ms-2"><i class="bi bi-lock"></i> {{ t('proposals.documentsHint') }}</span>
                  <div v-if="docError" class="alert alert-danger py-1 px-2 small mt-2 mb-0">{{ docError }}</div>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
    <p class="small text-secondary mb-0">
      <template v-if="o.reference">{{ t('proposals.referenceNote', { qty: `${f.num(o.reference.quantity, 3)} ${unitLabel(o.reference.unit)}` }) }}</template>
      <template v-else>{{ t('proposals.noReference') }}</template>
      {{ t('proposals.versionsNote') }}
    </p>
  </section>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '../../../composables/useFormat.js'
import { confirmDialog } from '../../../composables/useDialog.js'
import { api } from '../../../services/api.js'
import { intlLocale } from '../../../i18n/locale.js'
import { numberInputValue, parseLocaleNumber } from '../../../utils/format.js'
import { PRICE_TYPES, UNITS, CURRENCIES, PARTIES, priceText, proposalForm, proposalBody } from './proposal.js'

const props = defineProps({ o: { type: Object, required: true } })
const emit = defineEmits(['updated'])
const f = useFormat()
const t = f.t
const { locale } = useI18n()
const intl = computed(() => intlLocale(locale.value))

const editing = ref(null) // 'new' ou a proposta em correção
const busy = ref(false)
const error = ref('')
const invalid = ref([])
const form = reactive(proposalForm(null, String))
// Documentos escolhidos no formulário, enviados depois de gravar a versão; e as versões com a lista aberta.
const pendingFiles = ref([])
const openDocs = ref([])
const docError = ref('')

const unitLabel = (u) => (u ? t(`enums.unit.${u}`) : '')
const fmt = { money: f.money, price: f.price, unit: unitLabel }
const nextVersion = computed(() => (props.o.proposals[0]?.version || 0) + 1)
const referencePlaceholder = computed(() => (props.o.reference ? `${f.num(props.o.reference.quantity, 3)} ${unitLabel(props.o.reference.unit)} (${t('proposals.reference')})` : ''))

// Adiantamento, impostos, frete, retirada e o texto livre, numa linha.
function conditions(p) {
  const parts = []
  if (p.advanceAmount) parts.push(t('proposals.advanceText', { value: f.money(p.advanceAmount, p.currency) }))
  if (p.taxesBy) parts.push(t('proposals.taxesText', { who: t(`enums.party.${p.taxesBy}`) }))
  if (p.freightBy) parts.push(t('proposals.freightText', { who: t(`enums.party.${p.freightBy}`) }))
  if (p.pickupTerm) parts.push(t('proposals.pickupText', { term: p.pickupTerm }))
  if (p.terms) parts.push(p.terms)
  return parts.join(' · ')
}

const toInput = (n) => numberInputValue(n, intl.value)
// A versão seguinte parte da que vale (o comum é a empresa só mudar o preço); sem nenhuma, do formulário vazio.
function openNew() {
  const base = props.o.proposals[0]
  Object.assign(form, proposalForm(base ? { ...base, receivedOn: null, validUntil: null } : null, toInput))
  if (!base) form.receivedOn = new Date().toISOString().slice(0, 10)
  invalid.value = []
  error.value = ''
  pendingFiles.value = []
  editing.value = 'new'
}
function openEdit(p) {
  Object.assign(form, proposalForm(p, toInput))
  invalid.value = []
  error.value = ''
  pendingFiles.value = []
  editing.value = p
}

async function run(call) {
  busy.value = true
  error.value = ''
  try {
    emit('updated', await call())
    return true
  } catch (err) {
    error.value = f.errorMessage(err)
    return false
  } finally {
    busy.value = false
  }
}

async function save() {
  const { body, invalid: bad } = proposalBody(form, (s) => parseLocaleNumber(s, intl.value))
  invalid.value = bad || []
  if (bad) return
  const target = editing.value
  const files = pendingFiles.value
  let saved = null
  const ok = await run(async () => {
    saved = await (target === 'new' ? api.createProposal(props.o.id, body) : api.updateProposal(target.id, body))
    return saved
  })
  if (!ok) return
  // A versão gravada: a nova é a primeira (ordem da maior para a menor).
  const version = target === 'new' ? saved.proposals[0] : saved.proposals.find((p) => p.id === target.id)
  if (files.length && version) {
    // Se o envio falhar, a versão já existe: o formulário passa a corrigi-la (salvar de novo não cria outra).
    const sent = await run(() => api.uploadProposalDocuments(version.id, files))
    if (!sent) {
      editing.value = version
      return
    }
    if (!openDocs.value.includes(version.id)) openDocs.value = [...openDocs.value, version.id]
  }
  pendingFiles.value = []
  editing.value = null
}

function toggleDocs(p) {
  docError.value = ''
  openDocs.value = openDocs.value.includes(p.id) ? openDocs.value.filter((id) => id !== p.id) : [...openDocs.value, p.id]
}

async function docsCall(call) {
  busy.value = true
  docError.value = ''
  try {
    emit('updated', await call())
  } catch (err) {
    docError.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}

async function addDocs(p, e) {
  const files = [...e.target.files]
  e.target.value = ''
  if (files.length) await docsCall(() => api.uploadProposalDocuments(p.id, files))
}

async function removeDoc(d) {
  const ok = await confirmDialog({ title: t('proposals.documentDeleteTitle'), message: t('proposals.documentDeleteConfirm', { name: d.title || d.originalName }), confirmLabel: t('common.delete') })
  if (!ok) return
  await docsCall(async () => {
    await api.deleteAttachment(d.id)
    return api.opportunity(props.o.id)
  })
}

async function remove(p) {
  const message = p.documents.length ? `${t('proposals.deleteConfirm', { n: p.version })} ${t('proposals.deleteWithDocuments', { n: p.documents.length }, p.documents.length)}` : t('proposals.deleteConfirm', { n: p.version })
  const ok = await confirmDialog({ title: t('proposals.deleteTitle'), message, confirmLabel: t('common.delete') })
  if (ok) await run(() => api.deleteProposal(p.id))
}
</script>
