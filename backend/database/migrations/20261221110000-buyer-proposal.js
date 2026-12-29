"use strict";

// Processo de venda, etapa 2b (2026-12-21): propostas das empresas e o resto do plano de venda do pacote.
//   - Proposta: de uma linha empresa × pacote (buyer_opportunity), em versões (a nova substitui a anterior). Preço por
//     unidade (kg, t, peça) × quantidade (vazia = a quantidade de referência do pacote) ou valor fechado; escopo (pacote
//     todo ou parte), validade, adiantamento, quem paga impostos e frete, prazo de retirada e condições.
//   - Plano de venda: preço pedido (a "Asking Price" da planilha do cliente, diferente da estimativa), quantidade de
//     referência com a unidade (para comparar propostas por kg) e as formas de venda (pacote completo, por
//     componentes, porteira fechada), cada uma com a chance e um comentário.
//   - Histórico da linha ganha o tipo "proposal".
// Valores só para a equipe: nunca no catálogo, no link do comprador, na exportação de lotes ou em log.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`CREATE TABLE buyer_proposal (
        id uuid PRIMARY KEY,
        opportunity_id uuid NOT NULL REFERENCES buyer_opportunity(id) ON DELETE CASCADE ON UPDATE CASCADE,
        version integer NOT NULL,
        received_on date,
        price_type varchar(8) NOT NULL,
        amount numeric(18,4) NOT NULL,
        currency varchar(3) NOT NULL,
        unit varchar(5),
        quantity numeric(16,3),
        scope varchar(8) NOT NULL DEFAULT 'whole',
        scope_note varchar(500),
        valid_until date,
        advance_amount numeric(16,2),
        taxes_by varchar(6),
        freight_by varchar(6),
        pickup_term varchar(120),
        terms text,
        created_by uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        updated_by uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ux_buyer_proposal_version UNIQUE (opportunity_id, version),
        CONSTRAINT ck_buyer_proposal_version CHECK (version >= 1),
        CONSTRAINT ck_buyer_proposal_price_type CHECK (price_type IN ('unit','lump_sum')),
        CONSTRAINT ck_buyer_proposal_amount CHECK (amount >= 0),
        CONSTRAINT ck_buyer_proposal_currency CHECK (currency IN ('BRL','USD','EUR')),
        CONSTRAINT ck_buyer_proposal_unit CHECK (
          (price_type = 'unit' AND unit IN ('kg','t','piece')) OR (price_type = 'lump_sum' AND unit IS NULL AND quantity IS NULL)
        ),
        CONSTRAINT ck_buyer_proposal_quantity CHECK (quantity IS NULL OR quantity > 0),
        CONSTRAINT ck_buyer_proposal_scope CHECK (scope IN ('whole','partial')),
        CONSTRAINT ck_buyer_proposal_advance CHECK (advance_amount IS NULL OR advance_amount >= 0),
        CONSTRAINT ck_buyer_proposal_taxes CHECK (taxes_by IS NULL OR taxes_by IN ('buyer','seller')),
        CONSTRAINT ck_buyer_proposal_freight CHECK (freight_by IS NULL OR freight_by IN ('buyer','seller'))
      )`);

      await sql(`ALTER TABLE buyer_opportunity_event DROP CONSTRAINT ck_buyer_opportunity_event_kind`);
      await sql(`ALTER TABLE buyer_opportunity_event ADD CONSTRAINT ck_buyer_opportunity_event_kind CHECK (kind IN ('stage','contact','import','proposal'))`);

      const chance = (c) => `CONSTRAINT ck_sale_plan_${c} CHECK (${c}_chance IS NULL OR ${c}_chance IN ('likely','medium','hard','not_applicable'))`;
      await sql(`ALTER TABLE package_sale_plan
        ADD COLUMN asking_amount numeric(16,2),
        ADD COLUMN asking_currency varchar(3),
        ADD COLUMN reference_quantity numeric(16,3),
        ADD COLUMN reference_unit varchar(5),
        ADD COLUMN complete_chance varchar(14),
        ADD COLUMN complete_comment varchar(300),
        ADD COLUMN components_chance varchar(14),
        ADD COLUMN components_comment varchar(300),
        ADD COLUMN closed_gate_chance varchar(14),
        ADD COLUMN closed_gate_comment varchar(300),
        ADD COLUMN options_note varchar(500),
        ADD CONSTRAINT ck_sale_plan_asking CHECK (
          (asking_amount IS NULL) = (asking_currency IS NULL) AND (asking_amount IS NULL OR asking_amount >= 0)
          AND (asking_currency IS NULL OR asking_currency IN ('BRL','USD','EUR'))
        ),
        ADD CONSTRAINT ck_sale_plan_reference CHECK (
          (reference_quantity IS NULL) = (reference_unit IS NULL) AND (reference_quantity IS NULL OR reference_quantity > 0)
          AND (reference_unit IS NULL OR reference_unit IN ('kg','t','piece'))
        ),
        ADD ${chance("complete")},
        ADD ${chance("components")},
        ADD ${chance("closed_gate")}`);
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`ALTER TABLE package_sale_plan
        DROP COLUMN asking_amount, DROP COLUMN asking_currency, DROP COLUMN reference_quantity, DROP COLUMN reference_unit,
        DROP COLUMN complete_chance, DROP COLUMN complete_comment, DROP COLUMN components_chance, DROP COLUMN components_comment,
        DROP COLUMN closed_gate_chance, DROP COLUMN closed_gate_comment, DROP COLUMN options_note`);
      await sql(`DELETE FROM buyer_opportunity_event WHERE kind = 'proposal'`);
      await sql(`ALTER TABLE buyer_opportunity_event DROP CONSTRAINT ck_buyer_opportunity_event_kind`);
      await sql(`ALTER TABLE buyer_opportunity_event ADD CONSTRAINT ck_buyer_opportunity_event_kind CHECK (kind IN ('stage','contact','import'))`);
      await sql(`DROP TABLE buyer_proposal`);
    });
  }
};
