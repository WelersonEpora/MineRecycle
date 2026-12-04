<template>
  <!-- Campo de TAGs (ESP-10): chips + texto livre com as sugestões (valores esperados e TAGs já usadas). Enter, vírgula
       ou sair do campo acrescentam; Backspace com o campo vazio tira a última. -->
  <div class="mr-tags form-control form-control-sm" :class="{ disabled }" @click="input?.focus()">
    <span v-for="(tag, i) in list" :key="normalizeTag(tag)" class="mr-tag">
      {{ tag }}
      <button v-if="!disabled" type="button" class="btn-close" :aria-label="t('attachments.removeTag', { tag })" @click.stop="removeAt(i)"></button>
    </span>
    <input
      :id="id"
      ref="input"
      v-model="text"
      :list="listId"
      :disabled="disabled || list.length >= MAX_TAGS"
      :placeholder="list.length ? '' : placeholder || t('attachments.tagsPlaceholder')"
      maxlength="60"
      autocomplete="off"
      @keydown="onKey"
      @input="onInput"
      @blur="commit"
    />
    <datalist :id="listId">
      <option v-for="s in available" :key="s" :value="s"></option>
    </datalist>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { normalizeTag } from '../../utils/file-filter.js'

const MAX_TAGS = 20
let seq = 0

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  suggestions: { type: Array, default: () => [] },
  id: { type: String, default: undefined },
  placeholder: { type: String, default: '' },
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()
const input = ref(null)
const text = ref('')
const listId = `mr-tags-${++seq}`

// Cópia local: várias TAGs no mesmo instante (ex.: "a, b") se somam antes de o pai devolver o valor novo.
const list = ref([...props.modelValue])
watch(
  () => props.modelValue,
  (v) => (list.value = [...v])
)
const chosen = computed(() => new Set(list.value.map(normalizeTag)))
const available = computed(() => props.suggestions.filter((s) => !chosen.value.has(normalizeTag(s))))

function add(raw) {
  const tag = String(raw || '').replace(/\s+/g, ' ').trim()
  text.value = ''
  if (!tag || chosen.value.has(normalizeTag(tag)) || list.value.length >= MAX_TAGS) return
  list.value = [...list.value, tag]
  emit('update:modelValue', list.value)
}

function commit() {
  for (const part of text.value.split(',')) add(part)
}

function removeAt(i) {
  list.value = list.value.filter((_, k) => k !== i)
  emit('update:modelValue', list.value)
}

function onKey(e) {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault()
    commit()
  } else if (e.key === 'Backspace' && !text.value && list.value.length) {
    removeAt(list.value.length - 1)
  }
}

// Escolha na lista de sugestões: entra direto como TAG.
function onInput(e) {
  if (e.inputType && e.inputType !== 'insertReplacementText') return
  // Lê do próprio campo: o v-model pode ainda não ter atualizado `text` neste evento.
  const value = e.target.value
  if (props.suggestions.includes(value)) add(value)
}
</script>

<style scoped>
.mr-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
  min-height: calc(1.5em + 0.5rem + 2px);
  cursor: text;
}
.mr-tags.disabled {
  background: var(--bs-secondary-bg);
}
.mr-tags input {
  flex: 1 1 6rem;
  min-width: 6rem;
  border: 0;
  outline: 0;
  padding: 0;
  background: transparent;
  font-size: inherit;
}
.mr-tag {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.05rem 0.4rem;
  border-radius: 1rem;
  background: #fdf5e8;
  border: 1px solid var(--mr-accent);
  font-size: 0.8rem;
  line-height: 1.4;
}
.mr-tag .btn-close {
  width: 0.5rem;
  height: 0.5rem;
  padding: 0.1rem;
  background-size: 0.5rem;
}
</style>
