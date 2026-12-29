<template>
  <!-- Proposta que vale (a última versão) numa lista: o total estimado na moeda dela, ou o preço por unidade quando
       não há quantidade para o total, e a versão. Só a equipe vê. -->
  <span v-if="proposal" class="text-nowrap">
    {{ proposal.total ? f.money(proposal.total.amount, proposal.total.currency) : priceText(proposal, fmt) }}
    <span class="text-secondary">· v{{ proposal.version }}</span>
  </span>
</template>

<script setup>
import { useFormat } from '../../../composables/useFormat.js'
import { priceText } from './proposal.js'

defineProps({ proposal: { type: Object, default: null } })
const f = useFormat()
const fmt = { money: f.money, price: f.price, unit: (u) => f.t(`enums.unit.${u}`) }
</script>
