"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { autoAdvance, stageAfterContact, normalizeName, stageCounts, packageProgress, isClosed } = require("./buyer-funnel");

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
