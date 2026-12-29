"use strict";

const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { QueryTypes } = require("sequelize");
const { sequelize, Package, Lot, PackageLot, Attachment, BuyerProposal } = require("../models");
const { NotFoundError, ValidationError } = require("../shared/errors");
const { oneOf, optionalString, uuid } = require("../shared/validate");
const { ATTACHMENT_KINDS, VISIBILITIES, PROPOSAL_DOCUMENT_KIND } = require("../domain/constants");
const { effectiveVisibility } = require("../domain/access-policy");
const { parseTags, tagSuggestions } = require("../domain/attachment-tags");
const { storage, keys } = require("../storage");
const images = require("../media/images");
const { attachmentDto } = require("./dto");

// O tipo do arquivo vem da extensão (lista fechada), nunca do Content-Type enviado pelo navegador.
const MIME_BY_EXT = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xlsm": "application/vnd.ms-excel.sheet.macroEnabled.12",
  ".xlsb": "application/vnd.ms-excel.sheet.binary.macroEnabled.12",
  ".xls": "application/vnd.ms-excel",
  ".ods": "application/vnd.oasis.opendocument.spreadsheet",
  ".csv": "text/csv",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".docm": "application/vnd.ms-word.document.macroEnabled.12",
  ".doc": "application/msword",
  ".odt": "application/vnd.oasis.opendocument.text",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".pptm": "application/vnd.ms-powerpoint.presentation.macroEnabled.12",
  ".ppt": "application/vnd.ms-powerpoint",
  ".odp": "application/vnd.oasis.opendocument.presentation",
  ".dwg": "image/vnd.dwg",
  ".dxf": "image/vnd.dxf",
  ".zip": "application/zip",
  ".rar": "application/vnd.rar",
  ".7z": "application/x-7z-compressed",
  ".msg": "application/vnd.ms-outlook",
  ".eml": "message/rfc822",
  // Foto de iPhone: aceita como documento (o sharp daqui não gera versão web de HEIC).
  ".heic": "image/heic",
  ".txt": "text/plain"
};
// Lista fechada de propósito (2026-11-24): nada de .html, .svg, .js ou executáveis, que o navegador poderia rodar
// a partir do domínio do site.
const ALLOWED_EXTENSIONS = Object.keys(MIME_BY_EXT);

function tagsFrom(input) {
  const r = parseTags(input);
  if (r.error) throw new ValidationError("Invalid tags.", { field: "tags", code: r.error });
  return r.tags;
}

function safeOriginalName(name) {
  // multer entrega o nome em latin1; converte para UTF-8 (acentos) e limita o tamanho.
  const utf8 = Buffer.from(String(name || "file"), "latin1").toString("utf8");
  return path.basename(utf8).replace(/[\u0000-\u001f]/g, "").slice(0, 255) || "file";
}

// Dono do anexo: pacote ou lote (o anexo do lote acompanha o lote em todos os pacotes; decisão de 2026-11-19).
// owner = { packageId } | { lotId } | { proposalId } (documento da proposta, 2026-12-22)
function ownerWhere(owner) {
  if (owner.proposalId) return { proposalId: owner.proposalId };
  return owner.lotId ? { lotId: owner.lotId } : { packageId: owner.packageId };
}

async function findOwner(owner) {
  if (owner.proposalId) {
    const p = await BuyerProposal.findByPk(uuid(owner.proposalId, "proposalId"));
    if (!p) throw new NotFoundError("Proposal not found.", null, "PROPOSAL_NOT_FOUND");
    return { proposalId: p.id };
  }
  if (owner.lotId) {
    const lot = await Lot.findByPk(uuid(owner.lotId, "lotId"));
    if (!lot) throw new NotFoundError("Lot not found.");
    return { lotId: lot.id };
  }
  const pkg = await Package.findByPk(uuid(owner.packageId, "packageId"));
  if (!pkg) throw new NotFoundError("Package not found.");
  return { packageId: pkg.id };
}

async function nextSortOrder(owner) {
  return ((await Attachment.max("sortOrder", { where: ownerWhere(owner) })) || 0) + 1;
}

async function list(owner) {
  const found = await findOwner(owner);
  const rows = await Attachment.findAll({ where: ownerWhere(found), order: [["sortOrder", "ASC"], ["createdAt", "ASC"]] });
  return rows.map((a) => attachmentDto(a, { full: true }));
}

// Grava o arquivo (e as versões web/miniatura, se for foto) e cria o registro. Em caso de erro, apaga o que gravou.
async function storeOne({ owner, kind, visibility, title, tags = [], file, userId, sortOrder }) {
  const originalName = safeOriginalName(file.originalname);
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    throw new ValidationError(
      "File type not allowed.",
      { field: "files", code: "file_type", allowed: ALLOWED_EXTENSIONS },
      "ATTACHMENT_FILE_TYPE"
    );
  }

  const id = randomUUID();
  const record = {
    id,
    packageId: owner.packageId || null,
    lotId: owner.lotId || null,
    proposalId: owner.proposalId || null,
    kind,
    // Documento da proposta: sempre interno (também CHECK no banco).
    visibility: owner.proposalId ? "internal" : effectiveVisibility(kind, visibility),
    title,
    tags,
    originalName,
    mimeType: MIME_BY_EXT[ext],
    sizeBytes: file.size ?? file.buffer.length,
    storageKey: keys.attachmentOriginal(owner, id, ext),
    sortOrder,
    uploadedBy: userId
  };

  try {
    if (kind === "photo") {
      const info = await images.probe(file.buffer);
      if (!info) throw new ValidationError("Photos must be JPEG, PNG, WebP, TIFF or GIF images.", { field: "files", code: "not_an_image" });
      const variants = await images.makeVariants(file.buffer);
      record.webKey = keys.attachmentWeb(owner, id);
      record.thumbKey = keys.attachmentThumb(owner, id);
      record.width = variants.width;
      record.height = variants.height;
      await storage.put(record.webKey, variants.web);
      await storage.put(record.thumbKey, variants.thumb);
    }
    await storage.put(record.storageKey, file.buffer);
    return await Attachment.create(record);
  } catch (err) {
    await storage.removePrefix(keys.attachmentPrefix(owner, id)).catch(() => {});
    throw err;
  }
}

async function upload(owner, files, body, userId) {
  const found = await findOwner(owner);
  if (!files || files.length === 0) throw new ValidationError("No file received.", { field: "files", code: "required" });

  const kind = oneOf(body.kind, "kind", ATTACHMENT_KINDS);
  const visibility = oneOf(body.visibility || (kind === "photo" ? "public" : "restricted"), "visibility", VISIBILITIES);
  const title = files.length === 1 ? optionalString(body.title, "title", { max: 200 }) : null;
  // As mesmas TAGs para todos os arquivos do envio.
  const tags = tagsFrom(body.tags);

  let sortOrder = await nextSortOrder(found);
  const created = [];
  for (const file of files) {
    created.push(await storeOne({ owner: found, kind, visibility, title, tags, file, userId, sortOrder }));
    sortOrder += 1;
  }
  return created.map((a) => attachmentDto(a, { full: true }));
}

// Documentos da proposta de uma empresa (2026-12-22): tipo próprio, sempre internos, sem foto (imagem entra como
// documento, sem versões). Vários por versão da proposta.
async function uploadProposalDocuments(proposalId, files, userId) {
  const found = await findOwner({ proposalId });
  if (!files || files.length === 0) throw new ValidationError("No file received.", { field: "files", code: "required" });
  let sortOrder = await nextSortOrder(found);
  const created = [];
  for (const file of files) {
    created.push(await storeOne({ owner: found, kind: PROPOSAL_DOCUMENT_KIND, visibility: "internal", title: null, file, userId, sortOrder }));
    sortOrder += 1;
  }
  return created.map((a) => attachmentDto(a, { full: true }));
}

async function update(id, body) {
  const att = await Attachment.findByPk(uuid(id, "id"));
  if (!att) throw new NotFoundError("Attachment not found.");
  const patch = {};
  if (body.title !== undefined) patch.title = optionalString(body.title, "title", { max: 200 });
  // Documento da proposta: só o título muda (tipo e visibilidade são fixos).
  if (att.proposalId) {
    await att.update(patch);
    return attachmentDto(att, { full: true });
  }
  if (body.kind !== undefined) {
    patch.kind = oneOf(body.kind, "kind", ATTACHMENT_KINDS);
    if (patch.kind === "photo" && !att.webKey) {
      throw new ValidationError("Only images uploaded as photos can be photos.", { field: "kind", code: "not_an_image" });
    }
  }
  if (body.tags !== undefined) patch.tags = tagsFrom(body.tags);
  if (body.visibility !== undefined) patch.visibility = oneOf(body.visibility, "visibility", VISIBILITIES);
  if (body.sortOrder !== undefined && Number.isInteger(body.sortOrder)) patch.sortOrder = body.sortOrder;
  const kind = patch.kind ?? att.kind;
  patch.visibility = effectiveVisibility(kind, patch.visibility ?? att.visibility);
  await att.update(patch);
  return attachmentDto(att, { full: true });
}

async function remove(id) {
  const att = await Attachment.findByPk(uuid(id, "id"));
  if (!att) throw new NotFoundError("Attachment not found.");
  await att.destroy();
  await storage.removePrefix(keys.attachmentPrefix(att, att.id));
}

// Sugestões do campo de TAGs (ESP-10): os valores esperados (família comercial e site dos lotes do pacote, ou do
// próprio lote) e as TAGs já usadas em qualquer arquivo.
async function suggestTags(owner) {
  const found = await findOwner(owner);
  const lots = found.lotId
    ? [await Lot.findByPk(found.lotId, { attributes: ["commercialFamily", "siteName"] })]
    : (
        await PackageLot.findAll({
          where: { packageId: found.packageId },
          include: [{ model: Lot, as: "lot", attributes: ["commercialFamily", "siteName"] }]
        })
      ).map((pl) => pl.lot);
  const expected = lots.filter(Boolean).flatMap((l) => [l.commercialFamily, l.siteName]);
  const used = await sequelize.query("SELECT DISTINCT unnest(tags) AS tag FROM attachment", { type: QueryTypes.SELECT });
  return { items: tagSuggestions(expected, used.map((r) => r.tag)) };
}

// Cria um anexo a partir de um buffer já em memória (seeds).
async function createFromBuffer({ owner, kind, visibility, title, originalName, buffer, userId = null }) {
  const found = await findOwner(owner);
  const att = await storeOne({
    owner: found,
    kind,
    visibility,
    title: title || null,
    file: { originalname: Buffer.from(originalName, "utf8").toString("latin1"), buffer, size: buffer.length },
    userId,
    sortOrder: await nextSortOrder(found)
  });
  return attachmentDto(att, { full: true });
}

module.exports = { list, upload, uploadProposalDocuments, update, remove, suggestTags, createFromBuffer, ALLOWED_EXTENSIONS, MIME_BY_EXT };
