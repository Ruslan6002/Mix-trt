// End-to-end morning Excel → evening Monolit. All customer and product records are synthetic.
const fs = require("node:fs"), path = require("node:path"), http = require("node:http");
const assert = require("node:assert/strict"), XLSX = require("xlsx");
const { chromium, webkit } = require("playwright");
const { workbook } = require("./harness.cjs");
const root = path.resolve(__dirname, "..");
let passed = 0;
async function check(engine, name, callback) {
  await callback();
  passed++;
  console.log("PASS sales browser", engine, name);
}
async function excel(day, fact, beer, non) {
  const book = XLSX.read(await workbook({fact}).arrayBuffer());
  XLSX.utils.sheet_add_aoa(book.Sheets.Sheet1,[["Данные на "+day+".11.2026"]],{origin:"A1"});
  XLSX.utils.sheet_add_aoa(book.Sheets.Sheet5,[[beer]],{origin:"R9"});
  XLSX.utils.sheet_add_aoa(book.Sheets.Sheet5,[[non]],{origin:"X9"});
  return {name:"synthetic.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer:XLSX.write(book,{type:"buffer",bookType:"xlsx"})};
}
const monoHtml = qty => '<html><table id="Table2"><tr><td>Ежедневный отчет ТП за 28.11</td></tr></table><table id="Table5"><tr id="t0"><td>1</td><td>PEPSI PET 1.0 Sell-in</td><td>'+qty+'</td><td>0</td><td>'+qty/10+'</td><td>0</td><td>0</td></tr><tr id="t1"><td>Итого</td><td>'+qty+'</td><td></td><td></td><td></td><td>0</td></tr></table></html>';
async function scenarios(engine, browser, url) {
  const p = await browser.newPage({viewport:{width:390,height:844},timezoneId:"Asia/Almaty"});
  const errors=[];
  let accept = true;
  p.on("pageerror",e=>errors.push(e.message));
  p.on("dialog",d=>d.type()==="prompt" ? d.accept("2026") : accept ? d.accept() : d.dismiss());
  await p.clock.install({time:new Date("2026-11-28T10:00:00Z")});
  await p.goto(url); await p.evaluate(()=>mixReady);
  await p.evaluate(()=>{
    const row={id:"QA-A",shopId:"QA-A",name:"магазин QA",address:"ул Тестовая д 1"};
    s.weekRoute=Object.fromEntries([1,2,3,4,5,6].map(d=>[d,[row]]));
    s.routeDay="2026-11-28"; save();go(6);
  });
  async function submit(file) {
    await p.evaluate(()=>go(6));
    await p.locator("#salesFile").setInputFiles(file);
  }
  async function importExcel(file) {
    const n=await p.evaluate(()=>s.reportMonths?.["2026-11"]?.receipts?.length||0);
    await submit(file);
    await p.evaluate(()=>pendingFileImport);
    await p.waitForFunction(n=>s.reportMonths?.["2026-11"]?.receipts?.length===n+1,n);
  }
  const first=await excel(25,8,.8,.75), second=await excel(27,10,.85,.65);
  await check(engine,"first and next Excel, 80→100 L of 200 L",async()=>{
    await importExcel(first);
    assert.equal(await p.evaluate(()=>s.detail.kpi[0].fact),80);
    await importExcel(second);
    const both=await p.evaluate(()=>[s.detailPrevious.kpi[0],s.detail.kpi[0]]);
    assert.deepEqual(both.map(x=>x.fact),[80,100]);
    assert.deepEqual(both.map(x=>100*x.fact/x.plan),[40,50]);
    assert.equal(both[1].fact-both[0].fact,20);
  });
  await check(engine,"FIT displays the latest report and preserves filters",async()=>{
    await p.getByRole("button",{name:"FIT",exact:true}).click();
    await p.locator("#currentFitQuery").fill("QA-A");
    await p.locator("#currentFitFilter").selectOption("beer");
    assert.match(await p.locator("#currentFitRows").textContent(),/85%.*65%/);
    await p.getByRole("button",{name:"Матрицы",exact:true}).click();
    await p.getByRole("button",{name:"FIT",exact:true}).click();
    assert.equal(await p.locator("#currentFitQuery").inputValue(),"QA-A");
    assert.equal(await p.locator("#currentFitFilter").inputValue(),"beer");
  });
  await check(engine,"renamed duplicate preserves dates, facts and previous FIT",async()=>{
    const before=await p.evaluate(()=>[s.reportMonths["2026-11"].receipts.length,s.detailHistory.length]);
    await submit({...second,name:"same-data-new-name.xlsx"});
    await p.evaluate(()=>pendingFileImport);
    assert.match(await p.locator("#salesImportStatus").textContent(),/Повторный отчёт/);
    assert.deepEqual(await p.evaluate(()=>[s.reportMonths["2026-11"].receipts.length,s.detailHistory.length]),before);
    assert.deepEqual(await p.evaluate(()=>Object.keys(s.kpiSnapshots["2026-11"]).sort()),["2026-11-25","2026-11-27"]);
    assert.equal(await p.evaluate(()=>s.detailPrevious.kpi[0].fact),80);
  });
  await check(engine,"older data cannot become current",async()=>{
    accept=false;
    await importExcel(await excel(24,9,.81,.74));
    accept=true;
    assert.equal(await p.evaluate(()=>s.detail.dataAsOf),"2026-11-27");
  });
  await check(engine,"same-date correction replaces snapshot; undo restores prior report",async()=>{
    await importExcel(await excel(27,9,.84,.64));
    assert.equal(await p.evaluate(()=>s.kpiSnapshots["2026-11"]["2026-11-27"][0].fact),90);
    await p.evaluate(()=>undoImport());
    assert.equal(await p.evaluate(()=>s.detail.kpi[0].fact),100);
    assert.equal(await p.evaluate(()=>Object.keys(s.kpiSnapshots["2026-11"]).length),2);
  });
  const mono=(qty)=>({name:"synthetic.html",mimeType:"text/html",buffer:Buffer.from(monoHtml(qty))});
  async function loadMono(qty){
    await submit(mono(qty));
    await p.waitForFunction(qty=>s.monolit?.["2026-11-28"]?.rows[0].lit===qty,qty);
  }
  const csd=()=>p.evaluate(()=>kpiProjection(s,"2026-11-28").items.find(x=>x.cat==="CSD"));
  await check(engine,"Monolit Sell-in adds 50 L once; 100 + 50 of 200 = 75%",async()=>{
    await loadMono(50);
    const result=await csd();
    assert.equal(result.next,75);assert.equal(result.tomorrowLit,50);
    assert.equal(await p.evaluate(()=>s.monolit["2026-11-28"].rows[0].promo),true);
    await p.evaluate(async html=>{await monoLoad(html)},monoHtml(50));
    assert.equal((await csd()).next,75);
  });
  await check(engine,"Monolit replacement and undo restore the 50 L order",async()=>{
    await loadMono(60);
    assert.equal((await csd()).next,80);
    await p.evaluate(()=>undoImport());
    assert.equal((await csd()).next,75);
  });
  await check(engine,"already counted Monolit returns projection to confirmed 50%",async()=>{
    await p.evaluate(()=>setMonoIncluded("2026-11-28",true));
    assert.equal((await csd()).next,50);
    await p.evaluate(()=>{setMonoIncluded("2026-11-28",false);go(7)});
  });
  await check(engine,"category switching and persisted goals 90/100/120%",async()=>{
    for(const cat of ["BEER","CSD","Flash","Lipton"]) {
      await p.locator('.goal-button[data-category="'+cat+'"]').click();
      await p.locator("dialog input").fill("120");
      await p.getByRole("button",{name:"Сохранить",exact:true}).click();
    }
    await p.evaluate(()=>writeTail); await p.reload(); await p.evaluate(()=>mixReady);
    assert.deepEqual(await p.evaluate(()=>Object.values(s.monthGoals)),[120,120,120,120]);
  });
  await check(engine,"two real observations and dated chart point, no invented history",async()=>{
    await p.evaluate(()=>go(7));
    await p.locator("#kpiCharts").getByRole("button",{name:"CSD",exact:true}).click();
    const dots=p.locator("#kpiCharts circle");
    assert.equal(await dots.count(),2);
    await dots.last().click();
    assert.match(await p.locator("#chartPoint").textContent(),/27.*100.*50/);
  });
  await check(engine,"reduced motion light theme and no application JS errors",async()=>{
    await p.emulateMedia({colorScheme:"light",reducedMotion:"reduce"});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
    if(process.env.MIX_SCREENSHOT_DIR){
      const dir=process.env.MIX_SCREENSHOT_DIR;fs.mkdirSync(dir,{recursive:true});
      await p.locator("#kpiCharts").screenshot({path:path.join(dir,engine+"-kpi-chart.png")});
      for(const [tab,label] of [[0,"home"],[12,"fit"]]){
        await p.evaluate(i=>{go(i);scrollTo(0,0)},tab);
        await p.screenshot({path:path.join(dir,engine+"-"+label+".png")});
      }
    }
    assert.deepEqual(errors,[]);
  });
}
(async()=>{
  const server=http.createServer((q,r)=>{
    const name=new URL(q.url,"http://qa").pathname;
    const f=path.resolve(root,"."+(name==="/"?"/index.html":name));
    if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){r.writeHead(404);return r.end()}
    r.setHeader("Content-Type",/\.m?js$/.test(f)?"application/javascript":f.endsWith(".css")?"text/css":"text/html");
    r.end(fs.readFileSync(f));
  });
  await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
  try{
    for(const engine of (process.env.MIX_BROWSERS||"chromium,webkit").split(",")){
      const opts={headless:true, executablePath:engine==="chromium"?process.env.MIX_CHROMIUM_EXECUTABLE:undefined};
      if(engine==="chromium"&&process.env.MIX_CHROMIUM_MODULE){
        const pkg=require(process.env.MIX_CHROMIUM_MODULE);opts.executablePath=await(pkg.default||pkg).executablePath();opts.args=["--no-sandbox","--no-zygote","--disable-dev-shm-usage"];
      }
      const browser=await {chromium,webkit}[engine].launch(opts);
      try{await scenarios(engine,browser,"http://127.0.0.1:"+server.address().port)}
      finally{await browser.close()}
    }
  }finally{server.close()}
  console.log(passed+" dynamics browser checks passed");
})().catch(e=>{console.error(e);process.exit(1)});
