"use strict";

// Lote criado no sistema (ESP-13, decisões de 2026-12-11). O vendedor cria lotes pela tela, sem a planilha.
//
// - source: "sheet" (veio da planilha) ou "system" (criado na tela). A importação ignora as linhas cujo nº é de um
//   lote "system" (a planilha nunca mexe nele) e nunca o marca como retirado.
// - created_by: quem criou (created_at já existe). Para os lotes da planilha fica NULL.
// - Número: sequência própria a partir de 10000 (lot_system_number_seq), gerada no servidor; o serviço pula número
//   que já exista. A sequência pertence à coluna lot_number, então a "Limpeza geral" (TRUNCATE ... RESTART IDENTITY)
//   a recomeça junto.
// - Situação: o lote "system" não tem planilha a seguir, então ela fica sempre no ajuste manual (manual_status, com
//   quem e quando), e o lote nunca fica retirado.
// - Edição dos campos: sem planilha, não há "o que a planilha dizia" (sheet_values fica vazio); data_edited_by/_at
//   guardam só a última edição.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`ALTER TABLE lot
        ADD COLUMN source varchar(8) NOT NULL DEFAULT 'sheet',
        ADD COLUMN created_by uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE`);
      await sql(`ALTER TABLE lot ADD CONSTRAINT ck_lot_source CHECK (source IN ('sheet','system'))`);
      await sql(`ALTER TABLE lot ADD CONSTRAINT ck_lot_system_status CHECK (source = 'sheet' OR (manual_status IS NOT NULL AND withdrawn_at IS NULL))`);
      await sql(`ALTER TABLE lot DROP CONSTRAINT ck_lot_sheet_values`);
      await sql(`ALTER TABLE lot ADD CONSTRAINT ck_lot_sheet_values CHECK (jsonb_typeof(sheet_values) = 'object' AND (
        (source = 'sheet' AND (sheet_values = '{}'::jsonb) = (data_edited_at IS NULL))
        OR (source = 'system' AND sheet_values = '{}'::jsonb)))`);
      await sql(`CREATE INDEX ix_lot_source ON lot (source) WHERE source = 'system'`);
      await sql(`CREATE SEQUENCE lot_system_number_seq START WITH 10000 MINVALUE 10000 OWNED BY lot.lot_number`);
    });
  },

  // A volta só é possível sem lotes criados no sistema (não há como transformá-los em lotes da planilha).
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      const [[{ n }]] = await sql(`SELECT count(*)::int AS n FROM lot WHERE source = 'system'`);
      if (n > 0) throw new Error(`There are ${n} lots created in the system; cannot revert.`);
      await sql(`DROP SEQUENCE lot_system_number_seq`);
      await sql(`DROP INDEX ix_lot_source`);
      await sql(`ALTER TABLE lot DROP CONSTRAINT ck_lot_sheet_values`);
      await sql(`ALTER TABLE lot ADD CONSTRAINT ck_lot_sheet_values
        CHECK (jsonb_typeof(sheet_values) = 'object' AND ((sheet_values = '{}'::jsonb) = (data_edited_at IS NULL)))`);
      await sql(`ALTER TABLE lot DROP CONSTRAINT ck_lot_system_status`);
      await sql(`ALTER TABLE lot DROP CONSTRAINT ck_lot_source`);
      await sql(`ALTER TABLE lot DROP COLUMN created_by, DROP COLUMN source`);
    });
  }
};
