"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { autoAdvance, stageAfterContact, normalizeName, stageCounts, packageProgress, isClosed, planContract, CONTRACT_STATUSES, recommendBlock, planRecommendation } = require("./buyer-funnel");

test("the system only moves a funnel row forward, never back, and never touches a closed row", () => {
  assert.equal(autoAdvance(null, "link_sent"), "link_sent");
  assert.equal(autoAdvance("mapped", "link_sent"), "link_sent");
  assert.equal(autoAdvance("contacted", "viewed"), "viewed");
  assert.equal(autoAdvance("viewed", "link_sent"), null);
  assert.equal(autoAdvance("proposal", "link_sent"), null);
  assert.equal(autoAdvance("visited", "viewed"), null);
  assert.equal(autoAdvance("link_sent", "link_sent"), null);
  for (const closed of ["declined", "withdrew", "not_considered", "winner"]) {
    assert.equal(isClosed(closed), true);
    assert.equal(autoAdvance(closed, "viewed"), null);
  }
  assert.equal(autoAdvance("mapped", "winner"), null);
});

test("a recorded contact takes a row out of Mapped only", () => {
  assert.equal(stageAfterContact("mapped"), "contacted");
  assert.equal(stageAfterContact("contacted"), null);
  assert.equal(stageAfterContact("proposal"), null);
  assert.equal(stageAfterContact("declined"), null);
});

test("company names compare without case, accents, punctuation or extra spaces", () => {
  assert.equal(normalizeName("  Fundição  Pedra-Branca S.A. "), "fundicao pedra branca s a");
  assert.equal(normalizeName("RECICLA METAIS"), normalizeName("recicla   metais"));
  assert.equal(normalizeName(null), "");
});

test("stage counts and the most advanced stage of a company", () => {
  const counts = stageCounts(["mapped", "proposal", "proposal", "declined", "winner"]);
  assert.equal(counts.proposal, 2);
  assert.equal(counts.closed, 2);
  assert.equal(counts.total, 5);
});

test("the sales dashboard counts the companies that reached each point, also those already past it", () => {
  const row = (stage, x = {}) => ({ stage, hasLink: false, hasViewed: false, visited: false, ...x });
  const p = packageProgress([
    row("mapped"),
    row("contacted"),
    row("link_sent", { hasLink: true }),
    row("proposal"), // proposta registrada à mão, sem link do sistema: chegou ao link, ao material e à visita
    row("declined", { hasLink: true, hasViewed: true }), // recusou depois de ver: conta no link e no material
    row("not_considered"), // encerrada sem fatos: só conta como empresa
    row("winner")
  ]);
  assert.deepEqual(p, { companies: 7, open: 4, closed: 3, linked: 4, viewed: 3, visited: 1, proposals: 2, winner: true });
  assert.deepEqual(packageProgress([]), { companies: 0, open: 0, closed: 0, linked: 0, viewed: 0, visited: 0, proposals: 0, winner: false });
});

test("contract draft: status with dates; none clears them, sent has no agreement date", () => {
  const today = "2026-12-22";
  const none = { status: "none", sentOn: null, agreedOn: null };
  assert.deepEqual(planContract(none, { status: "sent" }, today), { status: "sent", sentOn: today, agreedOn: null });
  assert.deepEqual(planContract(none, { status: "sent", sentOn: "2026-12-01" }, today), { status: "sent", sentOn: "2026-12-01", agreedOn: null });
  const sent = { status: "sent", sentOn: "2026-12-01", agreedOn: null };
  assert.deepEqual(planContract(sent, { status: "agreed" }, today), { status: "agreed", sentOn: "2026-12-01", agreedOn: today });
  // De acordo direto (minuta tratada fora do sistema): sem data de envio.
  assert.deepEqual(planContract(none, { status: "agreed", agreedOn: "2026-12-10" }, today), { status: "agreed", sentOn: null, agreedOn: "2026-12-10" });
  const agreed = { status: "agreed", sentOn: "2026-12-01", agreedOn: "2026-12-10" };
  assert.deepEqual(planContract(agreed, { status: "agreed" }, today), agreed);
  assert.deepEqual(planContract(agreed, { status: "sent" }, today), { status: "sent", sentOn: "2026-12-01", agreedOn: null });
  assert.deepEqual(planContract(agreed, { status: "none" }, today), none);
  assert.ok(CONTRACT_STATUSES.includes("agreed"));
});

test("recommendation: only rows with a proposal that did not leave", () => {
  assert.equal(recommendBlock("proposal", 1), null);
  assert.equal(recommendBlock("winner", 2), null);
  assert.equal(recommendBlock("visited", 0), "no_proposal");
  assert.equal(recommendBlock("declined", 3), "closed");
  assert.equal(recommendBlock("withdrew", 1), "closed");
  assert.equal(recommendBlock("not_considered", 1), "closed");
});

test("recommendation order: insert at the rank, shift the others, close the gap", () => {
  const rows = [
    { id: "a", rank: 1 },
    { id: "b", rank: 2 },
    { id: "c", rank: null },
    { id: "d", rank: null }
  ];
  const plain = (m) => Object.fromEntries(m);
  // Entra em 1º: as outras descem.
  assert.deepEqual(plain(planRecommendation(rows, "c", 1)), { c: 1, a: 2, b: 3 });
  // Além do fim: vai para o fim.
  assert.deepEqual(plain(planRecommendation(rows, "c", 9)), { c: 3 });
  // Sai: fecha o buraco.
  assert.deepEqual(plain(planRecommendation(rows, "a", null)), { a: null, b: 1 });
  // Troca de lugar.
  assert.deepEqual(plain(planRecommendation(rows, "b", 1)), { b: 1, a: 2 });
  // Nada muda.
  assert.deepEqual(plain(planRecommendation(rows, "a", 1)), {});
  assert.deepEqual(plain(planRecommendation(rows, "c", null)), {});
  // Ordem com buraco (dado antigo) fica contínua.
  assert.deepEqual(plain(planRecommendation([{ id: "a", rank: 2 }, { id: "b", rank: 5 }, { id: "c", rank: null }], "c", 2)), { a: 1, c: 2, b: 3 });
});
