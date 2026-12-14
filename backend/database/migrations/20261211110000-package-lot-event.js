"use strict";

// Registro das inclusões e retiradas de lotes de um pacote (ESP-12, decisões de 2026-12-11): quem, quando e quais
// lotes. A reordenação não é registrada. Os nºs dos lotes ficam gravados como estavam (texto), para o histórico ler
// sem depender do lote. Some com o pacote (e na Limpeza geral).
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`CREATE TABLE package_lot_event (
        id bigserial PRIMARY KEY,
        package_id uuid NOT NULL REFERENCES package(id) ON DELETE CASCADE ON UPDATE CASCADE,
        action varchar(8) NOT NULL,
        lot_numbers varchar(40)[] NOT NULL,
        user_id uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_package_lot_event_action CHECK (action IN ('add','remove')),
        CONSTRAINT ck_package_lot_event_lots CHECK (cardinality(lot_numbers) > 0)
      )`);
      await sql(`CREATE INDEX ix_package_lot_event_package ON package_lot_event (package_id, created_at DESC)`);
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`DROP TABLE package_lot_event`);
  }
};
