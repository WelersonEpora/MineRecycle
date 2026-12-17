"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parsePriority, planPriorityEdit, reimportPriority } = require("./lot-priority");

test("parsePriority accepts whole numbers from 1 to 99, as number or text", () => {
  assert.deepEqual(parsePriority(2), { value: 2 });
  assert.deepEqual(parsePriority(" 3 "), { value: 3 });
  assert.deepEqual(parsePriority("4.0"), { value: 4 });
  assert.deepEqual(parsePriority(99), { value: 99 });
  assert.deepEqual(parsePriority(""), { value: null });
  assert.deepEqual(parsePriority("   "), { value: null });
  assert.deepEqual(parsePriority(null), { value: null });
  assert.deepEqual(parsePriority(undefined), { value: null });
});

test("parsePriority refuses anything else", () => {
  for (const raw of [0, 100, -1, 1.5, "1.5", "P2", "two", "2 3", true, {}, []]) {
    assert.deepEqual(parsePriority(raw), { error: "invalid" }, String(raw));
  }
});

test("an edit equal to the sheet value follows the sheet again", () => {
  assert.deepEqual(planPriorityEdit({ sheetPriority: 3 }, 1), { priority: 1, edited: true });
  assert.deepEqual(planPriorityEdit({ sheetPriority: 3 }, "3"), { priority: 3, edited: false });
  assert.deepEqual(planPriorityEdit({ sheetPriority: 3 }, ""), { priority: null, edited: true });
  assert.deepEqual(planPriorityEdit({ sheetPriority: null }, null), { priority: null, edited: false });
  assert.deepEqual(planPriorityEdit({ sheetPriority: null }, "x"), { error: "invalid" });
  // Lote criado no sistema: nunca "editado".
  assert.deepEqual(planPriorityEdit({ source: "system", sheetPriority: null }, 2), { priority: 2, edited: false });
});

test("re-import keeps an edit while the sheet says the same, and takes over when it changes", () => {
  const edited = { priority: 1, sheetPriority: 3, priorityEditedAt: new Date() };
  assert.deepEqual(reimportPriority(edited, 3), { priority: 1, sheetPriority: 3, editCleared: false });
  assert.deepEqual(reimportPriority(edited, 2), { priority: 2, sheetPriority: 2, editCleared: true });
  assert.deepEqual(reimportPriority(edited, null), { priority: null, sheetPriority: null, editCleared: true });
  assert.deepEqual(reimportPriority({ priority: 3, sheetPriority: 3 }, 2), { priority: 2, sheetPriority: 2, editCleared: false });
  assert.deepEqual(reimportPriority(undefined, 4), { priority: 4, sheetPriority: 4, editCleared: false });
});
