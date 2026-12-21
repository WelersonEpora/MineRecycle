"use strict";

// Fase do pacote (2026-12-22): a fase da venda é do pacote (a "Category" da aba Summary da planilha de acompanhamento),
// não mais a menor prioridade dos lotes (o mesmo lote pode estar em pacotes de fases diferentes). Opcional, de 1 a 99;
// preenchida pela importação da planilha de acompanhamento (só quando vazia) e editada pelo vendedor. Só a equipe vê.
// A prioridade do lote continua (planilha de lotes), para montar pacotes.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`ALTER TABLE package ADD COLUMN phase smallint, ADD CONSTRAINT ck_package_phase CHECK (phase BETWEEN 1 AND 99)`);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`ALTER TABLE package DROP CONSTRAINT ck_package_phase, DROP COLUMN phase`);
  }
};
