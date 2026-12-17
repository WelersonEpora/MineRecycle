"use strict";

// Prioridade de venda do lote (decisão de 2026-12-17): coluna "Priority" da planilha do cliente (G, nas abas
// "Matriz de lotes" e "Lots_Master"), a fase da venda (hoje 1 a 4). Mesma regra do armazenamento:
//
// - priority: o valor que vale no sistema; sheet_priority: o que a planilha disse na última importação com a coluna.
// - priority_edited_by/_at: quem editou e quando (NULL = o lote segue a planilha). A edição vale até uma reimportação
//   trazer outro valor para o lote.
// - Só a equipe vê (nunca o comprador nem o público).
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`ALTER TABLE lot
        ADD COLUMN priority smallint,
        ADD COLUMN sheet_priority smallint,
        ADD COLUMN priority_edited_by uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        ADD COLUMN priority_edited_at timestamptz`);
      await sql(`ALTER TABLE lot ADD CONSTRAINT ck_lot_priority CHECK (priority BETWEEN 1 AND 99 AND sheet_priority BETWEEN 1 AND 99)`);
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `ALTER TABLE lot DROP CONSTRAINT ck_lot_priority, DROP COLUMN priority_edited_at, DROP COLUMN priority_edited_by, DROP COLUMN sheet_priority, DROP COLUMN priority`
    );
  }
};
