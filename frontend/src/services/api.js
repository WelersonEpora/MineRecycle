import axios from 'axios'

// Mesma origem (o nginx repassa /api ao backend): os cookies httpOnly de vendedor e comprador vão sozinhos.
const http = axios.create({ baseURL: '/api/v1', timeout: 60000, withCredentials: true })

const data = (p) => p.then((r) => r.data)
const ownerPath = (owner) => (owner.lotId ? `/seller/lots/${owner.lotId}/attachments` : `/seller/packages/${owner.packageId}/attachments`)

export const api = {
  // Sessão
  me: () => data(http.get('/auth/me')),
  login: (email, password) => data(http.post('/auth/login', { email, password })),
  logout: () => http.post('/auth/logout'),

  // Catálogo e comprador
  catalog: (params) => data(http.get('/catalog/packages', { params })),
  packageDetail: (number) => data(http.get(`/catalog/packages/${number}`)),
  packageLots: (number, params) => data(http.get(`/catalog/packages/${number}/lots`, { params })),
  packageLot: (number, lotId) => data(http.get(`/catalog/packages/${number}/lots/${lotId}`)),
  redeem: (token) => http.post('/access/redeem', { token }),
  buyerSession: () => data(http.get('/access/session')),
  buyerPackages: (params) => data(http.get('/access/packages', { params })),
  buyerLogout: () => http.post('/access/logout'),
  contact: () => data(http.get('/contact')),
  environment: () => data(http.get('/environment')),
  sendInquiry: (number, body) => data(http.post(`/catalog/packages/${number}/inquiries`, body)),

  // Vendedor: pedidos de informação
  inquiries: (params) => data(http.get('/seller/inquiries', { params })),
  createInquiry: (body) => data(http.post('/seller/inquiries', body)),
  inquiryCounts:() => data(http.get('/seller/inquiries/counts')),
  updateInquiry: (id, body) => data(http.patch(`/seller/inquiries/${id}`, body)),
  deleteInquiry: (id) => http.delete(`/seller/inquiries/${id}`),
  setContact: (body) => data(http.put('/seller/contact', body)),
  // Limpeza geral (só admin): contagens e última limpeza; depois { confirm, password } apaga tudo.
  dataReset: () => data(http.get('/seller/data-reset')),
  runDataReset: (body) => data(http.post('/seller/data-reset', body)),

  // Vendedor: pacotes
  sellerPackages: (params) => data(http.get('/seller/packages', { params })),
  sellerPackage: (id) => data(http.get(`/seller/packages/${id}`)),
  createPackage: (body) => data(http.post('/seller/packages', body)),
  updatePackage: (id, body) => data(http.patch(`/seller/packages/${id}`, body)),
  // Responsável de vários pacotes de uma vez (responsibleId null tira). Devolve { updated }.
  setPackagesPhase: (packageIds, phase) => data(http.post('/seller/packages/phase', { packageIds, phase })),
  setPackagesResponsible: (packageIds, responsibleId) => data(http.post('/seller/packages/responsible', { packageIds, responsibleId })),
  // Equipe (usuários ativos, id e nome) para os campos Responsável.
  team: () => data(http.get('/seller/team')),
  // Situação. confirm: vender mesmo com lotes já vendidos em outro pacote (erro PACKAGE_SALE_CONFIRM).
  setStatus: (id, status, confirm = false) => data(http.put(`/seller/packages/${id}/status`, { status, confirm })),
  deletePackage: (id) => http.delete(`/seller/packages/${id}`),
  packageSellerLots: (id, params) => data(http.get(`/seller/packages/${id}/lots`, { params })),
  addPackageLots: (id, lotIds) => data(http.post(`/seller/packages/${id}/lots`, { lotIds })),
  removePackageLots: (id, lotIds) => data(http.post(`/seller/packages/${id}/lots/remove`, { lotIds })),
  // Histórico de inclusões e retiradas de lotes (ESP-12).
  packageLotEvents: (id) => data(http.get(`/seller/packages/${id}/lot-events`)),

  // Vendedor: lotes
  lots: (params) => data(http.get('/seller/lots', { params })),
  lotIds: (params) => data(http.get('/seller/lots/ids', { params })),
  lotFacets: () => data(http.get('/seller/lots/facets')),
  lotFieldValues: () => data(http.get('/seller/lots/field-values')),
  lot: (id) => data(http.get(`/seller/lots/${id}`)),
  // Lote criado no sistema (ESP-13): o nº vem do servidor.
  createLot: (body) => data(http.post('/seller/lots', body)),
  updateLot: (id, body) => data(http.patch(`/seller/lots/${id}`, body)),
  setLotStatus: (id, body) => data(http.put(`/seller/lots/${id}/status`, body)),
  setLotsStorage: (lotIds, storage) => data(http.put('/seller/lots/storage', { lotIds, storage })),
  setLotsPriority: (lotIds, priority) => data(http.put('/seller/lots/priority', { lotIds, priority })),
  packageFromLot: (id) => data(http.post(`/seller/lots/${id}/package`)),
  // Planilha de todos os lotes (download direto pelo link; o cookie do vendedor vai junto).
  lotExportUrl: (lang) => `/api/v1/seller/lots/export?lang=${encodeURIComponent(lang)}`,

  // Importação de lotes (planilha da Horizonte, aba "Matriz de lotes")
  startLotImport: (file) => {
    const form = new FormData()
    form.append('file', file)
    return data(http.post('/seller/lot-imports', form, { timeout: 180000 }))
  },
  lotImportPreview: (importId, body) => data(http.post(`/seller/lot-imports/${importId}/preview`, body, { timeout: 180000 })),
  lotImportCommit: (importId, body) => data(http.post(`/seller/lot-imports/${importId}/commit`, body, { timeout: 180000 })),
  cancelLotImport: (importId) => http.delete(`/seller/lot-imports/${importId}`),

  // Anexos
  // owner: { packageId } ou { lotId }.
  attachments: (owner) => data(http.get(ownerPath(owner))),
  uploadAttachments: (owner, files, fields, onProgress) => {
    const form = new FormData()
    for (const [k, v] of Object.entries(fields)) if (v !== null && v !== undefined && v !== '') form.append(k, v)
    for (const f of files) form.append('files', f)
    return data(
      http.post(ownerPath(owner), form, {
        timeout: 600000,
        onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0)
      })
    )
  },
  // Sugestões do campo de TAGs dos arquivos (ESP-10).
  attachmentTagSuggestions: (owner) => data(http.get(ownerPath(owner).replace(/attachments$/, 'attachment-tags'))),
  updateAttachment: (attId, body) => data(http.patch(`/seller/attachments/${attId}`, body)),
  deleteAttachment: (attId) => http.delete(`/seller/attachments/${attId}`),

  // Processo de venda (2026-12-20): empresas compradoras e funil por pacote
  salesDashboard: () => data(http.get('/seller/sales-dashboard')),
  salePlan: (packageId) => data(http.get(`/seller/packages/${packageId}/sale-plan`)),
  updateSalePlan: (packageId, body) => data(http.put(`/seller/packages/${packageId}/sale-plan`, body)),
  // Resumo da venda (2026-12-30): { fileName, markdown }, para a equipe pedir a uma IA o relatório à gestão.
  saleSummary: (packageId, lang) => data(http.get(`/seller/packages/${packageId}/sale-summary`, { params: { lang } })),
  exchangeRates: () => data(http.get('/seller/exchange-rates')),
  setExchangeRates: (body) => data(http.put('/seller/exchange-rates', body)),
  buyers: () => data(http.get('/seller/buyers')),
  buyer: (id) => data(http.get(`/seller/buyers/${id}`)),
  createBuyer: (body) => data(http.post('/seller/buyers', body)),
  updateBuyer: (id, body) => data(http.patch(`/seller/buyers/${id}`, body)),
  deleteBuyer: (id) => http.delete(`/seller/buyers/${id}`),
  packageBuyers: (packageId) => data(http.get(`/seller/packages/${packageId}/buyers`)),
  addPackageBuyers: (packageId, companyIds) => data(http.post(`/seller/packages/${packageId}/buyers`, { companyIds })),
  opportunity: (id) => data(http.get(`/seller/opportunities/${id}`)),
  updateOpportunity: (id, body) => data(http.patch(`/seller/opportunities/${id}`, body)),
  addOpportunityContact: (id, body) => data(http.post(`/seller/opportunities/${id}/contacts`, body)),
  deleteOpportunity: (id) => http.delete(`/seller/opportunities/${id}`),
  // Propostas (etapa 2b): devolvem a linha empresa × pacote atualizada.
  createProposal: (opportunityId, body) => data(http.post(`/seller/opportunities/${opportunityId}/proposals`, body)),
  updateProposal: (id, body) => data(http.put(`/seller/proposals/${id}`, body)),
  deleteProposal: (id) => data(http.delete(`/seller/proposals/${id}`)),
  // Documentos da proposta (2026-12-22): sempre internos; devolve a linha da empresa no pacote atualizada.
  uploadProposalDocuments: (proposalId, files) => {
    const form = new FormData()
    for (const f of files) form.append('files', f)
    return data(http.post(`/seller/proposals/${proposalId}/documents`, form, { timeout: 600000 }))
  },
  // Importação da planilha de acompanhamento (só admin)
  startSalesMapImport: (file) => {
    const form = new FormData()
    form.append('file', file)
    return data(http.post('/seller/sales-map-imports', form, { timeout: 180000 }))
  },
  salesMapPreview: (importId, body) => data(http.post(`/seller/sales-map-imports/${importId}/preview`, body, { timeout: 180000 })),
  salesMapCommit: (importId, body) => data(http.post(`/seller/sales-map-imports/${importId}/commit`, body, { timeout: 180000 })),
  cancelSalesMapImport: (importId) => http.delete(`/seller/sales-map-imports/${importId}`),

  // Links de acesso
  accessLinks: (params) => data(http.get('/seller/access-links', { params })),
  createAccessLink: (body) => data(http.post('/seller/access-links', body)),
  updateAccessLink: (linkId, body) => data(http.patch(`/seller/access-links/${linkId}`, body)),
  revokeAccessLink: (linkId) => data(http.post(`/seller/access-links/${linkId}/revoke`)),
  accessLinkLogs: (linkId) => data(http.get(`/seller/access-links/${linkId}/logs`)),

  // Administração e conta
  origins: () => data(http.get('/seller/origins')),
  createOrigin: (body) => data(http.post('/seller/origins', body)),
  updateOrigin: (id, body) => data(http.patch(`/seller/origins/${id}`, body)),
  users: () => data(http.get('/seller/users')),
  createUser: (body) => data(http.post('/seller/users', body)),
  updateUser: (userId, body) => data(http.patch(`/seller/users/${userId}`, body)),
  deleteUser: (userId) => http.delete(`/seller/users/${userId}`),
  changePassword: (currentPassword, newPassword) => http.put('/seller/me/password', { currentPassword, newPassword }),
  myAccount: () => data(http.get('/seller/me')),
  setMyContact: (body) => data(http.put('/seller/me/contact', body))
}
