// Public fixtures are entirely synthetic. Do not place business documents here.
const assert = require("node:assert/strict"),
  { createHarness, workbook } = require("./harness.cjs"),
  xlsx = require("xlsx"),
  { IDBFactory } = require("fake-indexeddb");
let count = 0;
async function check(name, fn) {
  await fn();
  count++;
  console.log("PASS modern", name);
}
let current = "2026-12-01T10:00:00Z";
class Clock extends Date {
  constructor(...args) {
    super(...(args.length ? args : [current]));
  }
  static now() {
    return Date.parse(current);
  }
}
function changedWorkbook(change, opts = {}) {
  const w = workbook(opts);
  return {
    ...w,
    arrayBuffer: async () => {
      const book = xlsx.read(await w.arrayBuffer());
      change(book);
      return xlsx.write(book, { type: "buffer", bookType: "xlsx" });
    },
  };
}
async function load(h, file) {
  h.context.file = file;
  h.run("go(7)");
  await h.run("loadDetail(file)");
  assert.doesNotMatch(
    h.document.getElementById("detailstatus").textContent,
    /^Ошибка/,
  );
}
async function main() {
  const h = createHarness({ Date: Clock });
  const nov = workbook();
  for (let d = 1; d <= 5; d++)
    await check(
      "December " + d + " identical November report stays archived",
      async () => {
        current = `2026-12-0${d}T10:00:00Z`;
        await load(h, nov);
        assert.equal(h.state().detail ?? null, null);
        assert.ok(h.state().kpi.every((k) => k.fact === 0));
        assert.equal(h.state().reportMonths["2026-11"].versions.length, 1);
        assert.equal(h.state().reportMonths["2026-11"].receipts.length, d);
      },
    );
  await check("duplicate receipt preserves actual data change timestamp", () =>
    assert.equal(
      h.state().reportMonths["2026-11"].changedAt,
      "2026-12-01T10:00:00.000Z",
    ),
  );
  await check("renamed identical bytes are duplicate", async () => {
    await load(h, { ...nov, name: "other-name.xlsx" });
    assert.equal(h.state().reportMonths["2026-11"].versions.length, 1);
  });
  await check(
    "different workbook metadata has identical normalized hash",
    async () => {
      await load(
        h,
        changedWorkbook(
          (w) =>
            (w.Props = { Author: "Synthetic author", Title: "Metadata only" }),
        ),
      );
      const e = h.state().reportMonths["2026-11"];
      assert.equal(e.versions.length, 1);
      assert.equal(e.receipts.at(-1).kind, "Повторный отчёт");
    },
  );
  await check("all significant sheets are hashed and compared", async () => {
    await load(
      h,
      changedWorkbook((w) => {
        w.Sheets.Sheet2.A1 = { t: "n", v: 42 };
        w.Sheets.Sheet2["!ref"] = "A1";
      }),
    );
    assert.equal(h.state().reportMonths["2026-11"].versions.length, 2);
    assert.ok(
      h
        .state()
        .monthArchives[
          "2026-11"
        ].detail.changes.some((x) => x.label === "Sheet2!A1"),
    );
  });
  await check(
    "corrected November report with lower fact updates archive only",
    async () => {
      await load(h, workbook({ fact: 8 }));
      assert.equal(h.state().monthArchives["2026-11"].detail.kpi[0].fact, 80);
      assert.equal(h.state().detail ?? null, null);
    },
  );
  await check("first December report becomes current", async () => {
    await load(h, workbook({ period: "12.2026", fact: 1 }));
    assert.equal(h.state().detail.period, "12.2026");
    assert.equal(h.state().kpi[0].fact, 10);
    assert.equal(h.state().monthArchives["2026-11"].detail.kpi[0].fact, 80);
  });
  await check(
    "ambiguous increasing report also requires confirmation",
    async () => {
      h.answers.push(false);
      await load(h, workbook({ period: "12.2026", fact: 2 }));
      assert.equal(h.state().kpi[0].fact, 10);
      assert.equal(
        h.state().reportMonths["2026-12"].receipts.at(-1).accepted,
        false,
      );
    },
  );
  await check(
    "explicitly older report cannot overwrite without confirmation",
    async () => {
      await load(
        h,
        changedWorkbook(
          (w) => (w.Sheets.Sheet1.B1 = { t: "s", v: "Данные на 05.12.2026" }),
          { period: "12.2026", fact: 3 },
        ),
      );
      h.answers.push(false);
      await load(
        h,
        changedWorkbook(
          (w) => (w.Sheets.Sheet1.B1 = { t: "s", v: "Данные на 04.12.2026" }),
          { period: "12.2026", fact: 2 },
        ),
      );
      assert.equal(h.state().kpi[0].fact, 30);
    },
  );
  await check(
    "newer correction is accepted despite decreasing fact",
    async () => {
      await load(
        h,
        changedWorkbook(
          (w) =>
            (w.Sheets.Sheet1.B1 = { t: "s", v: "По состоянию на 06.12.2026" }),
          { period: "12.2026", fact: 2 },
        ),
      );
      assert.equal(h.state().kpi[0].fact, 20);
      assert.ok(h.state().detail.changes.some((x) => x.unit === "п.п."));
    },
  );
  await check("report journal roundtrips old backup schema", () =>
    assert.equal(
      h.run(
        'validateMix(JSON.parse(JSON.stringify(s))).reportMonths["2026-12"].receipts.length',
      ),
      5,
    ),
  );
  const f = createHarness({ Date: Clock });
  f.run(
    "s.detail={period:'12.2026',dataAsOf:'2026-12-01',kpi:[{name:'CSD',fact:100,plan:1000}],fit:[],shops:[],visits:{}};s.kpi=s.detail.kpi;s.weekRoute={1:[{name:'QA'}],2:[{name:'QA'}],3:[{name:'QA'}],4:[{name:'QA'}],5:[{name:'QA'}]};s.monolit={'2026-12-02':{date:'2026-12-02',rows:[{cat:'CSD',lit:40,promo:true}]}};",
  );
  await check("unknown Monolit never doubles confirmed KPI", () => {
    const r = f.run("forecastModel().rows[0]");
    assert.equal(r.fact, 100);
    assert.equal(r.ambiguous, 40);
    assert.equal(r.likely, 100);
  });
  await check("confirmed unaccounted shipment is added exactly once", () => {
    f.run("s.shipmentStatus={'2026-12-02':'shippedNotIncluded'}");
    const r = f.run("forecastModel().rows[0]");
    assert.equal(r.likely, 140);
    assert.equal(r.sellin, 40);
    assert.equal(r.conservative, 140);
  });
  await check("manual included flag wins over pending shipment status", () => {
    f.run("s.monoIncluded={'2026-12-02':true}");
    assert.equal(f.run("forecastModel().rows[0].likely"), 100);
  });
  await check(
    "returns are negative adjustments instead of positive growth",
    () => {
      f.run("s.monoIncluded={};s.monolit['2026-12-02'].rows[0].lit=-10");
      assert.equal(f.run("forecastModel().rows[0].likely"), 90);
    },
  );
  await check("cancelled shipment excluded", () => {
    f.run("s.shipmentStatus['2026-12-02']='cancelled'");
    assert.equal(f.run("forecastModel().rows[0].likely"), 100);
  });
  await check(
    "historical model exposes limited confidence without cutoff dates",
    () => assert.match(f.run("forecastModel().confidence"), /Ограниченная/),
  );
  await check(
    "month forecast saves target and cannot claim unavailable actual",
    () => {
      f.run("saveForecast()");
      assert.equal(f.state().forecastHistory.length, 1);
      assert.match(f.run("forecastHistoryUI()"), /ещё не подтверждён/);
    },
  );
  await check("no month report means no carried forward forecast", () => {
    f.run("s.detail=null");
    assert.equal(f.run("forecastModel().waiting"), true);
  });
  for (const status of ["Посещено", "Без заказа", "Закрыто"])
    await check(
      "completed " + status + " review is read only repeatedly",
      () => {
        const d = createHarness({ Date: Clock });
        d.run(
          `s.routeDay='2026-12-05';s.routes={'2026-12-05':[{name:'Done',status:${JSON.stringify(status)}},{name:'Active'}]};s.travelStarted=Date.now()-300000;s.travelDay='2026-12-05';save()`,
        );
        const before = JSON.stringify(d.state());
        for (let i = 0; i < 4; i++)
          d.run("visitStart(0);routeReview=null;render()");
        assert.equal(JSON.stringify(d.state()), before);
        d.run("visitStart(1)");
        const beforeActive = JSON.stringify(d.state());
        d.run("visitStart(0);routeReview=null;render()");
        assert.equal(JSON.stringify(d.state()), beforeActive);
      },
    );
  await check(
    "reopening erroneous completion preserves audit and does not start timer",
    () => {
      const d = createHarness({ Date: Clock });
      d.run(
        "s.routes={'2026-12-05':[{name:'QA'}]};s.routeDay='2026-12-05';visitStart(0);visitEnd('Посещено');reopenVisit(s.visitHistory[0].id)",
      );
      assert.equal(d.state().visitHistory[0].voided, true);
      assert.equal(d.run("dayStats('2026-12-05').visits"), 0);
      assert.equal(d.state().activeVisit, null);
    },
  );
  const o = createHarness({ Date: Clock });
  o.run(
    "s.clients=[{a:'Альфа',b:'улица 1'},{a:'Альфа',b:'улица 2'},{a:'Beta Market',b:'Test 3',monolitId:'QA999'}]",
  );
  for (const [line, kind] of [
    ["Альфа", "ambiguous"],
    ["Альфа улица 2", "exact"],
    ["Beto Market", "probable"],
    ["Совсем неизвестное", "none"],
    ["QA999", "exact"],
  ])
    await check("OCR classification " + line + " → " + kind, () =>
      assert.equal(
        o.run("matchDistributionLine(" + JSON.stringify(line) + ").kind"),
        kind,
      ),
    );
  await check("matched OCR does not preselect any client", () => {
    o.run(
      "go(9);$('fdText').value='Альфа\\nBeta Market';$('fdToday').checked=false;flashMatch()",
    );
    assert.equal(
      o.document.querySelectorAll("#fdMatches option[selected]").length,
      0,
    );
  });
  await check("no selected OCR clients creates zero tasks", () => {
    o.run("$('fdSku').value='Ultra 0,25';flashCreateTasks()");
    assert.equal(o.state().tasks.length, 0);
  });
  await check("distribution deduplicates confirmed client and SKU", () => {
    o.run(
      "go(9);$('fdText').value='Beta Market\\nBeta Market';$('fdToday').checked=false;flashMatch();$('fdChoice0').querySelector('[value=2]').selected=true;$('fdChoice1').querySelector('[value=2]').selected=true;$('fdSku').querySelector('option').selected=true;flashCreateTasks()",
    );
    assert.equal(o.state().tasks.length, 1);
    assert.equal(o.state().tasks[0].kind, "distribution");
  });
  await check("task history retains completion time and toggles", () => {
    o.run("toggle(0);toggle(0)");
    assert.equal(o.state().tasks[0].history.length, 2);
  });
  await check("Flash Ultra sizes never match each other", () => {
    o.context.row = {
      name: "Flash Up Energy Ultra бан.0.43*24",
      volume: 0.43,
      qty: 24,
    };
    assert.equal(o.run("distributionStockMatch('Ultra 0,25',row)"), false);
    assert.equal(o.run("distributionStockMatch('Ultra 0,43',row)"), true);
  });
  await check("finance arithmetic is independently verified", () =>
    assert.equal(
      o.run(
        "financeTotal({base:100,bonus:20,ho:3,km:100,norm:10,price:2,amort:5,extra:7,deductions:9})",
      ),
      146,
    ),
  );
  await check("month rollover preserves previous unpaid finance", () => {
    o.run(
      "s.activeMonth='2026-11';s.pay={...initial.pay,base:123,bonus:40};s.finance={};rolloverMonth()",
    );
    assert.equal(o.state().finance["2026-11"].base, 123);
    assert.equal(o.state().finance["2026-11"].status, "Ожидается выплата");
  });
  await check("paid record survives another month rollover", () => {
    o.run(
      "s.finance['2026-11']={...s.finance['2026-11'],status:'Выплачена',actual:160,paidAt:'2026-12-17'};rolloverMonth(new Date('2027-01-01T10:00:00Z'))",
    );
    assert.equal(o.state().finance["2026-11"].actual, 160);
  });
  for (const [key, value] of [
    ["finance", { "bad-month": { status: "Выплачена" } }],
    ["shipmentStatus", { x: "bad" }],
    ["notificationPrefs", { stock: 1 }],
    ["forecastPrefs", { lag: -1 }],
    ["forecastHistory", [{}]],
    ["reportMonths", { "2026-12": { versions: [], receipts: [{}] } }],
    ["clientProfiles", { x: 42 }],
    ["bonusRules", { BEER: { base: "bad" } }],
  ])
    await check("reject malformed " + key + " backup", () => {
      o.context.bad = { ...o.state(), [key]: value };
      assert.throws(() => o.run("validateMix(bad)"));
    });
  const d = createHarness({ Date: Clock, indexedDB: new IDBFactory() });
  d.run("s.clients=[{a:'Checkpoint',b:''}];save()");
  await check(
    "local checkpoint contains exact state and documents",
    async () => {
      d.context.file = new File(["QA photo bytes"], "shelf-QA.jpg", {
        type: "image/jpeg",
      });
      await d.run("go(6);uploadDocs([file]);createCheckpoint(true)");
      const list = await d.run("checkpoints()");
      assert.equal(list.length, 1);
      assert.equal(list[0].documents.length, 1);
      assert.equal(list[0].state.clients[0].a, "Checkpoint");
    },
  );
  await check(
    "checkpoint restores state and original document bytes",
    async () => {
      d.run("s.clients=[];save()");
      const at = (await d.run("checkpoints()"))[0].at;
      await d.run("restoreCheckpoint(" + at + ")");
      assert.equal(d.state().clients[0].a, "Checkpoint");
      const docs = await d.run("storedDocuments()");
      assert.equal(await docs[0].file.text(), "QA photo bytes");
    },
  );
  await check("checkpoint retention limited to seven entries", async () => {
    for (let i = 1; i <= 9; i++) {
      current = `2026-12-0${Math.min(9, i)}T12:00:00Z`;
      await d.run("createCheckpoint(true)");
    }
    assert.ok((await d.run("checkpoints()")).length <= 7);
  });
  await check("storage conflicts preserve other tab bytes", () => {
    const external = JSON.stringify({
      ...d.state(),
      clients: [{ a: "Other tab", b: "" }],
    });
    d.storage.set("mix-v1", external);
    assert.equal(d.run("commitState({...s,clients:[]})"), false);
    assert.equal(d.storage.get("mix-v1"), external);
  });
  await check(
    "weekly route change does not rewrite completed past date",
    () => {
      const w = createHarness({ Date: Clock });
      w.run(
        "s.routeDay='2026-12-01';s.weekRoute={2:[{name:'QA'}]};s.routes={'2026-12-01':[{name:'QA',status:'Посещено'}]};routeChange({name:'QA'},true,true)",
      );
      assert.equal(w.state().routes["2026-12-01"].length, 1);
    },
  );
  await check(
    "analytics only counts explicitly confirmed productive visits",
    () => {
      const w = createHarness({ Date: Clock });
      w.run(
        "s.visitHistory=[{id:'1',key:'QA',day:'2026-12-01',startedAt:'2026-12-01T10:00:00Z',endedAt:'2026-12-01T10:11:00Z',status:'Посещено'}]",
      );
      assert.equal(
        w.run("analyticsData('2026-12-01','2026-12-01').productive"),
        0,
      );
      w.run("confirmVisitOrder('1')");
      assert.equal(
        w.run("analyticsData('2026-12-01','2026-12-01').productive"),
        1,
      );
    },
  );
  console.log(count + " modern checks passed");
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
