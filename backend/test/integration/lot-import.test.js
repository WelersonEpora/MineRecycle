"use strict";

// Importação da planilha de lotes (decisão de 2026-11-19): prévia, confirmação, pacotes automáticos, situação vinda
// da planilha e reimportação. Dados fictícios.
const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers");

const skip = !h.ENABLED && "needs a test database (npm run test:integration)";

// [lotNumber, site, title, supplier, system, family, subfamily, status, price]
const FIRST = [
  ["L-10", "Site A", "Fictitious pump", "Acme", "Water System", "Pumps", "Centrifugal", "", 999],
  ["L-2", "Site A", "Fictitious motor", "Acme", "Water System", "Motors", "", "Available", 500],
  ["L-3", "Site B", "Fictitious crane", "Beta", "", "Cranes", "", "Sold", 100],
  ["L-4", "Site B", "Fictitious truck", "Beta", "Fleet", "", "", "Collected by court officer", 0]
];

test("lot import", { skip }, async (t) => {
  const server = await h.startServer();
  t.after(async () => {
    await server.close();
    await h.cleanup();
  });
  await h.resetDatabase();
  const seller = await h.loggedInSeller(server.base);
  const anon = h.client(server.base);
  const { Lot, Package, PackageLot } = require("../../src/models");

  const upload = (buffer, name = "inventory.xlsx") => seller.post("/api/v1/seller/lot-imports", { form: h.fileForm({}, [{ field: "file", name, buffer }]) });
  const commit = (preview) => seller.post(`/api/v1/seller/lot-imports/${preview.importId}/commit`, { json: { fingerprint: preview.fingerprint, sheet: preview.sheet } });
  const importRows = async (rows) => {
    const preview = (await upload(h.lotWorkbook(rows))).data;
    assert.equal(preview.canCommit, true, JSON.stringify(preview.errors.items));
    const res = await commit(preview);
    assert.equal(res.status, 200, JSON.stringify(res.data));
    return { preview, summary: res.data.summary };
  };
  const pkgBy = (source, sourceValue) => Package.findOne({ where: { source, sourceValue } });
  const lotsOf = async (pkg) =>
    (await PackageLot.findAll({ where: { packageId: pkg.id }, order: [["position", "ASC"]], include: [{ model: Lot, as: "lot" }] })).map((pl) => pl.lot.lotNumber);

  await t.test("only spreadsheets are accepted, and only by sellers", async () => {
    assert.equal((await upload(Buffer.from("not a sheet"), "notes.txt")).data.error.code, "IMPORT_FILE_TYPE");
    // Arquivo sem a aba de lotes: aceito para a prévia, que não deixa confirmar.
    const noHeader = (await upload(Buffer.from("garbage"), "broken.xlsx")).data;
    assert.deepEqual(noHeader.errors.items.map((e) => e.code), ["LOT_SHEET_NO_HEADER"]);
    const res = await anon.post("/api/v1/seller/lot-imports", { form: h.fileForm({}, [{ field: "file", name: "x.xlsx", buffer: h.lotWorkbook(FIRST) }]) });
    assert.equal(res.status, 401);
  });

  await t.test("blocking errors: missing column, duplicate lot, unknown status; nothing is saved", async () => {
    const missing = (await upload(h.lotWorkbook(FIRST.map((r) => r.slice(0, 7)), { header: h.LOT_HEADER.slice(0, 7) }))).data;
    assert.equal(missing.canCommit, false);
    assert.deepEqual(missing.errors.items.map((e) => e.code), ["LOT_SHEET_MISSING_COLUMNS"]);

    const bad = (await upload(h.lotWorkbook([...FIRST, ["L-2", "Site A", "Again", "", "", "", "", "", ""], ["L-9", "Site A", "Typo", "", "", "", "", "Sould", ""]]))).data;
    assert.deepEqual(bad.errors.items.map((e) => e.code).sort(), ["LOT_NUMBER_DUPLICATE", "LOT_STATUS_UNKNOWN"]);
    const refused = await commit(bad);
    assert.equal(refused.data.error.code, "IMPORT_HAS_ERRORS");
    assert.equal(await Lot.count(), 0);
  });

  await t.test("preview finds the lot sheet among others and saves nothing", async () => {
    const preview = (await upload(h.lotWorkbook(FIRST, { extraSheets: ["Read me"] }))).data;
    assert.equal(preview.sheet, "Matriz de lotes");
    assert.deepEqual(preview.sheets, ["Read me", "Matriz de lotes"]);
    assert.equal(preview.summary.created, 4);
    // Sistemas Water System e Fleet; famílias Pumps, Motors e Cranes; subfamília Centrifugal.
    assert.equal(preview.summary.packagesCreated, 6);
    assert.equal(await Lot.count(), 0);
    await seller.del(`/api/v1/seller/lot-imports/${preview.importId}`);
    assert.equal((await commit(preview)).data.error.code, "IMPORT_NOT_FOUND");
  });

  await t.test("commit creates the lots and one draft package per grouping value", async () => {
    const { summary } = await importRows(FIRST);
    assert.equal(summary.created, 4);
    const lots = await Lot.findAll({ order: [["lotNumber", "ASC"]] });
    assert.deepEqual(
      lots.map((l) => [l.lotNumber, l.status]),
      [
        ["L-10", "available"],
        ["L-2", "available"],
        ["L-3", "sold"],
        ["L-4", "unavailable"]
      ]
    );
    // Preço nunca entra (sheetValues é o que a planilha dizia dos campos editados, ESP-06).
    assert.equal(Object.keys(lots[0].get()).some((k) => k !== "sheetValues" && /price|value/i.test(k)), false);
    assert.equal(lots.find((l) => l.lotNumber === "L-3").soldBySheet, true);

    const water = await pkgBy("linked_system", "Water System");
    assert.equal(water.status, "draft");
    assert.equal(water.name, "Water System");
    // Ordem natural do nº do lote.
    assert.deepEqual(await lotsOf(water), ["L-2", "L-10"]);
    assert.ok(await pkgBy("family", "Pumps"));
    assert.ok(await pkgBy("subfamily", "Centrifugal"));
    assert.equal(await Package.count(), 6);
    // Rascunho não aparece no catálogo.
    assert.equal((await anon.get("/api/v1/catalog/packages")).data.items.length, 0);
  });

  await t.test("importing the same file again changes nothing", async () => {
    const preview = (await upload(h.lotWorkbook(FIRST))).data;
    assert.equal(preview.summary.created, 0);
    assert.equal(preview.summary.updated, 0);
    assert.equal(preview.summary.packagesCreated, 0);
  });

  await t.test("the preview is refused when the lots changed after it", async () => {
    const preview = (await upload(h.lotWorkbook([...FIRST, ["L-5", "Site C", "Fictitious valve", "", "Water System", "", "", "", ""]]))).data;
    await Lot.update({ title: "Changed meanwhile" }, { where: { lotNumber: "L-2" } });
    assert.equal((await commit(preview)).data.error.code, "IMPORT_STALE");
    assert.equal(await Lot.count(), 4);
  });

  await t.test("re-import leaves existing automatic packages alone and only creates packages for new values", async () => {
    const water = await pkgBy("linked_system", "Water System");
    const sold = await seller.put(`/api/v1/seller/packages/${water.id}/status`, { json: { status: "sold" } });
    assert.equal(sold.status, 200);
    assert.equal(sold.data.sale.sold, 2);
    // O vendedor tirou o L-4 do pacote Fleet (decisão de 2026-11-26: o automático é do vendedor depois de criado).
    const fleet = await pkgBy("linked_system", "Fleet");
    const l4 = await Lot.findOne({ where: { lotNumber: "L-4" } });
    assert.equal((await seller.post(`/api/v1/seller/packages/${fleet.id}/lots/remove`, { json: { lotIds: [l4.id] } })).status, 200);

    const next = [
      ...FIRST,
      ["L-5", "Site C", "Fictitious valve", "", "Water System", "", "", "", ""],
      ["L-6", "Site C", "Fictitious hoist", "", "Lifting", "", "", "", ""]
    ];
    const { preview, summary } = await importRows(next);
    assert.equal(summary.created, 2);
    assert.equal(summary.packagesCreated, 1);
    assert.deepEqual(preview.packages.create, [{ source: "linked_system", sourceValue: "Lifting", lotCount: 1 }]);
    // L-5 é de "Water System", mas não entra no pacote que já existe (nem é vendido por ele).
    assert.deepEqual(await lotsOf(water), ["L-2", "L-10"]);
    assert.equal((await Lot.findOne({ where: { lotNumber: "L-5" } })).status, "available");
    // O L-4 continua fora do Fleet.
    assert.deepEqual(await lotsOf(fleet), []);
    assert.deepEqual(await lotsOf(await pkgBy("linked_system", "Lifting")), ["L-6"]);

    // L-4 sai da planilha: fica retirado.
    const { summary: again } = await importRows(next.filter((r) => r[0] !== "L-4"));
    assert.equal(again.withdrawn, 1);
    assert.ok((await Lot.findOne({ where: { lotNumber: "L-4" } })).withdrawnAt);
  });

  await t.test("the spreadsheet never takes a lot back from sold", async () => {
    const back = FIRST.map((r) => (r[0] === "L-3" ? [...r.slice(0, 7), "Available", r[8]] : r));
    await importRows([...back, ["L-5", "Site C", "Fictitious valve", "", "Water System", "", "", "", ""]]);
    const crane = await Lot.findOne({ where: { lotNumber: "L-3" } });
    assert.equal(crane.status, "sold");
    assert.equal(crane.soldBySheet, true);
    // L-4 voltou à planilha: deixa de ser retirado.
    assert.equal((await Lot.findOne({ where: { lotNumber: "L-4" } })).withdrawnAt, null);
  });

  await t.test("seller lot list: filters, sorting and the package of the lot", async () => {
    const all = (await seller.get("/api/v1/seller/lots?sort=lotNumber")).data;
    // Retirado (L-6) fica fora da lista padrão.
    assert.deepEqual(all.items.map((l) => l.lotNumber).sort(), ["L-10", "L-2", "L-3", "L-4", "L-5"]);
    assert.equal((await seller.get("/api/v1/seller/lots?status=sold")).data.total, 3);
    assert.deepEqual((await seller.get("/api/v1/seller/lots?q=crane")).data.items.map((l) => l.lotNumber), ["L-3"]);
    assert.deepEqual((await seller.get("/api/v1/seller/lots?withdrawn=1")).data.items.map((l) => l.lotNumber), ["L-6"]);
    const facets = (await seller.get("/api/v1/seller/lots/facets")).data;
    assert.ok(facets);
    const pump = all.items.find((l) => l.lotNumber === "L-10");
    const detail = (await seller.get(`/api/v1/seller/lots/${pump.id}`)).data;
    assert.ok(detail.packages.some((p) => p.name === "Water System" && p.soldThisLot));
  });

  await t.test("export: every lot not withdrawn, in the import format; importing it back changes nothing", async () => {
    const res = await seller.get("/api/v1/seller/lots/export?lang=pt");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-disposition"), /MineRecycle - Lotes - \d{4}-\d{2}-\d{2}\.xlsx/);
    assert.equal(res.headers.get("cache-control"), "private, no-store");
    const XLSX = require("xlsx");
    const wb = XLSX.read(res.data, { type: "buffer" });
    assert.deepEqual(wb.SheetNames, ["Matriz de lotes"]);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets["Matriz de lotes"], { header: 1, defval: "" });
    // L-6 está retirado: fica fora.
    assert.deepEqual(rows.slice(1).map((r) => r[0]), ["L-2", "L-3", "L-4", "L-5", "L-10"]);
    // L-2 foi vendido pelo pacote Water System: STATUS como a planilha disse, situação do sistema ao lado.
    const l2 = rows.find((r) => r[0] === "L-2");
    assert.equal(l2[7], "");
    assert.equal(l2[8], ""); // Storage: a planilha de teste não tem a coluna
    assert.equal(l2[9], ""); // Priority: idem
    assert.equal(l2[10], "Vendido");
    // Coluna "Ajuste manual" (2026-11-24): vazia, o lote não foi ajustado à mão.
    assert.equal(l2[11], ""); // Criado no sistema (ESP-13)
    assert.equal(l2[12], ""); // Ajuste manual
    assert.equal(l2[13], ""); // Storage editado
    assert.equal(l2[14], ""); // Prioridade editada
    assert.equal(l2[15], ""); // Dados editados (ESP-06)
    assert.match(l2[16], /Water System/);

    const preview = (await upload(res.data, "export.xlsx")).data;
    assert.equal(preview.canCommit, true);
    for (const k of ["created", "updated", "restored", "withdrawn", "packagesCreated"]) {
      assert.equal(preview.summary[k], 0, k);
    }
    await seller.del(`/api/v1/seller/lot-imports/${preview.importId}`);
    assert.equal((await anon.get("/api/v1/seller/lots/export")).status, 401);
  });

  // Coluna opcional "Storage" (2026-11-30): entra com a planilha, fica como está se a coluna não vier.
  await t.test("optional Storage column: imported when present, kept when the column is absent", async () => {
    const XLSX = require("xlsx");
    const exported = XLSX.read((await seller.get("/api/v1/seller/lots/export?lang=en")).data, { type: "buffer" });
    const rows = XLSX.utils.sheet_to_json(exported.Sheets["Matriz de lotes"], { header: 1, defval: "" });
    const col = rows[0].indexOf("Storage");
    assert.ok(col > 0);
    for (const r of rows.slice(1)) r[col] = r[0] === "L-10" ? "Erect" : "Stock";
    const toBuffer = (aoa) => {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "Matriz de lotes");
      return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    };

    const preview = (await upload(toBuffer(rows), "with-storage.xlsx")).data;
    assert.equal(preview.canCommit, true, JSON.stringify(preview.errors.items));
    assert.equal(preview.summary.updated, 5);
    assert.equal(preview.summary.withdrawn, 0);
    assert.deepEqual(preview.updated.items.find((u) => u.lotNumber === "L-10").changes, {
      storage: { from: null, to: "Erect" },
      sheetStorage: { from: null, to: "Erect" }
    });
    assert.equal((await commit(preview)).status, 200);
    assert.equal((await Lot.findOne({ where: { lotNumber: "L-10" } })).storage, "Erect");

    // Lista do vendedor: filtro e contagem.
    assert.deepEqual((await seller.get("/api/v1/seller/lots?storage=Erect")).data.items.map((l) => l.lotNumber), ["L-10"]);
    const facets = (await seller.get("/api/v1/seller/lots/facets")).data;
    assert.deepEqual(facets.storage, [{ value: "Erect", count: 1 }, { value: "Stock", count: 4 }]);

    // Planilha sem a coluna: nada muda.
    const without = rows.map((r) => r.filter((_v, i) => i !== col));
    const again = (await upload(toBuffer(without), "without-storage.xlsx")).data;
    assert.equal(again.canCommit, true);
    assert.equal(again.summary.updated, 0);
    assert.equal((await commit(again)).status, 200);
    assert.equal((await Lot.findOne({ where: { lotNumber: "L-10" } })).storage, "Erect");
  });

  // Edição do Storage pelo vendedor (2026-11-30, opção 1): vale até a planilha mudar o valor daquele lote.
  await t.test("seller edits Storage; the edit survives re-import until the sheet changes that lot", async () => {
    const XLSX = require("xlsx");
    const byNumber = async (n) => Lot.findOne({ where: { lotNumber: n } });
    const [l2, l3, l10] = await Promise.all(["L-2", "L-3", "L-10"].map(byNumber));
    const put = (json, client = seller) => client.put("/api/v1/seller/lots/storage", { json });

    assert.equal((await put({ lotIds: [l2.id], storage: "x" }, anon)).status, 401);
    assert.equal((await put({ lotIds: [], storage: "x" })).status, 400);
    assert.equal((await put({ lotIds: [l2.id], storage: "x".repeat(61) })).status, 400);

    // Em massa: L-2 e L-3 viram Removable (eram Stock pela planilha).
    const bulk = await put({ lotIds: [l2.id, l3.id], storage: "  Removable " });
    assert.equal(bulk.status, 200, JSON.stringify(bulk.data));
    assert.equal(bulk.data.updated, 2);
    const detail = (await seller.get(`/api/v1/seller/lots/${l2.id}`)).data;
    assert.equal(detail.storage, "Removable");
    assert.equal(detail.sheetStorage, "Stock");
    assert.ok(detail.storageEditedAt);
    assert.ok(detail.storageEditedByName);
    // Um lote: L-10 volta ao valor da planilha (Erect) = segue a planilha; sem mudança não conta.
    assert.equal((await put({ lotIds: [l10.id], storage: "Erect" })).data.updated, 0);
    // "Editar lote": descrição e armazenamento juntos; erro em um não grava o outro.
    const tooLong = await seller.patch(`/api/v1/seller/lots/${l10.id}`, { json: { description: "Not saved", storage: "x".repeat(61) } });
    assert.equal(tooLong.status, 400);
    assert.equal((await byNumber("L-10")).description, null);
    const edit = (await seller.patch(`/api/v1/seller/lots/${l10.id}`, { json: { description: "Dismantled", storage: "Stock" } })).data;
    assert.equal(edit.description, "Dismantled");
    assert.equal(edit.storage, "Stock");
    assert.ok(edit.storageEditedAt);

    // Exportação: a coluna Storage leva o da planilha; a edição vai na coluna informativa.
    const exported = XLSX.read((await seller.get("/api/v1/seller/lots/export?lang=en")).data, { type: "buffer" });
    const rows = XLSX.utils.sheet_to_json(exported.Sheets["Matriz de lotes"], { header: 1, defval: "" });
    const col = rows[0].indexOf("Storage");
    const editedCol = rows[0].indexOf("Edited storage");
    const row2 = rows.find((r) => r[0] === "L-2");
    assert.equal(row2[col], "Stock");
    assert.equal(row2[editedCol], "Removable");

    // Reimportar o exportado não muda nada (as edições ficam).
    const same = (await upload(res2buffer(rows), "same.xlsx")).data;
    assert.equal(same.summary.updated, 0);
    assert.deepEqual(same.storageCleared.items, []);
    await seller.del(`/api/v1/seller/lot-imports/${same.importId}`);

    // A planilha muda o Storage de L-3: a edição de L-3 sai (e a prévia avisa); a de L-2 fica.
    rows.find((r) => r[0] === "L-3")[col] = "Erect";
    const changed = (await upload(res2buffer(rows), "changed.xlsx")).data;
    assert.deepEqual(changed.storageCleared.items, [{ lotNumber: "L-3", storage: "Removable", sheetStorage: "Erect" }]);
    assert.equal((await commit(changed)).status, 200);
    const [after2, after3] = await Promise.all(["L-2", "L-3"].map(byNumber));
    assert.equal(after2.storage, "Removable");
    assert.ok(after2.storageEditedAt);
    assert.equal(after3.storage, "Erect");
    assert.equal(after3.storageEditedAt, null);

    function res2buffer(aoa) {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "Matriz de lotes");
      return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    }
  });

  // Prioridade de venda (2026-12-17): coluna opcional "Priority", como o Storage; só a equipe vê; editável.
  await t.test("Priority column: imported, filtered, edited in bulk and per lot, kept by re-import until the sheet changes", async () => {
    const XLSX = require("xlsx");
    const toBuffer = (aoa) => {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "Matriz de lotes");
      return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    };
    const exportRows = async (lang = "en") =>
      XLSX.utils.sheet_to_json(XLSX.read((await seller.get(`/api/v1/seller/lots/export?lang=${lang}`)).data, { type: "buffer" }).Sheets["Matriz de lotes"], { header: 1, defval: "" });
    const byNumber = async (n) => Lot.findOne({ where: { lotNumber: n } });
    const rows = await exportRows();
    const col = rows[0].indexOf("Priority");
    assert.ok(col > 0);
    const given = { "L-2": 1, "L-3": 3, "L-4": "", "L-5": 3, "L-10": 2 };
    for (const r of rows.slice(1)) r[col] = given[r[0]];

    // Valor inválido impede a importação, com a linha.
    const badRows = rows.map((r) => [...r]);
    badRows.find((r) => r[0] === "L-3")[col] = "P1";
    const bad = (await upload(toBuffer(badRows), "bad-priority.xlsx")).data;
    assert.equal(bad.canCommit, false);
    assert.deepEqual(bad.errors.items.map((e) => [e.code, e.value]), [["LOT_PRIORITY_INVALID", "P1"]]);
    await seller.del(`/api/v1/seller/lot-imports/${bad.importId}`);

    const preview = (await upload(toBuffer(rows), "with-priority.xlsx")).data;
    assert.equal(preview.canCommit, true, JSON.stringify(preview.errors.items));
    assert.equal(preview.summary.updated, 4);
    assert.deepEqual(preview.updated.items.find((u) => u.lotNumber === "L-2").changes, { priority: { from: null, to: 1 }, sheetPriority: { from: null, to: 1 } });
    assert.equal((await commit(preview)).status, 200);
    assert.equal((await byNumber("L-10")).priority, 2);
    assert.equal((await byNumber("L-4")).priority, null);

    // Lista do vendedor: filtro, ordenação e contagem.
    assert.deepEqual((await seller.get("/api/v1/seller/lots?priority=3")).data.items.map((l) => l.lotNumber), ["L-3", "L-5"]);
    assert.deepEqual((await seller.get("/api/v1/seller/lots?priority=-")).data.items.map((l) => l.lotNumber), ["L-4"]);
    assert.deepEqual((await seller.get("/api/v1/seller/lots?sort=priority")).data.items.map((l) => l.lotNumber), ["L-2", "L-10", "L-3", "L-5", "L-4"]);
    const facets = (await seller.get("/api/v1/seller/lots/facets")).data;
    assert.deepEqual(facets.priority, [{ value: 1, count: 1 }, { value: 2, count: 1 }, { value: 3, count: 2 }, { value: null, count: 1 }]);

    // Fase do pacote (2026-12-22): campo do pacote, não vem da prioridade dos lotes. Nasce vazia; o vendedor define
    // (em massa ou no pacote), filtra por ela, e ela fica só com a equipe.
    const water = await pkgBy("linked_system", "Water System");
    const packages = (await seller.get("/api/v1/seller/packages")).data;
    assert.equal(packages.find((p) => p.id === water.id).phase, null);
    assert.ok((await seller.get("/api/v1/seller/packages?phase=-")).data.some((p) => p.id === water.id));
    assert.equal((await seller.post("/api/v1/seller/packages/phase", { json: { packageIds: [water.id], phase: "3" } })).data.updated, 1);
    assert.ok((await seller.get("/api/v1/seller/packages?phase=3")).data.some((p) => p.id === water.id));
    assert.ok(!(await seller.get("/api/v1/seller/packages?phase=1")).data.some((p) => p.id === water.id));
    const badPhase = await seller.post("/api/v1/seller/packages/phase", { json: { packageIds: [water.id], phase: "P2" } });
    assert.equal(badPhase.data.error.code, "PACKAGE_PHASE_INVALID");
    assert.equal((await seller.patch(`/api/v1/seller/packages/${water.id}`, { json: { phase: 1 } })).data.phase, 1);
    assert.equal((await seller.get(`/api/v1/seller/packages/${water.id}`)).data.phase, 1);
    assert.equal((await seller.post("/api/v1/seller/packages/phase", { json: { packageIds: [water.id], phase: "" } })).data.updated, 1);

    // Edição em massa e por lote.
    const [l2, l3, l5] = await Promise.all(["L-2", "L-3", "L-5"].map(byNumber));
    const put = (json, client = seller) => client.put("/api/v1/seller/lots/priority", { json });
    assert.equal((await put({ lotIds: [l2.id], priority: 1 }, anon)).status, 401);
    for (const priority of [0, 100, 1.5, "P1"]) {
      const res = await put({ lotIds: [l2.id], priority });
      assert.equal(res.data.error.code, "LOT_PRIORITY_INVALID", String(priority));
    }
    const bulk = await put({ lotIds: [l3.id, l5.id], priority: "2" });
    assert.equal(bulk.data.updated, 2);
    const detail = (await seller.get(`/api/v1/seller/lots/${l3.id}`)).data;
    assert.equal(detail.priority, 2);
    assert.equal(detail.sheetPriority, 3);
    assert.ok(detail.priorityEditedAt);
    assert.ok(detail.priorityEditedByName);
    // Igual à planilha = segue a planilha.
    assert.equal((await put({ lotIds: [l2.id], priority: 1 })).data.updated, 0);
    // "Editar lote": erro na prioridade não grava nada.
    const refused = await seller.patch(`/api/v1/seller/lots/${l2.id}`, { json: { description: "Not saved", priority: "x" } });
    assert.equal(refused.data.error.code, "LOT_PRIORITY_INVALID");
    assert.equal((await byNumber("L-2")).description, null);
    const edit = (await seller.patch(`/api/v1/seller/lots/${l2.id}`, { json: { priority: null } })).data;
    assert.equal(edit.priority, null);
    assert.ok(edit.priorityEditedAt);

    // Exportação: a coluna Priority leva o da planilha; a edição vai na coluna informativa.
    const out = await exportRows("pt");
    const pcol = out[0].indexOf("Priority");
    const ecol = out[0].indexOf("Prioridade editada");
    const r3 = out.find((r) => r[0] === "L-3");
    assert.equal(r3[pcol], 3);
    assert.equal(r3[ecol], 2);
    assert.equal(out.find((r) => r[0] === "L-2")[ecol], "(vazio)");

    // Reimportar o exportado não muda nada; a planilha mudar L-3 tira a edição de L-3 (e a prévia avisa).
    const same = (await upload(toBuffer(out), "same.xlsx")).data;
    assert.equal(same.summary.updated, 0);
    assert.deepEqual(same.priorityCleared.items, []);
    await seller.del(`/api/v1/seller/lot-imports/${same.importId}`);
    out.find((r) => r[0] === "L-3")[pcol] = 4;
    const changed = (await upload(toBuffer(out), "changed.xlsx")).data;
    assert.deepEqual(changed.priorityCleared.items, [{ lotNumber: "L-3", priority: 2, sheetPriority: 4 }]);
    assert.equal((await commit(changed)).status, 200);
    const [after3, after5] = await Promise.all(["L-3", "L-5"].map(byNumber));
    assert.equal(after3.priority, 4);
    assert.equal(after3.priorityEditedAt, null);
    assert.equal(after5.priority, 2);
    assert.ok(after5.priorityEditedAt);
  });

});
