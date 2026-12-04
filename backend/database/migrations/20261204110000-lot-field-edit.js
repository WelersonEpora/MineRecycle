"use strict";

// Edição dos campos da planilha pelo vendedor (ESP-06, decisão de 2026-12-04): descrição do lote (title), fornecedor,
// site, sistema, família comercial e subfamília. As colunas do lote passam a guardar o valor que vale no sistema.
//
// - sheet_values: só para os campos editados, o que a planilha dizia (chave = nome do campo na API, ex.
//   "commercialFamily"). Vazio = o lote segue a planilha em todos os campos.
// - data_edited_by/_at: quem editou por último e quando (sem histórico por campo). NULL quando não há edição.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`ALTER TABLE lot
        ADD COLUMN sheet_values jsonb NOT NULL DEFAULT '{}'::jsonb,
        ADD COLUMN data_edited_by uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        ADD COLUMN data_edited_at timestamptz`);
      await sql(`ALTER TABLE lot ADD CONSTRAINT ck_lot_sheet_values
        CHECK (jsonb_typeof(sheet_values) = 'object' AND ((sheet_values = '{}'::jsonb) = (data_edited_at IS NULL)))`);
    });
  },

  // A volta descarta as edições: cada campo editado volta ao valor da planilha.
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      const back = (key, column) => `${column} = CASE WHEN sheet_values ? '${key}' THEN sheet_values->>'${key}' ELSE ${column} END`;
      await sql(`UPDATE lot SET
        ${back("title", "title")},
        ${back("masterSupplier", "master_supplier")},
        ${back("siteName", "site_name")},
        ${back("linkedSystem", "linked_system")},
        ${back("commercialFamily", "commercial_family")},
        ${back("subfamily", "subfamily")}
        WHERE sheet_values <> '{}'::jsonb`);
      await sql(`ALTER TABLE lot DROP CONSTRAINT ck_lot_sheet_values`);
      await sql(`ALTER TABLE lot DROP COLUMN data_edited_at, DROP COLUMN data_edited_by, DROP COLUMN sheet_values`);
    });
  }
};
