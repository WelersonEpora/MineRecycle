"use strict";

const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const id = { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true };

const User = sequelize.define(
  "User",
  {
    id,
    email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(120), allowNull: false },
    passwordHash: { type: DataTypes.STRING(100), allowNull: false },
    role: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "seller" },
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    lastLoginAt: { type: DataTypes.DATE },
    // Contato público (2026-11-26): mostrado na página dos pacotes de que é responsável. Separado do e-mail de login.
    contactEmail: { type: DataTypes.STRING(255) },
    contactWhatsapp: { type: DataTypes.STRING(20) },
    // Exclusão lógica: preenchido = excluído (e inativo). Ver user.service.js.
    deletedAt: { type: DataTypes.DATE }
  },
  { tableName: "app_user" }
);

// Origem dos ativos do pacote (de onde vieram), diferente do local (onde estão hoje). Decisão de 2026-11-17.
const Origin = sequelize.define(
  "Origin",
  {
    id,
    name: { type: DataTypes.STRING(120), allowNull: false },
    code: { type: DataTypes.STRING(10), allowNull: false, unique: true },
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
  },
  { tableName: "origin" }
);

const Package = sequelize.define(
  "Package",
  {
    id,
    number: { type: DataTypes.INTEGER, allowNull: false, unique: true },
    name: { type: DataTypes.STRING(200), allowNull: false },
    category: { type: DataTypes.STRING(24), allowNull: false, defaultValue: "other" },
    originId: { type: DataTypes.UUID },
    description: { type: DataTypes.TEXT },
    // Pacote automático (nível de agrupamento da planilha + valor da coluna) ou montado pelo vendedor ("manual").
    source: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "manual" },
    sourceValue: { type: DataTypes.STRING(200) },
    status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: "draft" },
    // Responsável pelo pacote (2026-11-26, opcional): o contato dele aparece na página do pacote.
    responsibleId: { type: DataTypes.UUID },
    // Fase da venda (2026-12-22): 1 a 99 (CHECK no banco), opcional; só a equipe vê.
    phase: { type: DataTypes.SMALLINT },
    createdBy: { type: DataTypes.UUID },
    updatedBy: { type: DataTypes.UUID }
  },
  { tableName: "package" }
);

// Lote: a menor unidade de venda, vinda da aba "Matriz de lotes". Campos da planilha + descrição do vendedor.
const Lot = sequelize.define(
  "Lot",
  {
    id,
    lotNumber: { type: DataTypes.STRING(40), allowNull: false, unique: true },
    siteName: { type: DataTypes.STRING(120) },
    title: { type: DataTypes.TEXT, allowNull: false },
    masterSupplier: { type: DataTypes.STRING(200) },
    linkedSystem: { type: DataTypes.STRING(200) },
    commercialFamily: { type: DataTypes.STRING(200) },
    subfamily: { type: DataTypes.STRING(200) },
    // Coluna "Storage" da planilha (2026-11-30), opcional; só a equipe vê. `storage` é o que vale; o vendedor pode
    // editar, e a edição vale até a planilha mudar o valor daquele lote (domain/lot-warehousing.js).
    storage: { type: DataTypes.STRING(60) },
    sheetStorage: { type: DataTypes.STRING(60) },
    storageEditedBy: { type: DataTypes.UUID },
    storageEditedAt: { type: DataTypes.DATE },
    // Coluna "Priority" da planilha (2026-12-17), opcional: prioridade de venda (fase), só a equipe vê. Mesma regra do
    // armazenamento: `priority` é o que vale; a edição vale até a planilha mudar o valor do lote (domain/lot-priority.js).
    priority: { type: DataTypes.SMALLINT },
    sheetPriority: { type: DataTypes.SMALLINT },
    priorityEditedBy: { type: DataTypes.UUID },
    priorityEditedAt: { type: DataTypes.DATE },
    // Edição dos campos da planilha (ESP-06, 2026-12-04): o que a planilha dizia dos campos editados, e quem/quando.
    sheetValues: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    dataEditedBy: { type: DataTypes.UUID },
    dataEditedAt: { type: DataTypes.DATE },
    description: { type: DataTypes.TEXT },
    sheetStatus: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "available" },
    soldBySheet: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "available" },
    // Ajuste manual da situação (2026-11-24): vale até a planilha mudar o STATUS do lote.
    manualStatus: { type: DataTypes.STRING(16) },
    manualStatusNote: { type: DataTypes.TEXT },
    manualStatusBy: { type: DataTypes.UUID },
    manualStatusAt: { type: DataTypes.DATE },
    withdrawnAt: { type: DataTypes.DATE },
    importedAt: { type: DataTypes.DATE },
    // Lote criado no sistema (ESP-13, 2026-12-11): "system"; a importação não mexe nele. Quem criou.
    source: { type: DataTypes.STRING(8), allowNull: false, defaultValue: "sheet" },
    createdBy: { type: DataTypes.UUID },
    updatedBy: { type: DataTypes.UUID }
  },
  { tableName: "lot" }
);

const PackageLot = sequelize.define(
  "PackageLot",
  {
    packageId: { type: DataTypes.UUID, primaryKey: true },
    lotId: { type: DataTypes.UUID, primaryKey: true },
    position: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
  },
  { tableName: "package_lot", updatedAt: false }
);

// Inclusão ou retirada de lotes de um pacote (ESP-12, 2026-12-11): quem, quando e os nºs dos lotes.
const PackageLotEvent = sequelize.define(
  "PackageLotEvent",
  {
    id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
    packageId: { type: DataTypes.UUID, allowNull: false },
    action: { type: DataTypes.STRING(8), allowNull: false },
    lotNumbers: { type: DataTypes.ARRAY(DataTypes.STRING(40)), allowNull: false },
    userId: { type: DataTypes.UUID }
  },
  { tableName: "package_lot_event", updatedAt: false }
);

// Pacote vendido que contém o lote (o lote fica vendido em todos os pacotes de que participa).
const LotSale = sequelize.define(
  "LotSale",
  {
    lotId: { type: DataTypes.UUID, primaryKey: true },
    packageId: { type: DataTypes.UUID, primaryKey: true },
    createdBy: { type: DataTypes.UUID }
  },
  { tableName: "lot_sale", updatedAt: false }
);

const Attachment = sequelize.define(
  "Attachment",
  {
    id,
    // Do pacote, do lote ou de uma proposta (documento da proposta, 2026-12-22): sempre um só (CHECK no banco).
    packageId: { type: DataTypes.UUID },
    lotId: { type: DataTypes.UUID },
    proposalId: { type: DataTypes.UUID },
    kind: { type: DataTypes.STRING(16), allowNull: false },
    visibility: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "restricted" },
    title: { type: DataTypes.STRING(200) },
    originalName: { type: DataTypes.STRING(255), allowNull: false },
    mimeType: { type: DataTypes.STRING(120), allowNull: false },
    sizeBytes: { type: DataTypes.BIGINT, allowNull: false },
    storageKey: { type: DataTypes.STRING(300), allowNull: false },
    webKey: { type: DataTypes.STRING(300) },
    thumbKey: { type: DataTypes.STRING(300) },
    width: { type: DataTypes.INTEGER },
    height: { type: DataTypes.INTEGER },
    sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    // TAGs para o filtro dos arquivos na página do pacote (ESP-10, 2026-12-04).
    tags: { type: DataTypes.ARRAY(DataTypes.STRING(60)), allowNull: false, defaultValue: [] },
    uploadedBy: { type: DataTypes.UUID }
  },
  { tableName: "attachment" }
);

const AccessLink = sequelize.define(
  "AccessLink",
  {
    id,
    tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    label: { type: DataTypes.STRING(200), allowNull: false },
    buyerEmail: { type: DataTypes.STRING(255) },
    note: { type: DataTypes.TEXT },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    revokedAt: { type: DataTypes.DATE },
    // Empresa compradora do link (processo de venda, 2026-12-20). Links antigos ficam sem empresa.
    companyId: { type: DataTypes.UUID },
    createdBy: { type: DataTypes.UUID }
  },
  { tableName: "access_link" }
);

const AccessLinkPackage = sequelize.define(
  "AccessLinkPackage",
  {
    accessLinkId: { type: DataTypes.UUID, primaryKey: true },
    packageId: { type: DataTypes.UUID, primaryKey: true }
  },
  { tableName: "access_link_package", timestamps: false }
);

const AccessLog = sequelize.define(
  "AccessLog",
  {
    id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
    accessLinkId: { type: DataTypes.UUID, allowNull: false },
    action: { type: DataTypes.STRING(24), allowNull: false },
    packageId: { type: DataTypes.UUID },
    attachmentId: { type: DataTypes.UUID },
    ip: { type: DataTypes.STRING(64) },
    userAgent: { type: DataTypes.STRING(512) }
  },
  { tableName: "access_log", updatedAt: false }
);

const Setting = sequelize.define(
  "Setting",
  {
    key: { type: DataTypes.STRING(64), primaryKey: true },
    value: { type: DataTypes.JSONB, allowNull: false },
    updatedBy: { type: DataTypes.UUID }
  },
  { tableName: "setting", createdAt: false }
);

// Pedido de informação do comprador sobre um pacote (decisão de 2026-11-17). Ver inquiry.service.js.
const Inquiry = sequelize.define(
  "Inquiry",
  {
    id,
    packageId: { type: DataTypes.UUID },
    packageName: { type: DataTypes.STRING(200), allowNull: false },
    accessLinkId: { type: DataTypes.UUID },
    name: { type: DataTypes.STRING(120) },
    company: { type: DataTypes.STRING(160) },
    email: { type: DataTypes.STRING(255) },
    phone: { type: DataTypes.STRING(40) },
    country: { type: DataTypes.STRING(80) },
    message: { type: DataTypes.TEXT },
    language: { type: DataTypes.STRING(5), allowNull: false, defaultValue: "en" },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "new" },
    channel: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "form" },
    outcome: { type: DataTypes.STRING(16) },
    createdBy: { type: DataTypes.UUID },
    assignedTo: { type: DataTypes.UUID },
    note: { type: DataTypes.TEXT },
    updatedBy: { type: DataTypes.UUID }
  },
  { tableName: "inquiry" }
);

// Processo de venda, etapa 1 (2026-12-20): empresa compradora, linha do funil (empresa × pacote) e histórico da linha.
// Só a equipe vê. Ver domain/buyer-funnel.js e services/buyer.service.js.
const BuyerCompany = sequelize.define(
  "BuyerCompany",
  {
    id,
    name: { type: DataTypes.STRING(200), allowNull: false },
    kind: { type: DataTypes.STRING(60) },
    origin: { type: DataTypes.STRING(60) },
    contactName: { type: DataTypes.STRING(200) },
    email: { type: DataTypes.STRING(255) },
    phone: { type: DataTypes.STRING(60) },
    ndaStatus: { type: DataTypes.STRING(8), allowNull: false, defaultValue: "none" },
    ndaDate: { type: DataTypes.DATEONLY },
    notes: { type: DataTypes.TEXT },
    createdBy: { type: DataTypes.UUID },
    updatedBy: { type: DataTypes.UUID }
  },
  { tableName: "buyer_company" }
);

const BuyerOpportunity = sequelize.define(
  "BuyerOpportunity",
  {
    id,
    companyId: { type: DataTypes.UUID, allowNull: false },
    packageId: { type: DataTypes.UUID, allowNull: false },
    stage: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "mapped" },
    visited: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    visitedOn: { type: DataTypes.DATEONLY },
    lastContactOn: { type: DataTypes.DATEONLY },
    nextStep: { type: DataTypes.STRING(300) },
    note: { type: DataTypes.TEXT },
    // Minuta de contrato (o "CT" da planilha, 2026-12-22): none, sent, agreed (CHECK no banco).
    contractStatus: { type: DataTypes.STRING(8), allowNull: false, defaultValue: "none" },
    contractSentOn: { type: DataTypes.DATEONLY },
    contractAgreedOn: { type: DataTypes.DATEONLY },
    // Indicação à gestão (2026-12-30): ordem (1, 2, 3... no pacote) e justificativa; sem ordem, não indicada.
    recommendedRank: { type: DataTypes.SMALLINT },
    recommendationNote: { type: DataTypes.STRING(500) },
    createdBy: { type: DataTypes.UUID },
    updatedBy: { type: DataTypes.UUID }
  },
  { tableName: "buyer_opportunity" }
);

const BuyerOpportunityEvent = sequelize.define(
  "BuyerOpportunityEvent",
  {
    id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
    opportunityId: { type: DataTypes.UUID, allowNull: false },
    kind: { type: DataTypes.STRING(8), allowNull: false },
    fromStage: { type: DataTypes.STRING(16) },
    toStage: { type: DataTypes.STRING(16) },
    text: { type: DataTypes.TEXT },
    bySystem: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    userId: { type: DataTypes.UUID }
  },
  { tableName: "buyer_opportunity_event", updatedAt: false }
);

// Plano de venda do pacote (etapa 2a, 2026-12-21): o que a aba Summary da planilha do cliente tem por venda. Só a equipe vê.
const PackageSalePlan = sequelize.define(
  "PackageSalePlan",
  {
    packageId: { type: DataTypes.UUID, primaryKey: true },
    estimateAmount: { type: DataTypes.DECIMAL(16, 2) },
    estimateCurrency: { type: DataTypes.STRING(3) },
    replacementAmount: { type: DataTypes.DECIMAL(16, 2) },
    replacementCurrency: { type: DataTypes.STRING(3) },
    plannedOn: { type: DataTypes.DATEONLY },
    expectedOn: { type: DataTypes.DATEONLY },
    approvedOn: { type: DataTypes.DATEONLY },
    statusNote: { type: DataTypes.STRING(500) },
    nextStep: { type: DataTypes.STRING(300) },
    // Etapa 2b: preço pedido, quantidade de referência e formas de venda.
    askingAmount: { type: DataTypes.DECIMAL(16, 2) },
    askingCurrency: { type: DataTypes.STRING(3) },
    referenceQuantity: { type: DataTypes.DECIMAL(16, 3) },
    referenceUnit: { type: DataTypes.STRING(5) },
    completeChance: { type: DataTypes.STRING(14) },
    completeComment: { type: DataTypes.STRING(300) },
    componentsChance: { type: DataTypes.STRING(14) },
    componentsComment: { type: DataTypes.STRING(300) },
    closedGateChance: { type: DataTypes.STRING(14) },
    closedGateComment: { type: DataTypes.STRING(300) },
    optionsNote: { type: DataTypes.STRING(500) },
    updatedBy: { type: DataTypes.UUID }
  },
  { tableName: "package_sale_plan" }
);

// Proposta de uma empresa num pacote (etapa 2b, 2026-12-21), em versões. Só a equipe vê.
const BuyerProposal = sequelize.define(
  "BuyerProposal",
  {
    id,
    opportunityId: { type: DataTypes.UUID, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false },
    receivedOn: { type: DataTypes.DATEONLY },
    priceType: { type: DataTypes.STRING(8), allowNull: false },
    amount: { type: DataTypes.DECIMAL(18, 4), allowNull: false },
    currency: { type: DataTypes.STRING(3), allowNull: false },
    unit: { type: DataTypes.STRING(5) },
    quantity: { type: DataTypes.DECIMAL(16, 3) },
    scope: { type: DataTypes.STRING(8), allowNull: false, defaultValue: "whole" },
    scopeNote: { type: DataTypes.STRING(500) },
    validUntil: { type: DataTypes.DATEONLY },
    advanceAmount: { type: DataTypes.DECIMAL(16, 2) },
    taxesBy: { type: DataTypes.STRING(6) },
    freightBy: { type: DataTypes.STRING(6) },
    pickupTerm: { type: DataTypes.STRING(120) },
    terms: { type: DataTypes.TEXT },
    createdBy: { type: DataTypes.UUID },
    updatedBy: { type: DataTypes.UUID }
  },
  { tableName: "buyer_proposal" }
);

Package.belongsTo(Origin, { foreignKey: "originId", as: "origin" });
Package.belongsTo(User, { foreignKey: "responsibleId", as: "responsible" });
PackageSalePlan.belongsTo(User, { foreignKey: "updatedBy", as: "updater" });
Origin.hasMany(Package, { foreignKey: "originId", as: "packages" });
Package.belongsToMany(Lot, { through: PackageLot, foreignKey: "packageId", otherKey: "lotId", as: "lots" });
Lot.belongsToMany(Package, { through: PackageLot, foreignKey: "lotId", otherKey: "packageId", as: "packages" });
Package.hasMany(PackageLot, { foreignKey: "packageId", as: "packageLots" });
Lot.hasMany(PackageLot, { foreignKey: "lotId", as: "packageLots" });
PackageLot.belongsTo(Lot, { foreignKey: "lotId", as: "lot" });
PackageLot.belongsTo(Package, { foreignKey: "packageId", as: "package" });
Lot.hasMany(LotSale, { foreignKey: "lotId", as: "sales" });
PackageLotEvent.belongsTo(User, { foreignKey: "userId", as: "user" });
Package.hasMany(LotSale, { foreignKey: "packageId", as: "lotSales" });
Lot.belongsTo(User, { foreignKey: "manualStatusBy", as: "manualStatusUser" });
Lot.belongsTo(User, { foreignKey: "storageEditedBy", as: "storageEditedUser" });
Lot.belongsTo(User, { foreignKey: "priorityEditedBy", as: "priorityEditedUser" });
Lot.belongsTo(User, { foreignKey: "dataEditedBy", as: "dataEditedUser" });
Lot.belongsTo(User, { foreignKey: "createdBy", as: "creator" });
LotSale.belongsTo(Lot, { foreignKey: "lotId", as: "lot" });
LotSale.belongsTo(Package, { foreignKey: "packageId", as: "package" });
Package.hasMany(Attachment, { foreignKey: "packageId", as: "attachments" });
Lot.hasMany(Attachment, { foreignKey: "lotId", as: "attachments" });
Attachment.belongsTo(Package, { foreignKey: "packageId", as: "package" });
Attachment.belongsTo(Lot, { foreignKey: "lotId", as: "lot" });
AccessLink.belongsToMany(Package, { through: AccessLinkPackage, foreignKey: "accessLinkId", otherKey: "packageId", as: "packages" });
Package.belongsToMany(AccessLink, { through: AccessLinkPackage, foreignKey: "packageId", otherKey: "accessLinkId", as: "accessLinks" });
AccessLog.belongsTo(AccessLink, { foreignKey: "accessLinkId", as: "link" });
AccessLink.belongsTo(User, { foreignKey: "createdBy", as: "creator" });
Inquiry.belongsTo(Package, { foreignKey: "packageId", as: "package" });
Inquiry.belongsTo(AccessLink, { foreignKey: "accessLinkId", as: "link" });
Inquiry.belongsTo(User, { foreignKey: "assignedTo", as: "assignee" });
Inquiry.belongsTo(User, { foreignKey: "updatedBy", as: "updater" });
Inquiry.belongsTo(User, { foreignKey: "createdBy", as: "creator" });
AccessLink.belongsTo(BuyerCompany, { foreignKey: "companyId", as: "company" });
BuyerCompany.hasMany(AccessLink, { foreignKey: "companyId", as: "links" });
BuyerCompany.hasMany(BuyerOpportunity, { foreignKey: "companyId", as: "opportunities" });
BuyerOpportunity.belongsTo(BuyerCompany, { foreignKey: "companyId", as: "company" });
BuyerOpportunity.belongsTo(Package, { foreignKey: "packageId", as: "package" });
BuyerOpportunity.belongsTo(User, { foreignKey: "updatedBy", as: "updater" });
BuyerOpportunity.hasMany(BuyerOpportunityEvent, { foreignKey: "opportunityId", as: "events" });
BuyerOpportunityEvent.belongsTo(User, { foreignKey: "userId", as: "user" });
BuyerOpportunity.hasMany(BuyerProposal, { foreignKey: "opportunityId", as: "proposals" });
BuyerProposal.belongsTo(BuyerOpportunity, { foreignKey: "opportunityId", as: "opportunity" });
BuyerProposal.belongsTo(User, { foreignKey: "updatedBy", as: "updater" });
BuyerProposal.hasMany(Attachment, { foreignKey: "proposalId", as: "documents" });

module.exports = { sequelize, User, Origin, Package, Lot, PackageLot, PackageLotEvent, LotSale, Attachment, AccessLink, AccessLinkPackage, AccessLog, Setting, Inquiry, BuyerCompany, BuyerOpportunity, BuyerOpportunityEvent, PackageSalePlan, BuyerProposal };
