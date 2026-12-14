import { notify } from '../composables/useDialog.js'

// Resultado lote a lote da inclusão ou retirada de lotes de um pacote (ESP-12, 2026-12-11): quantos mudaram e, se
// algum não mudou, o motivo agrupado ("Já estava no pacote: P-1, P-2."). rejected = [{ lotNumber, reason }].
export function lotChangesMessage(t, done, rejected, doneKey) {
  const parts = [t(doneKey, { n: done }, done)]
  const byReason = new Map()
  for (const r of rejected || []) {
    if (!byReason.has(r.reason)) byReason.set(r.reason, [])
    byReason.get(r.reason).push(r.lotNumber)
  }
  for (const [reason, numbers] of byReason) {
    parts.push(t(`seller.lotsRejected.${reason}`, { lots: numbers.filter(Boolean).join(', '), n: numbers.length }))
  }
  return parts.join(' ')
}

export function notifyLotChanges(t, done, rejected, doneKey) {
  const partial = (rejected || []).length > 0
  notify(lotChangesMessage(t, done, rejected, doneKey), partial ? 'info' : 'success', partial ? 10000 : 5000)
}
