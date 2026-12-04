"use strict";

// TAGs dos arquivos (ESP-10, decisão de 2026-12-04): texto livre, opcionais, usadas para filtrar a galeria e os
// documentos da página do pacote junto com o filtro dos lotes. Limites iguais aos de domain/attachment-tags.js.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE attachment ADD COLUMN tags varchar(60)[] NOT NULL DEFAULT '{}';
      ALTER TABLE attachment ADD CONSTRAINT ck_attachment_tags_count CHECK (cardinality(tags) <= 20);
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`ALTER TABLE attachment DROP CONSTRAINT ck_attachment_tags_count`);
    await queryInterface.sequelize.query(`ALTER TABLE attachment DROP COLUMN tags`);
  }
};
