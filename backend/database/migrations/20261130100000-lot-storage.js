"use strict";

// Armazenamento do lote (decisão de 2026-11-30): coluna "Storage" da planilha (W na aba "Matriz de lotes"; hoje
// Stock, Erect ou Removable). Texto como veio da planilha, sem lista fechada: valor novo não trava a importação.
// Só a equipe vê (nunca o comprador nem o público).
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`ALTER TABLE lot ADD COLUMN storage varchar(60)`);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`ALTER TABLE lot DROP COLUMN storage`);
  }
};
