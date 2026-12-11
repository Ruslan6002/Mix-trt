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
