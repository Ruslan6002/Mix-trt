// Synthetic only. No customer files or commercial values belong here.
const assert = require("node:assert/strict");
const { createHarness, workbook } = require("./harness.cjs");
let count = 0;
async function check(name, fn) {
  await fn();
  count++;
  console.log("PASS audit", name);
}
function makeClock(value = "2026-11-28T10:00:00Z") {
  let now = Date.parse(value);
  return {
    set: (x) => {
      now = typeof x === "number" ? x : Date.parse(x);
    },
    add: (ms) => {
      now += ms;
    },
    Date: class extends Date {
      constructor(...args) {
        super(...(args.length ? args : [now]));
      }
      static now() {
        return now;
      }
    },
  };
}
function route(h) {
  h.run(
    "s.routeDay='2026-11-28';s.routes={'2026-11-28':[{name:'QA Z',address:'Test 1'},{name:'QA A',address:'Test 2'},{name:'QA Z',address:'Test 3'}]};go(10)",
  );
}
async function main() {
  for (const pack of [1, 6, 12, 20, 24])
    for (const [qty, level] of [
      [0, "zero"],
      [pack - 0.5, "critical"],
      [pack, "low"],
      [30 * pack, "low"],
      [31 * pack - 1, "low"],
      [31 * pack, "sufficient"],
    ])
      await check(`stock ${pack} pack / ${qty}: ${level}`, () => {
        const h = createHarness();
        h.context.row = { qty, pack };
        assert.equal(h.run("stockLevel(row)"), level);
      });
  const h = createHarness(),
    run = h.run;
  await check(
    "confirmed aliases keep the larger old article without summing",
    () => {
      assert.equal(
        run(
          "stockAliases([{name:'Пиво Жатецкий Гусь 9 крепкое бан 0.43*24',qty:100},{name:'Пиво Жатецкий Гусь (v3) крепкое бан 0.43*24',qty:10}])[0].qty",
        ),
        100,
      );
    },
  );
  await check("confirmed aliases keep larger modern article", () => {
    assert.equal(
      run(
        "stockAliases([{name:'Пиво Zatecky Gus myagky бан 0.43*24',qty:4},{name:'Пиво Жатецкий Гусь (v3) мягкое бан 0.43*24',qty:50}]).length",
      ),
      1,
    );
  });
  await check(
    "different tastes and Flash Ultra volumes remain separate",
    () => {
      run(
        "s.stockReport={rows:parseStock(['Flash Up Energy Ultra бан 0.25*24, бан 25','Flash Up Energy Ultra бан 0.43*24, бан 30','Flash Up Energy Bubble Gum бан 0.43*24, бан 35'])}",
      );
      assert.equal(run("effectiveStock().length"), 3);
    },
  );
  await check(
    "obsolete Flash hidden; Dobry Bobr kept; raw report unchanged",
    () => {
      run(
        "s.stockReport={rows:parseStock(['Flash Up Energy бан 0.45*24, бан 5','Flash Up Energy LE Night Movie бан 0.43*24, бан 10','Flash Up Energy Peach Pineapple бан 0.43*24, бан 6','Пиво Добрый Бобр крепкое бан 0.43*24, бан 3'])}",
      );
      assert.equal(run("effectiveStock().length"), 1);
      assert.equal(h.state().stockReport.rows.length, 4);
    },
  );
  await check(
    "manual exclusion preserves reason, comment, replacement, source",
    () => {
      run(
        "excludeStock(3);confirmStockExclusion('Не мой ассортимент','QA note','QA replacement')",
      );
      const x = Object.values(h.state().stockExcluded)[0];
      assert.equal(x.comment, "QA note");
      assert.equal(x.replacement, "QA replacement");
      assert.equal(run("effectiveStock().length"), 0);
      assert.equal(h.state().stockReport.rows.length, 4);
    },
  );
  await check("manual exclusion survives reload and new report", () => {
    const d = createHarness({ storage: h.storage });
    assert.equal(d.run("effectiveStock().length"), 0);
    d.run("s.stockReport.rows[3].qty=50");
    assert.equal(d.run("effectiveStock().length"), 0);
  });
  await check("excluded SKU absent from all stock consumers", () => {
    assert.equal(run("currentStock().length"), 0);
    assert.equal(run("stockBase().length"), 0);
    assert.ok(!run("stockAlert()").includes("Добрый Бобр"));
  });
  await check("restoring exclusion restores SKU", () => {
    run("restoreStock(0)");
    assert.equal(run("effectiveStock().length"), 1);
  });
  const clock = makeClock(),
    v = createHarness({ Date: clock.Date });
  route(v);
  await check("visit starts on opening store; timestamps persisted", () => {
    v.run("visitStart(0)");
    assert.ok(v.state().activeVisit.startedAt);
    assert.equal(v.run("timerState().visit"), true);
  });
  await check("back to route does not end visit or append history", () => {
    clock.add(123000);
    v.run("visitEnd()");
    assert.equal(v.state().visitHistory, undefined);
    assert.equal(v.run("timerState().sec"), 123);
  });
  await check("second visit is rejected while first is active", () => {
    const id = v.state().activeVisit.id;
    v.run("visitStart(1)");
    assert.equal(v.state().activeVisit.id, id);
  });
  await check("reopening active visit does not reset timer", () => {
    v.run("visitStart(0)");
    assert.equal(v.run("timerState().sec"), 123);
  });
  for (const [sec, color] of [
    [599, "#66d5ac"],
    [600, "#f4c36b"],
    [780, "#f4c36b"],
    [781, "#ff929b"],
  ])
    await check("visit colour at " + sec + " seconds", () => {
      clock.set(Date.parse(v.state().activeVisit.startedAt) + sec * 1000);
      assert.equal(v.run("timerState().color"), color);
    });
  await check("section switch and fresh session preserve elapsed time", () => {
    v.run("go(4)");
    const d = createHarness({
      storage: v.storage,
      session: new Map(),
      Date: clock.Date,
    });
    assert.equal(d.run("timerState().sec"), 781);
  });
  await check("cannot remove active store or replace route", () => {
    v.run("routeChange(routeRows(routeDate())[0],true,false);routeSave()");
    assert.equal(v.run("routeRows(routeDate()).length"), 3);
  });
  await check("visit finish is idempotent and starts travel", () => {
    v.run("visitEnd('Посещено');visitEnd('Посещено')");
    assert.equal(v.state().visitHistory.length, 1);
    assert.equal(v.run("timerState().visit"), false);
    clock.add(301000);
    assert.equal(v.run("timerState().color"), "#ff929b");
  });
  await check("next visit closes exactly one travel interval", () => {
    v.run("visitStart(1)");
    assert.equal(v.state().travelHistory.length, 1);
    assert.equal(v.state().travelHistory[0].ms, 301000);
    assert.equal(v.state().travelStarted, undefined);
  });
  await check("closing active workday is rejected", () => {
    v.run("closeWorkDay()");
    assert.ok(v.state().activeVisit);
    assert.equal(v.state().closedDays, undefined);
  });
  await check("day end closes travel and prevents infinite timer", () => {
    clock.add(600000);
    v.run("visitEnd('Без заказа')");
    clock.add(120000);
    v.run("closeWorkDay()");
    assert.equal(v.state().travelStarted, undefined);
    assert.equal(v.state().travelHistory.length, 2);
    assert.equal(v.run("timerState().active"), false);
  });
  await check("daily independent totals and deviations", () => {
    const x = v.run("dayStats('2026-11-28')");
    assert.equal(x.visits, 2);
    assert.equal(x.visitTotal, 1381000);
    assert.equal(x.travelTotal, 421000);
    assert.equal(x.travelOver, 1000);
    assert.equal(x.visitOver, 1000);
    assert.equal(x.workTotal, 1802000);
  });
  await check("closed day rejects new visit, reopening allows it", () => {
    v.run("visitStart(2)");
    assert.equal(v.state().activeVisit, null);
    v.run("closeWorkDay();visitStart(2)");
    assert.ok(v.state().activeVisit);
  });
  await check(
    "stale session visit cannot resurrect completed persistent visit",
    () => {
      const session = new Map([
        [
          "mix-ui",
          JSON.stringify({
            visit: { day: "2026-11-28", i: 0, key: "QA Z\u001fTest 1" },
          }),
        ],
      ]);
      const state = v.state();
      state.activeVisit = null;
      const d = createHarness({
        storage: new Map([["mix-v1", JSON.stringify(state)]]),
        session,
      });
      assert.equal(d.run("activeVisit"), null);
    },
  );
  const watches = [],
    cleared = [];
  let callback, error, oneShot;
  const g = createHarness({
    navigator: {
      geolocation: {
        watchPosition: (ok, no, opt) => {
          callback = ok;
          error = no;
          watches.push(opt);
          return watches.length - 1;
        },
        clearWatch: (id) => cleared.push(id),
        getCurrentPosition: (ok) => {
          oneShot = ok;
        },
      },
    },
  });
  route(g);
  await check("no tracking under default or name sorting", () => {
    g.run("syncRouteGeo();setRouteSort('name')");
    assert.equal(watches.length, 0);
  });
  await check("one low-accuracy watch including id zero", () => {
    g.run("setRouteSort('distance');syncRouteGeo();render()");
    assert.equal(watches.length, 1);
    assert.equal(watches[0].enableHighAccuracy, false);
  });
  await check("GPS callback preserves input DOM, open menu, draft", () => {
    const input = g.document.querySelector("#routeQuery");
    input.value = "QA draft";
    const details = g.document.querySelector("#routeDateMenu");
    details.open = true;
    callback({ coords: { latitude: 0, longitude: 0 } });
    assert.equal(g.document.querySelector("#routeQuery"), input);
    assert.equal(input.value, "QA draft");
    assert.equal(details.open, true);
  });
  await check(
    "hiding document clears watch zero; stale callback ignored",
    () => {
      Object.defineProperty(g.document, "hidden", {
        value: true,
        writable: true,
      });
      g.run("syncRouteGeo()");
      assert.deepEqual(cleared, [0]);
      callback({ coords: { latitude: 10, longitude: 10 } });
      assert.equal(g.run("routeLocation"), null);
    },
  );
  await check("foreground starts only one new watch", () => {
    g.document.hidden = false;
    g.run("syncRouteGeo();syncRouteGeo()");
    assert.equal(watches.length, 2);
  });
  await check("permission denial clears watch without retry loop", () => {
    error({ code: 1 });
    g.run("syncRouteGeo();render()");
    assert.equal(watches.length, 2);
    assert.deepEqual(cleared, [0, 1]);
  });
  await check(
    "manual sort retry, section change and name sorting stop GPS",
    () => {
      g.run("setRouteSort('distance');go(4)");
      assert.equal(watches.length, 3);
      assert.equal(cleared.length, 3);
      g.run("go(10);setRouteSort('name')");
      assert.equal(cleared.length, 4);
    },
  );
  await check(
    "manual coordinate capture is disabled under name sorting",
    () => {
      g.run("capturePoint(0)");
      assert.equal(oneShot, undefined);
    },
  );
  await check("coordinate save belongs to exact same-name address", () => {
    g.run("setRouteSort('distance');capturePoint(0)");
    oneShot({ coords: { latitude: 0, longitude: 0 } });
    g.run("capturePoint(2)");
    oneShot({ coords: { latitude: 1, longitude: 1 } });
    assert.equal(Object.keys(g.state().pointCoords).length, 2);
  });
  await check("coordinate success hides capture; explicit change stays", () => {
    assert.ok(g.run("routeCards()").includes("✓ GPS сохранён"));
    assert.ok(g.run("routeCards()").includes("Изменить GPS"));
  });
  await check("sorting retains original route and source indices", () => {
    g.run(
      "s.pointCoords[routeKey(routeRows(routeDate())[1])]=[0,.001];routeLocation=[0,0];s.nearby=true;s.routes[routeDate()][0].status='Посещено'",
    );
    assert.equal(
      g.run(
        "routeCards().indexOf('data-route-index=\"1\"')<routeCards().indexOf('data-route-index=\"0\"')",
      ),
      true,
    );
    assert.equal(g.state().routes["2026-11-28"][0].name, "QA Z");
  });
  for (const [d, expected] of [
    [0.049, "Рядом"],
    [0.05, "50 м"],
    [0.9999, "999 м"],
    [1, "1.0 км"],
  ])
    await check("distance format " + d, () =>
      assert.equal(g.run("distanceLabel(" + d + ")"), expected),
    );
  await check("single day arrows cross month and year", () => {
    g.run("activeVisit=null;s.routeDay='2026-12-31';routeShift(1)");
    assert.equal(g.state().routeDay, "2027-01-01");
    g.run("routeShift(-1)");
    assert.equal(g.state().routeDay, "2026-12-31");
  });
  await check("date choices use each own planned/visited day", () => {
    g.run(
      "s.routes['2026-12-31']=[{name:'QA',status:'Посещено'}];s.routes['2027-01-01']=[{name:'QA'}]",
    );
    assert.match(g.run("routeDateOptions('2026-12-31')"), /✓/);
  });
  const mclock = makeClock("2026-11-30T12:00:00Z"),
    m = createHarness({ Date: mclock.Date });
  await check("month rollover archives once and resets counters", async () => {
    m.context.file = workbook();
    await m.run("loadDetail(file)");
    m.run(
      "s.clients=[{a:'QA',b:'Test'}];s.pay={base:100,bonus:20,km:200,ho:10,norm:9,price:3,amort:4};s.stockExcluded={'qa':{name:'QA',reason:'Другое'}};s.pointCoords={QA:[0,0]};s.routeNotes={QA:'note'};s.tasks=[{name:'QA task',done:false}];save()",
    );
    mclock.set("2026-12-01T09:00:00Z");
    m.run("rolloverMonth()");
    assert.equal(m.state().activeMonth, "2026-12");
    assert.equal(m.state().detail, null);
    assert.equal(m.state().kpi[0].plan, 0);
    assert.ok(m.state().monthArchives["2026-11"].detail);
    const saved = JSON.stringify(m.state());
    m.run("rolloverMonth()");
    assert.equal(JSON.stringify(m.state()), saved);
  });
  await check("permanent data preserved over month rollover", () => {
    const x = m.state();
    assert.equal(x.clients.length, 1);
    assert.deepEqual(x.pointCoords.QA, [0, 0]);
    assert.equal(x.routeNotes.QA, "note");
    assert.equal(x.tasks.length, 1);
    assert.equal(x.pay.base, 100);
    assert.equal(x.pay.norm, 9);
    assert.equal(x.pay.km, 0);
    assert.equal(x.pay.bonus, 0);
    assert.equal(Object.keys(x.stockExcluded).length, 1);
  });
  await check("previous month report only updates archive", async () => {
    m.context.file = workbook({ fact: 15 });
    await m.run("loadDetail(file)");
    assert.equal(m.state().detail, null);
    assert.equal(m.state().kpi[0].fact, 0);
    assert.equal(m.state().monthArchives["2026-11"].kpi[0].fact, 150);
  });
  await check(
    "December report and January rollover preserve both archives",
    async () => {
      m.context.file = workbook({ period: "12.2026" });
      await m.run("loadDetail(file)");
      assert.equal(m.state().detail.period, "12.2026");
      mclock.set("2027-01-01T09:00:00Z");
      m.run("rolloverMonth()");
      assert.equal(m.state().activeMonth, "2027-01");
      assert.equal(Object.keys(m.state().monthArchives).length, 2);
      assert.equal(m.state().detail, null);
      assert.equal(m.state().kpi[0].fact, 0);
    },
  );
  await check("old month import cannot rewind active month", async () => {
    m.context.file = workbook({ period: "11.2026" });
    await m.run("loadDetail(file)");
    assert.equal(m.state().activeMonth, "2027-01");
  });
  await check("month archive and new fields survive backup validation", () => {
    m.context.data = m.state();
    assert.equal(m.run("validateMix(data).activeMonth"), "2027-01");
  });
  await check("quota failure cannot mark rollover successful", () => {
    const q = createHarness();
    q.options.quota = true;
    q.run("s.activeMonth='2026-10'");
    assert.equal(q.run("rolloverMonth()"), false);
    assert.equal(q.state().activeMonth, "2026-10");
    assert.equal(q.state().monthArchives, undefined);
  });
  for (const fields of [
    { pointCoords: { QA: [100, 0] } },
    { travelStarted: "broken" },
    { travelHistory: [{ day: "2026-11-28", ms: -1 }] },
    { monthArchives: { wrong: {} } },
    { stockExcluded: { QA: null } },
  ])
    await check(
      "corrupt new backup field rejected: " + Object.keys(fields)[0],
      () => {
        h.context.data = { ...h.state(), ...fields };
        assert.throws(() => run("validateMix(data)"));
      },
    );
  await check("exclusion and visit writes roll back on quota failure", () => {
    const q = createHarness();
    route(q);
    q.options.quota = true;
    q.run("visitStart(0)");
    assert.equal(q.state().activeVisit, undefined);
    q.run(
      "s.stockReport={rows:[{name:'QA',qty:10,pack:6}]};excludeStock(0);confirmStockExclusion('Другое')",
    );
    assert.equal(q.state().stockExcluded, undefined);
  });
  for (const value of [
    " JVBERi0=\r\n",
    "data:application/pdf;base64,JVBE Ri0=",
    "data:;base64,JVBERi0=",
  ])
    await check("Base64 PDF variation", () => {
      h.context.value = value;
      assert.equal(run("decodeShortcut(value).pdf"), true);
    });
  await check("Base64 HTML any starting prefix is detected", () => {
    const value = Buffer.from(
      '<!DOCTYPE html><html><table ID="Table2"></table></html>',
    ).toString("base64");
    h.context.value = value;
    assert.equal(run("shortcutCandidate(value)"), true);
  });
  for (const value of [
    "!bad",
    "AAAA===",
    "data:application/pdf;base64,!!!",
    "a",
  ])
    await check("invalid Base64 rejected " + value, () => {
      h.context.value = value;
      assert.throws(() => run("decodeShortcut(value)"));
    });
  await check(
    "manual paste and direct upload share content sniffer",
    async () => {
      const d = createHarness();
      d.context.file = new File(["PEPSI PET 1.0*6, бут 12"], "unknown.bin", {
        type: "application/octet-stream",
      });
      await d.run("importDocument(file)");
      assert.equal(d.state().stockReport.rows[0].qty, 12);
    },
  );
  await check("custom target is shared with forecast", () => {
    run("s.monthGoals={CSD:135}");
    assert.equal(run("goalFor('CSD')"), 135);
  });
  await check("another tab cannot overwrite newer persistent data", () => {
    const a = createHarness(),
      b = createHarness({ storage: a.storage });
    a.run("s.tasks.push({name:'QA new',done:false});save()");
    const latest = a.storage.get("mix-v1");
    assert.equal(b.run("s.pay.base=500;save()"), false);
    assert.equal(a.storage.get("mix-v1"), latest);
  });
  await check("excluded SKU is absent from pending FIT and warnings", () => {
    const d = createHarness();
    d.run(
      "s.stockReport={rows:parseStock(['PEPSI PET 2.0*6, бут 12'])};s.stockExcluded={[stockKey(s.stockReport.rows[0])]:{name:'PEPSI PET 2.0*6',reason:'Не мой ассортимент'}}",
    );
    assert.equal(
      d.run("shelfItems(fitRules('none','')[0]).some(x=>x.name==='Pepsi 2 л')"),
      false,
    );
  });
  await check("confirmed equivalent replacement remains in FIT", () => {
    const d = createHarness();
    d.run(
      "s.stockReport={rows:parseStock(['PEPSI PET 2.0*6, бут 12'])};s.stockExcluded={x:{name:'PEPSI PET 2.0*12',reason:'Дубликат'}}",
    );
    assert.equal(
      d.run("shelfItems(fitRules('none','')[0]).some(x=>x.name==='Pepsi 2 л')"),
      true,
    );
  });
  await check(
    "already-counted Monolit volume is excluded from forecast",
    () => {
      const d = createHarness();
      d.run(
        "s.detail={period:'11.2026',kpi:[{name:'CSD',fact:100,plan:1000}]};s.forecastDate='2026-11-27';s.monolit={'2026-11-26':{date:'2026-11-26',rows:[{cat:'CSD',lit:24}]}};s.monoIncluded={'2026-11-26':true}",
      );
      assert.equal(d.run("monoForecast()[0].c"), 10);
    },
  );
  await check("salary components use independent arithmetic", () => {
    const d = createHarness();
    d.run("s.pay={base:100,bonus:20,ho:30,km:100,norm:10,price:2,amort:4}");
    assert.equal(d.run("pay()"), 174);
  });
  await check("Windows-1251 text bytes decode without metadata", () => {
    h.context.bytes = Uint8Array.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]);
    assert.equal(run("decodeReportText(bytes)"), "Привет");
  });
  await check(
    "raw HTML clipboard preserves Unicode despite stale charset",
    async () => {
      const d = createHarness();
      d.context.text =
        '<html><meta charset="windows-1251"><table id="Table2"><tr><td>Ежедневный отчет ТП за 28.11</td></tr></table><table id="Table5"><tr id="t0"><td>1</td><td>Pepsi PET 1.0 Sell-in</td><td>12</td><td>0</td><td>1.2</td><td>0</td><td>0</td></tr><tr id="t1"><td>Итого</td><td>12</td><td></td><td></td><td></td><td>0</td></tr></table></html>';
      await d.run("importText(text)");
      assert.equal(d.state().monolit["2026-11-28"].rows[0].lit, 12);
    },
  );
  await check("DIOT uses only confirmed regional keg SKUs", () => {
    const d = createHarness();
    d.run(
      "s.stockReport={rows:parseStock(['Пиво Большая Кружка Мягкое кег 50, кега 2','Пиво Дербес Прага кег 30, кега 1','Пиво Beerkhan Нефильтрованное кег 30, кега 5','Пиво Добрый Бобр крепкое бан 0.43*24, бан 10'])}",
    );
    assert.equal(d.run("diotCandidates().length"), 2);
    d.run(
      "diotMark('shop:QA','2026-11-28','sold',stockKey(diotCandidates()[0]));diotMark('shop:QA','2026-11-28','posm','yes')",
    );
    assert.equal(
      d.run("s.diotChecks[shelfHistoryKey('shop:QA','2026-11-28')].posm"),
      "yes",
    );
    assert.ok(
      d.run("s.diotChecks[shelfHistoryKey('shop:QA','2026-11-28')].sold"),
    );
  });
  await check(
    "DIOT exclusion removes candidate without deleting source",
    () => {
      const d = createHarness();
      d.run(
        "s.stockReport={rows:parseStock(['Пиво Дербес Прага кег 30, кега 1'])};excludeStock(0);confirmStockExclusion('Не мой ассортимент')",
      );
      assert.equal(d.run("diotCandidates().length"), 0);
      assert.equal(d.state().stockReport.rows.length, 1);
    },
  );
  await check(
    "daily units and packs follow selected SKU instead of 0.43 assumption",
    () => {
      const d = createHarness();
      d.run(
        "s.stockReport={rows:parseStock(['PEPSI PET 1.0*6, бут 12'])};s.categorySku={CSD:stockKey(s.stockReport.rows[0])}",
      );
      const x = d.run("categoryUnits('CSD',25,2)");
      assert.equal(x.units, 13);
      assert.equal(x.packs, 3);
      assert.equal(x.volume, 1);
    },
  );
  console.log(count + " audit checks passed");
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
