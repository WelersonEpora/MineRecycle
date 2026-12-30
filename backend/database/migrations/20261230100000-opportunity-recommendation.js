"use strict";

// Indicação à gestão (2026-12-30): antes de escolher a vencedora, a equipe indica à gestão do cliente as propostas que
// recomenda, em ordem (1ª, 2ª...), com uma justificativa curta. É da empresa em cada pacote (buyer_opportunity): a
// indicação vale para a empresa, não para uma versão da proposta. A ordem é contínua dentro do pacote (1, 2, 3...),
// mantida pelo serviço (domain/buyer-funnel.js, planRecommendation). Cada mudança entra no histórico (tipo "indicate").
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`ALTER TABLE buyer_opportunity
        ADD COLUMN recommended_rank smallint,
        ADD COLUMN recommendation_note varchar(500),
        ADD CONSTRAINT ck_buyer_opportunity_recommended_rank CHECK (recommended_rank BETWEEN 1 AND 99),
        ADD CONSTRAINT ck_buyer_opportunity_recommendation_note CHECK (recommended_rank IS NOT NULL OR recommendation_note IS NULL)`);
      await sql(`ALTER TABLE buyer_opportunity_event DROP CONSTRAINT ck_buyer_opportunity_event_kind`);
      await sql(
        `ALTER TABLE buyer_opportunity_event ADD CONSTRAINT ck_buyer_opportunity_event_kind CHECK (kind IN ('stage','contact','import','proposal','contract','indicate'))`
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`DELETE FROM buyer_opportunity_event WHERE kind = 'indicate'`);
      await sql(`ALTER TABLE buyer_opportunity_event DROP CONSTRAINT ck_buyer_opportunity_event_kind`);
      await sql(`ALTER TABLE buyer_opportunity_event ADD CONSTRAINT ck_buyer_opportunity_event_kind CHECK (kind IN ('stage','contact','import','proposal','contract'))`);
      await sql(`ALTER TABLE buyer_opportunity DROP CONSTRAINT ck_buyer_opportunity_recommendation_note, DROP CONSTRAINT ck_buyer_opportunity_recommended_rank,
        DROP COLUMN recommendation_note, DROP COLUMN recommended_rank`);
    });
  }
};
