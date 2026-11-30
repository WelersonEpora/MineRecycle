<template>
  <!-- Contato público (2026-11-26): aparece na página dos pacotes de que você é responsável. -->
  <section class="mr-card p-3 mb-4" style="max-width: 480px">
    <h2 class="h6 mb-1">{{ t('account.contactTitle') }}</h2>
    <p class="small text-secondary">{{ t('account.contactHelp') }}</p>
    <form @submit.prevent="saveContact">
      <div class="mb-3">
        <label class="form-label small" for="mr-my-email">{{ t('account.contactEmail') }}</label>
        <input id="mr-my-email" v-model="contact.email" type="email" class="form-control" maxlength="255" autocomplete="email" />
        <div class="form-text">{{ t('account.contactEmailHint') }}</div>
      </div>
      <div class="mb-3">
        <label class="form-label small" for="mr-my-whatsapp">{{ t('account.contactWhatsapp') }}</label>
        <input id="mr-my-whatsapp" v-model="contact.whatsapp" type="tel" class="form-control" maxlength="40" placeholder="+55 11 98765-4321" />
        <div class="form-text">{{ t('contact.whatsappHint') }}</div>
      </div>
      <div v-if="contact.error" class="alert alert-danger py-2 small">{{ contact.error }}</div>
      <button class="btn btn-accent btn-sm" :disabled="contact.busy">{{ t('common.save') }}</button>
    </form>
  </section>

  <section class="mr-card p-3" style="max-width: 480px">
    <h2 class="h6 mb-3">{{ t('account.changePassword') }}</h2>
    <form @submit.prevent="save">
      <div class="mb-3">
        <label class="form-label small" for="mr-cur">{{ t('account.currentPassword') }}</label>
        <input id="mr-cur" v-model="current" type="password" class="form-control" autocomplete="current-password" required />
      </div>
      <div class="mb-3">
        <label class="form-label small" for="mr-new">{{ t('account.newPassword') }}</label>
        <input id="mr-new" v-model="next" type="password" class="form-control" autocomplete="new-password" minlength="9" required />
        <div class="form-text">{{ t('users.passwordHint') }}</div>
      </div>
      <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
      <div v-if="done" class="alert alert-success py-2 small">{{ t('account.changed') }}</div>
      <button class="btn btn-accent btn-sm" :disabled="busy">{{ t('common.save') }}</button>
    </form>
  </section>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useFormat } from '../../composables/useFormat.js'
import { api } from '../../services/api.js'
import { notify } from '../../composables/useDialog.js'

const f = useFormat()
const t = f.t
const current = ref('')
const next = ref('')
const error = ref('')
const done = ref(false)
const busy = ref(false)
const contact = reactive({ email: '', whatsapp: '', error: '', busy: false })

function fillContact(u) {
  Object.assign(contact, { email: u.contactEmail || '', whatsapp: u.contactWhatsapp ? `+${u.contactWhatsapp}` : '' })
}

onMounted(async () => {
  try {
    fillContact(await api.myAccount())
  } catch (err) {
    contact.error = f.errorMessage(err)
  }
})

async function saveContact() {
  contact.busy = true
  contact.error = ''
  try {
    fillContact(await api.setMyContact({ contactEmail: contact.email, contactWhatsapp: contact.whatsapp }))
    notify(t('account.contactSaved'))
  } catch (err) {
    contact.error = f.errorMessage(err)
  } finally {
    contact.busy = false
  }
}

async function save() {
  busy.value = true
  error.value = ''
  done.value = false
  try {
    await api.changePassword(current.value, next.value)
    current.value = ''
    next.value = ''
    done.value = true
  } catch (err) {
    error.value = f.errorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>
