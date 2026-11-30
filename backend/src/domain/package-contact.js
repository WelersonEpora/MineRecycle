"use strict";

// Contato mostrado na página do pacote (decisão de 2026-11-26). Regra pura.
//
// responsible = { name, active, deletedAt, contactEmail, contactWhatsapp } | null
// team        = { email, whatsapp }  (contato comercial da equipe, em Configuração)
//
// - Responsável ativo, não excluído e com pelo menos um contato preenchido: o contato dele, com o nome.
// - Qualquer outro caso: o contato da equipe, sem nome.
// Os dois nunca se misturam (e-mail do responsável com WhatsApp da equipe confundiria o comprador).
function isAvailableResponsible(user) {
  return Boolean(user && user.active && !user.deletedAt);
}

function packageContact(responsible, team) {
  if (isAvailableResponsible(responsible) && (responsible.contactEmail || responsible.contactWhatsapp)) {
    return {
      source: "responsible",
      name: responsible.name,
      email: responsible.contactEmail || null,
      whatsapp: responsible.contactWhatsapp || null
    };
  }
  return { source: "team", name: null, email: team?.email || null, whatsapp: team?.whatsapp || null };
}

module.exports = { packageContact, isAvailableResponsible };
