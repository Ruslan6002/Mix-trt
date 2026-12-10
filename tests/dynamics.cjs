const assert=require('node:assert/strict'),{createHarness}=require('./harness.cjs');const h=createHarness();h.run("s.detail={period:'11.2026',dataAsOf:'2026-11-27',kpi:[{name:'CSD',fact:100,plan:1000}],shops:[],fit:[],visits:{}};s.monolit={'2026-11-28':{date:'2026-11-28',rows:[{cat:'CSD',lit:50,name:'QA',qty:50,money:0}],total:0}};s.weekRoute={1:[{name:'QA'}],2:[{name:'QA'}],3:[{name:'QA'}],4:[{name:'QA'}],5:[{name:'QA'}],6:[{name:'QA'}]}");let p=h.run("kpiProjection(s,'2026-11-28',routeRows)");assert.equal(p.items[0].pending,50);assert.equal(p.items[0].tomorrowLit,50);assert.equal(p.items[0].next,15);h.run("s.monoIncluded={'2026-11-28':true}");assert.equal(h.run("kpiProjection(s,'2026-11-28',routeRows).items[0].next"),10);for(const goal of[90,100,120]){h.run(`kpiGoalSelect('CSD',${goal})`);assert.equal(h.state().monthGoals.CSD,goal);}h.run("s.kpiSnapshots={'2026-11':{'2026-11-27':[{name:'CSD',fact:100,plan:1000}],'2026-11-28':[{name:'CSD',fact:150,plan:1000}]}};s.chartCat='CSD';s.chartMonth='2026-11';go(7)");assert.equal(h.document.querySelectorAll('#kpiCharts circle').length,2);h.run("s.lastImport=importUndoState();s.monolit={};undoImport()");assert.ok(h.state().monolit['2026-11-28']);h.run("s.detail.kpi[0].name='<img src=x onerror=alert(1)>';s.forecastDate='2026-11-27'");assert.ok(!h.run('kpiProjectionUI()').includes('<img'));console.log('9 dynamics checks passed');
for (const [fact,days,expected] of [[0,10,300],[500,9,277.78],[850,8,268.75],[1250,7,250],[1400,6,266.67]]) {
  assert.equal(Number(h.run(`requiredDailyVolume(3000,${fact},0,${days})`).toFixed(2)),expected);
}
assert.equal(h.run("requiredDailyVolume(3000,2950,50,0)"),0);
assert.equal(h.run("requiredDailyVolume(3000,2900,50,0)"),null);
h.run("s.forecastHistory=[{at:'2026-11-27T10:00:00Z',month:'2026-11',targetDate:'2026-11-28',rows:[{cat:'CSD',plan:1000,likely:160,conservative:140,optimistic:170}]}]");
assert.match(h.run("forecastHistoryUI()"),/факт 150 л/);
h.run("s.forecastHistory[0].targetDate='2026-11-26'");
assert.match(h.run("forecastHistoryUI()"),/ещё не подтверждён/);
console.log("9 daily plan and exact target-date checks passed");
