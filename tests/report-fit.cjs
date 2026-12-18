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
  const fit = () => h.state().detail.fit.find(row=>row.id==="QA-A");
  const load = async(file)=>{
    h.context.file=file;
    await h.run("loadDetail(file)");
    assert.ok(!h.alerts.some(a=>/^Ошибка:/.test(a)), h.alerts.join("; "));
  };
  const first = await input("24",.8,.75);
  const second = await input("26",.85,.65);
  await load(first);
  test("first current report",()=>assert.deepEqual([fit().beer,fit().non],[.8,.75]));
  await load(second);
  test("FIT shows current values and no history",()=>{
    assert.deepEqual([fit().beer,fit().non],[.85,.65]);
    h.run("go(12)");
    assert.match(h.document.querySelector("#currentFitRows").textContent,/85%.*65%/);
    assert.equal(h.run("typeof fitHistoryUI"),"undefined");
  });
  await load({...second,name:"renamed.xlsx"});
  test("renamed repeat leaves current values intact",()=>assert.equal(fit().non,.65));
  await load(await input("23",.99,.8));
  test("an older report never replaces current FIT",()=>assert.equal(fit().non,.65));
  await load(await input("26",null,0,"corrected"));
  test("a correction distinguishes zero and missing values",()=>{
    assert.deepEqual([fit().beer,fit().non],[null,0]);
    assert.match(h.run('currentFitRows("QA-A","missing")'),/Нет данных.*0%/);
    assert.equal(h.run('currentFitRows("QA-A","beer")'),'<p>Нет данных по запросу.</p>');
  });
  test("legacy aliases still support matching and duplicate IDs are rejected",()=>{
    h.run('s.fitLinks={"qa|a":"QA-A"}');
    assert.equal(h.run('routeMatch(s.detail.fit,"QA","A").id'),"QA-A");
    assert.equal(h.run('routeMatch([{id:"1"},{id:"1"}],"","","1")'),null);
  });
  test("month rollover keeps the prior FIT in its archived report",()=>{
    h.run('rolloverMonth(new Date("2026-12-02T12:00:00"))');
    assert.equal(h.state().monthArchives["2026-11"].detail.fit.find(row=>row.id==="QA-A").non,0);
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
