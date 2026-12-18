const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),http=require("node:http");
const {execFileSync}=require("node:child_process");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,"..");
const prior=process.env.MIX_PRIOR_RELEASE||"9c18fd4c4b5ca88ae5392462a019c1e064577e42";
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
    await p.evaluate(()=>{
      go(14);
      document.getElementById("pwaStatus").closest("details").open=true;
    });
    await p.getByRole("button",{name:"Проверить обновление",exact:true}).click();
    const install=p.getByRole("button",{name:"Установить доступное обновление",exact:true});
    await install.waitFor({timeout:30000});
    await install.click();
    await p.waitForFunction(version=>APP_VERSION===version,require("../package.json").version);
    assert.equal(await p.evaluate(()=>s.tasks[0].name),"Проверка");
    await ctx.setOffline(true);
    await p.reload();
    assert.equal(await p.locator('nav button').count(),4);
    assert.equal(await p.locator('nav button[onclick="go(10)"]').count(),0);
    assert.equal(await p.evaluate(()=>Object.values(s.routes).some(rows=>rows.length===3)),true);
    for (const tab of [0,1,2,3,4,6,7,8,9,11,12]){
      await p.evaluate(i=>go(i),tab);
      assert.ok((await p.locator('#view').innerText()).trim());
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'tab '+tab);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS production PWA upgrade and offline restart, 11 screens, preserved data and removed route navigation");
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
