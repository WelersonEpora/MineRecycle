"use strict";

// Situação nova do pacote (decisão de 2026-12-17): "awaiting_release" (Aguardando liberação). O vendedor já montou o
// pacote, mas ele ainda não aparece: fica fora do catálogo e do link do comprador, como o rascunho. Qualquer vendedor
// libera (muda para Ativo).
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`ALTER TABLE package DROP CONSTRAINT ck_package_status`);
      await sql(`ALTER TABLE package ADD CONSTRAINT ck_package_status CHECK (status IN ('draft','awaiting_release','active','under_negotiation','sold','inactive'))`);
    });
  },

  // A volta leva os pacotes aguardando liberação para rascunho (o mais próximo: também fora de tudo).
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`UPDATE package SET status = 'draft' WHERE status = 'awaiting_release'`);
      await sql(`ALTER TABLE package DROP CONSTRAINT ck_package_status`);
      await sql(`ALTER TABLE package ADD CONSTRAINT ck_package_status CHECK (status IN ('draft','active','under_negotiation','sold','inactive'))`);
    });
  }
};
