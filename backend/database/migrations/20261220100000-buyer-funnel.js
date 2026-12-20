"use strict";

// Processo de venda, etapa 1 (protótipo aprovado em 2026-12-20): empresas compradoras, funil por pacote (empresa ×
// pacote, com a etapa) e o histórico de cada linha do funil. O link do comprador passa a poder ser de uma empresa.
// Tudo isso só a equipe vê.
//   - Empresa: nome único (sem diferença de maiúsculas), NDA por empresa (vale para todos os pacotes).
//   - Linha do funil: uma por empresa e pacote. A etapa é a mais avançada; "link_sent" e "viewed" o sistema marca.
//     Pacote com funil não pode ser excluído (RESTRICT; o serviço avisa antes).
//   - Histórico: mudanças de etapa (do vendedor ou do sistema), contatos registrados e a importação.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`CREATE TABLE buyer_company (
        id uuid PRIMARY KEY,
        name varchar(200) NOT NULL,
        kind varchar(60),
        origin varchar(60),
        contact_name varchar(200),
        email varchar(255),
        phone varchar(60),
        nda_status varchar(8) NOT NULL DEFAULT 'none',
        nda_date date,
        notes text,
        created_by uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        updated_by uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_buyer_company_nda CHECK (nda_status IN ('none','sent','signed')),
        CONSTRAINT ck_buyer_company_nda_date CHECK (nda_date IS NULL OR nda_status <> 'none')
      )`);
      await sql(`CREATE UNIQUE INDEX ux_buyer_company_name ON buyer_company (lower(name))`);

      await sql(`CREATE TABLE buyer_opportunity (
        id uuid PRIMARY KEY,
        company_id uuid NOT NULL REFERENCES buyer_company(id) ON DELETE CASCADE ON UPDATE CASCADE,
        package_id uuid NOT NULL REFERENCES package(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        stage varchar(16) NOT NULL DEFAULT 'mapped',
        visited boolean NOT NULL DEFAULT false,
        visited_on date,
        last_contact_on date,
        next_step varchar(300),
        note text,
        created_by uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        updated_by uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ux_buyer_opportunity UNIQUE (company_id, package_id),
        CONSTRAINT ck_buyer_opportunity_stage CHECK (stage IN ('mapped','contacted','link_sent','viewed','visited','proposal','declined','withdrew','not_considered','winner')),
        CONSTRAINT ck_buyer_opportunity_visit CHECK (visited_on IS NULL OR visited)
      )`);
      await sql(`CREATE INDEX ix_buyer_opportunity_package ON buyer_opportunity (package_id)`);

      await sql(`CREATE TABLE buyer_opportunity_event (
        id bigserial PRIMARY KEY,
        opportunity_id uuid NOT NULL REFERENCES buyer_opportunity(id) ON DELETE CASCADE ON UPDATE CASCADE,
        kind varchar(8) NOT NULL,
        from_stage varchar(16),
        to_stage varchar(16),
        text text,
        by_system boolean NOT NULL DEFAULT false,
        user_id uuid REFERENCES app_user(id) ON DELETE SET NULL ON UPDATE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_buyer_opportunity_event_kind CHECK (kind IN ('stage','contact','import'))
      )`);
      await sql(`CREATE INDEX ix_buyer_opportunity_event_opp ON buyer_opportunity_event (opportunity_id, created_at DESC)`);

      await sql(`ALTER TABLE access_link ADD COLUMN company_id uuid REFERENCES buyer_company(id) ON DELETE SET NULL ON UPDATE CASCADE`);
      await sql(`CREATE INDEX ix_access_link_company ON access_link (company_id)`);
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const sql = (q) => queryInterface.sequelize.query(q, { transaction });
      await sql(`ALTER TABLE access_link DROP COLUMN company_id`);
      await sql(`DROP TABLE buyer_opportunity_event`);
      await sql(`DROP TABLE buyer_opportunity`);
      await sql(`DROP TABLE buyer_company`);
    });
  }
};
