const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),http=require("node:http");
const {execFileSync}=require("node:child_process");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,"..");
const prior="3a12734e49946143399659bb4360d6c7c8f6bfd1";
let upgraded=false;
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,"http://localhost"), name=url.pathname.slice(1)||"index.html";
  const file=path.resolve(root,name);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  const legacy=!upgraded&&["index.html","styles.css","app.js","sw.js","modules/runtime.js"].includes(name);
  res.setHeader("Content-Type",/\.m?js$/.test(name)?"application/javascript":name.endsWith(".css")?"text/css":name.endsWith(".html")?"text/html":"application/octet-stream");
  res.end(legacy?execFileSync("git",["show",prior+":"+name],{cwd:root,maxBuffer:2000000}):fs.readFileSync(file));
});
(async()=>{
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:["--no-sandbox"]});
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
    const errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.goto("http://127.0.0.1:"+server.address().port);
    await p.waitForFunction(()=>navigator.serviceWorker.controller);
    await p.evaluate(()=>{const day=new Date().toLocaleDateString("sv-SE");s.routes={[day]:["Тест А","Тест Б","Тест В"].map(name=>({name}))};s.tasks=[{name:"Проверка"}];save()});
    upgraded=true;
    await p.evaluate(async()=>{
      const reg=await navigator.serviceWorker.ready, old=navigator.serviceWorker.controller;
      await reg.update();
      const deadline=Date.now()+30000;
      while(navigator.serviceWorker.controller===old){
        reg.waiting?.postMessage({type:"ACTIVATE"});
        if(Date.now()>deadline)throw Error("New service worker failed to activate");
        await new Promise(resolve=>setTimeout(resolve,50));
      }
    });
    await p.reload();await p.waitForFunction(version=>APP_VERSION===version,require("../package.json").version);
    assert.equal(await p.evaluate(()=>s.tasks[0].name),"Проверка");
    await ctx.setOffline(true);
    await p.reload();await p.click('nav button[onclick="go(10)"]');
    const row=i=>p.locator('[data-route-index="'+i+'"]');
    await row(0).locator('.route-note-toggle').click();
    await row(0).locator('textarea').fill("Заметка");
    await p.waitForFunction(()=>Object.values(s.routeNotes||{}).includes("Заметка"));
    assert.equal(await p.evaluate(()=>!!s.activeVisit),false);
    await row(2).locator('.route-open').click();
    await p.waitForSelector('.visit-finish');
    const started=await p.evaluate(()=>s.activeVisit.startedAt);
    assert.equal(await p.locator('#visitClock').count(),0);
    await p.reload();assert.equal(await p.evaluate(()=>s.activeVisit.startedAt),started);
    await p.locator('.visit-finish').click();
    const trip=await p.evaluate(()=>s.travelStarted);assert.ok(trip);
    await row(2).locator('.route-open').click();assert.equal(await p.evaluate(()=>s.travelStarted),trip);
    await p.locator('.route-back').click();await row(0).locator('.route-open').click();
    assert.equal(await p.evaluate(()=>s.travelHistory.length),1);
    await p.locator('.route-back').click();await row(1).locator('.route-open').click();
    assert.equal(await p.locator('#visitConflict [data-choice]').count(),3);
    await p.locator('[data-choice=continue]').click();
    await p.locator('.route-back').click();await row(1).locator('.route-open').click();
    await p.locator('[data-choice=now]').click();await p.locator('.visit-finish').click();
    assert.equal(await p.evaluate(()=>s.visitHistory.length),3);
    assert.equal(await p.evaluate(()=>!!(s.activeVisit||s.travelStarted)),false);
    await p.evaluate(()=>{const day=routeDate();s.routes[day].push({name:"Тест Г"},{name:"Тест Д"});save();render()});
    await row(3).locator('.route-open').click();await p.locator('.route-back').click();
    await row(4).locator('.route-open').click();await p.locator('[data-choice=edit]').click();
    await p.evaluate(()=>{const date=new Date();document.getElementById("visitCorrectEnd").value=new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,-1)});
    await p.locator('#applyVisitEnd').click();
    await p.waitForFunction(()=>s.activeVisit && outletLabel(s.activeVisit.key)==="Тест Д");
    await p.locator('.visit-stop').click();
    assert.equal(await p.evaluate(()=>!!(s.activeVisit||s.travelStarted)),false);
    assert.equal(await p.evaluate(()=>s.visitHistory.length),5);
    await p.evaluate(()=>{const day=routeDate();s.routes[day].push({name:"Тест Е"},{name:"Тест Ж"});save();render()});
    await row(5).locator('.route-open').click();await p.locator('.visit-finish').click();
    await p.locator('.visit-stop').click();
    assert.equal(await p.evaluate(()=>s.visitHistory.length),6);
    assert.equal(await p.evaluate(()=>!!s.travelStarted),false);
    for (const tab of [0,1,2,3,4,6,7,8,9,10,11,12]){
      await p.evaluate(i=>go(i),tab);
      assert.ok((await p.locator('#view').innerText()).trim());
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'tab '+tab);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS production PWA upgrade and offline restart, 12 screens, note persistence, automatic visits, conflict, hidden clock, travel and unordered final stop");
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
