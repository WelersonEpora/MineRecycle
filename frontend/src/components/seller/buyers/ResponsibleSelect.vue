<template>
  <!-- Filtro de responsável do Painel de vendas e de "Empresas nos pacotes": o rótulo vai dentro da opção
       ("Responsável: Todos"), para o campo se explicar sozinho. -->
  <select :value="modelValue" class="form-select form-select-sm w-auto" :aria-label="t('seller.fields.responsible')" @change="emit('update:modelValue', $event.target.value)">
    <option value="">{{ t('seller.fields.responsible') }}: {{ t('filters.all') }}</option>
    <option value="me">{{ t('seller.responsibleMine') }}</option>
    <option value="none">{{ t('seller.fields.responsibleNone') }}</option>
    <option v-for="u in people" :key="u.id" :value="u.id">{{ u.name }}</option>
  </select>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

defineProps({ modelValue: { type: String, default: '' }, people: { type: Array, default: () => [] } })
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()
</script>
