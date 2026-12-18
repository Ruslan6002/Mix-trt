// Private image files and the working price book are supplied at run time.
const assert=require('node:assert/strict');
const {createReadStream,existsSync}=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {chromium,webkit}=require('playwright');
const {readFile,utils}=require('xlsx');

const [top,bottom,soft,priceBook,lowLight,sellIn]=process.argv.slice(2);
if(!priceBook)throw Error('Usage: node tests/order-photos-final.cjs top.jpeg bottom.jpeg soft.jpeg prices.xlsx [low-light.jpeg] [sell-in.jpeg]');
const book=readFile(priceBook),table=utils.sheet_to_json(book.Sheets['Прайс'],{header:1});
const root=path.resolve(__dirname,'..');
const server=http.createServer((request,response)=>{
  const name=new URL(request.url,'http://localhost').pathname.slice(1)||'index.html';
  const file=path.resolve(root,name);
  if(!file.startsWith(root+path.sep)||!existsSync(file)){
    response.writeHead(404).end();
    return;
  }
  const type={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm','.css':'text/css'};
  response.setHeader('Content-Type',type[path.extname(file)]||'application/octet-stream');
  createReadStream(file).pipe(response);
});

const beer=[
  [/№0 светлое/i,.43,12],[/Holsten Light/i,.43,12],[/New Year/i,.43,24],
  [/Гусь \(v3\) экспортное/i,.43,12],[/Holsten Pilsener$/i,.5,10],
  [/Holsten Pilsener$/i,.43,12],[/Holsten Pilsener Light/i,.5,10],
  [/Kronenbourg 1664 Blanc/i,.43,12],[/Гусь \(v3\) мягкое/i,.43,24],
  [/Garage Hard lemon/i,.4,5],[/Garage Hard Raspberry Currant/i,.4,5],
  [/Carlsberg FOIL Can Import/i,.45,12],[/Кружка Крепкое/i,.64,20],
  [/Кружка Мягкое с QR/i,.43,12],[/Жигулевское Фирменное живое$/i,.43,12],
  [/Дербес крепкое/i,.43,12],[/Garage Hard Black Cherry/i,.4,5]
];
const csd=[
  [/Pepsi/i,2.5,6],[/7up/i,.25,12],[/Mirinda/i,.25,12],[/7up/i,2,6],[/Mirinda/i,2,6]
];

async function run(engine){
  const launch=engine==='chromium'?{executablePath:process.env.CHROME_PATH,args:['--no-sandbox']}:{};
  const browser=await ({chromium,webkit}[engine]).launch(launch);
  try{
    const context=await browser.newContext({viewport:{width:390,height:844}});
    const page=await context.newPage();
    page.on('dialog',dialog=>dialog.accept());
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    await page.evaluate(source=>{s.priceBook={name:'Прайс для проверки',rows:parsePriceTable(source)};save()},table);
    await context.setOffline(true);
    await page.reload();
    await page.evaluate(()=>go(17));

    async function recognize(files){
      await page.locator('#photoOrder input[multiple]').setInputFiles(files);
      await page.getByRole('button',{name:'Распознать все ('+files.length+')',exact:true}).click();
      await page.waitForFunction(()=>!photoOrder.busy,null,{timeout:180000});
      return page.evaluate(()=>({
        rows:photoOrder.rows.map(row=>({name:s.priceBook.rows[row.index]?.name,volume:s.priceBook.rows[row.index]?.volume,
          qty:row.qty,review:row.review,sellIn:Boolean(row.sellIn)})),
        totals:photoTotals(),seconds:photoOrder.lastBatchMs/1000,
        snapshotBytes:photoOrder.rows.reduce((sum,row)=>sum+Math.round((row.image?.length||0)*.75),0),
        duplicates:photoOrder.duplicates,repeatedFiles:photoOrder.duplicatePhotos,
        errors:photoOrder.errors.map(error=>error.message)
      }));
    }
    const reset=()=>page.getByRole('button',{name:'Новый заказ',exact:true}).click();
    function report(label,observed,expected,litres,dal,monolitCost,duplicates=0){
      const expectedIndex=row=>expected.findIndex(([name,volume])=>name.test(row.name)&&volume===row.volume);
      const found=new Set(observed.rows.map(expectedIndex).filter(i=>i>=0));
      const automatic=observed.rows.filter(row=>!row.review);
      const correct=observed.rows.filter(row=>expected[expectedIndex(row)]?.[2]===row.qty);
      const metrics={
        ...observed,
        correctSKUs:found.size,correctQuantities:new Set(correct.map(expectedIndex)).size,
        extraRows:observed.rows.length-found.size,omissions:expected.length-found.size,
        wrongAuto:automatic.filter(row=>!correct.includes(row)).length,manual:observed.totals.review
      };
      console.log(engine,label,JSON.stringify(metrics));
      const ok=found.size===expected.length&&correct.length===expected.length&&observed.rows.length===expected.length&&
        metrics.wrongAuto===0&&automatic.length/expected.length>=.95&&observed.totals.complete&&
        Math.abs(observed.totals.litres-litres)<1e-8&&observed.totals.dal===dal&&observed.totals.refCost===monolitCost&&
        observed.repeatedFiles===duplicates;
      if(!ok)process.exitCode=1;
    }

    const forward=await recognize([top,bottom,top]);
    report('overlap and repeat',forward,beer,96.12,9.61,101986.4,1);
    await reset();
    const reverse=await recognize([bottom,top]);
    report('reverse',reverse,beer,96.12,9.61,101986.4);
    await reset();
    const short=await recognize([soft]);
    report('short and separate',short,csd,45,4.5,23802);
    const mixed=await recognize([top]);
    assert.ok(mixed.errors.some(error=>error.includes('другой заказ')));
    assert.deepEqual(mixed.rows,short.rows);
    assert.equal(mixed.totals.complete,false);
    await reset();
    assert.equal(await page.evaluate(()=>photoOrder.rows.length+orderShots.length),0);
    if(lowLight){
      const dark=await recognize([lowLight]);
      console.log(engine,'low light',JSON.stringify(dark));
      assert.deepEqual(dark.rows.map(row=>row.qty),[24,48,40,48,24,12,20,20,20]);
      await reset();
    }
    if(sellIn){
      const promo=await recognize([sellIn,sellIn]);
      console.log(engine,'Sell-In and regular',JSON.stringify(promo));
      assert.equal(promo.rows.length,2);
      assert.ok(promo.rows.every(row=>/pepsi/i.test(row.name)&&row.volume===1.5&&!row.review));
      assert.deepEqual(promo.rows.map(row=>[row.sellIn,row.qty]),[[true,6],[false,36]]);
      assert.equal(promo.repeatedFiles,1);
      assert.equal(promo.totals.complete,true);
      assert.equal(promo.totals.litres,63);
      assert.equal(promo.totals.dal,6.3);
      assert.equal(promo.totals.refCost,24588);
      assert.equal(promo.totals.cost,24594);
      assert.equal(promo.totals.confirmed,24594);
      assert.match(await page.locator('#photoOrder article').first().innerText(),/6 × 1 ₸/);
      await page.evaluate(()=>{
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
          writeText:async text=>{window.testOrderClipboard=text}
        }});
      });
      await page.getByRole('button',{name:'Копировать итог'}).click();
      const copied=await page.evaluate(()=>window.testOrderClipboard);
      assert.match(copied,/Sell-In.*6 × 1 ₸ · 6 ₸/);
      assert.match(copied,/24\s594 ₸/);
      await reset();
    }
    console.log(engine,'offline and session checks completed');
  }finally{await browser.close()}
}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    for(const engine of (process.env.MIX_BROWSERS||'chromium').split(','))await run(engine);
  }finally{server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
