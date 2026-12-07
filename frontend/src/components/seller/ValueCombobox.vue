<template>
  <!-- Campo de lista que aceita valor novo ("Editar lote", decisão de 2026-12-07): ao digitar, a lista filtra os valores
       que já existem (com quantos lotes usam cada um) e, se nenhum é igual, oferece "Usar novo valor". Valor igual a um
       existente sem maiúsculas ou acentos é gravado com a grafia existente (aviso embaixo). Ao entrar no campo, a lista
       mostra todos os valores, com o atual marcado; ↑ ↓ Enter escolhem; Esc fecha só a lista. -->
  <div class="mr-combo">
    <div class="position-relative">
      <div class="mr-combo-field">
        <input
          :id="id"
          ref="input"
          :value="modelValue"
          type="text"
          class="form-control"
          :class="{ 'has-badge': status.state === 'new' }"
          role="combobox"
          :aria-expanded="open"
          :aria-controls="listId"
          :aria-activedescendant="open && active >= 0 ? `${listId}-${active}` : undefined"
          aria-autocomplete="list"
          :maxlength="maxlength"
          autocomplete="off"
          @input="onInput"
          @focus="show"
          @click="show"
          @blur="open = false"
          @keydown="onKey"
        />
        <div class="mr-combo-actions">
          <span v-if="status.state === 'new'" class="mr-combo-new">{{ t('lots.valueNewBadge') }}</span>
          <button v-if="modelValue" type="button" class="mr-combo-btn" :title="t('lots.valueClear')" :aria-label="t('lots.valueClear')" @mousedown.prevent @click="clear">
            <i class="bi bi-x-lg"></i>
          </button>
          <button type="button" class="mr-combo-btn mr-combo-toggle" :class="{ open }" tabindex="-1" aria-hidden="true" @mousedown.prevent @click="toggle">
            <i class="bi bi-chevron-down"></i>
          </button>
        </div>
      </div>
      <ul v-if="open && entries.length" :id="listId" ref="list" class="mr-combo-list list-unstyled shadow-sm" role="listbox">
        <li
          v-for="(e, i) in entries"
          :id="`${listId}-${i}`"
          :key="e.key"
          role="option"
          :aria-selected="e.value === modelValue"
          :class="['mr-combo-item', { active: i === active, current: !e.create && e.value === modelValue, 'mr-combo-create': e.create }]"
          @mousedown.prevent="choose(e.value)"
          @mousemove="active = i"
        >
          <template v-if="e.create">
            <i class="bi bi-plus-lg"></i>
            {{ t('lots.valueUseNew', { value: e.value }) }}
          </template>
          <template v-else>
            <span class="text-truncate">{{ e.value }}</span>
            <span v-if="e.count" class="small text-secondary text-nowrap">{{ t('lots.valueLotCount', { n: e.count }, e.count) }}</span>
          </template>
        </li>
      </ul>
    </div>
    <div v-if="status.state === 'new'" class="small text-secondary mt-1">{{ t('lots.valueNewHint') }}</div>
    <div v-else-if="status.state === 'respelled'" class="small text-secondary mt-1">
      {{ t('lots.valueRespelled', { value: status.match }) }}
      <button type="button" class="btn btn-link btn-sm p-0 align-baseline ms-1" @click="choose(status.match)">{{ t('lots.valueUseExisting') }}</button>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { filterOptions, valueState } from '../../utils/value-options.js'

let seq = 0

const props = defineProps({
  modelValue: { type: String, default: '' },
  // [{ value, count }]
  options: { type: Array, default: () => [] },
  id: { type: String, default: undefined },
  maxlength: { type: Number, default: 200 }
})
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()
const input = ref(null)
const list = ref(null)
const open = ref(false)
const active = ref(-1)
// Só filtra depois que o usuário digita: ao entrar no campo, mostra todos os valores.
const typed = ref(false)
const listId = `mr-combo-${++seq}`

const status = computed(() => valueState(props.options, props.modelValue))

// Opções filtradas pelo texto e, no fim, "Usar novo valor" quando nenhuma é igual (nem sem maiúsculas ou acentos).
const entries = computed(() => {
  const text = typed.value ? props.modelValue : ''
  const items = filterOptions(props.options, text, typed.value ? 50 : 500).map((o) => ({ key: `v:${o.value}`, value: o.value, count: o.count }))
  if (status.value.state === 'new') items.push({ key: 'create', value: status.value.value, create: true })
  return items
})

// Abre com o valor atual marcado e à vista. Com um valor que não existe (novo ou outra grafia), já abre filtrado por ele.
function show() {
  if (open.value) return
  typed.value = status.value.state === 'new' || status.value.state === 'respelled'
  open.value = true
  active.value = entries.value.findIndex((e) => !e.create && e.value === props.modelValue)
  nextTick(scrollToActive)
}

function scrollToActive() {
  if (active.value >= 0) list.value?.children[active.value]?.scrollIntoView({ block: 'nearest' })
}

function onInput(e) {
  emit('update:modelValue', e.target.value)
  typed.value = true
  open.value = true
  active.value = -1
}

function toggle() {
  if (open.value) open.value = false
  else {
    input.value?.focus()
    show()
  }
}

// Limpa e deixa a lista aberta, com todos os valores, para escolher outro.
function clear() {
  emit('update:modelValue', '')
  input.value?.focus()
  // Depois do focus: show() ainda vê o valor antigo (a prop só muda na próxima renderização).
  typed.value = false
  active.value = -1
  open.value = true
}

function choose(value) {
  emit('update:modelValue', value)
  open.value = false
  active.value = -1
}

function onKey(e) {
  const n = entries.value.length
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    if (!open.value) return show()
    if (!n) return
    active.value = e.key === 'ArrowDown' ? (active.value + 1) % n : (active.value - 1 + n) % n
    nextTick(scrollToActive)
  } else if (e.key === 'Enter' && open.value && active.value >= 0 && active.value < n) {
    e.preventDefault()
    choose(entries.value[active.value].value)
  } else if (e.key === 'Escape' && open.value) {
    e.stopPropagation()
    open.value = false
  }
}
</script>

<style scoped>
.mr-combo-list {
  position: absolute;
  z-index: 1060;
  left: 0;
  right: 0;
  top: calc(100% + 2px);
  max-height: 16rem;
  overflow-y: auto;
  margin: 0;
  padding: 0.25rem 0;
  background: var(--bs-body-bg);
  border: 1px solid var(--bs-border-color);
  border-radius: var(--bs-border-radius);
}
.mr-combo-item {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.35rem 0.75rem;
  cursor: pointer;
}
.mr-combo-item.current {
  font-weight: 600;
}
.mr-combo-item.active {
  background: var(--bs-secondary-bg);
}
.mr-combo-create {
  border-top: 1px solid var(--bs-border-color-translucent);
  color: var(--mr-accent-dark);
  font-weight: 500;
  justify-content: flex-start;
}
/* Selo, limpar e seta ficam dentro do campo, à direita. */
.mr-combo-field {
  position: relative;
}
.mr-combo-field .form-control {
  padding-right: 4.25rem;
}
.mr-combo-field .form-control.has-badge {
  padding-right: 7.5rem;
}
.mr-combo-actions {
  position: absolute;
  top: 0;
  bottom: 0;
  right: 0.4rem;
  display: flex;
  align-items: center;
  gap: 0.15rem;
  pointer-events: none;
}
.mr-combo-actions > * {
  pointer-events: auto;
}
.mr-combo-new {
  margin-right: 0.25rem;
  padding: 0.1rem 0.55rem;
  border-radius: 1rem;
  background: #fdf5e8;
  border: 1px solid var(--mr-accent);
  color: var(--mr-accent-dark);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  line-height: 1.4;
}
.mr-combo-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--bs-secondary-color);
  font-size: 0.8rem;
  transition:
    background-color 0.15s,
    color 0.15s,
    transform 0.15s;
}
.mr-combo-btn:hover {
  background: var(--bs-secondary-bg);
  color: var(--bs-body-color);
}
.mr-combo-toggle i {
  display: inline-block;
  transition: transform 0.15s;
}
.mr-combo-toggle.open i {
  transform: rotate(180deg);
}
</style>
