const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),http=require("node:http");
const {execFileSync}=require("node:child_process");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,"..");
const prior=process.env.MIX_PRIOR_RELEASE||"ca1fba31fcd6a88b47a261814dbab36e939439b0";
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
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:["--no-sandbox","--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
    const errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.goto("http://127.0.0.1:"+server.address().port);
    await p.waitForFunction(()=>navigator.serviceWorker.controller);
    await p.evaluate(()=>{const day=new Date().toLocaleDateString("sv-SE");s.routes={[day]:["Тест А","Тест Б","Тест В"].map(name=>({name}))};s.tasks=[{name:"Проверка"}];save()});
    upgraded=true;
    await p.evaluate(()=>{
      go(14);
      document.getElementById("pwaStatus").closest("details").open=true;
    });
    await p.getByRole("button",{name:"Проверить обновление",exact:true}).click();
    const install=p.getByRole("button",{name:"Установить доступное обновление",exact:true});
    await install.waitFor({timeout:30000});
    await install.click();
    await p.waitForFunction(version=>APP_VERSION===version,require("../package.json").version);
    await p.evaluate(()=>mixReady);
    assert.equal(await p.evaluate(()=>s.tasks[0].name),"Проверка");
    await ctx.setOffline(true);
    await p.reload(); await p.evaluate(()=>mixReady);
    assert.deepEqual(await p.locator('#nav button').allTextContents(),['Главная','KPI','Сканер','FIT','Ещё']);
    assert.equal(await p.locator('nav button[onclick="go(10)"]').count(),0);
    assert.equal(await p.evaluate(()=>s.routes),undefined);
    for (const tab of [0,1,2,3,4,6,7,8,9,11,12,13,14,15,16,17,18]){
      await p.evaluate(i=>go(i),tab);
      assert.ok((await p.locator('#view').innerText()).trim());
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'tab '+tab);
    }
    await p.getByRole("button",{name:"Сканер",exact:true}).click();
    await p.getByRole("button",{name:"Камера",exact:true}).click();
    const shutter=p.getByRole("button",{name:"Снять",exact:true});
    await p.waitForFunction(()=>!document.querySelector(".order-shutter")?.disabled && !!document.querySelector(".order-shutter"));
    await shutter.click();
    await p.waitForFunction(()=>orderShots.length===1);
    await shutter.click();
    await p.waitForFunction(()=>orderShots.length===2);
    await p.getByRole("button",{name:"Закрыть",exact:true}).click();
    assert.ok(await p.getByRole("button",{name:"Распознать все (2)",exact:true}).isVisible());
    assert.equal(await p.evaluate(()=>orderCamera),null);
    assert.deepEqual(errors,[]);
    console.log("PASS production PWA upgrade and offline restart, 17 screens, preserved data and removed route navigation");
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
