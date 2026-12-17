// Optional verification with the two original photos. Files are read locally.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const [beer,soft,flash,csdStart,csdEnd,tilted]=process.argv.slice(2);
if(!beer||!soft)throw Error('Usage: node tests/order-photos.cjs beer.jpeg soft-drinks.jpeg');
const root=path.resolve(__dirname,'..');
let disconnected=false;
const server=http.createServer((req,res)=>{
  if(disconnected){req.socket.destroy();return}
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html',file=path.resolve(root,name);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',/\.m?js$/.test(name)?'application/javascript':name.endsWith('.html')?'text/html':name.endsWith('.wasm')?'application/wasm':name.endsWith('.css')?'text/css':'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{for(const engine of (process.env.MIX_BROWSERS||'chromium,webkit').split(',')){
    disconnected=false;const browser=await ({chromium,webkit}[engine]).launch(engine==='chromium'?{executablePath:process.env.CHROME_PATH,args:['--no-sandbox']}:{});try{
      const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
      p.on('dialog',d=>d.accept());await p.goto('http://127.0.0.1:'+server.address().port);
      await p.waitForFunction(()=>navigator.serviceWorker.controller);
      // Synthetic prices for the photographed products: real user price lists remain local.
      const products=[
        ['Zatecky Gus New Year LE бан.',.43],['Жатецкий Гусь (v3) экспортное бан.',.43],['Хольстен Light бут.',.5],
        ['Хольстен Light бан.',.43],['Жатецкий Гусь (v3) мягкое бан.',.43],['Somersby Blackberry бан.',.43],
        ['Хольстен Пилзнер бут.',.5],['Большая Кружка Мягкое бут.',.64],['Большая Кружка Крепкое бут.',.64],
        ['Flash Up Energy бан.',.43],['PEPSI zero бан. (IM)',.45],['PEPSI pet',2.5],
        ['Flash Up Energy бан.',.45],['Flash Up Energy Ultra бан.',.25],['Flash Up Energy Ultra бан.',.43],
        ['Flash Up Energy Exotic бан.',.43],['Flash Up Energy Bubble Gum бан.',.43],['Flash Up Energy Mojito Strawberry бан.',.43],
        ['PEPSI pet',2],['PEPSI pet',.5],['PEPSI pet',1.5],['PEPSI бан.',.45],['7UP pet',1],['7UP бан.',.45],
        ['Lipton малина pet',1],['Lipton персик pet',1],['Lipton манго и маракуйя pet',1],
        ['MIRINDA pet',1],['MIRINDA pet',.5],['MIRINDA бан.',.45],['7UP pet',2],['MIRINDA pet',2]

      ].map(([name,volume],i)=>({name,volume,price:300+i*10,pack:1}));
      await p.evaluate(rows=>{s.priceBook={name:'Тестовый прайс',rows};save()},products);
      disconnected=true;server.closeAllConnections();if(engine==='chromium')await ctx.setOffline(true);await p.reload();
      await p.evaluate(()=>go(11));
      const before=await p.evaluate(()=>JSON.stringify(s));
      await p.locator('#photoOrder input[multiple]').setInputFiles([beer,soft,soft]);
      await p.getByRole('button',{name:'Распознать все (3)'}).click();
      await p.waitForFunction(()=>!photoOrder.busy && photoOrder.rows.length>0,null,{timeout:120000});
      const v=await p.evaluate(()=>({qty:photoOrder.rows.map(r=>r.qty),refs:photoOrder.receipts,hashes:photoOrder.hashes.size,names:photoOrder.rows.map(r=>r.name)}));
      assert.deepEqual(v.qty,[24,48,40,48,24,12,20,20,20,12,24,12]);
      assert.equal(v.hashes,2);assert.deepEqual(v.refs[0],{cost:128160.8,dal:12.27});assert.equal(v.refs[1].cost,23820);
      assert.ok(v.names.every(Boolean));
      const matches=await p.evaluate(()=>photoOrder.rows.map(r=>({name:r.name,index:r.index,review:r.review})));
      console.log(engine,'automatic matches',JSON.stringify(matches));
      assert.ok(matches.every((r,i)=>r.review||r.index===i),'No wrong confident product match');
      assert.ok(matches.filter((r,i)=>r.index===i&&!r.review).length>=9,'At least nine automatically confirmed products');
      for(let i=0;i<matches.length;i++)if(matches[i].review)await p.evaluate(i=>setPhotoItem(i,i),i);
      const totals=await p.evaluate(()=>photoTotals());
      assert.equal(totals.complete,true);
      assert.ok(Math.abs(totals.litres-168.64)<1e-8);
      assert.equal(totals.cost,products.slice(0,v.qty.length).reduce((n,r,i)=>n+r.price*v.qty[i],0));
      assert.equal(totals.refCost,151980.8);
      assert.equal(await p.evaluate(()=>JSON.stringify(s)),before);
      await p.getByRole('button',{name:'Завершить и удалить фото'}).click();
      assert.equal(await p.evaluate(()=>photoOrder.hashes.size+photoOrder.rows.length+photoOrder.last.length),0);
      console.log('PASS '+engine+' offline photo input: 12 quantities, receipt totals, duplicate and cleanup');
      async function read(file,expected,indices,detected){
        await p.locator('#photoOrder input[multiple]').setInputFiles(file);
        await p.getByRole('button',{name:'Распознать все (1)'}).click();
        await p.waitForFunction(()=>!photoOrder.busy&&photoOrder.hashes.size>0,null,{timeout:180000});
        const rows=await p.evaluate(()=>photoOrder.rows.map(r=>({name:r.name,qty:r.qty,index:r.index,review:r.review})));
        console.log(engine,'new photograph',JSON.stringify(rows));
        assert.deepEqual(rows.map(r=>r.qty),expected);
        assert.equal(await p.evaluate(()=>photoOrder.detected),detected);
        assert.ok(rows.every((r,i)=>r.review||r.index===indices[i]),'Wrong automatic SKU');
        assert.ok(rows.filter((r,i)=>!r.review&&r.index===indices[i]).length>=Math.floor(expected.length*.65),'Too few confident matches');
        await p.getByRole('button',{name:'Завершить и удалить фото'}).click();
        return rows;
      }
      if(flash)await read(flash,[12,6,12,12,12],[9,13,15,16,17],13);
      const firstCsd=csdStart?await read(csdStart,[18,48,18,24,18,24,6,6,6,6,24,24,18],[18,19,20,21,22,23,24,25,26,27,28,29,30],13):null;
      const secondCsd=csdEnd?await read(csdEnd,[18,24,18,24,6,6,6,6,24,24,18,12,12],[20,21,22,23,24,25,26,27,28,29,30,31,11],13):null;
      if(firstCsd&&secondCsd)assert.equal(await p.evaluate(([a,b])=>orderOverlap(a,b),[firstCsd,secondCsd]),11);
      if(tilted)await read(tilted,[12,24,12],[9,10,11],3);

    }finally{await browser.close()}
  }}finally{server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
