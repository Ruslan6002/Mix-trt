const assert = require('node:assert/strict');
const {createHarness} = require('./harness.cjs');
async function main() {
  const h=createHarness();
  h.run("s.clients=[{a:'Магазин',b:'Адрес'}];s.tasks=[{name:'Проверка'}];s.fitGuidePhotos={};s.stockThresholds={all:100,BEER:25};s.debtPromises={'invoice':'2026-11-28'};s.debtOutletLinks={'invoice':'local-test'};s.morningPlans={'2026-11-27':{source:'hash',asOf:'2026-11-27',missing:{BEER:15},volumes:{'local-test':{BEER:10}}}};save()");
  for (const compact of [true,false]) {
    const file=await h.run('backupFile('+compact+')');
    const payload=JSON.parse(await file.text());
    assert.equal(payload.backupMode,compact?'compact':'full');
    assert.equal(Object.hasOwn(payload,'fitGuidePhotos'),!compact);
    const restore=createHarness();restore.context.file=file;
    await restore.run('restoreMix(file)');
    assert.equal(restore.state().clients[0].a,'Магазин');
    assert.equal(restore.state().tasks[0].name,'Проверка');
    for(const key of ['stockThresholds','debtPromises','debtOutletLinks'])assert.deepEqual(restore.state()[key],payload[key]);
    assert.equal(restore.state().morningPlans,undefined);
    assert.equal(Object.hasOwn(payload,'photoOrder'),false);
    payload.tasks=[];
    restore.context.file=new File([JSON.stringify(payload)],file.name);
    await restore.run('restoreMix(file)');
    assert.match(restore.alerts.at(-1),/Контрольная сумма/);
    assert.equal(restore.state().tasks.length,1);
  }
  console.log('Full and compact storage round trips, corrupt input preserves state');
}
main().catch(e=>{console.error(e);process.exitCode=1});

async function backupBoundary() {
  const h=createHarness();
  let read=false;
  h.context.large={size:100*1024*1024+1,text:async()=>{read=true;return '{}'}};
  await h.run('restoreMix(large)');
  assert.equal(read,false);
  assert.match(h.alerts.at(-1),/Слишком большая копия/);
  h.run("s.lastImport={document:'missing'}");
  await assert.rejects(h.run('backupFile(true)'),/снимок отмены/);
  console.log('100 MiB restore boundary and missing undo payload verified');
}
backupBoundary().catch(e=>{console.error(e);process.exitCode=1});
