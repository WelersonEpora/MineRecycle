"use strict";

const { Op } = require("sequelize");
const { sequelize, Package, Origin, Lot, PackageLot, PackageLotEvent, Attachment, AccessLinkPackage, LotSale, User, BuyerOpportunity } = require("../models");
const { compareLotNumbers } = require("../domain/auto-packages");
const { NotFoundError, ConflictError, ValidationError } = require("../shared/errors");
const { oneOf, positiveInt, uuid, isUuid, pagination } = require("../shared/validate");
const { parsePackageInput } = require("../domain/package-input");
const { PACKAGE_STATUSES, PUBLIC_STATUSES, PACKAGE_SOURCES } = require("../domain/constants");
const { parseCatalogQuery, filterCatalog } = require("../domain/catalog-filter");
const { packageAccess, isEffectivelyRestricted, attachmentVisibleTo, canSendInquiry, lotVisibleTo } = require("../domain/access-policy");
const { saleSummary } = require("../domain/package-sale");
const { parseLotFacetQuery, lotFacets, LOT_FACET_FIELDS, LOT_FACET_NONE } = require("../domain/lot-facets");
const { packageContact, isAvailableResponsible } = require("../domain/package-contact");
const { storage, keys } = require("../storage");
const originService = require("./origin.service");
const contactService = require("./contact.service");
const accessLog = require("./access-log.service");
const packageLots = require("./package-lots");
const { lotOrder } = require("./lot.service");
const { packageDto, lotDto, attachmentDto } = require("./dto");
const { parsePriority } = require("../domain/lot-priority");

// Pacote = agrupamento de lotes (decisão de 2026-11-19). Automático (um por valor das colunas de agrupamento da
// planilha; os lotes vêm da importação) ou montado pelo vendedor (manual; ele escolhe os lotes).

// Ordem do catálogo e das listas: nome, depois o ID.
const PACKAGE_ORDER = [
  ["name", "ASC"],
  ["number", "ASC"]
];
const ORIGIN_INCLUDE = { model: Origin, as: "origin", attributes: ["id", "name", "code", "active"] };
// Responsável (2026-11-26), com o contato público (a página do pacote mostra o dele ou, na falta, o da equipe).
const RESPONSIBLE_INCLUDE = { model: User, as: "responsible", attributes: ["id", "name", "active", "deletedAt", "contactEmail", "contactWhatsapp"] };
const ATTACHMENT_COUNT = [sequelize.literal(`(SELECT count(*) FROM attachment a WHERE a.package_id = "Package"."id")::int`), "attachmentCount"];
// Todos os lotes ligados (o vendedor vê também os retirados e os fora da venda).
const ALL_LOT_COUNT = [sequelize.literal(`(SELECT count(*) FROM package_lot pl WHERE pl.package_id = "Package"."id")::int`), "allLotCount"];

function escapeLike(s) {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

// Texto buscado no nome e na descrição do pacote e no nº, título e fornecedor dos lotes. `sellerOnly`: inclui lotes
// retirados e fora da venda (o público só acha pelo que pode ver).
function textConditions(q, { sellerOnly = false } = {}) {
  const like = sequelize.escape(`%${escapeLike(q)}%`);
  const offered = sellerOnly ? "" : "AND l.withdrawn_at IS NULL AND l.status <> 'unavailable'";
  const conditions = [
    { name: { [Op.iLike]: `%${escapeLike(q)}%` } },
    { description: { [Op.iLike]: `%${escapeLike(q)}%` } },
    sequelize.literal(`EXISTS (SELECT 1 FROM package_lot pl JOIN lot l ON l.id = pl.lot_id WHERE pl.package_id = "Package"."id" ${offered}
      AND (l.lot_number ILIKE ${like} OR l.title ILIKE ${like} OR l.master_supplier ILIKE ${like} OR l.description ILIKE ${like}))`)
  ];
  if (/^\d+$/.test(q) && q.length <= 9) conditions.push({ number: Number(q) });
  return conditions;
}

// Capa de cada pacote (cartão do catálogo, link do comprador e lista do vendedor; a mesma nas três, ESP-11): a primeira
// foto pública do pacote ou, se ele não tiver nenhuma, a primeira foto pública de lote, na ordem dos lotes no pacote e,
// dentro do lote, na ordem das fotos. Só lote em oferta (nem retirado, nem fora da venda), como o público vê.
async function coverThumbs(packageIds) {
  if (!packageIds.length) return new Map();
  const photos = await Attachment.findAll({
    where: { packageId: packageIds, kind: "photo", visibility: "public", thumbKey: { [Op.ne]: null } },
    order: [["sortOrder", "ASC"], ["createdAt", "ASC"]],
    attributes: ["id", "packageId"]
  });
  const map = new Map();
  for (const p of photos) if (!map.has(p.packageId)) map.set(p.packageId, `/api/v1/files/${p.id}/thumb`);
  const missing = packageIds.filter((id) => !map.has(id));
  if (!missing.length) return map;
  const lotPhotos = await sequelize.query(
    `SELECT DISTINCT ON (pl.package_id) pl.package_id AS "packageId", a.id
       FROM package_lot pl
       JOIN lot l ON l.id = pl.lot_id
       JOIN attachment a ON a.lot_id = l.id
      WHERE pl.package_id IN (:ids) AND a.kind = 'photo' AND a.visibility = 'public' AND a.thumb_key IS NOT NULL
        AND l.withdrawn_at IS NULL AND l.status <> 'unavailable'
      ORDER BY pl.package_id, pl.position, l.lot_number, a.sort_order, a.created_at`,
    { type: "SELECT", replacements: { ids: missing } }
  );
  for (const p of lotPhotos) map.set(p.packageId, `/api/v1/files/${p.id}/thumb`);
  return map;
}

// ---------- Catálogo público e link do comprador ----------

// Lista com filtros e contagens. `where` limita ao que o visitante pode ver. Pacote sem nenhum lote em oferta não
// aparece (ex.: pacote automático esvaziado pela planilha).
async function browse(where, query, { negotiationToggle }) {
  const f = parseCatalogQuery(query);
  const conditions = [where, sequelize.literal(`EXISTS (SELECT 1 ${packageLots.OFFERED})`)];
  if (f.q) conditions.push({ [Op.or]: textConditions(f.q) });
  const packages = await Package.findAll({
    where: { [Op.and]: conditions },
    attributes: { include: packageLots.CARD_STATS },
    include: [ORIGIN_INCLUDE],
    order: PACKAGE_ORDER
  });
  const plain = packages.map((p) => ({ p, source: p.source, originCode: p.origin?.code, sites: packageLots.cardExtra(p).sites, status: p.status }));
  const { items, facets } = filterCatalog(plain, f, { negotiationToggle });
  const covers = await coverThumbs(items.map((x) => x.p.id));
  const names = new Map(packages.filter((p) => p.origin).map((p) => [p.origin.code, p.origin.name]));
  facets.origin.options = facets.origin.options.map((o) => ({ ...o, name: names.get(o.value) || o.value }));
  return {
    items: items.map(({ p }) => packageDto(p, { ...packageLots.cardExtra(p), coverUrl: covers.get(p.id) || null })),
    facets
  };
}

// Catálogo público: ativos e em negociação, sempre (ESP-07, 2026-12-04: a caixa "Mostrar pacotes em negociação" saiu;
// a opção negotiationToggle continua em filterCatalog, sem uso); nunca vendido, rascunho ou inativo.
async function listPublic(query = {}) {
  return browse({ status: PUBLIC_STATUSES }, query, { negotiationToggle: false });
}

async function findAccessible(number, viewer) {
  const n = positiveInt(number, "number");
  const pkg = await Package.findOne({ where: { number: n }, attributes: { include: packageLots.CARD_STATS }, include: [ORIGIN_INCLUDE, RESPONSIBLE_INCLUDE] });
  const access = packageAccess(pkg, viewer);
  // Pacote inexistente e pacote fora do alcance dão a mesma resposta.
  if (!access) throw new NotFoundError("Package not found.");
  return { pkg, access };
}

async function getForViewer(number, viewer, req) {
  const { pkg, access } = await findAccessible(number, viewer);
  const full = access !== "public";
  const attachments = await Attachment.findAll({ where: { packageId: pkg.id }, order: [["sortOrder", "ASC"], ["createdAt", "ASC"]] });
  const visible = attachments.filter((a) => attachmentVisibleTo(a, access));
  // Só conta o que o comprador veria pelo link (internos ficam de fora).
  const restrictedCount = attachments.filter((a) => isEffectivelyRestricted(a) && attachmentVisibleTo(a, "buyer")).length;
  const summary = await packageLots.summaryOf(pkg.id);

  if (access === "buyer") await accessLog.record(viewer.link.id, "view_package", { packageId: pkg.id }, req);

  return {
    package: packageDto(pkg, packageLots.cardExtra(pkg)),
    access,
    attachments: visible.map((a) => attachmentDto(a, { full })),
    // O público sabe que existem documentos restritos (sem ver quais), para pedir acesso.
    restrictedCount: full ? undefined : restrictedCount,
    // Formulário de pedido: visitante e comprador; nunca pacote vendido ou sem lote disponível.
    canInquire: canSendInquiry(pkg, access, summary),
    // Contato da página: o do responsável pelo pacote ou, na falta, o da equipe (domain/package-contact.js).
    contact: packageContact(pkg.responsible, await contactService.get()),
    buyerLink: access === "buyer" ? { label: viewer.link.label, expiresAt: viewer.link.expiresAt } : undefined
  };
}

// Anexos que cada acesso vê (mesma regra de attachmentVisibleTo), para contar sem revelar os que não vê.
const VISIBLE_ATTACHMENT_SQL = {
  seller: "",
  buyer: "AND a.visibility <> 'internal'",
  public: "AND a.visibility = 'public' AND a.kind <> 'proposal'"
};

// Lotes do pacote que este acesso vê: `seller` todos; os outros, só os em oferta (nem retirados, nem fora da venda).
const visibleLotsWhere = (access) => (access === "seller" ? {} : { withdrawnAt: null, status: { [Op.ne]: "unavailable" } });

// Busca dos lotes do pacote pelos arquivos do lote (decisão de 2026-12-14): o lote também é achado quando uma TAG ou o
// título de um arquivo dele (foto ou documento) contém o texto buscado. Só contam os arquivos que este acesso pode ver
// (senão a busca revelaria um arquivo interno ou restrito). Vale só para a busca, não para os chips de família e site.
function lotFileTextCondition(q, access) {
  const like = sequelize.escape(`%${escapeLike(q)}%`);
  return sequelize.literal(`EXISTS (SELECT 1 FROM attachment a WHERE a.lot_id = "Lot"."id" ${VISIBLE_ATTACHMENT_SQL[access]}
    AND (a.title ILIKE ${like} OR EXISTS (SELECT 1 FROM unnest(a.tags) AS tag WHERE tag ILIKE ${like})))`);
}

// Fotos dos lotes do pacote (ESP-11, 2026-12-11), para a galeria: na ordem dos lotes no pacote (nunca a ordenação da
// tabela) e, dentro do lote, na ordem das fotos; só as que este acesso pode ver. `where` = filtro dos lotes.
async function lotPhotos(pkg, access, where) {
  const lots = await Lot.findAll({
    where,
    include: [{ model: PackageLot, as: "packageLots", where: { packageId: pkg.id }, attributes: ["position"] }],
    attributes: ["id", "lotNumber"]
  });
  const rank = new Map(
    lots
      .map((l) => ({ id: l.id, position: l.packageLots[0]?.position ?? 0, lotNumber: l.lotNumber }))
      .sort((a, b) => a.position - b.position || compareLotNumbers(a.lotNumber, b.lotNumber))
      .map((l, i) => [l.id, i])
  );
  if (!rank.size) return [];
  const photos = await Attachment.findAll({
    where: { lotId: [...rank.keys()], kind: "photo", webKey: { [Op.ne]: null } },
    order: [["sortOrder", "ASC"], ["createdAt", "ASC"]]
  });
  return photos
    .filter((a) => attachmentVisibleTo(a, access))
    .sort((a, b) => rank.get(a.lotId) - rank.get(b.lotId))
    .map((a) => attachmentDto(a, { full: access !== "public" }));
}

// Lotes do pacote, paginados, na ordem do pacote. `seller`: todos, com os campos internos; senão, só os visíveis.
// Junto (ESP-11): `lotPhotos`, as fotos dos lotes que passam no filtro (todas, não só as da página), e
// `lotPhotoTotal`, quantas fotos de lote há sem filtro (para a galeria dizer "3 de 40 fotos").
async function lotsPage(pkg, access, query = {}, { withPhotos = false } = {}) {
  const { page, pageSize, offset } = pagination(query, { defaultSize: 50, maxSize: 500 });
  const visible = visibleLotsWhere(access);
  const base = { ...visible };
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  if (q) {
    const like = { [Op.iLike]: `%${escapeLike(q)}%` };
    base[Op.or] = [
      { lotNumber: like },
      { title: like },
      { masterSupplier: like },
      { description: like },
      { commercialFamily: like },
      { siteName: like },
      lotFileTextCondition(q, access)
    ];
  }
  const inPackage = [{ model: PackageLot, as: "packageLots", where: { packageId: pkg.id }, attributes: [] }];
  // Chips de Família e Site (2026-12-03): contagens sobre os lotes do pacote que este acesso vê e a busca acha.
  const f = parseLotFacetQuery(query);
  const pool = await Lot.findAll({ where: base, include: inPackage, attributes: Object.values(LOT_FACET_FIELDS), raw: true });
  const facets = lotFacets(pool, f);
  const where = { ...base };
  for (const [key, field] of Object.entries(LOT_FACET_FIELDS)) {
    if (f[key] === LOT_FACET_NONE) where[field] = { [Op.or]: [null, ""] };
    else if (f[key]) where[field] = f[key];
  }
  const filtered = Boolean(q || f.family || f.site);
  const photos = withPhotos ? await lotPhotos(pkg, access, where) : undefined;
  let lotPhotoTotal;
  if (withPhotos) lotPhotoTotal = filtered ? (await lotPhotos(pkg, access, visible)).length : photos.length;
  const { rows, count } = await Lot.findAndCountAll({
    where,
    include: inPackage,
    attributes: {
      include: [
        [sequelize.literal(`(SELECT pl.position FROM package_lot pl WHERE pl.lot_id = "Lot"."id" AND pl.package_id = ${sequelize.escape(pkg.id)})`), "position"],
        [sequelize.literal(`(SELECT count(*) FROM attachment a WHERE a.lot_id = "Lot"."id" ${VISIBLE_ATTACHMENT_SQL[access]})::int`), "attachmentCount"]
      ]
    },
    // Ordem do pacote, ou a coluna escolhida na tabela.
    order: lotOrder(query, [
      [sequelize.literal(`"position"`), "ASC"],
      ["lotNumber", "ASC"]
    ], { seller: access === "seller" }),
    limit: pageSize,
    offset,
    subQuery: false
  });
  const covers = await lotCovers(rows.map((l) => l.id), access);
  return {
    items: rows
      .filter((l) => lotVisibleTo(l, access))
      .map((l) => lotDto(l, { seller: access === "seller", extra: { attachmentCount: l.get("attachmentCount"), coverUrl: covers.get(l.id) || null } })),
    total: count,
    page,
    pageSize,
    facets,
    lotPhotos: photos,
    lotPhotoTotal
  };
}

// Primeira foto de cada lote que este acesso pode ver.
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

async function listLotsForViewer(number, viewer, query) {
  const { pkg, access } = await findAccessible(number, viewer);
  return lotsPage(pkg, access, query, { withPhotos: true });
}

// Um lote dentro do pacote, com os anexos do lote que o visitante pode ver.
async function getLotForViewer(number, lotId, viewer) {
  const { pkg, access } = await findAccessible(number, viewer);
  const link = isUuid(lotId) ? await PackageLot.findOne({ where: { packageId: pkg.id, lotId: lotId.toLowerCase() } }) : null;
  const lot = link ? await Lot.findByPk(link.lotId) : null;
  if (!lot || !lotVisibleTo(lot, access)) throw new NotFoundError("Lot not found.");
  const attachments = await Attachment.findAll({ where: { lotId: lot.id }, order: [["sortOrder", "ASC"], ["createdAt", "ASC"]] });
  return {
    lot: lotDto(lot, { seller: access === "seller" }),
    attachments: attachments.filter((a) => attachmentVisibleTo(a, access)).map((a) => attachmentDto(a, { full: access !== "public" }))
  };
}

// ---------- Área do vendedor ----------

async function findPackage(id, options = {}) {
  const pkg = await Package.findByPk(uuid(id, "id"), options);
  if (!pkg) throw new NotFoundError("Package not found.");
  return pkg;
}

async function assertNumberFree(number, exceptId = null) {
  const clash = await Package.findOne({ where: { number, ...(exceptId ? { id: { [Op.ne]: exceptId } } : {}) } });
  if (clash) throw new ConflictError("A package with this number already exists.", { field: "number" }, "NUMBER_TAKEN");
}

async function nextNumber(transaction) {
  return ((await Package.max("number", { transaction })) || 0) + 1;
}

// Campos do responsável que a área do vendedor recebe (o público só recebe o contato da página). `shown`: a página do
// pacote mostra o contato dele (ativo e com contato preenchido); senão, mostra o da equipe.
function responsibleExtra(p) {
  const r = p.responsible;
  if (!r) return { responsibleId: p.responsibleId ?? null, responsible: null };
  const shown = packageContact(r, null).source === "responsible";
  return { responsibleId: p.responsibleId, responsible: { id: r.id, name: r.name, active: isAvailableResponsible(r), shown } };
}

// Responsável escolhido na tela: vazio = sem responsável; senão, usuário ativo. `current`: o atual continua aceito mesmo
// inativo (salvar o pacote sem mexer no campo não pode falhar).
async function resolveResponsible(value, current = null) {
  if (value === null || value === "" || value === undefined) return null;
  const id = uuid(value, "responsibleId");
  if (id === current) return id;
  const user = await User.findOne({ where: { id, active: true, deletedAt: null }, attributes: ["id"] });
  if (!user) throw new ValidationError("Choose an active user.", { field: "responsibleId", code: "invalid" }, "RESPONSIBLE_INVALID");
  return id;
}

function sellerWhere(query) {
  const conditions = [];
  if (PACKAGE_STATUSES.includes(query.status)) conditions.push({ status: query.status });
  if (PACKAGE_SOURCES.includes(query.level)) conditions.push({ source: query.level });
  if (isUuid(query.originId)) conditions.push({ originId: query.originId.toLowerCase() });
  const site = typeof query.site === "string" ? query.site.trim().slice(0, 120) : "";
  if (site) {
    conditions.push(
      sequelize.literal(`EXISTS (SELECT 1 FROM package_lot pl JOIN lot l ON l.id = pl.lot_id WHERE pl.package_id = "Package"."id" AND l.site_name = ${sequelize.escape(site)})`)
    );
  }
  // Fase do pacote (2026-12-22): número, ou "-" para os pacotes sem fase.
  if (query.phase === "-") conditions.push({ phase: null });
  else if (/^\d{1,2}$/.test(String(query.phase ?? ""))) conditions.push({ phase: Number(query.phase) });
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  if (q) conditions.push({ [Op.or]: textConditions(q, { sellerOnly: true }) });
  return { [Op.and]: conditions };
}

async function listForSeller(query = {}) {
  const packages = await Package.findAll({
    where: sellerWhere(query),
    attributes: { include: [...packageLots.CARD_STATS, ALL_LOT_COUNT, ATTACHMENT_COUNT] },
    include: [ORIGIN_INCLUDE, RESPONSIBLE_INCLUDE],
    order: PACKAGE_ORDER
  });
  const covers = await coverThumbs(packages.map((p) => p.id));
  return packages.map((p) =>
    packageDto(p, {
      ...packageLots.cardExtra(p),
      ...responsibleExtra(p),
      allLotCount: p.get("allLotCount"),
      attachmentCount: p.get("attachmentCount"),
      phase: p.phase ?? null,
      coverUrl: covers.get(p.id) || null
    })
  );
}

async function getForSeller(id) {
  const pkg = await findPackage(id, {
    attributes: { include: [...packageLots.CARD_STATS, ALL_LOT_COUNT, ATTACHMENT_COUNT] },
    include: [ORIGIN_INCLUDE, RESPONSIBLE_INCLUDE]
  });
  const linkCount = await AccessLinkPackage.count({ where: { packageId: pkg.id } });
  const buyerCount = await BuyerOpportunity.count({ where: { packageId: pkg.id } });
  return packageDto(pkg, {
    ...packageLots.cardExtra(pkg),
    ...responsibleExtra(pkg),
    allLotCount: pkg.get("allLotCount"),
    attachmentCount: pkg.get("attachmentCount"),
    phase: pkg.phase ?? null,
    linkCount,
    buyerCount
  });
}

async function listLotsForSeller(id, query) {
  return lotsPage(await findPackage(id), "seller", query);
}

// Origem: opcional desde 2026-11-19 (vazio = sem origem).
async function resolveOrigin(value, current = null) {
  if (value === null || value === "" || value === undefined) return null;
  return originService.resolveForPackage(value, current);
}

// Novo pacote montado pelo vendedor (manual). `lotIds` opcional: já entra com esses lotes.
async function create(body, userId) {
  const data = parsePackageInput(body, { partial: false });
  data.originId = await resolveOrigin(body.originId);
  data.responsibleId = await resolveResponsible(body.responsibleId);
  if (body.phase !== undefined) data.phase = phaseOf(body.phase);
  const lotIds = body.lotIds === undefined ? [] : await parseLotIds(body.lotIds);
  const id = await sequelize.transaction(async (transaction) => {
    if (data.number === undefined) data.number = await nextNumber(transaction);
    else await assertNumberFree(data.number);
    const pkg = await Package.create({ ...data, source: "manual", sourceValue: null, status: "draft", createdBy: userId, updatedBy: userId }, { transaction });
    if (lotIds.length) await PackageLot.bulkCreate(lotIds.map((lotId, position) => ({ packageId: pkg.id, lotId, position })), { transaction });
    return pkg.id;
  });
  return getForSeller(id);
}

// Pacote de um lote só, com o nome do lote (o 4º nível de agrupamento, criado sob demanda).
async function createFromLot(lotId, userId) {
  const lot = await Lot.findByPk(uuid(lotId, "lotId"));
  if (!lot) throw new NotFoundError("Lot not found.");
  return create({ name: lot.title.slice(0, 200), lotIds: [lot.id] }, userId);
}

async function update(id, body, userId) {
  const pkg = await findPackage(id);
  const data = parsePackageInput(body, { partial: true });
  if (body.originId !== undefined) data.originId = await resolveOrigin(body.originId, pkg.originId);
  if (body.responsibleId !== undefined) data.responsibleId = await resolveResponsible(body.responsibleId, pkg.responsibleId);
  if (body.phase !== undefined) data.phase = phaseOf(body.phase);
  // O ID (nº do catálogo) é fixo depois de criado: é o endereço da página pública. Reenviar o mesmo número é aceito.
  if (data.number !== undefined && data.number !== pkg.number) {
    throw new ValidationError("The package ID cannot be changed.", { field: "number" }, "NUMBER_LOCKED");
  }
  delete data.number;
  await pkg.update({ ...data, updatedBy: userId });
  return getForSeller(pkg.id);
}

// Mudança de situação. Para "vendido", os lotes do pacote passam a vendidos (em todos os pacotes); se algum já tinha
// sido vendido em outro lugar, pede confirmação (`confirm: true`). Saindo de "vendido", só os lotes vendidos por este
// pacote voltam.
async function setStatus(id, body, userId) {
  const status = oneOf(body?.status, "status", PACKAGE_STATUSES);
  const confirm = body?.confirm === true;
  let sale = null;
  await sequelize.transaction(async (transaction) => {
    const pkg = await findPackage(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (pkg.status === status) return;
    if (status === "sold") {
      if ((await PackageLot.count({ where: { packageId: pkg.id }, transaction })) === 0) {
        throw new ValidationError("A package with no lots cannot be sold.", null, "PACKAGE_EMPTY");
      }
      const plan = await packageLots.sell(pkg, userId, { confirm, transaction });
      sale = { sold: plan.changes.length, alreadySold: plan.alreadySold.length, skipped: plan.skipped.length };
    } else if (pkg.status === "sold") {
      const plan = await packageLots.unsell(pkg, { transaction });
      sale = { released: plan.changes.length, stillSold: plan.stillSold.length };
    }
    await pkg.update({ status, updatedBy: userId }, { transaction });
  });
  return { ...(await getForSeller(id)), sale };
}

// Responsável de vários pacotes de uma vez (lista do vendedor). Vale para qualquer situação, inclusive vendido.
// `responsibleId` vazio tira o responsável. Devolve quantos pacotes mudaram.
// Fase do pacote (2026-12-22): inteiro de 1 a 99 ou vazio (mesma regra da prioridade do lote).
function phaseOf(raw) {
  const r = parsePriority(raw);
  if (r.error) throw new ValidationError("The phase must be a whole number from 1 to 99.", { field: "phase", code: "invalid" }, "PACKAGE_PHASE_INVALID");
  return r.value;
}

// Fase de vários pacotes de uma vez: { packageIds, phase } (vazio tira a fase).
async function setPhase(body, userId) {
  const value = body?.packageIds;
  if (!Array.isArray(value) || value.length === 0) throw new ValidationError("Choose at least one package.", { field: "packageIds", code: "required" });
  if (value.length > 5000) throw new ValidationError("Too many packages.", { field: "packageIds", code: "too_long" });
  const ids = [...new Set(value.map((v) => uuid(v, "packageIds")))];
  if ((await Package.count({ where: { id: ids } })) !== ids.length) {
    throw new ValidationError("Package not found.", { field: "packageIds", code: "invalid" });
  }
  const phase = phaseOf(body.phase);
  const changes = phase === null ? { phase: { [Op.ne]: null } } : { [Op.or]: [{ phase: { [Op.ne]: phase } }, { phase: null }] };
  const [updated] = await Package.update({ phase, updatedBy: userId }, { where: { id: ids, ...changes } });
  return { updated };
}

async function setResponsible(body, userId) {
  const value = body?.packageIds;
  if (!Array.isArray(value) || value.length === 0) throw new ValidationError("Choose at least one package.", { field: "packageIds", code: "required" });
  if (value.length > 5000) throw new ValidationError("Too many packages.", { field: "packageIds", code: "too_long" });
  const ids = [...new Set(value.map((v) => uuid(v, "packageIds")))];
  if ((await Package.count({ where: { id: ids } })) !== ids.length) {
    throw new ValidationError("Package not found.", { field: "packageIds", code: "invalid" });
  }
  const responsibleId = await resolveResponsible(body.responsibleId);
  // Só os que mudam de fato (a contagem diz quantos mudaram).
  const changes = responsibleId ? { [Op.or]: [{ responsibleId: { [Op.ne]: responsibleId } }, { responsibleId: null }] } : { responsibleId: { [Op.ne]: null } };
  const [updated] = await Package.update({ responsibleId, updatedBy: userId }, { where: { id: ids, ...changes } });
  return { updated };
}

async function parseLotIds(value) {
  if (!Array.isArray(value) || value.length === 0) throw new ValidationError("Choose at least one lot.", { field: "lotIds", code: "required" });
  if (value.length > 5000) throw new ValidationError("Too many lots.", { field: "lotIds", code: "too_long" });
  const ids = [...new Set(value.map((v) => uuid(v, "lotIds")))];
  const found = await Lot.count({ where: { id: ids } });
  if (found !== ids.length) throw new ValidationError("Lot not found.", { field: "lotIds", code: "invalid" });
  return ids;
}

// O vendedor mexe nos lotes de qualquer pacote, manual ou automático (a planilha só monta o automático ao criá-lo,
// decisão de 2026-11-26). Pacote vendido não muda de lotes.
function assertLotsEditable(pkg) {
  if (pkg.status === "sold") throw new ConflictError("A sold package cannot change its lots.", null, "PACKAGE_SOLD_LOCKED");
}

// Ids pedidos (formato válido, sem repetição), sem exigir que existam: a inclusão e a retirada respondem lote a lote.
function lotIdList(value) {
  if (!Array.isArray(value) || value.length === 0) throw new ValidationError("Choose at least one lot.", { field: "lotIds", code: "required" });
  if (value.length > 5000) throw new ValidationError("Too many lots.", { field: "lotIds", code: "too_long" });
  return [...new Set(value.map((v) => uuid(v, "lotIds")))];
}

// Nºs dos lotes pelo id (para o resultado e o registro).
async function lotNumbersById(ids, transaction) {
  const lots = await Lot.findAll({ where: { id: ids }, attributes: ["id", "lotNumber"], transaction });
  return new Map(lots.map((l) => [l.id, l.lotNumber]));
}

function recordLotEvent(packageId, action, lotNumbers, userId, transaction) {
  if (!lotNumbers.length) return null;
  return PackageLotEvent.create({ packageId, action, lotNumbers: [...lotNumbers].sort(compareLotNumbers), userId }, { transaction });
}

// Inclusão de lotes num pacote (ESP-12, 2026-12-11): resultado lote a lote. Os válidos entram no fim, na ordem pedida;
// os outros voltam com o motivo (lote inexistente, ou já no pacote), sem impedir os válidos. Repetir o pedido não cria
// vínculo nem registro novo. A situação do lote não muda e não impede a inclusão. Registra quem incluiu quais lotes.
// -> pacote (como getForSeller) + lotChanges: { added: [{ lotId, lotNumber }], rejected: [{ lotId, lotNumber, reason }] }.
async function addLots(id, body, userId) {
  const lotIds = lotIdList(body?.lotIds);
  const lotChanges = await sequelize.transaction(async (transaction) => {
    const pkg = await findPackage(id, { transaction, lock: transaction.LOCK.UPDATE });
    assertLotsEditable(pkg);
    const numbers = await lotNumbersById(lotIds, transaction);
    const existing = new Set((await PackageLot.findAll({ where: { packageId: pkg.id }, attributes: ["lotId"], transaction })).map((r) => r.lotId));
    const added = [];
    const rejected = [];
    for (const lotId of lotIds) {
      const lotNumber = numbers.get(lotId) ?? null;
      if (!lotNumber) rejected.push({ lotId, lotNumber, reason: "LOT_NOT_FOUND" });
      else if (existing.has(lotId)) rejected.push({ lotId, lotNumber, reason: "LOT_ALREADY_IN_PACKAGE" });
      else added.push({ lotId, lotNumber });
    }
    const start = ((await PackageLot.max("position", { where: { packageId: pkg.id }, transaction })) ?? -1) + 1;
    if (added.length) await PackageLot.bulkCreate(added.map((a, i) => ({ packageId: pkg.id, lotId: a.lotId, position: start + i })), { transaction });
    await recordLotEvent(pkg.id, "add", added.map((a) => a.lotNumber), userId, transaction);
    return { added, rejected };
  });
  return { ...(await getForSeller(id)), lotChanges };
}

// Retirada de lotes de um pacote: mesmo formato da inclusão (motivo: lote que não está no pacote). Registra quem
// retirou quais lotes.
async function removeLots(id, body, userId) {
  const lotIds = lotIdList(body?.lotIds);
  const lotChanges = await sequelize.transaction(async (transaction) => {
    const pkg = await findPackage(id, { transaction, lock: transaction.LOCK.UPDATE });
    assertLotsEditable(pkg);
    const numbers = await lotNumbersById(lotIds, transaction);
    const inPackage = new Set((await PackageLot.findAll({ where: { packageId: pkg.id, lotId: lotIds }, attributes: ["lotId"], transaction })).map((r) => r.lotId));
    const removed = [];
    const rejected = [];
    for (const lotId of lotIds) {
      const lotNumber = numbers.get(lotId) ?? null;
      if (inPackage.has(lotId)) removed.push({ lotId, lotNumber });
      else rejected.push({ lotId, lotNumber, reason: lotNumber ? "LOT_NOT_IN_PACKAGE" : "LOT_NOT_FOUND" });
    }
    if (removed.length) await PackageLot.destroy({ where: { packageId: pkg.id, lotId: removed.map((r) => r.lotId) }, transaction });
    await recordLotEvent(pkg.id, "remove", removed.map((r) => r.lotNumber), userId, transaction);
    return { removed, rejected };
  });
  return { ...(await getForSeller(id)), lotChanges };
}

// Histórico de inclusões e retiradas de lotes do pacote, mais recente primeiro.
async function lotEvents(id) {
  const pkg = await findPackage(id, { attributes: ["id"] });
  const events = await PackageLotEvent.findAll({
    where: { packageId: pkg.id },
    include: [{ model: User, as: "user", attributes: ["name"] }],
    order: [["createdAt", "DESC"], ["id", "DESC"]],
    limit: 500
  });
  return events.map((e) => ({ id: e.id, action: e.action, lotNumbers: e.lotNumbers, userName: e.user?.name ?? null, createdAt: e.createdAt }));
}

// Nova ordem dos lotes (lista completa dos ids do pacote).
async function reorderLots(id, body) {
  const lotIds = await parseLotIds(body?.lotIds);
  await sequelize.transaction(async (transaction) => {
    const pkg = await findPackage(id, { transaction, lock: transaction.LOCK.UPDATE });
    assertLotsEditable(pkg);
    const current = (await PackageLot.findAll({ where: { packageId: pkg.id }, attributes: ["lotId"], transaction })).map((r) => r.lotId);
    if (current.length !== lotIds.length || current.some((lotId) => !lotIds.includes(lotId))) {
      throw new ValidationError("Send all the lots of the package.", { field: "lotIds", code: "invalid" });
    }
    for (const [position, lotId] of lotIds.entries()) {
      await PackageLot.update({ position }, { where: { packageId: pkg.id, lotId }, transaction });
    }
  });
  return getForSeller(id);
}

// Excluir: qualquer pacote, menos vendido (a venda marcou os lotes). Automático excluído volta na próxima importação
// se o valor ainda estiver na planilha.
async function remove(id) {
  const pkg = await findPackage(id);
  if (pkg.status === "sold" || (await LotSale.count({ where: { packageId: pkg.id } }))) {
    throw new ConflictError("A sold package cannot be deleted.", null, "PACKAGE_SOLD_LOCKED");
  }
  // Funil de compradores (2026-12-20): o pacote com empresas no funil fica, para não perder o histórico.
  const buyers = await BuyerOpportunity.count({ where: { packageId: pkg.id } });
  if (buyers) throw new ConflictError("This package has companies in its buyer funnel.", { buyers }, "PACKAGE_HAS_BUYERS");
  await pkg.destroy();
  await storage.removePrefix(keys.packagePrefix(pkg.id));
}

module.exports = {
  lotEvents,
  listPublic,
  browse,
  ORIGIN_INCLUDE,
  PACKAGE_ORDER,
  getForViewer,
  listLotsForViewer,
  getLotForViewer,
  listForSeller,
  getForSeller,
  listLotsForSeller,
  coverThumbs,
  create,
  createFromLot,
  update,
  setResponsible,
  setPhase,
  setStatus,
  addLots,
  removeLots,
  reorderLots,
  remove,
  nextNumber,
  saleSummary
};
