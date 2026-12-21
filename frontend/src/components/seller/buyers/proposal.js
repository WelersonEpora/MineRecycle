// Propostas das empresas (processo de venda, etapa 2b, 2026-12-21): textos e o formulário. Regras puras, para testar.
// Só a equipe vê valores.

export const PRICE_TYPES = ['lump_sum', 'unit']
export const UNITS = ['kg', 't', 'piece']
export const CURRENCIES = ['BRL', 'USD', 'EUR']
export const PARTIES = ['buyer', 'seller']

// Preço como foi proposto: "R$ 7.800.000" (valor fechado) ou "R$ 26,30/kg" (por unidade).
// fmt: { money(amount, currency), price(amount, currency), unit(u) → rótulo curto }.
export function priceText(p, fmt) {
  if (!p) return ''
  if (p.priceType === 'lump_sum') return fmt.money(p.amount, p.currency)
  return `${fmt.price(p.amount, p.currency)}/${fmt.unit(p.unit)}`
}

// Formulário vazio: valor fechado em reais, pacote todo. Com uma proposta, parte dela (para corrigir ou para a
// versão seguinte). toInput(n) escreve o número no formato do idioma.
export function proposalForm(p, toInput) {
  const v = (x) => (x === null || x === undefined ? '' : x)
  return {
    priceType: p?.priceType || 'lump_sum',
    amount: p ? toInput(p.amount) : '',
    currency: p?.currency || 'BRL',
    unit: p?.unit || 'kg',
    quantity: p?.quantity ? toInput(p.quantity) : '',
    receivedOn: v(p?.receivedOn),
    scope: p?.scope || 'whole',
    scopeNote: v(p?.scopeNote),
    validUntil: v(p?.validUntil),
    advanceAmount: p?.advanceAmount ? toInput(p.advanceAmount) : '',
    taxesBy: v(p?.taxesBy),
    freightBy: v(p?.freightBy),
    pickupTerm: v(p?.pickupTerm),
    terms: v(p?.terms)
  }
}

// Corpo da API a partir do formulário. parse(texto) → número, null (vazio) ou NaN (inválido).
// Devolve { body } ou { invalid: [campos] }.
export function proposalBody(form, parse) {
  const invalid = []
  const amount = parse(form.amount)
  if (amount === null || Number.isNaN(amount) || amount < 0) invalid.push('amount')
  const unit = form.priceType === 'unit'
  const quantity = unit ? parse(form.quantity) : null
  if (unit && quantity !== null && (Number.isNaN(quantity) || quantity <= 0)) invalid.push('quantity')
  const advance = parse(form.advanceAmount)
  if (advance !== null && (Number.isNaN(advance) || advance < 0)) invalid.push('advanceAmount')
  if (invalid.length) return { invalid }
  const text = (s) => (String(s ?? '').trim() ? String(s).trim() : null)
  return {
    body: {
      priceType: form.priceType,
      amount,
      currency: form.currency,
      unit: unit ? form.unit : null,
      quantity: unit ? quantity : null,
      receivedOn: form.receivedOn || null,
      scope: form.scope,
      scopeNote: form.scope === 'partial' ? text(form.scopeNote) : null,
      validUntil: form.validUntil || null,
      advanceAmount: advance,
      taxesBy: form.taxesBy || null,
      freightBy: form.freightBy || null,
      pickupTerm: text(form.pickupTerm),
      terms: text(form.terms)
    }
  }
}
