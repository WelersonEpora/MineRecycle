"use strict";

// Formato das respostas da API. Nenhum campo de preço existe no modelo.

function packageDto(p, extra = {}) {
  return {
    id: p.id,
    number: p.number,
    name: p.name,
    category: p.category,
    // De onde veio: "manual" (montado pelo vendedor) ou o nível de agrupamento da planilha de lotes.
    source: p.source,
    sourceValue: p.sourceValue,
    originId: p.originId,
    origin: p.origin ? { id: p.origin.id, name: p.origin.name, code: p.origin.code } : null,
    description: p.description,
    status: p.status,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    ...extra
  };
}

// Lote. `seller`: campos que só a área do vendedor recebe (retirada, origem da venda, importação).
function lotDto(l, { seller = false, extra = {} } = {}) {
  const out = {
    id: l.id,
    lotNumber: l.lotNumber,
    siteName: l.siteName,
    title: l.title,
    masterSupplier: l.masterSupplier,
    linkedSystem: l.linkedSystem,
    commercialFamily: l.commercialFamily,
    subfamily: l.subfamily,
    description: l.description,
    status: l.status
  };
  if (seller) {
    // Armazenamento (coluna "Storage"): só a equipe (decisão de 2026-11-30).
    out.storage = l.storage ?? null;
    out.sheetStorage = l.sheetStorage ?? null;
    out.storageEditedAt = l.storageEditedAt ?? null;
    // Prioridade de venda (coluna "Priority"): só a equipe (decisão de 2026-12-17).
    out.priority = l.priority ?? null;
    out.sheetPriority = l.sheetPriority ?? null;
    out.priorityEditedAt = l.priorityEditedAt ?? null;
    // Campos editados pelo vendedor (ESP-06): o que a planilha dizia de cada um, e quando.
    out.sheetValues = l.sheetValues || {};
    out.dataEditedAt = l.dataEditedAt ?? null;
    out.sheetStatus = l.sheetStatus;
    out.soldBySheet = l.soldBySheet;
    out.manualStatus = l.manualStatus ?? null;
    out.manualStatusNote = l.manualStatusNote ?? null;
    out.manualStatusAt = l.manualStatusAt ?? null;
    out.withdrawnAt = l.withdrawnAt;
    out.importedAt = l.importedAt;
    // Lote criado no sistema (ESP-13): "system", com quando foi criado (o nome de quem criou vem no detalhe).
    out.source = l.source ?? "sheet";
    out.createdAt = l.createdAt;
    out.updatedAt = l.updatedAt;
  }
  return { ...out, ...extra };
}

// `full`: vendedor ou comprador (vê original e nome do arquivo). Público: só as versões redimensionadas das fotos.
function attachmentDto(a, { full }) {
  const base = `/api/v1/files/${a.id}`;
  const isPhoto = a.kind === "photo";
  return {
    id: a.id,
    kind: a.kind,
    visibility: a.visibility,
    title: a.title,
    // TAGs (ESP-10): também para o público, que filtra a galeria e os documentos pelo filtro dos lotes.
    tags: a.tags || [],
    originalName: full || !isPhoto ? a.originalName : null,
    mimeType: full || !isPhoto ? a.mimeType : "image/webp",
    sizeBytes: full || !isPhoto ? Number(a.sizeBytes) : null,
    // Origem do arquivo (ESP-11): do pacote ou de um lote (com o id do lote). Não aparece na tela.
    origin: a.proposalId ? "proposal" : a.lotId ? "lot" : "package",
    packageId: a.packageId,
    lotId: a.lotId,
    proposalId: a.proposalId || null,
    sortOrder: a.sortOrder,
    width: a.width,
    height: a.height,
    createdAt: a.createdAt,
    thumbUrl: a.thumbKey ? `${base}/thumb` : null,
    webUrl: a.webKey ? `${base}/web` : null,
    url: full || !isPhoto ? `${base}/original` : null
  };
}

module.exports = { packageDto, lotDto, attachmentDto };
