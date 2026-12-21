"use strict";

// Minuta de contrato (o "CT" da planilha de acompanhamento, 2026-12-22): antes de fechar, o vendedor apresenta a
// minuta ao comprador e marca se ela foi enviada e se ele está de acordo (já houve comprador que desistiu depois de
// ver a minuta). É da empresa em cada pacote (buyer_opportunity): não enviada, enviada ou de acordo, com as datas.
// Cada mudança entra no histórico da linha (tipo "contract").
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`ALTER TABLE buyer_opportunity
        ADD COLUMN contract_status varchar(8) NOT NULL DEFAULT 'none',
        ADD COLUMN contract_sent_on date,
        ADD COLUMN contract_agreed_on date,
        ADD CONSTRAINT ck_buyer_opportunity_contract CHECK (contract_status IN ('none','sent','agreed')),
        ADD CONSTRAINT ck_buyer_opportunity_contract_dates CHECK (
          (contract_status <> 'none' OR (contract_sent_on IS NULL AND contract_agreed_on IS NULL))
          AND (contract_status = 'agreed' OR contract_agreed_on IS NULL))`);
      await sql(`ALTER TABLE buyer_opportunity_event DROP CONSTRAINT ck_buyer_opportunity_event_kind`);
      await sql(`ALTER TABLE buyer_opportunity_event ADD CONSTRAINT ck_buyer_opportunity_event_kind CHECK (kind IN ('stage','contact','import','proposal','contract'))`);
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`DELETE FROM buyer_opportunity_event WHERE kind = 'contract'`);
      await sql(`ALTER TABLE buyer_opportunity_event DROP CONSTRAINT ck_buyer_opportunity_event_kind`);
      await sql(`ALTER TABLE buyer_opportunity_event ADD CONSTRAINT ck_buyer_opportunity_event_kind CHECK (kind IN ('stage','contact','import','proposal'))`);
      await sql(`ALTER TABLE buyer_opportunity DROP CONSTRAINT ck_buyer_opportunity_contract_dates, DROP CONSTRAINT ck_buyer_opportunity_contract,
        DROP COLUMN contract_agreed_on, DROP COLUMN contract_sent_on, DROP COLUMN contract_status`);
    });
  }
};
