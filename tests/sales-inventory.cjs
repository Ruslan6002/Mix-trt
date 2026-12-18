const assert = require("node:assert/strict");
const { createHarness } = require("./harness.cjs");
const xlsx = require("xlsx");

(async () => {
  const h = createHarness();
  let passed = 0;
  async function check(name, fn) {
    await fn();
    console.log("ok", ++passed, name);
  }
  async function upload(data, name) {
    h.context.input = new File([data], name);
    return h.run("importDocument(input)");
  }
  const header = "Название;Адрес;День;KPI ID";
  const csv = header + "\nМагазин А;Тестовая;Пн;A01\nМагазин Б;Тестовая;Вт;B02";
  await check("Legacy CSV imports clients and KPI IDs while preserving old route records", async () => {
    h.run("s.weekRoute={3:[{name:'QA'}]};save()");
    await upload(csv, "route.csv");
    assert.equal(h.state().clients.length, 2);
    assert.equal(h.state().clients[0].id, "A01");
    assert.deepEqual(Object.keys(h.state().weekRoute), ["3"]);
    assert.equal(h.state().weekRoute[3][0].name, "QA");
  });
  await check("Identical renamed CSV is a no-op; undo snapshot survives", async () => {
    const before = h.state();
    assert.match(await upload(csv, "renamed.csv"), /уже загружен/);
    assert.deepEqual(h.state(), before);
  });
  await check("Undo restores clients and preserves legacy notes and route records", async () => {
    h.run("s.routeNotes={A01:'Сохранить'};save()");
    await h.run("undoImport()");
    assert.equal(h.state().clients.length, 0);
    assert.deepEqual(h.state().weekRoute, {3:[{name:"QA"}]});
    assert.equal(h.state().routeNotes.A01, "Сохранить");
  });
  await check("Conflicting IDs in a CSV import are rejected atomically", async () => {
    const before = h.state();
    await assert.rejects(upload(csv.replace("B02","A01"), "route.csv"), /KPI ID/);
    assert.deepEqual(h.state(), before);
  });
  await check("XLSX table import is detected from column titles", async () => {
    const sheet = xlsx.utils.aoa_to_sheet([["Название","Адрес"],["Точка C","Тестовый адрес"]]);
    const book = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(book, sheet, "Клиенты");
    await upload(xlsx.write(book,{type:"buffer",bookType:"xlsx"}),"anonymous.bin");
    assert.equal(h.state().clients[0].a, "Точка C");
  });
  const stock = "Flash Up Energy Ultra бан 0.25*24, бан 25\nFlash Up Energy Ultra бан 0.43*24, бан 0";
  await check("Stock source detection, SKU variants and zero balance", async () => {
    await upload(stock,"01.12.2026.txt");
    assert.equal(h.state().stockReport.rows.length,2);
    assert.equal(h.state().stockReport.rows[1].qty,0);
    assert.equal(h.state().stockReport.sourceDate,"2026-12-01");
  });
  await check("Identical stock on a newer explicit date updates freshness", async () => {
    await upload(stock,"02.12.2026.txt");
    assert.equal(h.state().stockReport.sourceDate,"2026-12-02");
    assert.equal(h.state().stockPrevious.sourceDate,"2026-12-01");
    assert.equal(h.state().stockHistory,undefined);
    assert.match(await upload(stock,"repeat.txt"), /уже загружен/);
    assert.equal(h.state().stockPrevious.sourceDate,"2026-12-01");
    assert.equal(h.state().stockHistory,undefined);
  });
  await check("Earlier stock request can be declined; scoped undo restores stock", async () => {
    const before = h.state(); h.answers.push(false);
    await upload(stock.replace("25\n","10\n"),"30.11.2026.txt");
    assert.deepEqual(h.state(),before);
    await h.run("undoImport()");
    assert.equal(h.state().stockReport.sourceDate,"2026-12-01");
    assert.equal(h.state().clients[0].a,"Точка C");
  });
  const price = ["Прайс-лист MIX","Цена, KZT шт./уп.","Pepsi PET 2 6 100,50","Flash Ultra 0,25 24 50,20"];
  h.context.price = price;
  await check("Price import, unchanged price and scoped undo", async () => {
    await h.run("savePricePDF(price,'QA.pdf')");
    assert.equal(h.state().priceBook.rows[1].volume,.25);
    assert.equal(h.state().priceBook.rows[1].pack,24);
    assert.match(await h.run("savePricePDF(price,'QA copy.pdf')"),/уже загружен/);
    await h.run("undoImport()");
    assert.equal(h.state().priceBook,undefined);
    assert.equal(h.state().stockReport.sourceDate,"2026-12-01");
  });
  await check("Quota failure reports failure and preserves stock", async () => {
    const before = h.state(); h.options.quota=true;
    assert.match(await upload(stock.replace("25\n","34\n"),"03.12.2026.txt"), /Ошибка/);
    assert.deepEqual(h.state(),before);
  });
})().catch(error => { console.error(error); process.exitCode=1; });
