"use strict";

// Edição do armazenamento pelo vendedor (decisão de 2026-11-30, opção 1). A edição vale até a planilha trazer outro
// valor para o lote numa reimportação.
//
// - sheet_storage: o que a planilha disse na última importação com a coluna Storage (hoje igual a storage, que até
//   aqui só vinha da planilha).
// - storage_edited_by/_at: quem editou e quando (NULL = o lote segue a planilha).
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`ALTER TABLE lot
        ADD COLUMN sheet_storage varchar(60),
        ADD COLUMN storage_edited_by uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        ADD COLUMN storage_edited_at timestamptz`);
      await sql(`UPDATE lot SET sheet_storage = storage`);
    });
  },

  // A volta descarta as edições: o lote fica com o valor da planilha.
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`UPDATE lot SET storage = sheet_storage WHERE storage_edited_at IS NOT NULL`);
      await sql(`ALTER TABLE lot DROP COLUMN storage_edited_at, DROP COLUMN storage_edited_by, DROP COLUMN sheet_storage`);
    });
  }
};
