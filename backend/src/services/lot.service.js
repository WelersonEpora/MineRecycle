"use strict";

const { Op } = require("sequelize");
const { sequelize, Lot, Package, PackageLot, LotSale, Attachment, User } = require("../models");
const { NotFoundError, ValidationError, ConflictError } = require("../shared/errors");
const { planManualStatus } = require("../domain/lot-status");
const { planStorageEdit, STORAGE_MAX } = require("../domain/lot-warehousing");
const { parsePriority, planPriorityEdit, PRIORITY_MIN, PRIORITY_MAX } = require("../domain/lot-priority");
const { planLotEdit, planLotCreate, cleanField, LOT_EDIT_FIELDS, LOT_LIST_FIELDS } = require("../domain/lot-edit");
const { normalizeTag } = require("../domain/attachment-tags");
const { attachmentVisibleTo } = require("../domain/access-policy");
const { LOCK_KEY } = require("./lot-import.service");
const { optionalString, uuid, isUuid, pagination } = require("../shared/validate");
const { LOT_STATUSES } = require("../domain/constants");
const { lotDto, packageDto, attachmentDto } = require("./dto");
const { buildLotWorkbook, lotExportFileName } = require("../export/lot-export");

// Lotes na área do vendedor (2026-11-19): lista com filtros, detalhe e "Editar lote" (descrição do vendedor,
// armazenamento e, desde 2026-12-04, os campos da planilha, com a regra de domain/lot-edit.js).

function escapeLike(s) {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

const text = (v, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : "");

// Filtros: busca (nº, título, fornecedor, descrição), sistema, família, subfamília, site, armazenamento, situação, retirados
// (`withdrawn`: "1" só os retirados; padrão, só os ativos na planilha), dentro ou fora de um pacote.
function listWhere(query) {
  const where = {};
  const q = text(query.q, 100);
  if (q) {
    const like = { [Op.iLike]: `%${escapeLike(q)}%` };
    where[Op.or] = [{ lotNumber: like }, { title: like }, { masterSupplier: like }, { description: like }];
  }
  for (const [param, field] of [
    ["linkedSystem", "linkedSystem"],
    ["family", "commercialFamily"],
    ["subfamily", "subfamily"],
    ["site", "siteName"],
    ["storage", "storage"]
  ]) {
    if (query[param] === "-") where[field] = null;
    else if (text(query[param])) where[field] = text(query[param]);
  }
  // Prioridade (2026-12-17, só a equipe): número, ou "-" para os lotes sem prioridade.
  if (query.priority === "-") where.priority = null;
  else if (query.priority !== undefined && query.priority !== "") {
    const p = parsePriority(query.priority);
    if (p.value) where.priority = p.value;
  }
  if (LOT_STATUSES.includes(query.status)) where.status = query.status;
  where.withdrawnAt = query.withdrawn === "1" ? { [Op.ne]: null } : null;
  const and = [];
  if (isUuid(query.notInPackage)) {
    and.push(sequelize.literal(`NOT EXISTS (SELECT 1 FROM package_lot pl WHERE pl.lot_id = "Lot"."id" AND pl.package_id = ${sequelize.escape(query.notInPackage.toLowerCase())})`));
  }
  if (isUuid(query.inPackage)) {
    and.push(sequelize.literal(`EXISTS (SELECT 1 FROM package_lot pl WHERE pl.lot_id = "Lot"."id" AND pl.package_id = ${sequelize.escape(query.inPackage.toLowerCase())})`));
  }
  if (and.length) where[Op.and] = and;
  return where;
}

// Ordenação pela coluna da tabela (?sort=&order=asc|desc). Desempate pelo nº do lote. Armazenamento e prioridade só
// para a equipe (`seller`): ordenar por eles mostraria ao público como os lotes se agrupam.
const SORTS = ["lotNumber", "title", "masterSupplier", "linkedSystem", "commercialFamily", "subfamily", "siteName", "status"];
const SELLER_SORTS = [...SORTS, "storage", "priority"];
function lotOrder(query, fallback = [["lotNumber", "ASC"]], { seller = false } = {}) {
  if (!(seller ? SELLER_SORTS : SORTS).includes(query.sort)) return fallback;
  const dir = query.order === "desc" ? "DESC" : "ASC";
  const nulls = dir === "ASC" ? "ASC NULLS LAST" : "DESC NULLS LAST";
  const order = [[query.sort, nulls]];
  if (query.sort !== "lotNumber") order.push(["lotNumber", "ASC"]);
  return order;
}

const LIST_EXTRA = [
  [sequelize.literal(`(SELECT count(*) FROM package_lot pl WHERE pl.lot_id = "Lot"."id")::int`), "packageCount"],
  [sequelize.literal(`(SELECT count(*) FROM attachment a WHERE a.lot_id = "Lot"."id")::int`), "attachmentCount"]
];

// Primeira foto de cada lote que este acesso pode ver (miniatura nas tabelas de lotes: página do pacote, para todos, e,
// desde 2026-12-28, lista de lotes e "Adicionar lotes" do vendedor).
async function lotCovers(lotIds, access) {
  if (!lotIds.length) return new Map();
  const photos = await Attachment.findAll({
    where: { lotId: lotIds, kind: "photo", thumbKey: { [Op.ne]: null } },
    order: [["sortOrder", "ASC"], ["createdAt", "ASC"]]
  });
  const map = new Map();
  for (const p of photos) if (!map.has(p.lotId) && attachmentVisibleTo(p, access)) map.set(p.lotId, `/api/v1/files/${p.id}/thumb`);
  return map;
}

async function list(query = {}) {
  const { page, pageSize, offset } = pagination(query, { defaultSize: 50, maxSize: 500 });
  const { rows, count } = await Lot.findAndCountAll({
    where: listWhere(query),
    attributes: { include: LIST_EXTRA },
    order: lotOrder(query, undefined, { seller: true }),
    limit: pageSize,
    offset
  });
  const covers = await lotCovers(rows.map((l) => l.id), "seller");
  return {
    items: rows.map((l) =>
      lotDto(l, { seller: true, extra: { packageCount: l.get("packageCount"), attachmentCount: l.get("attachmentCount"), coverUrl: covers.get(l.id) || null } })
    ),
    total: count,
    page,
    pageSize
  };
}

// Ids de todos os lotes do filtro (para "adicionar os N filtrados" a um pacote).
async function listIds(query = {}) {
  const rows = await Lot.findAll({ where: listWhere(query), attributes: ["id"], order: [["lotNumber", "ASC"]], limit: 5000 });
  return rows.map((r) => r.id);
}

// Valores distintos para os filtros (só lotes ativos na planilha), com contagem.
async function facets() {
  const group = async (column) =>
    sequelize.query(
      `SELECT ${column} AS value, count(*)::int AS count FROM lot WHERE withdrawn_at IS NULL GROUP BY ${column} ORDER BY ${column} NULLS LAST`,
      { type: "SELECT" }
    );
  const [linkedSystem, family, subfamily, site, storage, priority, status] = await Promise.all([
    group("linked_system"),
    group("commercial_family"),
    group("subfamily"),
    group("site_name"),
    group("storage"),
    group("priority"),
    group("status")
  ]);
  const withdrawn = await Lot.count({ where: { withdrawnAt: { [Op.ne]: null } } });
  return { linkedSystem, family, subfamily, site, storage, priority, status, withdrawn };
}

async function get(id) {
  const lot = await Lot.findByPk(uuid(id, "id"), {
    include: [
      { model: User, as: "manualStatusUser", attributes: ["name"] },
      { model: User, as: "storageEditedUser", attributes: ["name"] },
      { model: User, as: "priorityEditedUser", attributes: ["name"] },
      { model: User, as: "dataEditedUser", attributes: ["name"] },
      { model: User, as: "creator", attributes: ["name"] }
    ]
  });
  if (!lot) throw new NotFoundError("Lot not found.");
  const packages = await Package.findAll({
    include: [{ model: PackageLot, as: "packageLots", where: { lotId: lot.id }, attributes: [] }],
    order: [["name", "ASC"]]
  });
  const sales = await LotSale.findAll({ where: { lotId: lot.id }, attributes: ["packageId"] });
  const soldBy = new Set(sales.map((s) => s.packageId));
  const attachments = await Attachment.findAll({ where: { lotId: lot.id }, order: [["sortOrder", "ASC"], ["createdAt", "ASC"]] });
  return {
    ...lotDto(lot, { seller: true, extra: {
        manualStatusByName: lot.manualStatusUser?.name ?? null,
        storageEditedByName: lot.storageEditedUser?.name ?? null,
        priorityEditedByName: lot.priorityEditedUser?.name ?? null,
        dataEditedByName: lot.dataEditedUser?.name ?? null,
        createdByName: lot.creator?.name ?? null
      }
    }),
    packages: packages.map((p) => packageDto(p, { soldThisLot: soldBy.has(p.id) })),
    attachments: attachments.map((a) => attachmentDto(a, { full: true }))
  };
}

const LIST_COLUMNS = { masterSupplier: "master_supplier", siteName: "site_name", linkedSystem: "linked_system", commercialFamily: "commercial_family" };

// Valores existentes na base para os campos de lista (sugestões de "Editar lote"), de todos os lotes não retirados,
// com quantos lotes usam cada um: [{ value, count }].
async function fieldValues() {
  const out = {};
  for (const field of LOT_LIST_FIELDS) {
    const column = LIST_COLUMNS[field];
    const rows = await sequelize.query(
      `SELECT ${column} AS value, COUNT(*)::int AS count FROM lot WHERE ${column} IS NOT NULL AND withdrawn_at IS NULL GROUP BY ${column} ORDER BY ${column}`,
      { type: "SELECT" }
    );
    out[field] = rows.map((r) => ({ value: r.value, count: r.count }));
  }
  return out;
}

// Para os campos de lista enviados: os valores de outros lotes (inclusive retirados) que batem com o enviado sem
// maiúsculas, acentos nem espaços (planLotEdit escolhe a grafia). Os poucos milhares de lotes cabem na memória.
async function knownValues(lotId, input, transaction) {
  const known = {};
  for (const field of LOT_LIST_FIELDS) {
    const value = typeof input[field] === "string" ? cleanField(input[field]) : null;
    if (!value) continue;
    const column = LIST_COLUMNS[field];
    const rows = await sequelize.query(`SELECT DISTINCT ${column} AS value FROM lot WHERE ${column} IS NOT NULL AND id <> :lotId ORDER BY ${column}`, {
      type: "SELECT",
      replacements: { lotId },
      transaction
    });
    const key = normalizeTag(value);
    known[field] = rows.map((r) => r.value).filter((v) => normalizeTag(v) === key);
  }
  return known;
}

const LOT_EDIT_ERRORS = {
  required: ["The lot description is required.", "LOT_TITLE_REQUIRED"],
  too_long: ["The value is too long.", "LOT_VALUE_TOO_LONG"]
};
const LOT_REQUIRED_ERRORS = { linkedSystem: ["The linked system is required.", "LOT_LINKED_SYSTEM_REQUIRED"] };

function lotEditError(error) {
  const [message, code] = (error.code === "required" && LOT_REQUIRED_ERRORS[error.field]) || LOT_EDIT_ERRORS[error.code] || ["Invalid field.", undefined];
  return new ValidationError(message, error, code);
}

// "Editar lote" numa gravação só: descrição do vendedor, armazenamento (2026-11-30, regra de setStorage) e os seis
// campos da planilha (ESP-06, 2026-12-04): a edição de cada campo vale até uma reimportação trazer outro valor para
// ele. Tudo é validado antes de gravar qualquer coisa. Os pacotes do lote não mudam. Usa a trava da importação.
async function update(id, body, userId) {
  const lotId = uuid(id, "id");
  const description = body.description === undefined ? undefined : optionalString(body.description, "description", { max: 20000 });
  const input = Object.fromEntries(LOT_EDIT_FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));
  await sequelize.transaction(async (transaction) => {
    await sequelize.query(`SELECT pg_advisory_xact_lock(${LOCK_KEY})`, { transaction });
    const lot = await Lot.findByPk(lotId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!lot) throw new NotFoundError("Lot not found.");
    if (body.storage !== undefined && planStorageEdit(lot, body.storage).error) {
      throw new ValidationError("Storage is too long.", { field: "storage", code: "too_long", max: STORAGE_MAX });
    }
    if (body.priority !== undefined && planPriorityEdit(lot, body.priority).error) throw priorityError();
    const plan = planLotEdit(lot.get({ plain: true }), input, await knownValues(lotId, input, transaction));
    if (plan.error) throw lotEditError(plan.error);
    const patch = {};
    if (description !== undefined) patch.description = description;
    if (plan.changed) {
      // Lote da planilha: "editado" enquanto algum campo difere da planilha. Criado no sistema: só a última edição.
      const edited = lot.source === "system" || Object.keys(plan.sheetValues).length > 0;
      Object.assign(patch, plan.changes, { sheetValues: plan.sheetValues, dataEditedBy: edited ? userId : null, dataEditedAt: edited ? new Date() : null });
    }
    if (Object.keys(patch).length) await lot.update({ ...patch, updatedBy: userId }, { transaction });
  });
  // Fora da transação acima: setStorage e setPriority têm a própria (com a mesma trava). Já validado.
  if (body.storage !== undefined) await setStorage({ lotIds: [lotId], storage: body.storage }, userId);
  if (body.priority !== undefined) await setPriority({ lotIds: [lotId], priority: body.priority }, userId);
  return get(lotId);
}

function priorityError() {
  return new ValidationError(
    `The priority must be a whole number from ${PRIORITY_MIN} to ${PRIORITY_MAX}.`,
    { field: "priority", code: "invalid", min: PRIORITY_MIN, max: PRIORITY_MAX },
    "LOT_PRIORITY_INVALID"
  );
}

// Nenhum lote tem este id: knownValues de um lote que ainda não existe (criação) olha todos os outros.
const NO_LOT = "00000000-0000-0000-0000-000000000000";

// Próximo nº da sequência dos lotes criados no sistema (a partir de 10000), pulando número que já exista (ex.: a
// planilha trouxe um lote 10003). Número usado não volta.
async function nextSystemNumber(transaction) {
  for (;;) {
    const [[{ n }]] = await sequelize.query(`SELECT nextval('lot_system_number_seq')::text AS n`, { transaction });
    if (!(await Lot.count({ where: { lotNumber: n }, transaction }))) return n;
  }
}

// Novo lote criado no sistema (ESP-13, decisões de 2026-12-11). body = { title, linkedSystem (obrigatórios),
// masterSupplier, siteName, commercialFamily, storage, description, status (padrão "unavailable"), note }.
// O nº é gerado aqui. A situação fica no ajuste manual (não há planilha a seguir), com quem e quando. O lote não entra
// em pacote nenhum sozinho. Usa a trava da importação (uma importação em andamento não se cruza com o nº novo).
async function create(body, userId) {
  const status = body.status === undefined || body.status === null || body.status === "" ? "unavailable" : body.status;
  if (!LOT_STATUSES.includes(status)) throw new ValidationError("Invalid lot status.", { field: "status" }, "LOT_STATUS_INVALID");
  const note = optionalString(body.note, "note", { max: 2000 });
  const description = optionalString(body.description, "description", { max: 20000 });
  const storage = planStorageEdit({ source: "system" }, body.storage);
  if (storage.error) throw new ValidationError("Storage is too long.", { field: "storage", code: "too_long", max: STORAGE_MAX });
  const priority = planPriorityEdit({ source: "system" }, body.priority);
  if (priority.error) throw priorityError();
  const input = Object.fromEntries(LOT_EDIT_FIELDS.map((f) => [f, body[f] ?? null]));
  const id = await sequelize.transaction(async (transaction) => {
    await sequelize.query(`SELECT pg_advisory_xact_lock(${LOCK_KEY})`, { transaction });
    const plan = planLotCreate(input, await knownValues(NO_LOT, input, transaction));
    if (plan.error) throw lotEditError(plan.error);
    const now = new Date();
    const lot = await Lot.create(
      {
        lotNumber: await nextSystemNumber(transaction),
        ...plan.values,
        description,
        storage: storage.storage,
        priority: priority.priority,
        source: "system",
        sheetStatus: "available",
        status,
        manualStatus: status,
        manualStatusNote: note,
        manualStatusBy: userId,
        manualStatusAt: now,
        createdBy: userId,
        updatedBy: userId
      },
      { transaction }
    );
    return lot.id;
  });
  return get(id);
}

// Armazenamento de um ou vários lotes (2026-11-30): { lotIds, storage } (vazio = sem valor). A edição vale até a
// planilha trazer outro valor para o lote; editar para o valor da planilha volta a seguir a planilha
// (domain/lot-warehousing.js). Usa a trava da importação, como o ajuste da situação. Devolve quantos lotes mudaram.
async function setStorage(body, userId) {
  const ids = lotIdsOf(body);
  if (body.storage !== null && body.storage !== undefined && typeof body.storage !== "string") {
    throw new ValidationError("Invalid storage.", { field: "storage", code: "invalid" });
  }
  return sequelize.transaction(async (transaction) => {
    await sequelize.query(`SELECT pg_advisory_xact_lock(${LOCK_KEY})`, { transaction });
    const lots = await Lot.findAll({ where: { id: ids }, attributes: ["id", "source", "storage", "sheetStorage", "storageEditedAt"], transaction, lock: transaction.LOCK.UPDATE });
    if (lots.length !== ids.length) throw new ValidationError("Lot not found.", { field: "lotIds", code: "invalid" });
    const now = new Date();
    let updated = 0;
    for (const lot of lots) {
      const plan = planStorageEdit(lot, body.storage);
      if (plan.error) throw new ValidationError("Storage is too long.", { field: "storage", code: plan.error, max: STORAGE_MAX });
      const wasEdited = Boolean(lot.storageEditedAt);
      if (plan.storage === (lot.storage ?? null) && plan.edited === wasEdited) continue;
      await lot.update(
        { storage: plan.storage, storageEditedBy: plan.edited ? userId : null, storageEditedAt: plan.edited ? now : null, updatedBy: userId },
        { transaction }
      );
      updated += 1;
    }
    return { updated };
  });
}

// Prioridade de venda de um ou vários lotes (2026-12-17): { lotIds, priority } (vazio = sem valor). Mesma regra do
// armazenamento: a edição vale até a planilha trazer outro valor para o lote; editar para o valor da planilha volta a
// segui-la (domain/lot-priority.js). Usa a trava da importação. Devolve quantos lotes mudaram.
async function setPriority(body, userId) {
  const ids = lotIdsOf(body);
  if (planPriorityEdit({}, body.priority).error) throw priorityError();
  return sequelize.transaction(async (transaction) => {
    await sequelize.query(`SELECT pg_advisory_xact_lock(${LOCK_KEY})`, { transaction });
    const lots = await Lot.findAll({ where: { id: ids }, attributes: ["id", "source", "priority", "sheetPriority", "priorityEditedAt"], transaction, lock: transaction.LOCK.UPDATE });
    if (lots.length !== ids.length) throw new ValidationError("Lot not found.", { field: "lotIds", code: "invalid" });
    const now = new Date();
    let updated = 0;
    for (const lot of lots) {
      const plan = planPriorityEdit(lot, body.priority);
      if (plan.priority === (lot.priority ?? null) && plan.edited === Boolean(lot.priorityEditedAt)) continue;
      await lot.update(
        { priority: plan.priority, priorityEditedBy: plan.edited ? userId : null, priorityEditedAt: plan.edited ? now : null, updatedBy: userId },
        { transaction }
      );
      updated += 1;
    }
    return { updated };
  });
}

// Ids dos lotes de uma edição em massa (sem repetição), validados.
function lotIdsOf(body) {
  const value = body?.lotIds;
  if (!Array.isArray(value) || value.length === 0) throw new ValidationError("Choose at least one lot.", { field: "lotIds", code: "required" });
  if (value.length > 5000) throw new ValidationError("Too many lots.", { field: "lotIds", code: "too_long" });
  return [...new Set(value.map((v) => uuid(v, "lotIds")))];
}

// Ajuste manual da situação (2026-11-24). body = { status: "available" | "sold" | "unavailable" | null, note }.
// null volta a seguir a planilha. Lote vendido por pacote ou retirado não aceita ajuste (regra em lot-status.js).
// Usa a trava da importação: uma importação em andamento não grava por cima do ajuste (e o ajuste muda a impressão
// digital, então uma prévia aberta fica velha).
async function setStatus(id, body, userId) {
  const lotId = uuid(id, "id");
  const to = body.status === null || body.status === "" ? null : body.status;
  const note = optionalString(body.note, "note", { max: 2000 });
  await sequelize.transaction(async (transaction) => {
    await sequelize.query(`SELECT pg_advisory_xact_lock(${LOCK_KEY})`, { transaction });
    const lot = await Lot.findByPk(lotId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!lot) throw new NotFoundError("Lot not found.");
    const sales = await LotSale.findAll({
      where: { lotId },
      include: [{ model: Package, as: "package", attributes: ["number"] }],
      transaction
    });
    // Lote criado no sistema não tem planilha a seguir: a situação é sempre a escolhida (ESP-13).
    if (to === null && lot.source === "system") throw new ValidationError("Choose a status for this lot.", { field: "status" }, "LOT_STATUS_INVALID");
    const plan = planManualStatus({ ...lot.get({ plain: true }), saleCount: sales.length }, to);
    if (plan.error === "LOT_STATUS_INVALID") throw new ValidationError("Invalid lot status.", { field: "status" }, plan.error);
    if (plan.error === "LOT_WITHDRAWN") throw new ConflictError("This lot was withdrawn from the spreadsheet.", null, plan.error);
    if (plan.error === "LOT_SOLD_BY_PACKAGE") {
      const packages = sales.map((s) => s.package?.number).filter(Boolean).sort((a, b) => a - b);
      throw new ConflictError("This lot was sold by a package. Undo the package sale first.", { packages }, plan.error);
    }
    const manual = plan.manualStatus !== null;
    await lot.update(
      {
        status: plan.status,
        manualStatus: plan.manualStatus,
        manualStatusNote: manual ? note : null,
        manualStatusBy: manual ? userId : null,
        manualStatusAt: manual ? new Date() : null,
        updatedBy: userId
      },
      { transaction }
    );
  });
  return get(lotId);
}

// Planilha com todos os lotes não retirados, no formato da importação (export/lot-export.js). Sem filtro, de propósito:
// lote fora do arquivo vira retirado se o arquivo for importado de volta.
async function exportWorkbook(lang) {
  const language = lang === "pt" ? "pt" : "en";
  const lots = await Lot.findAll({
    where: { withdrawnAt: null },
    attributes: { include: [[sequelize.literal(`(SELECT count(*) FROM attachment a WHERE a.lot_id = "Lot"."id")::int`), "attachmentCount"]] },
    include: [{ model: PackageLot, as: "packageLots", attributes: ["packageId"], include: [{ model: Package, as: "package", attributes: ["number", "name"] }] }]
  });
  const rows = lots.map((l) => ({
    ...l.get({ plain: true }),
    attachmentCount: l.get("attachmentCount"),
    packages: l.packageLots
      .map((pl) => pl.package)
      .filter(Boolean)
      .sort((a, b) => a.number - b.number)
  }));
  return { buffer: buildLotWorkbook(rows, { lang: language }), fileName: lotExportFileName(new Date(), language) };
}

module.exports = { list, listIds, facets, fieldValues, get, create, update, setStatus, setStorage, setPriority, lotOrder, lotCovers, exportWorkbook };
