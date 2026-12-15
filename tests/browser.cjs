// Synthetic browser scenarios; optional private manifest stays outside Git.
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");
const root = path.resolve(__dirname, ".."),
  results = [];
const engines = (process.env.MIX_BROWSERS || "chromium,webkit").split(",");
const real = process.env.MIX_REAL_MANIFEST
  ? JSON.parse(fs.readFileSync(process.env.MIX_REAL_MANIFEST))
  : null;
async function check(name, fn) {
  await fn();
  results.push(name);
  console.log("PASS browser", name);
}
async function openPaste(p) {
  await p.evaluate(() => go(6));
  await p.locator("#shortcutpaste").evaluate(el => {for(let parent=el.parentElement;parent;parent=parent.parentElement)if(parent.tagName==="DETAILS")parent.open=true;});
}
async function main() {
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, "http://qa").pathname);
    const f = path.resolve(
      root,
      "." + (pathname === "/" ? "/index.html" : pathname),
    );
    if (!f.startsWith(root + path.sep)) {
      res.statusCode = 403;
      return res.end();
    }
    try {
      res.setHeader(
        "Content-Type",
        f.endsWith(".js")
          ? "application/javascript"
          : f.endsWith(".css")
            ? "text/css"
            : f.endsWith(".mjs")
              ? "application/javascript"
              : "text/html",
      );
      res.end(fs.readFileSync(f));
    } catch {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + server.address().port;
  try {
    for (const engine of engines) {
      let launch = { headless: true };
      if (engine === "chromium" && process.env.MIX_CHROMIUM_EXECUTABLE)
        launch = {
          ...launch,
          executablePath: process.env.MIX_CHROMIUM_EXECUTABLE,
          args: ["--no-sandbox", "--disable-dev-shm-usage"],
        };
      if (engine === "chromium" && process.env.MIX_CHROMIUM_MODULE) {
        const moduleValue = require(process.env.MIX_CHROMIUM_MODULE),
          mod = moduleValue.default || moduleValue;
        launch = {
          ...launch,
          executablePath: await mod.executablePath(),
          args: [
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--no-zygote",
            "--use-gl=angle",
            "--use-angle=swiftshader",
          ],
        };
      }
      const browser = await { chromium, webkit }[engine].launch(launch);
      try {
        const context = await browser.newContext({
          viewport: { width: 390, height: 844 },
          colorScheme:"dark",
          isMobile: true,
          hasTouch: true,
          timezoneId: "Asia/Almaty",
          acceptDownloads: true,
        });
        const errors = [];
        context.on("page", (p) =>
          p.on("pageerror", (e) => errors.push(e.message)),
        );
        const p = await context.newPage();
        p.on("dialog", async (d) => {
          if (d.type() === "prompt") await d.accept("2026");
          else await d.accept();
        });
        await p.clock.install({ time: new Date("2026-11-28T10:00:00Z") });
        await p.addInitScript(() => {
          window.qaGps = { starts: 0, stops: 0 };
          Object.defineProperty(navigator, "geolocation", {
            value: {
              watchPosition(ok, no, options) {
                window.qaGps.starts++;
                window.qaGps.callback = ok;
                window.qaGps.error = no;
                window.qaGps.options = options;
                return window.qaGps.starts - 1;
              },
              clearWatch() {
                window.qaGps.stops++;
              },
              getCurrentPosition(ok) {
                ok({ coords: { latitude: 0, longitude: 0 } });
              },
            },
          });
        });
        if (process.env.MIX_XLSX_MODULE)
          await context.route(
            "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs",
            (r) =>
              r.fulfill({
                path: process.env.MIX_XLSX_MODULE,
                contentType: "application/javascript",
              }),
          );
        if (process.env.MIX_PDFJS_DIR)
          await context.route(
            "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/*",
            (r) =>
              r.fulfill({
                path: path.join(
                  process.env.MIX_PDFJS_DIR,
                  path.basename(new URL(r.request().url()).pathname),
                ),
                contentType: "application/javascript",
              }),
          );
        await p.goto(url);
        await check(engine + " app starts", async () => {
          assert.equal(await p.title(), "MIX Assistant");
          assert.equal(await p.locator("#nav button").count(), 5);
        });
        const seed = {
          kpi: ["BEER", "Flash", "CSD", "Lipton"].map((name) => ({
            name,
            fact: 0,
            plan: 0,
          })),
          clients: [{ a: "QA Market", b: "Test street 1" }],
          tasks: [],
          sales: [],
          stock: [],
          pay: {
            base: 100,
            bonus: 0,
            ho: 0,
            km: 0,
            norm: 9,
            price: 3,
            amort: 4,
          },
          activeMonth: "2026-11",
          routeDay: "2026-11-28",
          routes: {
            "2026-11-28": Array.from({ length: 18 }, (_, i) => ({
              name: "QA Market " + String(i + 1).padStart(2, "0"),
              address: "Test street " + (i + 1),
            })),
          },
          weekRoute: { 1: [{ name: "QA Monday", address: "Test street" }] },
          pointCoords: {
            "QA Market 01\u001fTest street 1": [0, 0],
            "QA Market 02\u001fTest street 2": [0, 0.003],
          },
        };
        await p.evaluate((seed) => {
          localStorage.setItem("mix-v1", JSON.stringify(seed));
          sessionStorage.clear();
        }, seed);
        await p.reload();
        await p
          .getByRole("button", { name: "Маршрут", exact: true })
          .first()
          .click();
        const q = p;
        const rows = q.locator(".sales-route-row");
        await check(engine + " route shows the original order and supports search", async () => {
          assert.equal(await rows.count(), 18);
          await q.locator("#routeQuery").fill("Market 04");
          assert.equal(await rows.count(), 1);
          assert.match(await rows.first().textContent(), /Market 04/);
          await q.locator("#routeQuery").fill("");
        });
        await check(engine + " inline note edits persist across reload", async () => {
          const row = rows.nth(3);
          await row.locator(".route-note-toggle").click();
          await row.locator(".route-note-input").fill("QA first");
          await row.locator(".route-note-input").fill("QA edited");
          await row.locator(".route-note-input").blur();
          await q.reload();
          await q.evaluate(() => go(10));
          await q.locator("#routeFilter").selectOption("note");
          assert.equal(await rows.count(), 1);
          assert.match(await rows.first().textContent(), /QA edited/);
          assert.equal(await q.evaluate(() => !!s.activeVisit), false);
          await q.locator("#routeFilter").selectOption("all");
        });
        await check(engine + " open and finish one visit; revisit keeps travel history", async () => {
          await rows.nth(2).locator(".route-open-point").click();
          await q.locator(".sales-client-card").waitFor();
          assert.equal(await q.evaluate(() => !!s.activeVisit), true);
          assert.equal(await q.locator("#visitClock:visible").count(), 0);
          await q.clock.fastForward(90000);
          await q.locator(".visit-finish").click();
          if(await q.locator(".route-back").isVisible()) await q.locator(".route-back").click();
          const history = await q.evaluate(() => JSON.stringify([s.visitHistory,s.travelStarted]));
          assert.equal(await q.evaluate(() => s.visitHistory.length), 1);
          await rows.nth(2).locator(".route-open-point").click();
          assert.equal(await q.evaluate(() => JSON.stringify([s.visitHistory,s.travelStarted])), history);
          await q.locator(".route-back").click();
        });
        for (const width of [375, 390, 393, 430]) {
          await q.setViewportSize({width, height:844});
          for (const tab of [0,1,2,3,4,6,7,8,9,10,11,12,13,14,15]) {
            await check(engine+" width "+width+" view "+tab, async () => {
              await q.evaluate(i => go(i),tab);
              const dims = await q.evaluate(() => [document.documentElement.scrollWidth,document.documentElement.clientWidth]);
              assert.ok(dims[0]<=dims[1],JSON.stringify(dims));
              assert.doesNotMatch(await q.locator("#view").innerText(), /Расчёт зарплаты|Сохранить начисления|Холодильное оборудование/i);
            });
          }
        }
        await check(engine+" keg litres, Excel beer prices and new CSD sizes", async()=>{
          const report=await q.evaluate(()=>monoParse('<table id="Table2"><tr><td>за 05.12</td></tr></table><table id="Table5"><tr id="t0"><td>1</td><td>Пивной напиток кега 30л</td><td>2</td><td></td><td>6</td><td></td><td>100</td></tr><tr id="t1"><td></td><td>2</td><td></td><td></td><td></td><td>100</td></tr></table>',2026));
          assert.equal(report.rows[0].lit,60);assert.equal(report.rows[0].cat,"BEER");
          const x=require("xlsx"),book=x.utils.book_new();
          x.utils.book_append_sheet(book,x.utils.aoa_to_sheet([
            ["Наименование","Объём, л","Шт. в упаковке","Цена, KZT","Ед.","Категория"],
            ["Тестовое кега",30,1,12500,"кега","Пиво"],["Pepsi",2.5,6,999,"бут.","PEPSI"]
          ]),"Прайс");
          await q.evaluate(()=>go(11));
          await q.locator('#view input[accept*=xls]').setInputFiles(process.env.MIX_PRIVATE_KEG_PRICE || {name:"price.xlsx",mimeType:"application/octet-stream",buffer:x.write(book,{type:"buffer",bookType:"xlsx"})});
          await q.locator("#priceImportStatus").filter({hasText:"позиций"}).waitFor();
          await q.locator("#priceCategory").selectOption("BEER");
          await q.locator("#priceQuery").fill("кег");
          assert.equal(await q.locator("#priceBookResults .task").count(),process.env.MIX_PRIVATE_KEG_PRICE?27:1);
          await q.locator("#priceCategory").selectOption("CSD");
          for (const [query,volume] of [["Pepsi",2.5],["Mirinda",2],["7UP",2]]) {
            await q.locator("#priceQuery").fill(query+" "+volume);
            assert.ok(await q.locator("#priceBookResults .task").count()>0);
          }
        });
        await check(engine+" debt statement filters individual invoices and persists selection", async()=>{
          const x=require("xlsx"), book=x.utils.book_new();
          const data=[
            ["Дебиторская задолженность по накладным на 05.12.2026"],
            ["№","Контрагент / Договор / Накладная","","Торговый агент / Дата последней оплаты"],
            ["","","","","Задолженность всего","Плановая оплата","","Просроченный долг","Дней просрочки"],
            [1,"Тестовая точка","","",9999],
            [1,"Договор первый","","",9999],
            ["","Реализация товаров и услуг 001 от 01.12.2026","","Тестов А.",null,120],
            ["","Реализация товаров и услуг 002 от 02.12.2026","","Тестов Б.",null,900],
            [2,"Вторая точка"],
            ["","Реализация товаров и услуг 003 от 03.12.2026","","Тестов А.",null,null,null,40,2],
          ];
          x.utils.book_append_sheet(book,x.utils.aoa_to_sheet(data),"Отчёт");
          await q.evaluate(()=>go(9));
          await q.getByRole("button",{name:"Выписка ДЗ"}).click();
          await q.locator('#view input[type=file]').setInputFiles({name:"test.xls",mimeType:"application/vnd.ms-excel",buffer:x.write(book,{type:"buffer",bookType:"biff8"})});
          await q.locator("#debtManual summary").click();
          await q.locator("#debtPaste").fill("invalid!");
          await q.getByRole("button",{name:"Обработать",exact:true}).click();
          await q.getByText("Ошибка: Некорректный Base64").waitFor();
          const encoded=x.write(book,{type:"base64",bookType:"xlsx"});
          await q.locator("#debtPaste").fill("data:application/octet-stream;base64,"+encoded);
          await q.getByRole("button",{name:"Обработать",exact:true}).click();
          await q.locator("#salesImportStatus").filter({hasText:"накладных 3"}).waitFor();
          await q.evaluate(base64=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:{readText:async()=>base64}}),x.write(book,{type:"base64",bookType:"biff8"}));
          await q.getByRole("button",{name:"Вставить ДЗ из буфера"}).click();
          await q.evaluate(()=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:{readText:async()=>{throw Error("denied")}}}));
          await q.getByRole("button",{name:"Вставить ДЗ из буфера"}).click();
          await q.locator("#debtPaste").waitFor();
          await q.evaluate(()=>delete navigator.clipboard);
          await q.locator("#debtAgent").selectOption({label:"Тестов А."});
          let body=await q.locator("#view").innerText();
          assert.match(body,/Всего 160 ₸/);assert.match(body,/Точек 2 · Накладных 2/);assert.doesNotMatch(body,/№ 002/);
          await q.reload();await q.evaluate(()=>go(16));
          assert.match(await q.locator("#view").innerText(),/Всего 160 ₸/);
          await q.evaluate(()=>{s.clients=[...s.clients,{a:'Клиент ДЗ',b:'Тестовый адрес 987',kpiId:'D987',localId:'debt-test-id'}];save();render()});
          await q.locator('#debtOutlet0 button').click();
          await q.getByRole('searchbox',{name:'Поиск ТТ'}).fill('987');
          await q.locator('#debtOutlet0 select').selectOption('debt-test-id');
          await q.getByRole('button',{name:'Сохранить привязку'}).click();
          await q.locator('#view input[type=date]').first().fill('2026-12-20');
          const key=await q.evaluate(()=>debtInvoiceKey(s.debtReport.items[0]));
          assert.equal(await q.evaluate(key=>s.debtOutletLinks[key],key),'debt-test-id');
          assert.equal(await q.evaluate(key=>s.debtPromises[key],key),'2026-12-20');
          data[5][5]=60;
          const changed=x.utils.book_new();x.utils.book_append_sheet(changed,x.utils.aoa_to_sheet(data),'Отчёт');
          await q.locator('#view input[type=file]').setInputFiles({name:'updated.xls',mimeType:'application/vnd.ms-excel',buffer:x.write(changed,{type:'buffer',bookType:'biff8'})});
          await q.waitForFunction(()=>s.debtReport.items[0].planned===60);
          assert.equal(await q.evaluate(key=>s.debtOutletLinks[key],key),'debt-test-id');
          assert.equal(await q.evaluate(key=>s.debtPromises[key],key),'2026-12-20');
          await q.reload();await q.evaluate(()=>go(16));
          assert.match(await q.locator('#view').innerText(),/Клиент ДЗ/);
          assert.equal(await q.locator('#view input[type=date]').first().inputValue(),'2026-12-20');
          await q.getByRole('button',{name:'Удалить дату'}).click();
          assert.equal(await q.evaluate(key=>s.debtPromises[key]??null,key),null);
          await q.locator("#debtAgent").selectOption({label:"Тестов Б."});
          assert.match(await q.locator("#view").innerText(),/Всего 900 ₸/);
        });
        await check(engine+" illustrated FIT matrices", async () => {
          await q.evaluate(() => go(12));
          const guide = q.locator("#urbanGuideBody");
          const facing = guide.locator("strong").first();
          assert.equal(await facing.innerText(), "4");
          await q.getByLabel("Матрица Beer", {exact:true}).selectOption("2d");
          assert.equal(await facing.innerText(), "6");
          assert.ok(await guide.locator("img").count() > 0);
          await q.getByLabel("Матрица Beer", {exact:true}).selectOption("none");
          assert.equal(await facing.innerText(), "OSA");
          await q.getByLabel("Раздел FIT").selectOption("non");
          for (const matrix of ["pepsi","flex","flash","none"]) {
            await q.getByLabel("Матрица NonAlco", {exact:true}).selectOption(matrix);
            assert.ok(await guide.locator("details[open]").count() > 0);
          }
          await q.getByText("Поиск SKU и загруженные матрицы", {exact:true}).click();
          assert.ok(await q.getByPlaceholder("Название или матрица").isVisible());
        });
        await check(engine+" exclusive accordion remains stable after rapid taps",async()=>{
          await q.evaluate(()=>{go(0);const folds=[...document.querySelectorAll(".home-fold")];if(folds.length<2)throw Error("Need two collapsible sections");for(let i=0;i<50;i++)folds[i%folds.length].querySelector("summary").click()});
          assert.ok(await q.locator(".home-fold[open]").count()<=1);
          await q.evaluate(()=>render());
          assert.ok(await q.locator(".home-fold[open]").count()<=1);
        });
        if(process.env.MIX_SCREENSHOT_DIR){
          fs.mkdirSync(process.env.MIX_SCREENSHOT_DIR,{recursive:true});
          await q.setViewportSize({width:390,height:844});
          for(const [i,label] of [[0,"home"],[10,"route"],[12,"fit"],[9,"more"],[11,"price"],[6,"import"]]){
            await q.evaluate(i=>go(i),i);
            await q.screenshot({path:path.join(process.env.MIX_SCREENSHOT_DIR,engine+"-"+label+".png")});
          }
        }
        await context.close();
        if (real) {
          const rc = await browser.newContext({
            viewport: { width: 390, height: 844 },
          colorScheme:"dark",
            timezoneId: "Asia/Almaty",
          });
          const r = await rc.newPage();
          r.on("pageerror", (e) => errors.push(e.message));
          r.on("dialog", async (d) => {
            try {
              await (d.type() === "prompt" ? d.accept("2026") : d.accept());
            } catch {}
          });
          await r.clock.install({ time: new Date("2026-11-30T10:00:00Z") });
          if (process.env.MIX_XLSX_MODULE)
            await rc.route(
              "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs",
              (x) =>
                x.fulfill({
                  path: process.env.MIX_XLSX_MODULE,
                  contentType: "application/javascript",
                }),
            );
          if (process.env.MIX_PDFJS_DIR)
            await rc.route(
              "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/*",
              (x) =>
                x.fulfill({
                  path: path.join(
                    process.env.MIX_PDFJS_DIR,
                    path.basename(new URL(x.request().url()).pathname),
                  ),
                  contentType: "application/javascript",
                }),
            );
          await r.goto(url);
          for (const [file, e] of Object.entries(real.kpi))
            await check(engine + " real Excel file import", async () => {
              await r.evaluate(() => go(6));
              await r
                .locator("#salesFile")
                .setInputFiles(path.resolve(file));
              await r.waitForFunction(() =>
                /Обработано|уже загружен|Повторный|Ошибка/.test(
                  document.getElementById("salesImportStatus")?.textContent || "",
                ),
              ).catch(async e=>{throw Error((await r.locator("#salesImportStatus").textContent())+" · "+e.message);});
              assert.doesNotMatch(
                await r.locator("#salesImportStatus").textContent(),
                /Ошибка/,
              );
              const actual = await r.evaluate(() => s.detail.kpi);
              for (const k of actual) {
                assert.ok(Math.abs(k.fact - e.kpi[k.name].fact) < 1e-5);
                assert.ok(Math.abs(k.plan - e.kpi[k.name].plan) < 1e-5);
              }
            });
          await check(engine + " real Excel Base64 import", async () => {
            await r.evaluate(() => {
              s.detail = null;
              s.detailPrevious = null;
              s.detailHistory = [];
              s.reportMonths = {};
              s.kpi = structuredClone(initial.kpi);
              save();
            });
            const [file, e] = Object.entries(real.kpi)[0];
            await openPaste(r);
            await r
              .locator("#shortcutpaste")
              .fill(fs.readFileSync(file).toString("base64"));
            await r
              .getByRole("button", { name: "Обработать", exact: true })
              .click();
            await r.waitForFunction(() =>
              /Обработано|уже загружен/.test(
                document.getElementById("salesImportStatus")?.textContent || "",
              ),
            );
            for (const k of await r.evaluate(() => s.detail.kpi))
              assert.ok(Math.abs(k.fact - e.kpi[k.name].fact) < 1e-5);
          });
          for (const [file, e] of Object.entries(real.stock)) {
            await check(engine + " real PDF file import", async () => {
              await r.evaluate(() => go(6));
              await r.locator("#salesFile").setInputFiles(path.resolve(file));
              await r.waitForFunction(() =>
                /Распознано|уже загружен|Ошибка/.test(
                  document.getElementById("salesImportStatus")?.textContent || "",
                ),
              );
              assert.doesNotMatch(await r.locator("#salesImportStatus").textContent(),/Ошибка/);
              const rows = await r.evaluate(() => s.stockReport.rows);
              assert.equal(rows.length, e.rows.length);
              for (const row of rows) {
                const other = e.rows.find((x) => x.name === row.name);
                assert.ok(other);
                assert.equal(row.qty, other.qty);
              }
            });
            await check(
              engine + " real PDF Base64 import matches exact original rows",
              async () => {
                const before = await r.evaluate(() => s.stockReport.rows);
                await r.evaluate(() => {
                  s.stockReport = null;
                  save();
                  go(0);
                });
                const base64 = fs
                  .readFileSync(file)
                  .toString("base64")
                  .replace(/.{76}/g, "$&\n");
                await openPaste(r);
                await r
                  .locator("#shortcutpaste")
                  .fill("data:application/pdf;base64," + base64);
                await r
                  .getByRole("button", { name: "Обработать", exact: true })
                  .click();
                await r.waitForFunction(
                  () => s.stockReport?.rows.length === 91,
                );
                assert.deepEqual(
                  await r.evaluate(() => s.stockReport.rows),
                  before,
                );
              },
            );
          }
          for (const [file, e] of Object.entries(real.monolit))
            await check(
              engine + " real Monolit file and repeat import",
              async () => {
                await r.evaluate(() => go(6));
                const total = e.rows.reduce((a, x) => a + x.money, 0);
                await r
                  .locator("#salesFile")
                  .setInputFiles(path.resolve(file));
                await r.waitForFunction(
                  (total) =>
                    Object.values(s.monolit || {}).some(
                      (x) => Math.abs(x.total - total) < 1e-5,
                    ),
                  total,
                );
                const report = await r.evaluate(
                  (total) =>
                    Object.values(s.monolit).find(
                      (x) => Math.abs(x.total - total) < 1e-5,
                    ),
                  total,
                );
                assert.equal(report.rows.length, e.rows.length);
                const count = await r.evaluate(
                  () => Object.keys(s.monolit).length,
                );
                await r.evaluate(()=>document.getElementById("salesImportStatus").textContent="");
                await r
                  .locator("#salesFile")
                  .setInputFiles(path.resolve(file));
                await r.waitForFunction(()=>/повторный отчёт/i.test(document.getElementById("salesImportStatus")?.textContent||""));
                assert.equal(
                  await r.evaluate(() => Object.keys(s.monolit).length),
                  count,
                );
              },
            );
          for (const mode of ["html", "base64"])
            await check(engine + " real Monolit manual " + mode, async () => {
              const file = Object.keys(real.monolit)[0];
              await r.evaluate(() => go(6));
              const count = await r.evaluate(
                () => Object.keys(s.monolit).length,
              );
              await openPaste(r);
              await r
                .locator("#shortcutpaste")
                .fill(
                  mode === "html"
                    ? fs.readFileSync(file, "utf8")
                    : fs.readFileSync(file).toString("base64"),
                );
              await r.evaluate(()=>document.getElementById("salesImportStatus").textContent="");
              await r
                .getByRole("button", { name: "Обработать", exact: true })
                .click();
              await r.waitForFunction(()=>/повторный отчёт/i.test(document.getElementById("salesImportStatus")?.textContent||""));
              assert.equal(
                await r.evaluate(() => Object.keys(s.monolit).length),
                count,
              );
            });
          await check(engine + " real CSV import", async () => {
            await r.evaluate(() => go(3));
            const csv = process.env.MIX_REAL_CSV;
            if (!csv) throw Error("MIX_REAL_CSV required");
            await r.locator("#clientfile").setInputFiles(csv);
            await r
              .getByRole("button", { name: "Импортировать", exact: true })
              .click();
            await r.waitForFunction(() => s.clients.length === 43);
          });
          await check(engine + " all real FIT records include source identifiers", async () => {
            const fit = await r.evaluate(() => s.detail.fit);
            assert.ok(fit.length > 0 && fit.every(row => row.id));
            await r.evaluate(() => go(12));
            assert.doesNotMatch(await r.locator("#view").textContent(), /NaN/);
          });
          await check(
            engine + " original PDF preserved in IndexedDB and backup",
            async () => {
              await r.evaluate(() => go(13));
              const file = Object.keys(real.stock)[0];
              await r.locator("#docfile").setInputFiles(path.resolve(file));
              await r
                .getByRole("button", { name: "Сохранить файлы", exact: true })
                .click();
              await r.waitForFunction(() =>
                /Сохранено|Ошибка/.test(
                  document.getElementById("docstatus").textContent,
                ),
              );
              assert.match(
                await r.locator("#docstatus").textContent(),
                /Сохранено/,
              );
              const docs = await r.evaluate(async () =>
                (await exportDocuments()).filter(
                  (x) => !x.type.startsWith("kpi-normalized:") && !x.type.startsWith("import-undo:"),
                ),
              );
              assert.equal(docs.length, 1);
              assert.equal(
                docs[0].base64,
                fs.readFileSync(file).toString("base64"),
              );
              await r.reload();
              assert.equal(
                (
                  await r.evaluate(async () =>
                    (await exportDocuments()).filter(
                      (x) => !x.type.startsWith("kpi-normalized:") && !x.type.startsWith("import-undo:"),
                    ),
                  )
                )[0].base64,
                docs[0].base64,
              );
              await r.evaluate(async () => {
                const value = { ...s, documents: await exportDocuments() };
                const db = await docDB();
                await new Promise((ok, no) => {
                  const tx = db.transaction("files", "readwrite");
                  tx.objectStore("files").clear();
                  tx.oncomplete = ok;
                  tx.onerror = () => no(tx.error);
                });
                db.close();
                await restoreMix({ text: async () => JSON.stringify(value) });
              });
              assert.equal(
                (
                  await r.evaluate(async () =>
                    (await exportDocuments()).filter(
                      (x) => !x.type.startsWith("kpi-normalized:") && !x.type.startsWith("import-undo:"),
                    ),
                  )
                )[0].base64,
                docs[0].base64,
              );
              const raw = await r.evaluate(() =>
                localStorage.getItem("mix-v1"),
              );
              await r.evaluate(() =>
                restoreMix({ text: async () => "{broken" }),
              );
              assert.equal(
                await r.evaluate(() => localStorage.getItem("mix-v1")),
                raw,
              );
            },
          );
          await check(
            engine + " December archives November in browser",
            async () => {
              await r.clock.setSystemTime(new Date("2026-12-01T06:00:00Z"));
              await r.evaluate(() => go(0));
              assert.equal(await r.evaluate(() => s.activeMonth), "2026-12");
              assert.equal(
                await r.evaluate(() =>
                  s.kpi.every((k) => k.fact === 0 && k.plan === 0),
                ),
                true,
              );
              assert.ok(
                await r.evaluate(() => !!s.monthArchives["2026-11"].detail),
              );
            },
          );
          await rc.close();
        }
        await check(engine + " no application page errors", async () =>
          assert.deepEqual(errors, []),
        );
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.close();
  }
  console.log(results.length + " browser checks passed");
  if (process.env.MIX_BROWSER_RESULT)
    fs.writeFileSync(
      process.env.MIX_BROWSER_RESULT,
      JSON.stringify(
        { passed: results.length, failed: 0, checks: results },
        null,
        2,
      ),
    );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
