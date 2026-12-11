const assert = require('node:assert/strict');
const {createHarness} = require('./harness.cjs');
const h = createHarness(), run = h.run;
let fact = 0, days = 10;
for (const [sale, expected] of [[0,300],[500,277.78],[350,268.75],[400,250],[150,266.67]]) {
  fact += sale;
  if (sale) days--;
  assert.equal(+run(`requiredDailyVolume(3000,${fact},0,${days})`).toFixed(2), expected);
}
assert.equal(run('requiredDailyVolume(300,200,40,0)'),null);
assert.equal(run('requiredDailyVolume(300,250,50,0)'),0);
const score = date => run(`evaluateForecast({likely:120,plan:200,conservative:90,optimistic:125},
 [{day:'2026-12-07',k:{fact:0,plan:200}},{day:'2026-12-09',k:{fact:110,plan:220}}],'${date}')`);
assert.equal(score('2026-12-08'),null);
assert.equal(score('2026-12-07').percentage,null);
assert.equal(score('2026-12-09').pp,10);
assert.equal(score('2026-12-09').inRange,true);
assert.equal(run('salesPace([{days:7,delta:140}]).last3'),null);
console.log('Daily targets, window boundaries and exact-date accuracy passed');
assert.equal(run("calendarFraction({},'2026-12-16')"),0);
assert.equal(run("calendarFraction({orders:{'2026-12-16':{fraction:0.5}}},'2026-12-16')"),0.5);
assert.equal(run("shipmentDay({dispatch:{'2027-01-01':{fraction:0}}},'2026-12-31',1)"),'2027-01-02');
run("s.detail={period:'11.2026',dataAsOf:'2026-11-25',kpi:[{name:'Flash',fact:100,plan:300}]};s.monolit={'2026-11-26':{date:'2026-11-26',stage:'interim',rows:[{cat:'Flash',lit:10}]}};s.forecastPrefs={ship:0,lag:1}");
const interimDays=run("kpiProjection(s,'2026-11-26',routeRows).days");
run("s.monolit['2026-11-26'].stage='final'");
assert.equal(run("kpiProjection(s,'2026-11-26',routeRows).days"),interimDays-1);
run("s=appendForecastSnapshot(s,'Первый импорт','2026-11-26')");
const initialSnapshots=run('s.forecastHistory.length');
assert.equal(run("appendForecastSnapshot(s,'Повтор','2026-11-26').forecastHistory.length"),initialSnapshots);
run("s.monthGoals={Flash:120};s=appendForecastSnapshot(s,'Цель','2026-11-26')");
assert.equal(run('s.forecastHistory.at(-2).rows[0].goal'),100);
assert.equal(run('s.forecastHistory.at(-1).rows[0].goal'),120);
run("s.clients=migrateOutletRows([{a:'Точка',b:'Адрес 1',kpiId:'01'},{a:'Точка',b:'Адрес 2'}])");
const id=run('s.clients[0].localId'), anchor=run("routeKey({name:'Точка',address:'Адрес 1'})");
run("s.clients=migrateOutletRows(s.clients.map((c,i)=>i?c:{...c,a:'Новое имя',b:'Адрес 3'}))");
assert.equal(run("routeKey({name:'Новое имя',address:'Адрес 3'})"),anchor);
assert.equal(run("linkedOutlet({name:'Точка',address:'Адрес 1'}).localId"),id);
assert.equal(run("migrateOutletRows(s.clients)===s.clients"),true);
assert.notEqual(run("linkedOutlet({name:'Точка',address:'Адрес 2'}).localId"),id);
