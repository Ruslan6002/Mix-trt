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
        await check(engine + " compact list has no FIT blocks", async () => {
          assert.equal(await p.locator(".compact-route-row").count(), 18);
          assert.equal(await p.locator("[data-fit-key]").count(), 0);
          assert.ok(
            (await p.locator(".compact-route-row").first().boundingBox())
              .height < 110,
          );
          assert.ok(
            await p
              .locator(".route-open")
              .first()
              .evaluate((el) =>
                getComputedStyle(el)
                  .color.match(/\d+/g)
                  .slice(0, 3)
                  .every((x) => Number(x) > 180),
              ),
          );
        });
        await p.locator("#routeDateMenu summary").click();
        await check(
          engine + " date menu scrolls above cards and nav",
          async () => {
            const box = await p.locator("#routeDateMenu > div").boundingBox();
            const prop = await p
              .locator("#routeDateMenu > div")
              .evaluate((el) => ({
                scroll: el.scrollHeight > el.clientHeight,
                z: getComputedStyle(el).zIndex,
              }));
            assert.ok(prop.scroll);
            assert.ok(box.width < 390);
            assert.equal(
              await p.locator("#routeDateMenu > div button").count(),
              39,
            );
            assert.ok(
              await p
                .locator("#routeDateMenu > div button")
                .first()
                .isVisible(),
            );
          },
        );
        await p.locator("#routeDateMenu summary").click();
        await p.getByText("Фильтры и сортировка", { exact: true }).click();
        await p
          .getByLabel("Сортировка", { exact: true })
          .selectOption("distance");
        await p.getByPlaceholder("Найти точку", { exact: true }).fill("QA");
        await p.evaluate(() => {
          window.qaInput = document.getElementById("routeQuery");
          window.qaGps.callback({ coords: { latitude: 0, longitude: 0 } });
        });
        await check(
          engine + " GPS does not replace focused search or close menu",
          async () => {
            assert.equal(
              await p.evaluate(
                () => window.qaInput === document.getElementById("routeQuery"),
              ),
              true,
            );
            assert.equal(
              await p
                .getByPlaceholder("Найти точку", { exact: true })
                .inputValue(),
              "QA",
            );
            assert.equal(await p.evaluate(() => window.qaGps.starts), 1);
            assert.equal(
              await p.evaluate(() => window.qaGps.options.enableHighAccuracy),
              false,
            );
          },
        );
        await p.getByLabel("Сортировка", { exact: true }).selectOption("name");
        await check(engine + " name sorting stops GPS", async () =>
          assert.equal(await p.evaluate(() => window.qaGps.stops), 1),
        );
        await p.getByPlaceholder("Найти точку", { exact: true }).fill("");
        await p.locator(".route-open").first().click();
        const start = await p.evaluate(() => s.activeVisit.startedAt);
        await p.clock.fastForward(120000);
        await p
          .getByRole("button", { name: "К маршруту", exact: false })
          .click();
        await check(
          engine + " route timer continues and no false history",
          async () => {
            assert.match(await p.locator("#visitClock").textContent(), /2:0/);
            assert.equal(
              await p.evaluate(() => s.visitHistory?.length || 0),
              0,
            );
          },
        );
        await p.reload();
        await check(
          engine + " reload keeps visit id and elapsed time",
          async () => {
            assert.equal(
              await p.evaluate(() => s.activeVisit.startedAt),
              start,
            );
            assert.match(await p.locator("#visitClock").textContent(), /2:0/);
          },
        );
        await p.getByRole("button", { name: /Продолжить визит/ }).click();
        await p.getByRole("button", { name: "Посещено", exact: true }).click();
        await p.clock.fastForward(30000);
        await check(
          engine + " finish starts travel and writes one history entry",
          async () => {
            assert.match(
              await p.locator("#visitClock").textContent(),
              /Переезд:/,
            );
            assert.equal(await p.evaluate(() => s.visitHistory.length), 1);
          },
        );
        await p
          .getByRole("button", { name: "Завершить рабочий день", exact: true })
          .click();
        await check(engine + " workday end stops travel", async () => {
          assert.equal(await p.evaluate(() => s.travelStarted), undefined);
          assert.equal(await p.evaluate(() => s.travelHistory.length), 1);
        });
        // Full browser shutdown/reopen with persisted localStorage and a live active visit.
        await p.evaluate(() => {
          delete s.closedDays[s.routeDay];
          visitStart(1);
        });
        const state = await context.storageState();
        const restartVisit = await p.evaluate(() => s.activeVisit.id);
        await context.close();
        const restored = await browser.newContext({
          storageState: state,
          viewport: { width: 390, height: 844 },
          colorScheme:"dark",
          timezoneId: "Asia/Almaty",
        });
        const q = await restored.newPage();
        await q.clock.install({ time: new Date("2026-11-28T10:04:00Z") });
        await q.goto(url);
        await check(
          engine + " new browser context resumes active visit",
          async () =>
            assert.equal(
              await q.evaluate(() => s.activeVisit.id),
              restartVisit,
            ),
        );
        await q.evaluate(() => {
          activeVisit = null;
          s.activeVisit = null;
          save();
        });
        for (const width of [375, 390, 393, 430]) {
          await q.setViewportSize({ width, height: 844 });
          for (let tab = 0; tab <= 12; tab++)
            await check(
              engine + " width " + width + " tab " + tab + " no overflow",
              async () => {
                await q.evaluate((i) => go(i), tab);
                const dims = await q.evaluate(() => ({
                  scroll: document.documentElement.scrollWidth,
                  client: document.documentElement.clientWidth,
                }));
                assert.ok(dims.scroll <= dims.client, JSON.stringify(dims));
              },
            );
          if (process.env.MIX_SCREENSHOT_DIR) {
            fs.mkdirSync(process.env.MIX_SCREENSHOT_DIR, { recursive: true });
            await q.screenshot({
              path: path.join(
                process.env.MIX_SCREENSHOT_DIR,
                engine + "-" + width + ".png",
              ),
            });
          }
        }
        await check(engine + " import panel stays contextual", async () => {
          for (const i of [1, 3, 5, 8, 9, 10]) {
            await q.evaluate((i) => go(i), i);
            assert.equal(
              await q.locator("#shortcutpaste,#stockfile,#docfile").count(),
              0,
            );
          }
        });
        await check(engine+" exclusive home accordion tolerates rapid taps and rerender",async()=>{await q.evaluate(()=>{go(0);const folds=[...document.querySelectorAll('.home-fold')];for(let i=0;i<50;i++)folds[i%folds.length]?.querySelector('summary').click();});assert.ok(await q.locator('.home-fold[open]').count()<=1);await q.evaluate(()=>render());assert.ok(await q.locator('.home-fold[open]').count()<=1);});
        if(process.env.MIX_SCREENSHOT_DIR){await q.setViewportSize({width:390,height:844});for(const [i,label]of [[0,'home'],[7,'kpi'],[10,'route'],[12,'fit'],[11,'price'],[5,'finance']]){await q.evaluate(i=>go(i),i);await q.screenshot({path:path.join(process.env.MIX_SCREENSHOT_DIR,engine+'-'+label+'.png'),fullPage:true});}}
        await restored.close();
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
          await r.clock.install({ time: new Date("2026-11-28T10:00:00Z") });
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
              await r.evaluate(() => go(7));
              await r
                .locator("input[type=file]")
                .setInputFiles(path.resolve(file));
              await r.waitForFunction(() =>
                /Обработано|уже загружен|Повторный|Ошибка/.test(
                  document.getElementById("detailstatus")?.textContent || "",
                ),
              );
              assert.doesNotMatch(
                await r.locator("#detailstatus").textContent(),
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
            await r.evaluate(() => go(0));
            await r.locator(".home-fold > summary").filter({hasText:"Импорт из буфера или файла"}).click();
            if (!(await r.locator("#shortcutpaste").isVisible()))
              await r
                .locator("summary")
                .filter({ hasText: "Если вставка не работает" })
                .click();
            await r
              .locator("#shortcutpaste")
              .fill(fs.readFileSync(file).toString("base64"));
            await r
              .getByRole("button", { name: "Обработать", exact: true })
              .click();
            await r.waitForFunction(() =>
              /Обработано|уже загружен/.test(
                document.getElementById("detailstatus")?.textContent || "",
              ),
            );
            for (const k of await r.evaluate(() => s.detail.kpi))
              assert.ok(Math.abs(k.fact - e.kpi[k.name].fact) < 1e-5);
          });
          for (const [file, e] of Object.entries(real.stock)) {
            await check(engine + " real PDF file import", async () => {
              await r.evaluate(() => go(4));
              await r.locator("#stockfile").setInputFiles(path.resolve(file));
              await r.waitForFunction(() =>
                /Распознано|уже загружен|Ошибка/.test(
                  document.getElementById("stockstatus")?.textContent || "",
                ),
              );
              assert.doesNotMatch(await r.locator("#stockstatus").textContent(),/Ошибка/);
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
                if(await r.locator(".home-fold > summary").filter({hasText:"Импорт из буфера или файла"}).isVisible() && !(await r.locator(".home-fold > summary").filter({hasText:"Импорт из буфера или файла"}).evaluate(el=>el.parentElement.open))) await r.locator(".home-fold > summary").filter({hasText:"Импорт из буфера или файла"}).click();
                if (!(await r.locator("#shortcutpaste").isVisible()))
                  await r
                    .locator("summary")
                    .filter({ hasText: "Если вставка не работает" })
                    .click();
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
                await r.evaluate(() => go(2));
                const total = e.rows.reduce((a, x) => a + x.money, 0);
                await r
                  .locator("input[type=file]")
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
                await r.evaluate(
                  () =>
                    (window.qaRenderNode =
                      document.getElementById("view").firstChild),
                );
                await r
                  .locator("input[type=file]")
                  .setInputFiles(path.resolve(file));
                await r.waitForFunction(
                  () =>
                    window.qaRenderNode !==
                    document.getElementById("view").firstChild,
                );
                assert.equal(
                  await r.evaluate(() => Object.keys(s.monolit).length),
                  count,
                );
              },
            );
          for (const mode of ["html", "base64"])
            await check(engine + " real Monolit manual " + mode, async () => {
              const file = Object.keys(real.monolit)[0];
              await r.evaluate(() => go(2));
              const count = await r.evaluate(
                () => Object.keys(s.monolit).length,
              );
              await r
                .locator("#shortcutpaste")
                .fill(
                  mode === "html"
                    ? fs.readFileSync(file, "utf8")
                    : fs.readFileSync(file).toString("base64"),
                );
              await r.evaluate(
                () =>
                  (window.qaRenderNode =
                    document.getElementById("view").firstChild),
              );
              await r
                .getByRole("button", { name: "Обработать", exact: true })
                .click();
              await r.waitForFunction(
                () =>
                  window.qaRenderNode !==
                  document.getElementById("view").firstChild,
              );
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
          await check(engine + " real payroll file recognized", async () => {
            await r.evaluate(() => go(5));
            await r
              .locator("input[type=file]")
              .setInputFiles(process.env.MIX_REAL_PAYROLL);
            await r.waitForFunction(() => payrollRows.length > 0);
            assert.ok((await r.locator("#payroute option").count()) > 1);
          });
          await check(engine + " all real FIT stores render", async () => {
            await r.evaluate(() => {
              go(7);
              detailTab = "fit";
              render();
            });
            assert.ok(
              !(await r.locator("#fitlist").textContent()).includes("NaN"),
            );
          });
          await check(
            engine + " original PDF preserved in IndexedDB and backup",
            async () => {
              await r.evaluate(() => go(6));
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
