"use strict";

// Documento da proposta (2026-12-22): o arquivo que a empresa mandou (PDF, Word, e-mail salvo...) fica na versão da
// proposta. O anexo passa a poder ser de um pacote, de um lote ou de uma proposta (sempre um só). Documento da
// proposta tem valores: é sempre interno (só vendedor logado) e tem tipo próprio, "buyer_proposal", que não se
// confunde com o antigo "proposal" (a proposta que a equipe manda ao comprador, que pode ser restrita).
// Excluir a proposta apaga o registro (CASCADE); os arquivos o serviço apaga.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`ALTER TABLE attachment ADD COLUMN proposal_id uuid REFERENCES buyer_proposal(id) ON DELETE CASCADE ON UPDATE CASCADE`);
      await sql(`CREATE INDEX ix_attachment_proposal ON attachment (proposal_id) WHERE proposal_id IS NOT NULL`);
      await sql(`ALTER TABLE attachment DROP CONSTRAINT ck_attachment_owner`);
      await sql(`ALTER TABLE attachment ADD CONSTRAINT ck_attachment_owner CHECK (num_nonnulls(package_id, lot_id, proposal_id) = 1)`);
      await sql(`ALTER TABLE attachment DROP CONSTRAINT ck_attachment_kind`);
      await sql(`ALTER TABLE attachment ADD CONSTRAINT ck_attachment_kind CHECK (kind IN ('photo','datasheet','drawing','list','proposal','buyer_proposal'))`);
      // Tipo próprio só no documento da proposta, e ele é sempre interno.
      await sql(
        `ALTER TABLE attachment ADD CONSTRAINT ck_attachment_proposal_document CHECK ((proposal_id IS NULL) = (kind <> 'buyer_proposal') AND (proposal_id IS NULL OR visibility = 'internal'))`
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`DELETE FROM attachment WHERE proposal_id IS NOT NULL`);
      await sql(`ALTER TABLE attachment DROP CONSTRAINT ck_attachment_proposal_document`);
      await sql(`ALTER TABLE attachment DROP CONSTRAINT ck_attachment_kind`);
      await sql(`ALTER TABLE attachment ADD CONSTRAINT ck_attachment_kind CHECK (kind IN ('photo','datasheet','drawing','list','proposal'))`);
      await sql(`ALTER TABLE attachment DROP CONSTRAINT ck_attachment_owner`);
      await sql(`ALTER TABLE attachment ADD CONSTRAINT ck_attachment_owner CHECK (num_nonnulls(package_id, lot_id) = 1)`);
      await sql(`ALTER TABLE attachment DROP COLUMN proposal_id`);
    });
  }
};
