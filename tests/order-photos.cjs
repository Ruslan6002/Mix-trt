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
    disconnected=false;const browser=await ({chromium,webkit}[engine]).launch(engine==='chromium'?{executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}:{});try{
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
      if(engine==='chromium'){
        await p.getByRole('button',{name:'Камера',exact:true}).click();
        await p.waitForFunction(()=>orderCamera?.video.videoWidth>0);
        await p.evaluate(()=>window.testCameraTrack=orderCamera.stream.getVideoTracks()[0]);
        await p.getByRole('button',{name:'Снять',exact:true}).click();
        await p.waitForFunction(()=>orderShots.length===1);
        await p.getByRole('button',{name:'Снять',exact:true}).click();
        await p.waitForFunction(()=>orderShots.length===2);
        assert.equal(await p.evaluate(()=>photoOrder.busy),false);
        await p.locator('dialog').getByRole('button',{name:'Переснять снимок 1'}).click();
        const url=await p.evaluate(()=>orderShots[0].url);
        await p.getByRole('button',{name:'Снять',exact:true}).click();
        await p.waitForFunction(url=>orderShots[0].url!==url,url);
        assert.equal(await p.evaluate(()=>orderShots.length),2);
        await p.locator('dialog').getByRole('button',{name:'Удалить снимок 2'}).click();
        await p.getByRole('button',{name:'Закрыть',exact:true}).click();
        assert.equal(await p.evaluate(()=>window.testCameraTrack.readyState),'ended');
        assert.equal(await p.evaluate(()=>orderShots.length),1);
        await p.getByRole('button',{name:'Новый заказ',exact:true}).click();
        assert.equal(await p.evaluate(()=>orderShots.length),0);
      }
      await p.evaluate(()=>{
        const original=orderWorker;
        window.workersCreated=0;
        orderWorker=async()=>{window.workersCreated++;return original()};
      });
      async function read(files,expected){
        const count=Array.isArray(files)?files.length:1;
        await p.locator('#photoOrder input[multiple]').setInputFiles(files);
        assert.equal(await p.evaluate(()=>photoOrder.busy),false);
        const workers=await p.evaluate(()=>window.workersCreated);
        await p.getByRole('button',{name:'Распознать все ('+count+')',exact:true}).click();
        await p.waitForFunction(()=>!photoOrder.busy&&photoOrder.hashes.size>0,null,{timeout:180000});
        assert.equal(await p.evaluate(()=>window.workersCreated),workers+1);
        assert.equal(await p.evaluate(()=>orderShots.length),0);
        const state=await p.evaluate(()=>({
          rows:photoOrder.rows.map(({name,index,qty,review})=>({name,index,qty,review})),
          detected:photoOrder.detected,hashes:photoOrder.hashes.size,
          duplicates:photoOrder.duplicates,duplicatePhotos:photoOrder.duplicatePhotos,total:photoTotals()
        }));
        if(expected)assert.deepEqual(state.rows.map(row=>row.qty),expected);
        return state;
      }
      const reset=()=>p.getByRole('button',{name:'Новый заказ',exact:true}).click();
      const beerOrder=await read([beer,beer],[24,48,40,48,24,12,20,20,20]);
      assert.equal(beerOrder.hashes,1);
      assert.equal(beerOrder.duplicatePhotos,1);
      assert.equal(beerOrder.total.refCost,128160.8);
      assert.ok(beerOrder.rows.every((r,i)=>r.review||r.index===i));
      await reset();
      const softOrder=await read(soft,[12,24,12]);
      assert.equal(softOrder.total.refCost,23820);
      assert.ok(softOrder.rows.every((r,i)=>r.review||r.index===i+9));
      await reset();
      const repeatedOrder=await read(soft,[12,24,12]);
      assert.equal(repeatedOrder.duplicatePhotos,0);
      await reset();
      if(flash){
        const flashOrder=await read(flash,[12,6,12,12,12]);
        assert.equal(flashOrder.detected,13);
        assert.ok(flashOrder.rows.every((r,i)=>r.review||r.index===[9,13,15,16,17][i]));
        await reset();
      }
      if(csdStart&&csdEnd){
        const csd=await read([csdEnd,csdStart]);
        console.log(engine,'overlapping Monolit order',JSON.stringify(csd));
        assert.equal(csd.hashes,2);
        assert.equal(csd.total.refCost,132678);
        assert.equal(csd.duplicates,11);
        assert.equal(csd.rows.length,15);
        assert.ok(Math.abs(csd.total.litres-263.4)<1e-8);
        const confirmed=csd.rows.filter(row=>!row.review);
        assert.equal(new Set(confirmed.map(row=>row.index)).size,confirmed.length);
        await reset();
      }
      if(engine==='chromium'){
        // Keep the product pixels and replace only the quantity with another
        // quantity captured in the same real photograph.
        const conflict=await p.evaluate(async data=>{
          const image=new Image();
          image.src='data:image/jpeg;base64,'+data;
          await image.decode();
          const source=photoCanvas(image.width,image.height);
          source.getContext('2d').drawImage(image,0,0);
          const {rows,qtyLeft,qtyRight}=orderImageGeometry(source);
          const changed=photoSlice(rows[0],0,0,rows[0].width,rows[0].height);
          changed.getContext('2d').drawImage(rows[1],qtyLeft,0,qtyRight-qtyLeft,rows[1].height,
            qtyLeft,0,qtyRight-qtyLeft,changed.height);
          const prices=s.priceBook.rows,worker=await orderWorker();
          try{
            const a=await readOrderRow(rows[0],worker,qtyLeft,qtyRight,prices);
            const b=await readOrderRow(changed,worker,qtyLeft,qtyRight,prices);
            const order=newPhotoOrder();
            let retries=0;
            async function reread(row){retries++;return rereadOrderFragment(row,worker,prices)}
            await mergeOrderRow(order,a,prices,reread);
            await mergeOrderRow(order,b,prices,reread);
            return {read:[a.qty,b.qty],retries,count:order.rows.length,qty:order.rows[0].qty,
              conflict:order.rows[0].conflict?.map(r=>r.qty)};
          }finally{await worker.terminate()}
        },fs.readFileSync(beer,'base64'));
        assert.deepEqual(conflict,{read:[24,48],retries:2,count:1,qty:null,conflict:[24,48]});
      }
      if(tilted){await read(tilted,[12,24,12]);await reset()}
      assert.equal(await p.evaluate(()=>JSON.stringify(s)),before);
      if(process.env.MIX_OCR_PRICE_BOOK){
        await p.locator('#priceBookFile').setInputFiles(process.env.MIX_OCR_PRICE_BOOK);
        await p.waitForFunction(()=>s.priceBook?.name!=='Тестовый прайс');
        const real=await read(beer,[24,48,40,48,24,12,20,20,20]);
        console.log(engine,'imported price book',JSON.stringify(real));
        assert.equal(real.total.unknown,0);
        assert.equal(real.total.review,0);
        assert.equal(real.total.complete,true);
        await reset();
        if(process.env.MIX_OCR_REVIEW_SCREENSHOT){
          const reported=await p.evaluate(async data=>{
            const image=new Image();
            image.src='data:image/jpeg;base64,'+data;
            await image.decode();
            const source=photoCanvas(image.width,image.height);
            source.getContext('2d').drawImage(image,0,0);
            const row=photoSlice(source,59,690,610,96);
            const worker=await orderWorker();
            try{
              const result=await readOrderRow(row,worker,493,548,s.priceBook.rows);
              return {name:result.name,qty:result.qty,review:result.review,product:s.priceBook.rows[result.index]?.name};
            }finally{await worker.terminate()}
          },fs.readFileSync(process.env.MIX_OCR_REVIEW_SCREENSHOT,'base64'));
          console.log(engine,'reported screenshot row',JSON.stringify(reported));
          assert.equal(reported.qty,72);
          assert.equal(reported.product,'Жатецкий Гусь (v3) экспортное');
          assert.equal(reported.review,false);
        }

      }
      console.log('PASS '+engine+' offline orders, one worker per series, duplicate photos, new orders and cleanup');

    }finally{await browser.close()}
  }}finally{server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
