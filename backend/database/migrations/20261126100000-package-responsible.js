"use strict";

// Responsável por pacote (decisão de 2026-11-26). Cada pacote pode ter um responsável (usuário do sistema); a página
// do pacote mostra o contato dele e, sem responsável (ou sem contato preenchido), o contato comercial da equipe.
//
// - app_user.contact_email / contact_whatsapp: contato público do usuário, separado do e-mail de login.
// - package.responsible_id: o responsável (opcional). Usuário excluído é lógico (deleted_at), então o vínculo fica;
//   a página pública volta ao contato da equipe quando o responsável está inativo ou excluído.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`ALTER TABLE app_user ADD COLUMN contact_email varchar(255), ADD COLUMN contact_whatsapp varchar(20)`);
      await sql(`ALTER TABLE app_user ADD CONSTRAINT ck_app_user_contact_whatsapp CHECK (contact_whatsapp IS NULL OR contact_whatsapp ~ '^[0-9]{10,15}$')`);
      await sql(`ALTER TABLE package ADD COLUMN responsible_id uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE`);
      await sql(`CREATE INDEX ix_package_responsible ON package (responsible_id)`);
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`DROP INDEX IF EXISTS ix_package_responsible`);
      await sql(`ALTER TABLE package DROP COLUMN responsible_id`);
      await sql(`ALTER TABLE app_user DROP CONSTRAINT ck_app_user_contact_whatsapp`);
      await sql(`ALTER TABLE app_user DROP COLUMN contact_whatsapp, DROP COLUMN contact_email`);
    });
  }
};
