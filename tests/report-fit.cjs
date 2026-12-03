const assert = require("node:assert/strict");
const xlsx = require("xlsx");
const {createHarness, workbook} = require("./harness.cjs");
let passed = 0;
function test(name, fn) {
  fn();
  console.log("PASS report FIT", name);
  passed++;
}
async function input(day, beer, non, revision = "") {
  const base = workbook();
  const book = xlsx.read(await base.arrayBuffer());
  const sheet = book.Sheets.Sheet5;
  if (beer == null) delete sheet.R9;
  else sheet.R9 = { t: "n", v: beer };
  if (non == null) delete sheet.X9;
  else sheet.X9 = { t: "n", v: non };
  book.Sheets.Sheet1.B1 = { t: "s", v: "Данные на " + day + ".11.2026" };
  if (revision) book.Sheets.Sheet4.A1 = {t:"s",v:revision};
  const file = xlsx.write(book, {type:"buffer",bookType:"xlsx"});
  return {name:"report.xlsx", arrayBuffer:async()=>file};
}
async function main() {
  const h = createHarness();
  const fit = () => JSON.parse(h.run('JSON.stringify(getReportFit({id:"QA-A"}))'));
  const load = async(file)=>{
    h.context.file=file;
    await h.run("loadDetail(file)");
    assert.ok(!h.alerts.some(a=>/^Ошибка:/.test(a)), h.alerts.join("; "));
  };
  const first = await input("24",.8,.75);
  const second = await input("26",.85,.65);
  await load(first);
  test("first observation is not a gain",()=>assert.equal(fit().beer.status,"new"));
  await load(second);
  test("both opposite directions on the same point",()=>{
    assert.deepEqual([fit().beer.current,fit().beer.previous,fit().beer.delta,fit().beer.status],[85,80,5,"up"]);
    assert.deepEqual([fit().non.current,fit().non.previous,fit().non.delta,fit().non.status],[65,75,-10,"down"]);
  });
  test("both cutoff dates come from reports",()=>assert.deepEqual([fit().previousDate,fit().currentDate],["2026-11-24","2026-11-26"]));
  await load({...second,name:"renamed.xlsx"});
  test("renamed repeat leaves directions intact",()=>assert.equal(fit().non.delta,-10));
  test("one FIT observation per date and series, none for missing days",()=>{
    const html=h.run("fitHistoryUI()");
    assert.equal((html.match(/<g role="button"/g)||[]).length,4);
    assert.ok(!html.includes("2026-11-25"));
  });
  await load(await input("23",.99,.8));
  test("older report never replaces current, even with confirmation",()=>assert.equal(fit().currentDate,"2026-11-26"));
  await load(await input("26",null,0,"corrected"));
  test("same date correction preserves zero and absent Beer separately",()=>{
    assert.deepEqual([fit().beer.status,fit().beer.current,fit().beer.previous],["missing",null,85]);
    assert.deepEqual([fit().non.status,fit().non.current,fit().non.delta],["down",0,-65]);
    assert.equal((h.run("fitHistoryUI()").match(/<g role="button"/g)||[]).length,3);
  });
  test("unconfirmed names and Monolit ID are never linked automatically",()=>{
    h.run('s.clients=[{a:"QA",b:"A",monolitId:"QA-A"}]');
    assert.equal(h.run('getReportFit({name:"QA",address:"A"}).id'),"");
    h.run('s.fitLinks={"qa|a":"QA-A"}');
    assert.equal(h.run('getReportFit({name:"QA",address:"A"}).non.current'),0);
  });
  test("duplicate source IDs cannot be assigned",()=>assert.equal(h.run('reportFitIndex({fit:[{id:"1",beer:1},{id:"1",beer:0}]}).get("1")'),null));
  test("group means use only observed values",()=>{
    h.run('globalThis.rowsForFitTest={fit:[{id:"1",beer:null,non:0},{id:"2",beer:.4,non:1}]}');
    assert.equal(h.run('fitSummary(rowsForFitTest,null).beer.count'),1);
    assert.equal(h.run('fitSummary(rowsForFitTest,null).beer.mean'),40);
    assert.equal(h.run('fitSummary(rowsForFitTest,null).non.mean'),50);
  });
  test("archive and current months have independent baselines",()=>{
    h.run('rolloverMonth(new Date("2026-12-02T12:00:00"))');
    assert.equal(fit().beer.current,null);
    assert.equal(h.run('getReportFit({id:"QA-A"},"2026-11").non.current'),0);
  });
  test("reference guide has no checklist or selectors for equipment",()=>{
    const html=h.run('salesFitGuideUI()');
    assert.match(html,/Национальный ассортимент/);
    assert.match(html,/DIOT/);
    assert.doesNotMatch(html,/Пивное ХО|fitGuideDoors|fitEquipment|type="checkbox"/);
  });
  h.context.matrix = [["Матрица","Группа","SKU","Условие"],["Регион QA","Focus","QA SKU","1 из 2"]];
  await h.run('importReferenceMatrix(matrix,"qa.csv")');
  test("custom matrix import, search, serialization",()=>{
    assert.equal(h.run('validateMix(JSON.parse(JSON.stringify(s))).referenceMatrix.entries.length'),1);
    const html=h.run('salesFitQuery="QA SKU";fitGuideBody()');
    assert.match(html,/Регион QA/);
    assert.doesNotMatch(html,/Большая Кружка/);
  });
  await h.run('importReferenceMatrix(matrix,"qa-copy.csv")');
  test("renamed duplicate matrix does not create another receipt",()=>assert.equal(h.run('s.salesImportLog.filter(x=>x.type==="Матрица FIT").length'),1));
  console.log(passed+" report FIT checks passed");
}
main().catch(e=>{console.error(e);process.exit(1);});
