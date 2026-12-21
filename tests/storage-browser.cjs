const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const fs = require('node:fs');
const server = require('node:http').createServer((req,res)=>{
  const file = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html';
  if (!fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.html')?'text/html':'application/octet-stream');
  res.end(fs.readFileSync(file));
});
(async()=>{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  const browser=await chromium.launch({executablePath:process.env.MIX_CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
  try {
    for(const fail of [true,false]){
      const p=await browser.newPage({serviceWorkers:'block'});
      const errors=[],messages=[];
      p.on('pageerror',e=>errors.push(e.message));
      p.on('dialog',d=>{messages.push(d.message());d.accept()});
      await p.addInitScript(fail=>{
        if(sessionStorage.seeded)return;
        sessionStorage.seeded='1';
        const old={kpi:['BEER','Flash','CSD','Lipton'].map(name=>({name,fact:3,plan:10})),
          tasks:[{name:'saved'}],clients:[],routeNotes:{key:'x'.repeat(500000)}};
        localStorage.setItem('mix-v1',JSON.stringify(old));
        localStorage.setItem('mix-before-restore',JSON.stringify({...old,tasks:[],routeNotes:{}}));
        localStorage.setItem('other','y'.repeat(4700000));
        try {localStorage.setItem('mix-v1',JSON.stringify({...old,extra:'z'.repeat(100000)}))}
        catch(e){window.quotaError=e.name}
        if(fail){
          const put=IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put=function(...args){
            if(this.name==='state')this.transaction.abort();
            return put.apply(this,args);
          };
        }
      },fail);
      await p.goto('http://127.0.0.1:'+server.address().port);
      await p.evaluate(()=>mixReady);
      assert.equal(await p.evaluate(()=>window.quotaError),'QuotaExceededError');
      if(fail){
        assert.ok(await p.evaluate(()=>storageProblem && localStorage['mix-v1'] && localStorage['mix-before-restore']));
        await p.close();continue;
      }
      await p.evaluate(()=>writeTail);
      console.log('Before migration (UTF-16 estimate)',await p.evaluate(()=>localSizes));
      assert.deepEqual(await p.evaluate(async()=>[storageProblem,localStorage.length,localStorage.other.length,s.tasks[0].name,!!s.routeNotes,JSON.parse(unpackState(await readState('previous'))).tasks.length]),['',1,4700000,'saved',false,0]);
      await p.evaluate(async()=>{
        await savePriceRows([{name:'A',price:486,pack:1}],'test');
        await savePriceRows([{name:'A',price:486,pack:1}],'again');
        await writeTail;
        window.copy=await backupFile(false);
        await createCheckpoint(true);await createCheckpoint(true);
      });
      assert.deepEqual(await p.evaluate(async()=>[(await checkpoints()).length,s.salesImportLog.length]),[1,1]);
      assert.equal(await p.evaluate(async()=>{
        const before=persistedRaw,put=IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put=function(...args){
          if(this.name==='state')this.transaction.abort();
          return put.apply(this,args);
        };
        try{await savePriceRows([{name:'B',price:1,pack:1}],'failed');return false}
        catch{return persistedRaw===before && unpackState(await readState('current'))===before && s.priceBook.rows[0].price===486}
        finally{IDBObjectStore.prototype.put=put}
      }),true);
      await p.evaluate(async()=>{
        await commitImport({...s,tasks:[]});
        await restoreMix(window.copy);
        await writeTail;
      });
      assert.ok(messages.includes('Резервная копия восстановлена.'),messages.join(' '));
      await p.reload();await p.evaluate(()=>mixReady);
      assert.deepEqual(await p.evaluate(()=>[s.tasks[0].name,s.priceBook.rows[0].price]),['saved',486]);
      await p.evaluate(()=>restorePrevious());
      assert.equal(await p.evaluate(()=>s.tasks.length),0);
      assert.deepEqual(errors,[]);
      await p.close();
    }
    console.log('PASS quota, aborted migration/write, repeat price, checkpoint, backup, reload, previous state');
  } finally {await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
