"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { packageContact, isAvailableResponsible } = require("./package-contact");

const team = { email: "sales@example.com", whatsapp: "5511900000000" };
const ana = { name: "Ana", active: true, deletedAt: null, contactEmail: "ana@example.com", contactWhatsapp: "5511911111111" };

test("an active responsible with contact replaces the team contact", () => {
  assert.deepEqual(packageContact(ana, team), { source: "responsible", name: "Ana", email: "ana@example.com", whatsapp: "5511911111111" });
});

test("only one of the responsible's contacts is enough, and the team's never fills the gap", () => {
  assert.deepEqual(packageContact({ ...ana, contactWhatsapp: null }, team), {
    source: "responsible",
    name: "Ana",
    email: "ana@example.com",
    whatsapp: null
  });
  assert.deepEqual(packageContact({ ...ana, contactEmail: "" }, team).email, null);
});

test("falls back to the team contact", () => {
  const fallback = { source: "team", name: null, email: team.email, whatsapp: team.whatsapp };
  assert.deepEqual(packageContact(null, team), fallback);
  assert.deepEqual(packageContact({ ...ana, active: false }, team), fallback);
  assert.deepEqual(packageContact({ ...ana, deletedAt: new Date() }, team), fallback);
  assert.deepEqual(packageContact({ ...ana, contactEmail: null, contactWhatsapp: null }, team), fallback);
  assert.deepEqual(packageContact(null, null), { source: "team", name: null, email: null, whatsapp: null });
});

test("available responsible", () => {
  assert.equal(isAvailableResponsible(ana), true);
  assert.equal(isAvailableResponsible(null), false);
  assert.equal(isAvailableResponsible({ ...ana, active: false }), false);
  assert.equal(isAvailableResponsible({ ...ana, deletedAt: new Date() }), false);
});
