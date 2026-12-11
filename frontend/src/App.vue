<template>
  <!-- Homologação (APP_ENV=hml no .env do servidor): faixa fixa no topo, para ninguém confundir com a produção. -->
  <div v-if="isHml" class="mr-env-banner" role="status">{{ t('app.hmlBanner') }}</div>
  <AppTopbar />
  <main class="container-xl py-4">
    <RouterView />
  </main>
  <footer class="mr-footer small text-secondary">
    <div class="container-xl mr-footer-inner">
      <!-- ESP-14 (2026-12-11): saiu o bloco da direita ("Asset sale of" + logo da Horizonte); fica só este texto. -->
      <span>MineRecycle · {{ t('app.tagline') }}</span>
    </div>
  </footer>
  <AppDialogs />
</template>

<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from './services/api.js'
import AppTopbar from './components/AppTopbar.vue'
import AppDialogs from './components/AppDialogs.vue'

const { t } = useI18n()
const isHml = ref(false)
api
  .environment()
  .then((r) => (isHml.value = r?.environment === 'hml'))
  .catch(() => {})
</script>
