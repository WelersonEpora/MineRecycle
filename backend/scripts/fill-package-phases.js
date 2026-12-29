"use strict";

// Fase dos pacotes pelos lotes (2026-12-22): uma vez só, ANTES da importação da planilha de acompanhamento (ordem
// revista em 2026-12-29). A fase é do pacote (decisão "Fase do pacote"): pacote SEM fase recebe a menor prioridade dos
// lotes não retirados dele; pacote sem lote com prioridade fica sem fase; quem já tem fase não muda (rodar de novo não
// faz nada). Depois, a importação só preenche os pacotes que ficaram sem fase, e a fase do Summary que difere da dos
// lotes aparece na prévia como PLAN_PHASE_DIFFERS.
//   npm run fill:phases                # grava (uma instrução, uma transação)
//   npm run fill:phases -- --dry-run   # só conta
// No servidor: docker compose exec backend node scripts/fill-package-phases.js [--dry-run]
// Imprime só contagens.

const LOT_PHASE_SQL = `
  SELECT pl.package_id, min(l.priority) AS phase
    FROM package_lot pl JOIN lot l ON l.id = pl.lot_id
   WHERE l.withdrawn_at IS NULL AND l.priority IS NOT NULL
   GROUP BY pl.package_id`;

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { sequelize } = require("../src/models");
  const { QueryTypes } = require("sequelize");
  try {
    const [c] = await sequelize.query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE p.phase IS NOT NULL)::int AS "withPhase",
              count(*) FILTER (WHERE p.phase IS NULL AND m.phase IS NOT NULL)::int AS "toFill",
              count(*) FILTER (WHERE p.phase IS NULL AND m.phase IS NULL)::int AS "noLotPriority",
              count(*) FILTER (WHERE p.phase IS NOT NULL AND m.phase IS NOT NULL AND m.phase <> p.phase)::int AS "differs"
         FROM package p LEFT JOIN (${LOT_PHASE_SQL}) m ON m.package_id = p.id`,
      { type: QueryTypes.SELECT }
    );
    console.log(`Packages: ${c.total}`);
    console.log(`Already with a phase (kept): ${c.withPhase} (${c.differs} differ from the lots' lowest priority)`);
    console.log(`Without a phase, lots without priority (stay empty): ${c.noLotPriority}`);
    console.log(`Without a phase, to fill from the lots: ${c.toFill}`);
    if (dryRun) {
      console.log("Dry run: nothing written.");
      return;
    }
    const [, n] = await sequelize.query(
      `UPDATE package p SET phase = m.phase, updated_at = now()
         FROM (${LOT_PHASE_SQL}) m
        WHERE m.package_id = p.id AND p.phase IS NULL`,
      { type: QueryTypes.UPDATE }
    );
    console.log(`Filled: ${n}`);
  } finally {
    await sequelize.close();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
