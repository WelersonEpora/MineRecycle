"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { autoAdvance, stageAfterContact, normalizeName, stageCounts, mostAdvanced, isClosed } = require("./buyer-funnel");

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
  assert.equal(mostAdvanced(["contacted", "declined", "viewed"]), "viewed");
  assert.equal(mostAdvanced(["declined", "proposal", "winner"]), "winner");
  assert.equal(mostAdvanced(["declined"]), "declined");
  assert.equal(mostAdvanced([]), null);
});
