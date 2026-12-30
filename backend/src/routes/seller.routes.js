"use strict";

const { Router } = require("express");
const multer = require("multer");
const env = require("../config/env");
const { requireSeller, requireAdmin } = require("../shared/middlewares");
const packageService = require("../services/package.service");
const lotService = require("../services/lot.service");
const lotImportService = require("../services/lot-import.service");
const attachmentService = require("../services/attachment.service");
const accessLinkService = require("../services/access-link.service");
const originService = require("../services/origin.service");
const inquiryService = require("../services/inquiry.service");
const contactService = require("../services/contact.service");
const salePlanService = require("../services/sale-plan.service");
const saleSummaryService = require("../services/sale-summary.service");
const dataResetService = require("../services/data-reset.service");
const userService = require("../services/user.service");
const authService = require("../services/auth.service");
const buyerService = require("../services/buyer.service");
const salesMapImportService = require("../services/sales-map-import.service");
const proposalService = require("../services/proposal.service");

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.uploadMaxBytes, files: 30 } });

router.use(requireSeller);
const userId = (req) => req.viewer.seller.id;

// ---------- Lotes (decisão de 2026-11-19) ----------
// "/lots/ids", "/lots/facets", "/lots/field-values" e "/lots/export" vêm antes de "/lots/:id" para não serem lidos como id.
router.get("/lots", async (req, res) => res.json(await lotService.list(req.query)));
// Novo lote criado no sistema (ESP-13): o nº é gerado no servidor.
router.post("/lots", async (req, res) => res.status(201).json(await lotService.create(req.body || {}, userId(req))));
router.get("/lots/ids", async (req, res) => res.json(await lotService.listIds(req.query)));
router.get("/lots/facets", async (_req, res) => res.json(await lotService.facets()));
// Valores existentes para os selects de "Editar lote" (ESP-06).
router.get("/lots/field-values", async (_req, res) => res.json(await lotService.fieldValues()));
// Planilha de todos os lotes, no formato da importação. Nome do arquivo só com a data.
router.get("/lots/export", async (req, res) => {
  const { buffer, fileName } = await lotService.exportWorkbook(req.query.lang);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(buffer);
});
// Armazenamento de um ou vários lotes: { lotIds, storage } (2026-11-30).
router.put("/lots/storage", async (req, res) => res.json(await lotService.setStorage(req.body || {}, userId(req))));
// Prioridade de venda de um ou vários lotes: { lotIds, priority } (2026-12-17).
router.put("/lots/priority", async (req, res) => res.json(await lotService.setPriority(req.body || {}, userId(req))));
router.get("/lots/:id", async (req, res) => res.json(await lotService.get(req.params.id)));
router.patch("/lots/:id", async (req, res) => res.json(await lotService.update(req.params.id, req.body || {}, userId(req))));
// Pacote de um lote só, com o nome do lote.
router.put("/lots/:id/status", async (req, res) => res.json(await lotService.setStatus(req.params.id, req.body || {}, userId(req))));
router.post("/lots/:id/package", async (req, res) => res.status(201).json(await packageService.createFromLot(req.params.id, userId(req))));
router.get("/lots/:id/attachments", async (req, res) => res.json(await attachmentService.list({ lotId: req.params.id })));
router.get("/lots/:id/attachment-tags", async (req, res) => res.json(await attachmentService.suggestTags({ lotId: req.params.id })));
router.post("/lots/:id/attachments", upload.array("files", 30), async (req, res) =>
  res.status(201).json(await attachmentService.upload({ lotId: req.params.id }, req.files, req.body || {}, userId(req)))
);

// ---------- Importação de lotes ----------
router.post("/lot-imports", upload.single("file"), async (req, res) => res.status(201).json(await lotImportService.start(req.file)));
router.post("/lot-imports/:importId/preview", async (req, res) => res.json(await lotImportService.preview(req.params.importId, req.body || {})));
router.post("/lot-imports/:importId/commit", async (req, res) =>
  res.json(await lotImportService.commit(req.params.importId, req.body || {}, userId(req)))
);
router.delete("/lot-imports/:importId", async (req, res) => {
  await lotImportService.cancel(req.params.importId);
  res.status(204).end();
});

// ---------- Pacotes ----------
router.get("/packages", async (req, res) => res.json(await packageService.listForSeller(req.query)));
router.post("/packages", async (req, res) => res.status(201).json(await packageService.create(req.body || {}, userId(req))));
// Responsável de vários pacotes de uma vez: { packageIds, responsibleId } (vazio tira o responsável).
// Fase de vários pacotes de uma vez: { packageIds, phase } (vazio tira a fase; 2026-12-22).
router.post("/packages/phase", async (req, res) => res.json(await packageService.setPhase(req.body || {}, userId(req))));
router.post("/packages/responsible", async (req, res) => res.json(await packageService.setResponsible(req.body || {}, userId(req))));
router.get("/packages/:id", async (req, res) => res.json(await packageService.getForSeller(req.params.id)));
router.patch("/packages/:id", async (req, res) => res.json(await packageService.update(req.params.id, req.body || {}, userId(req))));
// Situação. Para "vendido": { status, confirm } (confirm quando há lotes já vendidos em outro lugar).
router.put("/packages/:id/status", async (req, res) => res.json(await packageService.setStatus(req.params.id, req.body || {}, userId(req))));
router.delete("/packages/:id", async (req, res) => {
  await packageService.remove(req.params.id);
  res.status(204).end();
});
// Lotes do pacote (só pacote manual muda de lotes).
router.get("/packages/:id/lots", async (req, res) => res.json(await packageService.listLotsForSeller(req.params.id, req.query)));
router.post("/packages/:id/lots", async (req, res) => res.json(await packageService.addLots(req.params.id, req.body || {}, userId(req))));
router.post("/packages/:id/lots/remove", async (req, res) => res.json(await packageService.removeLots(req.params.id, req.body || {}, userId(req))));
// Histórico de inclusões e retiradas de lotes (ESP-12).
router.get("/packages/:id/lot-events", async (req, res) => res.json(await packageService.lotEvents(req.params.id)));
router.put("/packages/:id/lots/order", async (req, res) => res.json(await packageService.reorderLots(req.params.id, req.body || {})));

// ---------- Anexos ----------
router.get("/packages/:id/attachments", async (req, res) => res.json(await attachmentService.list({ packageId: req.params.id })));
router.get("/packages/:id/attachment-tags", async (req, res) => res.json(await attachmentService.suggestTags({ packageId: req.params.id })));
router.post("/packages/:id/attachments", upload.array("files", 30), async (req, res) =>
  res.status(201).json(await attachmentService.upload({ packageId: req.params.id }, req.files, req.body || {}, userId(req)))
);
router.patch("/attachments/:attachmentId", async (req, res) =>
  res.json(await attachmentService.update(req.params.attachmentId, req.body || {}))
);
router.delete("/attachments/:attachmentId", async (req, res) => {
  await attachmentService.remove(req.params.attachmentId);
  res.status(204).end();
});

// ---------- Links do comprador ----------
router.get("/access-links", async (req, res) => res.json(await accessLinkService.list(req.query)));
router.post("/access-links", async (req, res) => res.status(201).json(await accessLinkService.create(req.body || {}, userId(req))));
router.get("/access-links/:linkId", async (req, res) => res.json(await accessLinkService.get(req.params.linkId)));
router.patch("/access-links/:linkId", async (req, res) => res.json(await accessLinkService.update(req.params.linkId, req.body || {}, userId(req))));
router.post("/access-links/:linkId/revoke", async (req, res) => res.json(await accessLinkService.revoke(req.params.linkId)));
router.get("/access-links/:linkId/logs", async (req, res) => res.json(await accessLinkService.logs(req.params.linkId)));

// ---------- Processo de venda: empresas compradoras e funil por pacote (2026-12-20) ----------
router.get("/sales-dashboard", async (_req, res) => res.json(await buyerService.salesDashboard()));
router.get("/exchange-rates", async (_req, res) => res.json(await salePlanService.getRates()));
router.put("/exchange-rates", async (req, res) => res.json(await salePlanService.setRates(req.body || {}, userId(req))));
router.get("/packages/:id/sale-plan", async (req, res) => res.json(await salePlanService.get(req.params.id)));
router.put("/packages/:id/sale-plan", async (req, res) => res.json(await salePlanService.update(req.params.id, req.body || {}, userId(req))));
// Resumo da venda (2026-12-30): Markdown com tudo o que o sistema sabe da venda do pacote, para a equipe pedir a uma IA o
// relatório à gestão do cliente. Tem valores: só aqui, na área do vendedor.
router.get("/packages/:id/sale-summary", async (req, res) => res.json(await saleSummaryService.build(req.params.id, { lang: req.query.lang, userId: userId(req) })));
router.get("/buyers", async (_req, res) => res.json(await buyerService.listCompanies()));
router.post("/buyers", async (req, res) => res.status(201).json(await buyerService.createCompany(req.body || {}, userId(req))));
router.get("/buyers/:companyId", async (req, res) => res.json(await buyerService.getCompany(req.params.companyId)));
router.patch("/buyers/:companyId", async (req, res) => res.json(await buyerService.updateCompany(req.params.companyId, req.body || {}, userId(req))));
router.delete("/buyers/:companyId", async (req, res) => {
  await buyerService.removeCompany(req.params.companyId);
  res.status(204).end();
});
router.get("/packages/:id/buyers", async (req, res) => res.json(await buyerService.packageFunnel(req.params.id)));
router.post("/packages/:id/buyers", async (req, res) => res.json(await buyerService.addCompanies(req.params.id, req.body || {}, userId(req))));
router.get("/opportunities/:oppId", async (req, res) => res.json(await buyerService.getOpportunity(req.params.oppId)));
router.patch("/opportunities/:oppId", async (req, res) => res.json(await buyerService.updateOpportunity(req.params.oppId, req.body || {}, userId(req))));
router.post("/opportunities/:oppId/contacts", async (req, res) => res.json(await buyerService.addContact(req.params.oppId, req.body || {}, userId(req))));
router.delete("/opportunities/:oppId", async (req, res) => {
  await buyerService.removeOpportunity(req.params.oppId);
  res.status(204).end();
});
// Propostas (etapa 2b): nova versão, correção e exclusão de uma versão; todas devolvem a linha atualizada.
router.post("/opportunities/:oppId/proposals", async (req, res) => {
  await proposalService.create(req.params.oppId, req.body || {}, userId(req));
  res.status(201).json(await buyerService.getOpportunity(req.params.oppId));
});
router.put("/proposals/:proposalId", async (req, res) => {
  const p = await proposalService.update(req.params.proposalId, req.body || {}, userId(req));
  res.json(await buyerService.getOpportunity(p.opportunityId));
});
// Documentos da proposta (2026-12-22): sempre internos; excluir é o DELETE /attachments/:id de sempre.
router.post("/proposals/:proposalId/documents", upload.array("files", 30), async (req, res) => {
  await attachmentService.uploadProposalDocuments(req.params.proposalId, req.files, userId(req));
  const p = await proposalService.find(req.params.proposalId);
  res.status(201).json(await buyerService.getOpportunity(p.opportunityId));
});
router.delete("/proposals/:proposalId", async (req, res) => {
  const p = await proposalService.remove(req.params.proposalId);
  // Sem nenhuma versão, a empresa deixa de ser indicada à gestão.
  await buyerService.dropRecommendationWithoutProposal(p.opportunityId, userId(req));
  res.json(await buyerService.getOpportunity(p.opportunityId));
});
// Importação da planilha de acompanhamento (Sales Map), só admin: prévia com divergências, depois confirmação.
router.post("/sales-map-imports", requireAdmin, upload.single("file"), async (req, res) => res.status(201).json(await salesMapImportService.start(req.file)));
router.post("/sales-map-imports/:importId/preview", requireAdmin, async (req, res) => res.json(await salesMapImportService.preview(req.params.importId, req.body || {})));
router.post("/sales-map-imports/:importId/commit", requireAdmin, async (req, res) =>
  res.json(await salesMapImportService.commit(req.params.importId, req.body || {}, userId(req)))
);
router.delete("/sales-map-imports/:importId", requireAdmin, async (req, res) => {
  await salesMapImportService.cancel(req.params.importId);
  res.status(204).end();
});

// ---------- Pedidos de informação (toda a equipe atende) ----------
router.get("/inquiries", async (req, res) => res.json(await inquiryService.list(req.query, userId(req))));
router.post("/inquiries", async (req, res) => res.status(201).json(await inquiryService.createBySeller(req.body || {}, userId(req))));
router.get("/inquiries/counts", async (_req, res) => res.json(await inquiryService.counts()));
router.patch("/inquiries/:inquiryId", async (req, res) =>
  res.json(await inquiryService.update(req.params.inquiryId, req.body || {}, userId(req)))
);
router.delete("/inquiries/:inquiryId", async (req, res) => {
  await inquiryService.remove(req.params.inquiryId);
  res.status(204).end();
});

// ---------- Conta ----------
router.get("/me", async (req, res) => res.json(await userService.getOwn(userId(req))));
// Contato público próprio (aparece nos pacotes de que é responsável).
router.put("/me/contact", async (req, res) => res.json(await userService.updateOwnContact(userId(req), req.body || {})));
// Equipe para o campo Responsável (todos os vendedores leem; a lista completa de usuários é só do admin).
router.get("/team", async (_req, res) => res.json(await userService.team()));
router.put("/me/password", async (req, res) => {
  await authService.changeOwnPassword(userId(req), req.body?.currentPassword, req.body?.newPassword);
  res.status(204).end();
});

// ---------- Administração ----------
// Contato comercial: todos leem (rota pública); só admin altera.
router.put("/contact", requireAdmin, async (req, res) => res.json(await contactService.set(req.body || {}, userId(req))));
// Origens: todos os vendedores leem (cadastro de pacote); só admin inclui e edita.
router.get("/origins", async (_req, res) => res.json(await originService.list()));
router.post("/origins", requireAdmin, async (req, res) => res.status(201).json(await originService.create(req.body || {})));
router.patch("/origins/:originId", requireAdmin, async (req, res) => res.json(await originService.update(req.params.originId, req.body || {})));
// Limpeza geral: o que seria apagado e a última limpeza; depois { confirm, password } apaga tudo (só admin).
router.get("/data-reset", requireAdmin, async (_req, res) => res.json(await dataResetService.summary()));
router.post("/data-reset", requireAdmin, async (req, res) => res.json(await dataResetService.run(req.body || {}, userId(req))));
router.get("/users", requireAdmin, async (_req, res) => res.json(await userService.list()));
router.post("/users", requireAdmin, async (req, res) => res.status(201).json(await userService.create(req.body || {})));
router.patch("/users/:userId", requireAdmin, async (req, res) =>
  res.json(await userService.update(req.params.userId, req.body || {}, userId(req)))
);
router.delete("/users/:userId", requireAdmin, async (req, res) => {
  await userService.remove(req.params.userId, userId(req));
  res.status(204).end();
});

module.exports = router;
