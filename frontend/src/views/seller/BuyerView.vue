<template>
  <!-- Página da empresa compradora (2026-12-20): dados, os pacotes em que ela está (com a etapa em cada um) e os links. -->
  <div v-if="error && !company" class="alert alert-danger">{{ error }}</div>
  <p v-else-if="!company" class="text-secondary">{{ t('common.loading') }}</p>
  <div v-else>
    <nav class="small mb-2">
      <RouterLink :to="{ name: 'seller-buyers' }"><i class="bi bi-arrow-left"></i> {{ t('buyers.title') }}</RouterLink>
    </nav>
    <div class="d-flex flex-wrap align-items-start gap-2 mb-3">
      <div class="flex-grow-1">
        <div class="mr-number small">{{ [company.kind, company.origin].filter(Boolean).join(' · ') || t('buyers.company') }}</div>
        <h1 class="h4 mb-1">{{ company.name }}</h1>
        <span class="small text-secondary">
          {{ t('buyers.fields.nda') }}: {{ t(`enums.nda.${company.ndaStatus}`) }}<template v-if="company.ndaDate"> ({{ f.day(company.ndaDate) }})</template> · {{ t('buyers.ndaAllPackages') }}
        </span>
      </div>
      <button class="btn btn-sm btn-accent" @click="editing = true"><i class="bi bi-pencil"></i> {{ t('common.edit') }}</button>
      <button v-if="!company.opportunities.length && !company.links.length" class="btn btn-sm btn-outline-danger" @click="remove">{{ t('common.delete') }}</button>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <section class="mr-card p-3 mb-4" style="max-width: 860px">
      <dl class="mr-details mb-0">
        <dt>{{ t('buyers.fields.contactName') }}</dt>
        <dd>{{ company.contactName || '—' }}</dd>
        <dt>{{ t('buyers.fields.email') }}</dt>
        <dd>{{ company.email || '—' }}</dd>
        <dt>{{ t('buyers.fields.phone') }}</dt>
        <dd>{{ company.phone || '—' }}</dd>
        <dt>{{ t('buyers.fields.notes') }}</dt>
        <dd style="white-space: pre-line">{{ company.notes || '—' }}</dd>
      </dl>
    </section>

    <h2 class="h6">{{ t('buyers.packagesInFunnel') }} <span class="badge text-bg-light border">{{ company.opportunities.length }}</span></h2>
    <p v-if="!company.opportunities.length" class="small text-secondary">{{ t('buyers.notInFunnel') }}</p>
    <div v-else class="mr-table-card mb-4">
      <div class="table-responsive">
        <table class="table align-middle mb-0 mr-table mr-table--clickable">
          <thead>
            <tr>
              <th>{{ t('buyers.package') }}</th>
              <th>{{ t('buyers.stage') }}</th>
              <th>{{ t('proposals.column') }}</th>
              <th>{{ t('buyers.lastContact') }}</th>
              <th>{{ t('buyers.nextStep') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="o in company.opportunities" :key="o.id" :class="{ 'mr-rec-row': o.recommendation }" @click="Object.assign(opp, { show: true, id: o.id })">
              <td>
                <div v-if="o.recommendation" class="mb-1"><RecommendedBadge :recommendation="o.recommendation" /></div>
                <span class="mr-number fw-normal me-2">{{ o.package.number }}</span>{{ o.package.name }}
                <RouterLink class="small ms-2" :to="{ name: 'seller-package', params: { id: o.package.id }, query: { tab: 'buyers' } }" @click.stop>{{ t('buyers.openPackage') }}</RouterLink>
              </td>
              <td><StageBadge :stage="o.stage" /> <DealBadges :contract="o.contract" /></td>
              <td class="small"><ProposalCell :proposal="o.proposal" /></td>
              <td class="small text-nowrap">{{ o.lastContactOn ? f.day(o.lastContactOn) : '' }}</td>
              <td class="small">{{ o.nextStep }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <h2 class="h6">{{ t('buyers.links') }}</h2>
    <AccessLinksPanel :company="company" @changed="load" />

    <CompanyFormModal v-model:show="editing" :company="company" @saved="load" />
    <OpportunityModal v-model:show="opp.show" :opportunity-id="opp.id" @changed="load" />
  </div>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useFormat } from '../../composables/useFormat.js'
import { confirmDialog } from '../../composables/useDialog.js'
import { api } from '../../services/api.js'
import StageBadge from '../../components/seller/buyers/StageBadge.vue'
import ProposalCell from '../../components/seller/buyers/ProposalCell.vue'
import DealBadges from '../../components/seller/buyers/DealBadges.vue'
import RecommendedBadge from '../../components/seller/buyers/RecommendedBadge.vue'
import CompanyFormModal from '../../components/seller/buyers/CompanyFormModal.vue'
import OpportunityModal from '../../components/seller/buyers/OpportunityModal.vue'
import AccessLinksPanel from '../../components/seller/AccessLinksPanel.vue'

const f = useFormat()
const t = f.t
const route = useRoute()
const router = useRouter()
const company = ref(null)
const error = ref('')
const editing = ref(false)
const opp = reactive({ show: false, id: null })

async function load() {
  error.value = ''
  try {
    company.value = await api.buyer(route.params.id)
  } catch (err) {
    error.value = f.errorMessage(err)
  }
}

async function remove() {
  const ok = await confirmDialog({ title: t('buyers.deleteCompany'), message: t('buyers.deleteCompanyConfirm', { name: company.value.name }), confirmLabel: t('common.delete') })
  if (!ok) return
  try {
    await api.deleteBuyer(company.value.id)
    router.replace({ name: 'seller-buyers' })
  } catch (err) {
    error.value = f.errorMessage(err)
  }
}

watch(() => route.params.id, load, { immediate: true })
</script>
