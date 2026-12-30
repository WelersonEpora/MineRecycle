"use strict";

const { toUsd } = require("../domain/sale-plan");
const { NOT_RECOMMENDABLE_STAGES } = require("../domain/buyer-funnel");
const { compareLotNumbers } = require("../domain/auto-packages");

// Resumo da venda de um pacote (2026-12-30). Regra pura: recebe os dados já lidos e devolve um texto em Markdown.
//
// O resumo junta tudo o que o sistema sabe da venda do pacote para o vendedor pedir a uma IA o relatório para a gestão
// do cliente (o relatório muda de venda para venda; o sistema não o faz). Por isso:
// - Markdown (seções e tabelas), que a IA lê bem e que também se lê como texto.
// - Os números já vêm calculados (totais, dólar, oferta ÷ estimativa, ordem das ofertas): a IA não deve fazer conta.
// - Campo vazio aparece como "—" (e o cabeçalho diz o que isso significa), nunca some: a IA não deve supor.
// - Sem contatos pessoais dos compradores (nome do contato, e-mail, telefone) nem as notas gerais da empresa, que podem
//   tê-los; o relatório não precisa deles (decisão do usuário).
// - Só a equipe gera; tem valores, então nunca vai para o catálogo, o link do comprador ou log.
// Rótulos no idioma da tela; os valores cadastrados vão como estão.

const DASH = "—";

const LABELS = {
  en: {
    locale: "en-US",
    title: "Sales summary",
    field: "Field",
    value: "Value",
    package: "Package",
    generated: "Generated on {date} by {user}.",
    confidential: "Internal and confidential: contains estimates, proposals and buyer data. Never send it to buyers.",
    about: "About this document",
    aboutText: [
      "This is a summary of everything MineRecycle records about the sale of this package, written to serve as the basis for a report or memorandum to the client's management. It is not the report itself: use what is relevant to this sale.",
      "Conventions: dates are YYYY-MM-DD; amounts carry their currency code (BRL, USD, EUR); USD amounts are converted with the exchange rate in this document; \"—\" means the information was not recorded in the system (do not assume a value).",
      "Totals, USD conversions, offer ÷ estimate and the ranking were calculated by the system: use them as they are.",
      "The stage of a company is how far it got in this package: Mapped → Contacted → Link sent → Viewed the material → Visited the site → Proposal received; it ends as Declined, Withdrew, Not considered or Winner. Companies that declined, withdrew or were not considered do not count for the best offer.",
      "\"Recommended\" means the sales team recommends the proposal to the client's management, in order (1st, 2nd...). \"Winner\" is the company chosen after approval."
    ],
    fields: {
      id: "ID",
      name: "Name",
      status: "Status",
      phase: "Sale phase",
      grouping: "Grouping",
      category: "Category",
      responsible: "Responsible",
      description: "Description",
      lots: "Lots",
      sites: "Sites",
      families: "Commercial families"
    },
    lotsCount: "{total} ({available} available, {sold} sold, {unavailable} unavailable, {withdrawn} withdrawn from the spreadsheet)",
    plan: "Sale plan",
    noPlan: "No sale plan recorded.",
    planFields: {
      estimate: "Initial sale value estimate",
      replacement: "Replacement value",
      asking: "Asking price",
      reference: "Reference quantity (used for totals of per-unit proposals without quantity)",
      plannedOn: "Original planned completion",
      expectedOn: "Expected completion",
      delay: "Delay (expected − planned)",
      approvedOn: "Recommendation approved on",
      statusNote: "Progress",
      nextStep: "Next step",
      optionsNote: "Note on the sale options",
      updated: "Last updated"
    },
    days: "{n} days",
    saleOptions: "Sale options",
    option: "Option",
    chance: "Chance",
    comment: "Comment",
    rates: "Exchange rate",
    ratesText: "1 USD = {usdBrl} BRL; 1 EUR = {eurUsd} USD. Set by {user} on {date}.",
    noRates: "No exchange rate recorded: amounts in BRL and EUR were not converted to USD.",
    recommendation: "Recommendation to management",
    noRecommendation: "No proposal has been recommended to management yet.",
    ranking: "Offers ranking",
    rankingText: "Current version of each company's proposal, highest total in USD first. Companies that left are listed apart.",
    noOffers: "No proposal recorded.",
    outOfRanking: "Not counted (the company left)",
    noTotal: "Proposals without a total (per-unit price with no quantity and no reference quantity)",
    col: {
      rank: "#",
      company: "Company",
      stage: "Stage",
      recommended: "Recommended",
      version: "Version",
      received: "Received",
      price: "Price",
      quantity: "Quantity",
      total: "Total",
      totalUsd: "Total (USD)",
      ratio: "Offer ÷ estimate",
      vsBest: "vs. best",
      kind: "Type",
      nda: "NDA",
      contract: "Contract draft",
      link: "Link sent",
      views: "Accesses",
      visit: "Site visit",
      lastContact: "Last contact",
      proposals: "Proposals",
      lot: "Lot",
      lotTitle: "Description",
      supplier: "Supplier",
      system: "Linked system",
      family: "Commercial family",
      site: "Site",
      storage: "Storage",
      priority: "Priority",
      sellerDescription: "Seller description",
      files: "Files",
      title: "Title",
      visibility: "Visibility",
      tags: "Tags"
    },
    companies: "Companies in this package",
    noCompanies: "No company has been added to this package.",
    companyFields: {
      kind: "Type",
      origin: "Origin",
      stage: "Stage",
      recommended: "Recommended to management",
      recommendationNote: "Justification",
      nda: "NDA (valid for all packages)",
      contract: "Contract draft",
      link: "Buyer link",
      views: "Material accessed",
      visit: "Site visit",
      lastContact: "Last contact",
      nextStep: "Next step",
      note: "Notes"
    },
    linkText: "{count} link(s); latest sent on {date} ({state})",
    viewsText: "{count} time(s), {downloads} download(s); first on {first}, last on {last}",
    notViewed: "not accessed",
    noLink: "no link sent",
    visited: "yes",
    visitedOn: "yes, on {date}",
    notVisited: "no",
    sentOn: "sent on {date}",
    agreedOn: "agreed on {date}",
    proposalsOf: "Proposals",
    current: "current",
    proposalFields: {
      received: "Received",
      price: "Price",
      quantity: "Quantity",
      total: "Total",
      ratio: "Offer ÷ estimate",
      scope: "Scope",
      validUntil: "Valid until",
      advance: "Advance payment",
      taxes: "Taxes paid by",
      freight: "Freight paid by",
      pickup: "Pickup term",
      terms: "Conditions",
      documents: "Documents received"
    },
    fromReference: "reference quantity of the sale plan",
    history: "History",
    events: {
      entered: "Entered as {to}",
      stage: "Stage: {from} → {to}",
      imported: "Imported from the tracking spreadsheet as {to} ({text})",
      proposal: "Proposal {text} recorded",
      contract: "Contract draft: {status}",
      indicate: "Recommended to management as {rank}",
      unindicate: "No longer recommended to management",
      contact: "Contact: {text}"
    },
    bySystem: "system",
    lotsTitle: "Lots in this package",
    noLots: "This package has no lots.",
    withdrawn: "withdrawn from the spreadsheet",
    files: "Files",
    photos: "Package photos: {n}. Files attached to the lots: {lots}.",
    documents: "Package documents",
    noDocuments: "No documents attached to the package.",
    ordinal: (n) => `${n}${["th", "st", "nd", "rd"][n % 100 >= 11 && n % 100 <= 13 ? 0 : n % 10 < 4 ? n % 10 : 0]}`,
    yes: "yes",
    no: "no",
    enums: {
      status: { draft: "Draft", awaiting_release: "Awaiting release", active: "Active", under_negotiation: "Under negotiation", sold: "Sold", inactive: "Inactive" },
      source: { linked_system: "Linked system", family: "Commercial family", subfamily: "Subfamily", manual: "Custom" },
      category: { refractories: "Refractories", electrical: "Electrical", piping: "Piping", process_equipment: "Process equipment", office: "Office", other: "Other" },
      lotStatus: { available: "Available", sold: "Sold", unavailable: "Unavailable" },
      stage: {
        mapped: "Mapped",
        contacted: "Contacted",
        link_sent: "Link sent",
        viewed: "Viewed the material",
        visited: "Visited the site",
        proposal: "Proposal received",
        declined: "Declined",
        withdrew: "Withdrew",
        not_considered: "Not considered",
        winner: "Winner"
      },
      nda: { none: "No", sent: "Sent", signed: "Signed" },
      contract: { none: "Not sent", sent: "Sent", agreed: "Agreed" },
      linkState: { valid: "valid", expired: "expired", revoked: "revoked" },
      unit: { kg: "kg", t: "t", piece: "pc" },
      scope: { whole: "Whole package", partial: "Part of the package" },
      party: { buyer: "Buyer", seller: "Seller" },
      saleOption: { complete: "Complete package", components: "By components", closedGate: "Closed gate" },
      chance: { likely: "Likely", medium: "Medium", hard: "Hard to sell", not_applicable: "Not applicable" },
      kind: { photo: "Photo", datasheet: "Datasheet", drawing: "Drawing", list: "List", proposal: "Proposal" },
      visibility: { public: "Public", restricted: "Restricted", internal: "Internal" }
    },
    lumpSum: "lump sum",
    perUnit: "{amount}/{unit}",
    fileName: "Sales summary"
  },
  pt: {
    locale: "pt-BR",
    title: "Resumo da venda",
    field: "Campo",
    value: "Valor",
    package: "Pacote",
    generated: "Gerado em {date} por {user}.",
    confidential: "Interno e confidencial: tem estimativas, propostas e dados dos compradores. Nunca envie a compradores.",
    about: "Sobre este documento",
    aboutText: [
      "Este é o resumo de tudo o que o MineRecycle registra sobre a venda deste pacote, feito para servir de base a um relatório ou memorando para a gestão do cliente. Não é o relatório: use o que for relevante para esta venda.",
      "Convenções: datas em AAAA-MM-DD; valores com o código da moeda (BRL, USD, EUR); valores em USD convertidos pelo câmbio deste documento; \"—\" quer dizer que a informação não foi registrada no sistema (não suponha um valor).",
      "Totais, conversões para USD, oferta ÷ estimativa e a classificação foram calculados pelo sistema: use-os como estão.",
      "A etapa de uma empresa é até onde ela chegou neste pacote: Mapeado → Contatado → Link enviado → Viu o material → Visitou o local → Proposta recebida; termina em Recusou, Desistiu, Não considerada ou Vencedora. Empresas que recusaram, desistiram ou não foram consideradas não contam para a melhor oferta.",
      "\"Indicada\" quer dizer que a equipe de vendas recomenda a proposta à gestão do cliente, em ordem (1ª, 2ª...). \"Vencedora\" é a empresa escolhida depois da aprovação."
    ],
    fields: {
      id: "ID",
      name: "Nome",
      status: "Situação",
      phase: "Fase da venda",
      grouping: "Agrupamento",
      category: "Categoria",
      responsible: "Responsável",
      description: "Descrição",
      lots: "Lotes",
      sites: "Sites",
      families: "Famílias comerciais"
    },
    lotsCount: "{total} ({available} disponíveis, {sold} vendidos, {unavailable} indisponíveis, {withdrawn} retirados da planilha)",
    plan: "Plano de venda",
    noPlan: "Nenhum plano de venda registrado.",
    planFields: {
      estimate: "Estimativa inicial de valor de venda",
      replacement: "Valor de reposição",
      asking: "Preço pedido",
      reference: "Quantidade de referência (usada no total das propostas por unidade sem quantidade)",
      plannedOn: "Conclusão no plano original",
      expectedOn: "Conclusão prevista",
      delay: "Atraso (previsto − plano)",
      approvedOn: "Recomendação aprovada em",
      statusNote: "Andamento",
      nextStep: "Próximo passo",
      optionsNote: "Nota sobre as formas de venda",
      updated: "Última alteração"
    },
    days: "{n} dias",
    saleOptions: "Formas de venda",
    option: "Forma",
    chance: "Chance",
    comment: "Comentário",
    rates: "Câmbio",
    ratesText: "1 USD = {usdBrl} BRL; 1 EUR = {eurUsd} USD. Definido por {user} em {date}.",
    noRates: "Nenhum câmbio registrado: valores em BRL e EUR não foram convertidos para USD.",
    recommendation: "Indicação à gestão",
    noRecommendation: "Nenhuma proposta foi indicada à gestão ainda.",
    ranking: "Classificação das ofertas",
    rankingText: "Versão que vale da proposta de cada empresa, do maior total em USD para o menor. Empresas que saíram aparecem à parte.",
    noOffers: "Nenhuma proposta registrada.",
    outOfRanking: "Não contam (a empresa saiu)",
    noTotal: "Propostas sem total (preço por unidade sem quantidade e sem quantidade de referência)",
    col: {
      rank: "#",
      company: "Empresa",
      stage: "Etapa",
      recommended: "Indicada",
      version: "Versão",
      received: "Recebida",
      price: "Preço",
      quantity: "Quantidade",
      total: "Total",
      totalUsd: "Total (USD)",
      ratio: "Oferta ÷ estimativa",
      vsBest: "vs. melhor",
      kind: "Tipo",
      nda: "NDA",
      contract: "Minuta",
      link: "Link enviado",
      views: "Acessos",
      visit: "Visita",
      lastContact: "Último contato",
      proposals: "Propostas",
      lot: "Lote",
      lotTitle: "Descrição",
      supplier: "Fornecedor",
      system: "Sistema vinculado",
      family: "Família comercial",
      site: "Site",
      storage: "Armazenamento",
      priority: "Prioridade",
      sellerDescription: "Descrição do vendedor",
      files: "Arquivos",
      title: "Título",
      visibility: "Visibilidade",
      tags: "TAGs"
    },
    companies: "Empresas neste pacote",
    noCompanies: "Nenhuma empresa foi incluída neste pacote.",
    companyFields: {
      kind: "Tipo",
      origin: "Origem",
      stage: "Etapa",
      recommended: "Indicada à gestão",
      recommendationNote: "Justificativa",
      nda: "NDA (vale para todos os pacotes)",
      contract: "Minuta de contrato",
      link: "Link do comprador",
      views: "Acessou o material",
      visit: "Visita ao local",
      lastContact: "Último contato",
      nextStep: "Próximo passo",
      note: "Observações"
    },
    linkText: "{count} link(s); o último enviado em {date} ({state})",
    viewsText: "{count} vez(es), {downloads} download(s); primeira em {first}, última em {last}",
    notViewed: "não acessou",
    noLink: "nenhum link enviado",
    visited: "sim",
    visitedOn: "sim, em {date}",
    notVisited: "não",
    sentOn: "enviada em {date}",
    agreedOn: "de acordo em {date}",
    proposalsOf: "Propostas",
    current: "vale",
    proposalFields: {
      received: "Recebida",
      price: "Preço",
      quantity: "Quantidade",
      total: "Total",
      ratio: "Oferta ÷ estimativa",
      scope: "Escopo",
      validUntil: "Validade",
      advance: "Adiantamento",
      taxes: "Impostos por conta de",
      freight: "Frete por conta de",
      pickup: "Prazo de retirada",
      terms: "Condições",
      documents: "Documentos recebidos"
    },
    fromReference: "quantidade de referência do plano de venda",
    history: "Histórico",
    events: {
      entered: "Entrou como {to}",
      stage: "Etapa: {from} → {to}",
      imported: "Importada da planilha de acompanhamento como {to} ({text})",
      proposal: "Proposta {text} registrada",
      contract: "Minuta de contrato: {status}",
      indicate: "Indicada à gestão como {rank}",
      unindicate: "Deixou de ser indicada à gestão",
      contact: "Contato: {text}"
    },
    bySystem: "sistema",
    lotsTitle: "Lotes deste pacote",
    noLots: "Este pacote não tem lotes.",
    withdrawn: "retirado da planilha",
    files: "Arquivos",
    photos: "Fotos do pacote: {n}. Arquivos nos lotes: {lots}.",
    documents: "Documentos do pacote",
    noDocuments: "Nenhum documento no pacote.",
    ordinal: (n) => `${n}ª`,
    yes: "sim",
    no: "não",
    enums: {
      status: { draft: "Rascunho", awaiting_release: "Aguardando liberação", active: "Ativo", under_negotiation: "Em negociação", sold: "Vendido", inactive: "Inativo" },
      source: { linked_system: "Sistema vinculado", family: "Família comercial", subfamily: "Subfamília", manual: "Personalizado" },
      category: { refractories: "Refratários", electrical: "Elétrica", piping: "Tubulação", process_equipment: "Equipamentos de processo", office: "Escritório", other: "Outros" },
      lotStatus: { available: "Disponível", sold: "Vendido", unavailable: "Indisponível" },
      stage: {
        mapped: "Mapeado",
        contacted: "Contatado",
        link_sent: "Link enviado",
        viewed: "Viu o material",
        visited: "Visitou o local",
        proposal: "Proposta recebida",
        declined: "Recusou",
        withdrew: "Desistiu",
        not_considered: "Não considerada",
        winner: "Vencedora"
      },
      nda: { none: "Não", sent: "Enviado", signed: "Assinado" },
      contract: { none: "Não enviada", sent: "Enviada", agreed: "De acordo" },
      linkState: { valid: "válido", expired: "expirado", revoked: "revogado" },
      unit: { kg: "kg", t: "t", piece: "peça" },
      scope: { whole: "Pacote todo", partial: "Parte do pacote" },
      party: { buyer: "Comprador", seller: "Vendedora" },
      saleOption: { complete: "Pacote completo", components: "Por componentes", closedGate: "Porteira fechada" },
      chance: { likely: "Provável", medium: "Média", hard: "Difícil", not_applicable: "Não se aplica" },
      kind: { photo: "Foto", datasheet: "Ficha técnica", drawing: "Desenho", list: "Lista", proposal: "Proposta" },
      visibility: { public: "Público", restricted: "Restrito", internal: "Interno" }
    },
    lumpSum: "valor fechado",
    perUnit: "{amount}/{unit}",
    fileName: "Resumo da venda"
  }
};

const fill = (text, vars = {}) => text.replace(/\{(\w+)\}/g, (_, k) => (vars[k] === undefined || vars[k] === null ? DASH : String(vars[k])));

// Texto de célula: sem quebra de linha nem barra vertical (quebrariam a tabela).
const cell = (v) => (v === null || v === undefined || v === "" ? DASH : String(v).replace(/\r?\n+/g, " ").replace(/\|/g, "\\|").trim() || DASH);
// Texto de parágrafo: vazio vira "—"; quebras de linha ficam.
const text = (v) => (v === null || v === undefined || String(v).trim() === "" ? DASH : String(v).trim());

function table(head, rows) {
  return [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n");
}

const isoDate = (v) => (v ? String(v instanceof Date ? v.toISOString() : v).slice(0, 10) : null);

function makeFormat(t) {
  const number = (n, digits = 2) => (n === null || n === undefined ? null : new Intl.NumberFormat(t.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n));
  const qty = (n) => (n === null || n === undefined ? null : new Intl.NumberFormat(t.locale, { maximumFractionDigits: 3 }).format(n));
  const money = (amount, currency) => (amount === null || amount === undefined ? null : `${currency} ${number(amount)}`);
  const usd = (n) => (n === null || n === undefined ? null : `USD ${number(n)}`);
  const ratio = (n) => (n === null || n === undefined ? null : `${number(n)}x`);
  const enumOf = (group, value) => (value === null || value === undefined ? null : (t.enums[group]?.[value] ?? value));
  const unit = (u) => enumOf("unit", u);
  return { number, qty, money, usd, ratio, enumOf, unit };
}

// Preço da proposta: "BRL 1,60/kg" ou "BRL 1.583.353,12 (valor fechado)".
function priceText(p, t, fmt) {
  if (p.priceType === "unit") return fill(t.perUnit, { amount: fmt.money(p.amount, p.currency), unit: fmt.unit(p.unit) });
  return `${fmt.money(p.amount, p.currency)} (${t.lumpSum})`;
}

function quantityText(p, t, fmt) {
  if (!p.total || p.total.quantity === null || p.total.quantity === undefined) return null;
  const q = `${fmt.qty(p.total.quantity)} ${fmt.unit(p.total.unit)}`;
  return p.total.fromReference ? `${q} (${t.fromReference})` : q;
}

const ratioOf = (usd, estimateUsd) => (usd === null || usd === undefined || !estimateUsd ? null : Math.round((usd / estimateUsd) * 100) / 100);

// Classificação: a versão que vale de cada empresa que não saiu, do maior total em dólar para o menor (sem câmbio,
// total na moeda). Devolve { ranked, out, noTotal }.
function rankOffers(rows, rates) {
  const entries = rows
    .filter((r) => r.proposals && r.proposals.length)
    .map((r) => {
      const p = r.proposals[0];
      const usd = p.total ? toUsd(p.total.amount, p.total.currency, rates) : null;
      return { row: r, proposal: p, usd };
    });
  const out = entries.filter((e) => NOT_RECOMMENDABLE_STAGES.includes(e.row.stage));
  const inside = entries.filter((e) => !NOT_RECOMMENDABLE_STAGES.includes(e.row.stage));
  const noTotal = inside.filter((e) => !e.proposal.total);
  const value = (e) => e.usd ?? e.proposal.total.amount;
  const ranked = inside.filter((e) => e.proposal.total).sort((a, b) => value(b) - value(a) || a.row.company.name.localeCompare(b.row.company.name));
  return { ranked, out, noTotal };
}

function eventText(e, t, fmt) {
  const stage = (s) => fmt.enumOf("stage", s);
  if (e.kind === "stage") return e.fromStage ? fill(t.events.stage, { from: stage(e.fromStage), to: stage(e.toStage) }) : fill(t.events.entered, { to: stage(e.toStage) });
  if (e.kind === "import") return fill(t.events.imported, { to: stage(e.toStage), text: e.text });
  if (e.kind === "proposal") return fill(t.events.proposal, { text: e.text });
  if (e.kind === "contract") return fill(t.events.contract, { status: fmt.enumOf("contract", e.text) });
  if (e.kind === "indicate") return e.text ? fill(t.events.indicate, { rank: t.ordinal(Number(e.text)) }) : t.events.unindicate;
  return fill(t.events.contact, { text: e.text });
}

function packageSection(d, t, fmt) {
  const p = d.package;
  const lots = d.lots;
  const active = lots.filter((l) => !l.withdrawn);
  const count = (s) => active.filter((l) => l.status === s).length;
  const distinct = (field) => [...new Set(active.map((l) => l[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b)).join("; ");
  const grouping = p.source === "manual" ? fmt.enumOf("source", "manual") : `${fmt.enumOf("source", p.source)}: ${p.sourceValue ?? DASH}`;
  return [
    `## ${t.package}`,
    table(
      [t.field, t.value],
      [
        [t.fields.id, `#${p.number}`],
        [t.fields.name, p.name],
        [t.fields.status, fmt.enumOf("status", p.status)],
        [t.fields.phase, p.phase],
        [t.fields.grouping, grouping],
        [t.fields.category, fmt.enumOf("category", p.category)],
        [t.fields.responsible, p.responsible],
        [t.fields.lots, fill(t.lotsCount, { total: lots.length, available: count("available"), sold: count("sold"), unavailable: count("unavailable"), withdrawn: lots.length - active.length })],
        [t.fields.sites, distinct("siteName")],
        [t.fields.families, distinct("commercialFamily")]
      ]
    ),
    `**${t.fields.description}:** ${text(p.description)}`
  ];
}

function planSection(d, t, fmt) {
  const plan = d.plan;
  const out = [`## ${t.plan}`];
  if (!plan || !plan.exists) return [...out, t.noPlan];
  const moneyCell = (m) => (m ? (m.currency === "USD" ? fmt.money(m.amount, "USD") : `${fmt.money(m.amount, m.currency)} (${fmt.usd(m.usd) ?? DASH})`) : null);
  out.push(
    table(
      [t.field, t.value],
      [
        [t.planFields.estimate, moneyCell(plan.estimate)],
        [t.planFields.replacement, moneyCell(plan.replacement)],
        [t.planFields.asking, moneyCell(plan.asking)],
        [t.planFields.reference, plan.reference ? `${fmt.qty(plan.reference.quantity)} ${fmt.unit(plan.reference.unit)}` : null],
        [t.planFields.plannedOn, isoDate(plan.plannedOn)],
        [t.planFields.expectedOn, isoDate(plan.expectedOn)],
        [t.planFields.delay, plan.delayDays === null || plan.delayDays === undefined ? null : fill(t.days, { n: plan.delayDays })],
        [t.planFields.approvedOn, isoDate(plan.approvedOn)],
        [t.planFields.statusNote, plan.statusNote],
        [t.planFields.nextStep, plan.nextStep],
        [t.planFields.updated, plan.updatedAt ? `${isoDate(plan.updatedAt)}${plan.updatedBy ? ` (${plan.updatedBy.name})` : ""}` : null]
      ]
    ),
    `### ${t.saleOptions}`,
    table(
      [t.option, t.chance, t.comment],
      Object.entries(plan.options || {}).map(([k, o]) => [fmt.enumOf("saleOption", k), fmt.enumOf("chance", o.chance), o.comment])
    ),
    `**${t.planFields.optionsNote}:** ${text(plan.optionsNote)}`
  );
  return out;
}

function ratesSection(d, t, fmt) {
  const r = d.rates;
  const body =
    r && r.usdBrl && r.eurUsd
      ? fill(t.ratesText, { usdBrl: fmt.number(r.usdBrl, 4), eurUsd: fmt.number(r.eurUsd, 4), user: r.updatedBy?.name, date: isoDate(r.updatedAt) })
      : t.noRates;
  return [`## ${t.rates}`, body];
}

function recommendationSection(d, t, fmt, estimateUsd) {
  const rows = d.rows.filter((r) => r.recommendation).sort((a, b) => a.recommendation.rank - b.recommendation.rank);
  const out = [`## ${t.recommendation}`];
  if (!rows.length) return [...out, t.noRecommendation];
  for (const r of rows) {
    const p = r.proposals[0];
    const usd = p?.total ? toUsd(p.total.amount, p.total.currency, d.rates) : null;
    const total = p?.total ? `${fmt.money(p.total.amount, p.total.currency)}${p.total.currency === "USD" ? "" : ` (${fmt.usd(usd) ?? DASH})`}` : DASH;
    const ratio = fmt.ratio(ratioOf(usd, estimateUsd));
    out.push(
      `${r.recommendation.rank}. **${r.company.name}** · ${fmt.enumOf("stage", r.stage)} · ${t.col.total}: ${total}${ratio ? ` · ${t.col.ratio}: ${ratio}` : ""}\n   ${t.companyFields.recommendationNote}: ${text(r.recommendation.note)}`
    );
  }
  return [out[0], out.slice(1).join("\n")];
}

function rankingSection(d, t, fmt, estimateUsd) {
  const { ranked, out, noTotal } = rankOffers(d.rows, d.rates);
  const section = [`## ${t.ranking}`];
  if (!ranked.length && !out.length && !noTotal.length) return [...section, t.noOffers];
  section.push(t.rankingText);
  const best = ranked[0];
  const bestValue = best ? (best.usd ?? best.proposal.total.amount) : null;
  const line = (e, i) => {
    const p = e.proposal;
    const value = e.usd ?? p.total?.amount ?? null;
    const vsBest = i === null || !bestValue || value === null ? null : `${fmt.number(((value - bestValue) / bestValue) * 100, 1)}%`;
    return [
      i === null ? DASH : i + 1,
      e.row.company.name,
      fmt.enumOf("stage", e.row.stage),
      e.row.recommendation ? t.ordinal(e.row.recommendation.rank) : DASH,
      `v${p.version}`,
      isoDate(p.receivedOn),
      priceText(p, t, fmt),
      quantityText(p, t, fmt),
      p.total ? fmt.money(p.total.amount, p.total.currency) : null,
      fmt.usd(e.usd),
      fmt.ratio(ratioOf(e.usd, estimateUsd)),
      vsBest
    ];
  };
  const head = [t.col.rank, t.col.company, t.col.stage, t.col.recommended, t.col.version, t.col.received, t.col.price, t.col.quantity, t.col.total, t.col.totalUsd, t.col.ratio, t.col.vsBest];
  if (ranked.length) section.push(table(head, ranked.map((e, i) => line(e, i))));
  if (noTotal.length) section.push(`**${t.noTotal}:**`, table(head, noTotal.map((e) => line(e, null))));
  if (out.length) section.push(`**${t.outOfRanking}:**`, table(head, out.map((e) => line(e, null))));
  return section;
}

function companiesSection(d, t, fmt, estimateUsd) {
  const rows = [...d.rows].sort((a, b) => a.company.name.localeCompare(b.company.name));
  const out = [`## ${t.companies} (${rows.length})`];
  if (!rows.length) return [...out, t.noCompanies];
  const ndaText = (c) => `${fmt.enumOf("nda", c.ndaStatus)}${c.ndaDate ? ` (${isoDate(c.ndaDate)})` : ""}`;
  const contractText = (c) => {
    const parts = [fmt.enumOf("contract", c.status)];
    if (c.sentOn) parts.push(fill(t.sentOn, { date: isoDate(c.sentOn) }));
    if (c.agreedOn) parts.push(fill(t.agreedOn, { date: isoDate(c.agreedOn) }));
    return parts.join(", ");
  };
  const visitText = (r) => (r.visited ? (r.visitedOn ? fill(t.visitedOn, { date: isoDate(r.visitedOn) }) : t.visited) : t.notVisited);
  out.push(
    table(
      [t.col.company, t.col.kind, t.col.stage, t.col.recommended, t.col.nda, t.col.contract, t.col.link, t.col.views, t.col.visit, t.col.lastContact, t.col.proposals],
      rows.map((r) => [
        r.company.name,
        r.company.kind,
        fmt.enumOf("stage", r.stage),
        r.recommendation ? t.ordinal(r.recommendation.rank) : DASH,
        ndaText(r.company),
        fmt.enumOf("contract", r.contract.status),
        r.link ? isoDate(r.link.latest.createdAt) : t.no,
        r.views ? r.views.count : 0,
        visitText(r),
        isoDate(r.lastContactOn),
        r.proposals.length
      ])
    )
  );
  for (const r of rows) {
    const f = t.companyFields;
    const lines = [
      [f.kind, r.company.kind],
      [f.origin, r.company.origin],
      [f.stage, fmt.enumOf("stage", r.stage)],
      [f.recommended, r.recommendation ? t.ordinal(r.recommendation.rank) : t.no],
      ...(r.recommendation ? [[f.recommendationNote, r.recommendation.note]] : []),
      [f.nda, ndaText(r.company)],
      [f.contract, contractText(r.contract)],
      [f.link, r.link ? fill(t.linkText, { count: r.link.count, date: isoDate(r.link.latest.createdAt), state: fmt.enumOf("linkState", r.link.latest.state) }) : t.noLink],
      [f.views, r.views ? fill(t.viewsText, { count: r.views.count, downloads: r.views.downloads, first: isoDate(r.views.first), last: isoDate(r.views.last) }) : t.notViewed],
      [f.visit, visitText(r)],
      [f.lastContact, isoDate(r.lastContactOn)],
      [f.nextStep, r.nextStep],
      [f.note, r.note]
    ];
    out.push(`### ${r.company.name}`, lines.map(([k, v]) => `- **${k}:** ${text(v).replace(/\n/g, "\n  ")}`).join("\n"));
    if (r.proposals.length) out.push(`#### ${t.proposalsOf}`, r.proposals.map((p, i) => proposalBlock(p, i === 0, t, fmt, d.rates, estimateUsd)).join("\n\n"));
    if (r.events.length) {
      out.push(
        `#### ${t.history}`,
        r.events
          .map((e) => `- ${isoDate(e.at)} · ${eventText(e, t, fmt).replace(/\n/g, " ")} (${e.bySystem ? t.bySystem : (e.user?.name ?? DASH)})`)
          .join("\n")
      );
    }
  }
  return out;
}

function proposalBlock(p, current, t, fmt, rates, estimateUsd) {
  const f = t.proposalFields;
  const usd = p.total ? toUsd(p.total.amount, p.total.currency, rates) : null;
  const total = p.total ? `${fmt.money(p.total.amount, p.total.currency)}${p.total.currency === "USD" ? "" : ` (${fmt.usd(usd) ?? DASH})`}` : null;
  const lines = [
    [f.received, isoDate(p.receivedOn)],
    [f.price, priceText(p, t, fmt)],
    [f.quantity, quantityText(p, t, fmt)],
    [f.total, total],
    [f.ratio, fmt.ratio(ratioOf(usd, estimateUsd))],
    [f.scope, `${fmt.enumOf("scope", p.scope)}${p.scopeNote ? `: ${p.scopeNote}` : ""}`],
    [f.validUntil, isoDate(p.validUntil)],
    [f.advance, p.advanceAmount === null || p.advanceAmount === undefined ? null : fmt.money(p.advanceAmount, p.currency)],
    [f.taxes, fmt.enumOf("party", p.taxesBy)],
    [f.freight, fmt.enumOf("party", p.freightBy)],
    [f.pickup, p.pickupTerm],
    [f.terms, p.terms],
    [f.documents, (p.documents || []).map((doc) => doc.title || doc.originalName).join("; ")]
  ];
  return [`**v${p.version}${current ? ` (${t.current})` : ""}**`, ...lines.map(([k, v]) => `- ${k}: ${text(v).replace(/\n/g, "\n  ")}`)].join("\n");
}

function lotsSection(d, t, fmt) {
  const lots = [...d.lots].sort((a, b) => a.position - b.position || compareLotNumbers(a.lotNumber, b.lotNumber));
  const out = [`## ${t.lotsTitle} (${lots.length})`];
  if (!lots.length) return [...out, t.noLots];
  const c = t.col;
  out.push(
    table(
      [c.lot, c.lotTitle, c.supplier, c.system, c.family, c.site, c.storage, c.priority, t.fields.status, c.sellerDescription, c.files],
      lots.map((l) => [
        l.lotNumber,
        l.title,
        l.masterSupplier,
        l.linkedSystem,
        l.commercialFamily,
        l.siteName,
        l.storage,
        l.priority,
        `${fmt.enumOf("lotStatus", l.status)}${l.withdrawn ? ` (${t.withdrawn})` : ""}`,
        l.description,
        l.fileCount
      ])
    )
  );
  return out;
}

function filesSection(d, t, fmt) {
  const photos = d.files.filter((f) => f.kind === "photo");
  const docs = d.files.filter((f) => f.kind !== "photo");
  const lotFiles = d.lots.reduce((n, l) => n + (l.fileCount || 0), 0);
  const out = [`## ${t.files}`, fill(t.photos, { n: photos.length, lots: lotFiles }), `### ${t.documents}`];
  if (!docs.length) return [...out, t.noDocuments];
  out.push(
    table(
      [t.col.title, t.col.kind, t.col.visibility, t.col.tags],
      docs.map((f) => [f.title || f.originalName, fmt.enumOf("kind", f.kind), fmt.enumOf("visibility", f.visibility), (f.tags || []).join(", ")])
    )
  );
  return out;
}

// data = { package, lots, plan, rates, rows, files, generatedBy }; ver sale-summary.service.js.
function buildSaleSummary(data, { lang = "en", now = new Date() } = {}) {
  const t = LABELS[lang] || LABELS.en;
  const fmt = makeFormat(t);
  const generatedAt = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(now);
  const estimateUsd = data.plan?.estimate?.usd ?? null;
  const parts = [
    `# ${t.title} – ${t.package} #${data.package.number} · ${data.package.name}`,
    `${fill(t.generated, { date: `${generatedAt} (America/Sao_Paulo)`, user: data.generatedBy })}\n\n**${t.confidential}**`,
    `## ${t.about}`,
    t.aboutText.join("\n\n"),
    ...packageSection(data, t, fmt),
    ...planSection(data, t, fmt),
    ...ratesSection(data, t, fmt),
    ...recommendationSection(data, t, fmt, estimateUsd),
    ...rankingSection(data, t, fmt, estimateUsd),
    ...companiesSection(data, t, fmt, estimateUsd),
    ...lotsSection(data, t, fmt),
    ...filesSection(data, t, fmt)
  ];
  return `${parts.join("\n\n")}\n`;
}

// "Resumo da venda - #12 Vergalhões - 2026-12-30.md" (data no fuso do Brasil; sem caracteres que o Windows recusa).
function saleSummaryFileName(pkg, { lang = "en", now = new Date() } = {}) {
  const t = LABELS[lang] || LABELS.en;
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
  const name = String(pkg.name).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${t.fileName} - #${pkg.number} ${name} - ${date}.md`;
}

module.exports = { buildSaleSummary, saleSummaryFileName, rankOffers };
