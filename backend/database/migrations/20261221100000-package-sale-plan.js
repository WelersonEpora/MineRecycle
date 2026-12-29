"use strict";

// Processo de venda, etapa 2a (2026-12-21): plano de venda do pacote, como na aba Summary da planilha do cliente.
// Estimativa (avaliação) e valor de reposição, cada um com a moeda; data do plano original, conclusão prevista e aprovação
// da recomendação; situação e próximo passo em texto. Um por pacote, apagado com ele.
// Valores só para a equipe (decisão do usuário em 2026-12-21): nunca no catálogo, no link do comprador nem na
// exportação de lotes. O câmbio fica na tabela setting (chave "exchange_rates").
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`CREATE TABLE package_sale_plan (
        package_id uuid PRIMARY KEY REFERENCES package(id) ON DELETE CASCADE ON UPDATE CASCADE,
        estimate_amount numeric(16,2),
        estimate_currency varchar(3),
        replacement_amount numeric(16,2),
        replacement_currency varchar(3),
        planned_on date,
        expected_on date,
        approved_on date,
        status_note varchar(500),
        next_step varchar(300),
        updated_by uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_sale_plan_estimate CHECK ((estimate_amount IS NULL) = (estimate_currency IS NULL) AND (estimate_amount IS NULL OR estimate_amount >= 0)),
        CONSTRAINT ck_sale_plan_replacement CHECK ((replacement_amount IS NULL) = (replacement_currency IS NULL) AND (replacement_amount IS NULL OR replacement_amount >= 0)),
        CONSTRAINT ck_sale_plan_currency CHECK (estimate_currency IN ('BRL','USD','EUR') AND replacement_currency IN ('BRL','USD','EUR'))
      )`);
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`DROP TABLE package_sale_plan`);
  }
};
