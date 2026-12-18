const assert=require('node:assert/strict');
const {createHarness}=require('./harness.cjs');
const h=createHarness(),run=code=>h.run(code),json=code=>JSON.parse(run('JSON.stringify('+code+')'));
assert.equal(run("finalMonthDetail('2028-02',{period:'02.2028',dataAsOf:'2028-02-29'})"),true);
assert.equal(run("finalMonthDetail('2028-02',{period:'02.2028',dataAsOf:'2028-02-28'})"),false);
run("s.stockThresholds={all:100,BEER:20}");
assert.equal(run("stockLevel({qty:21,pack:24,cat:'BEER'})"),'sufficient');
assert.equal(run("stockLevel({qty:25,pack:24,cat:'CSD'})"),'low');
const plan=json("allocateMorning([{key:'a',capacity:{BEER:12}},{key:'b',capacity:{BEER:24}},{key:'c',capacity:{}}],[{cat:'BEER',need:30},{cat:'Flash',need:10}])");
assert.deepEqual(plan,{volumes:{a:{BEER:10},b:{BEER:20},c:{}},missing:{Flash:10}});
assert.equal(run("orderMatch('Flash Ultra 0.25',[{name:'Flash Ultra',volume:.43}]).index"),-1);
run("s.priceBook={rows:[{name:'A',price:486,volume:.43}]};photoOrder.rows=[{index:0,qty:12,review:false}];photoOrder.receipts=[{cost:5800,dal:.52}]");
assert.deepEqual(json('photoTotals()'),{cost:5832,confirmed:5832,litres:5.16,complete:true,dal:.52,refCost:5800,unknown:0,review:0,recognized:1,discrepancy:false,tentative:0});
run('photoOrder.rows[0].review=true');assert.equal(run('photoTotals().cost'),5832);assert.equal(run('photoTotals().confirmed'),0);assert.equal(run('photoTotals().complete'),false);
run('finishPhotoOrder()');assert.equal(run('photoOrder.rows.length'),0);
console.log('PASS month end, unit thresholds, allocation, SKU volume and price calculation');
run(`s.activeMonth='2026-11';s.weekRoute={5:[{name:'Точка',id:'A'}]};
s.detail={period:'11.2026',dataAsOf:'2026-11-27',dataHash:'detail1',kpi:[{name:'BEER',fact:10,plan:100}],
 shopSales:[{id:'A',date:'2026-11-24',sku:'пиво',value:14,unit:'л'},{id:'A',date:'2026-11-25',sku:'пиво',value:18,unit:'л'}]};
freezeMorning(s,'2026-11-27')`);
const saved=json("s.morningPlans['2026-11-27']");
assert.equal(Object.values(saved.volumes)[0].BEER,16);
run("s.detail.dataHash='detail2';s.detail.kpi[0].fact=90;freezeMorning(s,'2026-11-27')");
assert.deepEqual(json("s.morningPlans['2026-11-27']"),saved);
run("s.monolit={'2026-10-31':{date:'2026-10-31'},'2026-11-30':{date:'2026-11-30'}}");
assert.deepEqual(json("Object.keys(monthSnapshot('2026-11').monolit)"),['2026-10-31']);
console.log('PASS frozen plan from dated transactions and cross-month dispatch');

async function testOrderSeries(){
  run(`var seriesPrices=[
    {id:'flash',name:'Flash Ultra бан.',volume:.43,price:400,pack:1},
    {id:'flash',name:'Flash Ultra бан.',volume:.25,price:250,pack:1},
    {id:'flash',name:'Flash Classic бут.',volume:.43,price:450,pack:1}
  ];
  var regular={name:'Flash Ultra бан. 0.43',index:0,qty:12,review:false};
  var short={...regular,index:1};
  var bottle={...regular,index:2};
  var promo={...regular,sellIn:true};
  var reads=0;
  var unchanged=async row=>{reads++;return row};
  s.priceBook={rows:seriesPrices};
  photoOrder=newPhotoOrder();`);
  await run('mergeOrderRow(photoOrder,regular,seriesPrices,unchanged)');
  await run('mergeOrderRow(photoOrder,short,seriesPrices,unchanged)');
  await run('mergeOrderRow(photoOrder,bottle,seriesPrices,unchanged)');
  await run('mergeOrderRow(photoOrder,promo,seriesPrices,unchanged)');
  await run('mergeOrderRow(photoOrder,{...regular},seriesPrices,unchanged)');
  assert.equal(run('photoOrder.rows.length'),4);
  assert.equal(run('photoTotals().cost'),13212);
  assert.equal(run('reads'),0);
  await run('mergeOrderRow(photoOrder,{...regular,qty:24},seriesPrices,unchanged)');
  assert.equal(run('reads'),2);
  assert.equal(run('photoOrder.rows[0].qty'),null);
  assert.deepEqual(json('photoOrder.rows[0].conflict.map(row=>row.qty)'),[12,24]);
  assert.equal(run('photoTotals().cost'),8412);
  assert.equal(run('photoTotals().complete'),false);
  run('photoOrder.rows[0].qty=12;setPhotoItem(0,0)');
  assert.equal(run('photoTotals().cost'),13212);
  assert.deepEqual(json("orderReference([{cost:5800},{cost:5800},{cost:null}],'cost')"),{value:5800,conflict:false});
  assert.deepEqual(json("orderReference([{cost:5800},{cost:6400}],'cost')"),{value:null,conflict:true});
  run('photoOrder=newPhotoOrder()');
  await run('mergeOrderRow(photoOrder,regular,seriesPrices,unchanged)');
  await run('mergeOrderRow(photoOrder,{...regular,qty:24},seriesPrices,async row=>({...row,qty:12}))');
  assert.equal(run('photoTotals().cost'),4800);
  assert.equal(run('photoOrder.rows[0].review'),false);
  run('finishPhotoOrder()');
  await run('mergeOrderRow(photoOrder,{...regular},seriesPrices,unchanged)');
  assert.equal(run('photoTotals().cost'),4800);
  assert.equal(run('photoOrder.duplicates'),0);
  run('photoOrder.rows.push({...regular})');
  assert.equal(run('photoTotals().cost'),4800);
  run('photoOrder.rows.push({...regular,qty:24})');
  assert.equal(run('photoTotals().cost'),0);
  assert.equal(run('photoTotals().complete'),false);

  assert.equal(run("orderMatch('Flash Ultra бан. 0.43 Sell-In',seriesPrices).sellIn"),true);
  assert.equal(run("orderUnitPrice({sellIn:false},{name:'Sell-In Flash Ultra',price:400})"),1);
  assert.equal(run("orderUnitPrice({sellIn:false},{name:'Flash Ultra',price:400})"),400);
  console.log('PASS Monolit SKU deduplication, Sell-In, quantity rechecks, control totals and new orders');
}

async function testOrderCatalogue(){
  run(`var beerPrices=[
    {name:'Жатецкий Гусь 7 экспортное',volume:.43,price:470,unit:'бан.',pack:24},
    {name:'Жатецкий Гусь (v3) экспортное',volume:.43,price:475,unit:'бан.',pack:24},
    {name:'Holsten Pilsener Light',volume:.5,price:600,unit:'бут.',pack:20},
    {name:'Holsten Light',volume:.43,price:620,unit:'бан.',pack:24}
  ];
  var picturedBeer={name:'Жатецкий Гусь (v3) экспортное бан. 0.43n пиво',qty:72,qtyReview:false,index:-1,review:true};
  photoOrder=newPhotoOrder();
  photoOrder.rows=[picturedBeer];
  s.priceBook={rows:beerPrices};`);
  assert.equal(run("orderMatch(picturedBeer.name,beerPrices).index"),1);
  assert.equal(run("orderMatch('Жатецкий Гусь 7 экспортное бан. 0.43л',beerPrices).index"),0);
  assert.equal(run("orderMatch('Хольстен Light бут.0.5л пиво',beerPrices).index"),2);
  assert.equal(run("orderVolumeFragment({name:'0.43n ПИВО',index:-1})"),true);
  assert.equal(run("orderVolumeFragment({name:'Хольстен 0.43л пиво',index:-1})"),false);
  await run('updatePhotoOrderPrices(beerPrices)');
  assert.equal(run('photoTotals().cost'),34200);
  assert.equal(run('photoTotals().review'),0);
  console.log('PASS catalogue packaging, Zatecky variants and automatic pricing after import');
}
function testOrderOverlapAndLearning(){
  run(`var framePrices=[
    {name:'Holsten Pilsener',volume:.43,unit:'бан.'},
    {name:'Holsten Pilsener',volume:.5,unit:'бут.'},
    {name:'Pepsi ПЭТ',volume:2.5},
    {name:'7UP ПЭТ',volume:2}
  ];
  var frameA={cost:5800,dal:3,rows:[
    {index:0,name:'Хольстен Пилзнер бан. 0.43',qty:12},
    {index:1},{index:2},{index:3}
  ]};
  var frameB={cost:5800,dal:3,rows:[
    {index:-1,name:'Хольстен Пилзнер бан. 0.45',qty:24,skuReview:true,qtyReview:false},
    {index:1},{index:2},{index:3}
  ]};`);
  assert.equal(run('orderOverlapRows(frameA,frameB,framePrices).length'),1);
  assert.equal(run('orderOverlapRows(frameB,frameA,framePrices).length'),1);
  assert.equal(run('orderOverlapRows(frameA,{...frameB,cost:5900},framePrices).length'),0);
  run('reconcileOrderFrames([frameB,frameA],framePrices)');
  assert.equal(run('frameB.rows[0].index'),0);
  assert.equal(run('frameB.rows[0].qty'),24);
  run(`var corrected={name:'Хольстен Пилзнер бан. 0.43 примечание',image:'volatile',qty:24};
    var revisedPrice={...framePrices[0],price:777};
    rememberOrderAlias(corrected,0,framePrices);
    orderAliases=undefined;`);
  assert.equal(run('orderMatch(corrected.name,[framePrices[1],revisedPrice]).index'),1);
  assert.equal(run('orderAliasMap().size'),1);
  assert.equal(run("localStorage.getItem(orderAliasStorage).includes('volatile')"),false);
  assert.equal(run('orderMatch(corrected.name,[framePrices[1]]).index'),-1);
  assert.equal(run("orderMatch(corrected.name+' Sell-In',[framePrices[1]]).index"),-1);
  console.log('PASS overlapping OCR frames and local aliases validated against the current catalogue');
}
testOrderSeries().then(testOrderCatalogue).then(testOrderOverlapAndLearning).catch(error=>{console.error(error);process.exitCode=1});
