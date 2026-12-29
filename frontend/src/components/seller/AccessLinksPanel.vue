<template>
  <div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <DataTableCard :paginated="false" :loading="loading" :empty="!links.length" :empty-text="t('links.empty')" refreshable @refresh="load">
      <template #filters>
        <span v-if="packageId && !packageShareable" class="small text-secondary">{{ t('links.noEligible') }}</span>
        <button class="btn btn-accent btn-sm ms-auto" :disabled="packageId && !packageShareable" @click="openCreate">
          <i class="bi bi-link-45deg"></i> {{ packageId ? t('links.newForPackage') : t('links.new') }}
        </button>
      </template>
      <template #head>
          <tr>
            <th>{{ t('links.label') }}</th>
            <th>{{ t('links.packages') }}</th>
            <th>{{ t('links.expiresAt') }}</th>
            <th>{{ t('links.state') }}</th>
            <th class="mr-num">{{ t('links.accesses') }}</th>
            <th>{{ t('links.lastAccess') }}</th>
            <th></th>
          </tr>
      </template>
          <tr v-for="l in links" :key="l.id">
            <td>
              <div class="fw-medium">{{ l.label }}</div>
              <div class="small text-secondary">
                <RouterLink v-if="l.company && !company" :to="{ name: 'seller-buyer', params: { id: l.company.id } }" class="me-1"><i class="bi bi-building"></i> {{ l.company.name }}</RouterLink>
                {{ l.buyerEmail }}<span v-if="l.createdBy"> · {{ t('links.createdBy', { name: l.createdBy.name }) }}</span>
              </div>
            </td>
            <td class="small">
              <span v-for="p in l.packages" :key="p.id" class="badge text-bg-light border me-1">{{ p.name }}</span>
            </td>
            <td class="small text-nowrap">{{ f.dateTime(l.expiresAt) }}</td>
            <td>
              <span class="badge" :class="{ 'text-bg-success': l.state === 'valid', 'text-bg-secondary': l.state === 'expired', 'text-bg-danger': l.state === 'revoked' }">
                {{ t(`enums.linkState.${l.state}`) }}
              </span>
            </td>
            <td class="mr-num">{{ l.accessCount }}</td>
            <td class="small text-nowrap">{{ f.dateTime(l.lastAccessAt) }}</td>
            <td class="text-end text-nowrap">
              <button class="btn btn-sm btn-link" :title="t('links.logs')" @click="openLogs(l)"><i class="bi bi-list-ul"></i></button>
              <button v-if="l.state !== 'revoked'" class="btn btn-sm btn-link" :title="t('common.edit')" @click="openEdit(l)"><i class="bi bi-pencil"></i></button>
              <button v-if="l.state === 'valid'" class="btn btn-sm btn-link text-danger" :title="t('links.revoke')" @click="revoke(l)"><i class="bi bi-x-octagon"></i></button>
            </td>
          </tr>
    </DataTableCard>

    <!-- Criar / editar -->
    <ModalDialog v-model:show="form.show" :title="form.id ? t('links.edit') : t('links.new')" size="lg">
      <div class="row g-3">
        <div v-if="!company" class="col-12">
          <label class="form-label small" for="mr-link-company">{{ t('buyers.company') }} <span class="text-secondary">({{ t('common.optional') }})</span></label>
          <select id="mr-link-company" v-model="form.companyId" class="form-select" @change="companyPicked">
            <option value="">{{ t('links.noCompany') }}</option>
            <option v-for="c in companies" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
          <div class="form-text">{{ t('links.companyHint') }}</div>
        </div>
        <div class="col-md-6">
          <label class="form-label small">{{ t('links.label') }}</label>
          <input v-model="form.label" class="form-control" maxlength="200" />
        </div>
        <div class="col-md-6">
          <label class="form-label small">{{ t('links.buyerEmail') }} <span class="text-secondary">({{ t('common.optional') }})</span></label>
          <input v-model="form.buyerEmail" type="email" class="form-control" maxlength="255" />
        </div>
        <div class="col-md-4">
          <label class="form-label small">{{ t('links.expiresAt') }}</label>
          <input v-model="form.expiresDate" type="date" class="form-control" :min="minDate" :max="maxDate" />
        </div>
        <div class="col-md-8">
          <label class="form-label small">{{ t('links.note') }} <span class="text-secondary">({{ t('common.optional') }})</span></label>
          <input v-model="form.note" class="form-control" maxlength="4000" />
        </div>
        <div class="col-12">
          <label class="form-label small">{{ t('links.packages') }}</label>
          <div class="border rounded p-2" style="max-height: 260px; overflow-y: auto">
            <div v-for="p in shareable" :key="p.id" class="form-check">
              <input :id="`mr-lp-${p.id}`" v-model="form.packageIds" class="form-check-input" type="checkbox" :value="p.id" />
              <label class="form-check-label small" :for="`mr-lp-${p.id}`">
                {{ p.name }} <StatusBadge :status="p.status" />
              </label>
            </div>
          </div>
          <div class="form-text">{{ t('links.noEligible') }}</div>
        </div>
      </div>
      <div v-if="form.error" class="alert alert-danger py-2 small mt-3 mb-0">{{ form.error }}</div>
      <template #footer>
        <button class="btn btn-outline-secondary btn-sm" @click="form.show = false">{{ t('common.cancel') }}</button>
        <button class="btn btn-accent btn-sm" :disabled="form.busy" @click="save">{{ form.id ? t('common.save') : t('common.create') }}</button>
      </template>
    </ModalDialog>

    <!-- URL do link recém-criado: aparece uma vez -->
    <ModalDialog v-model:show="created.show" :title="t('links.createdTitle')">
      <p class="small">{{ t('links.createdInfo') }}</p>
      <div class="input-group">
        <input class="form-control mr-mono" :value="created.url" readonly @focus="$event.target.select()" />
        <button class="btn btn-accent" @click="copy">{{ created.copied ? t('common.copied') : t('common.copy') }}</button>
      </div>
    </ModalDialog>

    <!-- Registro de acessos -->
    <ModalDialog v-model:show="logs.show" :title="`${t('links.logs')} · ${logs.label}`" size="lg">
      <p v-if="!logs.items.length" class="text-secondary small">{{ t('links.noLogs') }}</p>
      <div v-else class="table-responsive" style="max-height: 60vh">
        <table class="table table-sm small mb-0">
          <thead class="table-light">
            <tr>
              <th>{{ t('links.when') }}</th>
              <th>{{ t('links.what') }}</th>
              <th>{{ t('links.from') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in logs.items" :key="e.id">
              <td class="text-nowrap">{{ f.dateTime(e.at) }}</td>
              <td>
                {{ t(`enums.action.${e.action}`) }}
                <span v-if="e.package" class="text-secondary">· {{ e.package.name }}</span>
                <span v-if="e.attachment" class="text-secondary">· {{ e.attachment.title }}</span>
              </td>
              <td class="text-secondary text-truncate" style="max-width: 260px" :title="e.userAgent">{{ e.ip }} · {{ e.userAgent }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </ModalDialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useFormat } from '../../composables/useFormat.js'
import { confirmDialog } from '../../composables/useDialog.js'
import { api } from '../../services/api.js'
import { dateInputValue, endOfDayIso } from '../../utils/format.js'
import DataTableCard from '../table/DataTableCard.vue'
import ModalDialog from '../ModalDialog.vue'
import StatusBadge from '../StatusBadge.vue'

const props = defineProps({
  packageId: { type: String, default: null },
  packageStatus: { type: String, default: null },
  // Página da empresa (2026-12-20): só os links dela, e o link novo já nasce dela.
  company: { type: Object, default: null }
})
const emit = defineEmits(['changed'])
const f = useFormat()
const t = f.t

// Fora do link do comprador (BUYER_HIDDEN_STATUSES no backend).
const HIDDEN = ['draft', 'inactive']
const links = ref([])
const packages = ref([])
const loading = ref(true)
const error = ref('')
const form = reactive({ show: false, id: null, companyId: '', label: '', buyerEmail: '', note: '', expiresDate: '', packageIds: [], error: '', busy: false })
const companies = ref([])
const created = reactive({ show: false, url: '', copied: false })
const logs = reactive({ show: false, label: '', items: [] })

const minDate = dateInputValue(1)
const maxDate = dateInputValue(364)
const shareable = computed(() => packages.value.filter((p) => !HIDDEN.includes(p.status)))
const packageShareable = computed(() => !HIDDEN.includes(props.packageStatus))

async function load() {
  loading.value = true
  try {
    links.value = await api.accessLinks(props.company ? { companyId: props.company.id } : props.packageId ? { packageId: props.packageId } : {})
    packages.value = await api.sellerPackages()
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    loading.value = false
  }
}

// Empresas para o campo do formulário (fora da página da empresa).
async function loadCompanies() {
  if (props.company) return
  try {
    companies.value = await api.buyers()
  } catch {
    companies.value = []
  }
}

// Escolher a empresa preenche nome e e-mail vazios com os dela.
function companyPicked() {
  const c = companies.value.find((x) => x.id === form.companyId)
  if (!c) return
  if (!form.label) form.label = c.name
  if (!form.buyerEmail && c.email) form.buyerEmail = c.email
}

function openCreate() {
  loadCompanies()
  Object.assign(form, {
    show: true,
    id: null,
    companyId: props.company?.id || '',
    label: props.company?.name || '',
    buyerEmail: props.company?.email || '',
    note: '',
    expiresDate: dateInputValue(30),
    packageIds: props.packageId ? [props.packageId] : [],
    error: ''
  })
}

function openEdit(l) {
  loadCompanies()
  const d = new Date(l.expiresAt)
  const pad = (x) => String(x).padStart(2, '0')
  Object.assign(form, {
    show: true,
    id: l.id,
    companyId: l.company?.id || '',
    label: l.label,
    buyerEmail: l.buyerEmail || '',
    note: l.note || '',
    expiresDate: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    packageIds: l.packages.map((p) => p.id),
    error: ''
  })
}

async function save() {
  form.busy = true
  form.error = ''
  const body = {
    label: form.label,
    buyerEmail: form.buyerEmail,
    note: form.note,
    expiresAt: endOfDayIso(form.expiresDate),
    packageIds: form.packageIds,
    companyId: form.companyId || null
  }
  try {
    if (form.id) {
      await api.updateAccessLink(form.id, body)
    } else {
      const r = await api.createAccessLink(body)
      Object.assign(created, { show: true, url: r.url, copied: false })
    }
    form.show = false
    await load()
    emit('changed')
  } catch (err) {
    form.error = f.errorMessage(err)
  } finally {
    form.busy = false
  }
}

async function revoke(l) {
  const ok = await confirmDialog({ title: t('links.revokeTitle'), message: t('links.revokeConfirm', { label: l.label }), confirmLabel: t('links.revoke') })
  if (!ok) return
  try {
    await api.revokeAccessLink(l.id)
    await load()
  } catch (err) {
    error.value = f.errorMessage(err)
  }
}

async function openLogs(l) {
  Object.assign(logs, { show: true, label: l.label, items: [] })
  logs.items = await api.accessLinkLogs(l.id)
}

async function copy() {
  try {
    await navigator.clipboard.writeText(created.url)
    created.copied = true
  } catch (_err) {
    created.copied = false
  }
}

onMounted(load)
</script>
