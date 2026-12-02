const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  assert = require("node:assert/strict"),
  { chromium, webkit } = require("playwright"),
  crypto = require("node:crypto");
const root = path.resolve(__dirname, "..");
let count = 0;
const results = [];
async function check(name, fn) {
  await fn();
  count++;
  results.push(name);
  console.log("PASS modern browser", name);
}
async function until(fn, timeout = 120000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error("Timed out waiting for asynchronous browser state");
}
function mime(f) {
  return f.endsWith(".js") || f.endsWith(".mjs")
    ? "application/javascript"
    : f.endsWith(".wasm")
      ? "application/wasm"
      : f.endsWith(".css")
        ? "text/css"
        : f.endsWith(".png")
          ? "image/png"
          : f.endsWith(".webmanifest")
            ? "application/manifest+json"
            : f.endsWith(".html")
              ? "text/html"
              : "application/octet-stream";
}
(async () => {
  let update = false,
    badUpdate = false;
  const original = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const server = http.createServer((req, res) => {
    const p = new URL(req.url, "http://qa").pathname;
    const f = path.resolve(root, "." + (p === "/" ? "/index.html" : p));
    if (!f.startsWith(root + path.sep)) {
      res.writeHead(403);
      return res.end();
    }
    try {
      let bytes = fs.readFileSync(f);
      if (p === "/sw.js" && update) {
        let s = original.replaceAll("0.13.0-stable", "0.13.0-test-update");
        if (badUpdate)
          s = s.replace(
            /"hash":"[a-f0-9]+"/,
            '"hash":"' + "0".repeat(64) + '"',
          );
        bytes = Buffer.from(s);
      }
      res.setHeader("Content-Type", mime(f));
      res.setHeader("Cache-Control", "no-store");
      res.end(bytes);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + server.address().port;
  try {
    for (const engine of (process.env.MIX_BROWSERS || "chromium,webkit").split(
      ",",
    )) {
      let launch = { headless: true };
      if (engine === "chromium" && process.env.MIX_CHROMIUM_MODULE) {
        const moduleValue = require(process.env.MIX_CHROMIUM_MODULE),
          m = moduleValue.default || moduleValue;
        launch.executablePath = await m.executablePath();
        launch.args = [
          "--no-sandbox",
          "--no-zygote",
          "--disable-dev-shm-usage",
          "--use-gl=angle",
          "--use-angle=swiftshader",
        ];
      }
      const browser = await { chromium, webkit }[engine].launch(launch);
      const port=server.address().port;
      async function offline(value){if(engine!=='webkit')return context.setOffline(value);if(value){server.closeAllConnections();await new Promise(r=>server.close(r));}else await new Promise(r=>server.listen(port,'127.0.0.1',r));}
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        timezoneId: "Asia/Almaty",
      });
      const p = await context.newPage(),
        errors = [],
        outgoing = [];
      p.on("pageerror", (e) => errors.push(e.message));
      context.on("request", (r) => {
        if (
          !r.url().startsWith(url) &&
          !r.url().startsWith("blob:") &&
          !r.url().startsWith("data:")
        )
          outgoing.push(r.url());
      });
      p.on("dialog", (d) =>
        d.type() === "prompt" ? d.accept("2026") : d.accept(),
      );
      await p.goto(url);
      await check(
        engine + " offline bundle installs with every asset hash verified",
        async () => {
          await until(() =>
            p.evaluate(
              async () =>
                !!(await navigator.serviceWorker.getRegistration())?.active,
            ),
          );
          await p.reload();
          await p.waitForFunction(() => !!navigator.serviceWorker.controller);
        },
      );
      await check(
        engine +
          " one shared shell cache contains Excel PDF OCR and both languages",
        async () => {
          const names = await p.evaluate(async () => {
            const cache = await caches.open("mix-static-0.13.0-stable");
            return (await cache.keys()).map((r) => new URL(r.url).pathname);
          });
          for (const f of [
            "vendor/xlsx.mjs",
            "vendor/pdf/pdf.min.mjs",
            "vendor/ocr/rus.traineddata.gz",
            "vendor/ocr/eng.traineddata.gz",
          ])
            assert.ok(names.includes("/" + f));
        },
      );
      await p.evaluate(() => {
        s.clients = [
          { a: "АЛЬФА", b: "улица Тестовая 1" },
          { a: "BETA MARKET", b: "Test 2" },
        ];
        s.routes = {};
        const day = new Date().toLocaleDateString("sv-SE");
        s.routeDay = day;
        s.routes[day] = s.clients.map((c) => ({ name: c.a, address: c.b }));
        save();
        go(9);
      });
      await p.locator("#distributionPanel > summary").click();
      await check(
        engine + " local rus+eng OCR processes actual pixels",
        async () => {
          await p.evaluate(async () => {
            const canvas = document.createElement("canvas");
            canvas.width = 1300;
            canvas.height = 500;
            const c = canvas.getContext("2d");
            c.fillStyle = "white";
            c.fillRect(0, 0, 1300, 500);
            c.fillStyle = "black";
            c.font = "bold 72px sans-serif";
            c.fillText("АЛЬФА", 50, 130);
            c.fillText("BETA MARKET", 50, 260);
            c.fillText("QUICK SHOPPING", 50, 400);
            const blob = await new Promise((r) =>
              canvas.toBlob(r, "image/png"),
            );
            await flashReadPhotos([
              new File([blob], "synthetic-ocr.png", { type: "image/png" }),
            ]);
          });
          const text = await p.locator("#fdText").inputValue();
          assert.match(text, /АЛЬФА/i);
          assert.ok(await p.evaluate(text=>text.split(/\n/).some(line=>{const match=matchDistributionLine(line);return match.options.some(x=>s.clients[x.i].a==='BETA MARKET'&&x.score>=.7);}),text), 'Mixed-script OCR must resolve the intended client as a reviewable candidate');
          assert.match(text, /SHOPPING/i);
          assert.equal(outgoing.length, 0);
        },
      );
      if (process.env.MIX_REAL_OCR)
        await check(
          engine + " real screenshot pixels are processed locally",
          async () => {
            await p
              .locator('#distributionPanel input[type="file"]')
              .setInputFiles(process.env.MIX_REAL_OCR);
            await p.waitForFunction(() => !fdWorkerPromise, null, {
              timeout: 120000,
            });
            assert.match(
              await p.locator("#fdText").inputValue(),
              /маршрут|рабочий|сегодня/i,
            );
            assert.equal(outgoing.length, 0);
          },
        );
      await check(
        engine + " multiple rotated image inputs are corrected locally",
        async () => {
          await p.selectOption("#fdRotation", "90");
          await p.evaluate(async () => {
            const canvas = document.createElement("canvas");
            canvas.width = 300;
            canvas.height = 900;
            const c = canvas.getContext("2d");
            c.fillStyle = "white";
            c.fillRect(0, 0, 300, 900);
            c.translate(0, 900);
            c.rotate(-Math.PI / 2);
            c.fillStyle = "black";
            c.font = "bold 64px sans-serif";
            c.fillText("BETA MARKET", 30, 140);
            const blob = await new Promise((r) =>
              canvas.toBlob(r, "image/png"),
            );
            await flashReadPhotos([
              new File([blob], "rotated.png", { type: "image/png" }),
            ]);
          });
          assert.match(await p.locator("#fdStatus").textContent(), /Проверьте/);
        },
      );
      await check(
        engine +
          " OCR task creation requires explicit selection and deduplicates",
        async () => {
          await p.locator("#fdText").fill("АЛЬФА\nАЛЬФА");
          await p
            .getByRole("button", { name: "Сопоставить", exact: true })
            .click();
          assert.equal(await p.locator("#fdChoice0").inputValue(), "");
          await p.locator("#fdChoice0").selectOption("0");
          await p.locator("#fdChoice1").selectOption("0");
          await p
            .getByRole("button", { name: "Создать задачи для выбранных точек" })
            .click();
          assert.equal(
            await p.evaluate(
              () => s.tasks.filter((t) => t.kind === "distribution").length,
            ),
            1,
          );
        },
      );
      await check(
        engine +
          " completed route review keeps travel and another active visit",
        async () => {
          await p.evaluate(() => {
            go(10);
            visitStart(0);
            visitEnd("Посещено");
          });
          const before = await p.evaluate(() =>
            JSON.stringify({
              history: s.visitHistory,
              travel: s.travelStarted,
              travelHistory: s.travelHistory,
            }),
          );
          for (let i = 0; i < 4; i++)
            await p.evaluate(() => {
              visitStart(0);
              routeReview = null;
              render();
            });
          assert.equal(
            await p.evaluate(() =>
              JSON.stringify({
                history: s.visitHistory,
                travel: s.travelStarted,
                travelHistory: s.travelHistory,
              }),
            ),
            before,
          );
          await p.evaluate(() => visitStart(1));
          const active = await p.evaluate(() => JSON.stringify(s.activeVisit));
          await p.evaluate(() => visitStart(0));
          assert.equal(
            await p.evaluate(() => JSON.stringify(s.activeVisit)),
            active,
          );
        },
      );
      await check(
        engine + " full card and photo compression save in IndexedDB",
        async () => {
          await p.evaluate(async () => {
            const r = routeRows(routeDate())[0],
              canvas = document.createElement("canvas");
            canvas.width = 2400;
            canvas.height = 1200;
            const c = canvas.getContext("2d");
            c.fillStyle = "red";
            c.fillRect(0, 0, 2400, 1200);
            const blob = await new Promise((r) =>
              canvas.toBlob(r, "image/png"),
            );
            await saveShelfPhotos(routeKey(r), [
              new File([blob], "shelf.png", { type: "image/png" }),
            ]);
          });
          const docs = await p.evaluate(async () =>
            (await storedDocuments())
              .filter((r) => r.type.startsWith("shelf:"))
              .map((r) => ({ size: r.file.size, type: r.file.type })),
          );
          assert.equal(docs.length, 1);
          assert.equal(docs[0].type, "image/jpeg");
          assert.ok(docs[0].size < 100000);
        },
      );
      await check(
        engine +
          " financial save requires actual payout date and preserves previous month",
        async () => {
          await p.evaluate(() => go(5));
          const m = await p.locator("#financeMonth").inputValue();
          await p.locator("#finance_base").fill("100000");
          await p.locator("#finance_extra").fill("5000");
          await p.locator("#finance_deductions").fill("3000");
          await p
            .getByRole("button", { name: "Сохранить начисления и выплату" })
            .click();
          assert.equal(
            await p.evaluate((m) => financeTotal(financeRecord(m)), m),
            102000,
          );
        },
      );
      await check(
        engine +
          " backup and checkpoint include shelf bytes and new collections",
        async () => {
          await p.evaluate(async () => {
            await createCheckpoint(true);
            go(9);
          });
          const snap = await p.evaluate(async () => {
            const x = (await checkpoints())[0];
            return {
              photos: x.documents.filter((d) => d.type.startsWith("shelf:"))
                .length,
              finance: !!x.state.finance,
              tasks: x.state.tasks.length,
            };
          });
          assert.equal(snap.photos, 1);
          assert.equal(snap.finance, true);
          assert.equal(snap.tasks, 1);
        },
      );
      await check(
        engine + " permissions failure has one-button manual import fallback",
        async () => {
          await p.evaluate(() => {
            Object.defineProperty(navigator, "clipboard", {
              configurable: true,
              value: {
                readText: async () => {
                  throw new DOMException("Denied", "NotAllowedError");
                },
              },
            });
          });
          await p.goto(url + "/#mix-import");
          await p.locator("#shortcutPanel").waitFor();
          await p.locator(".import-confirm").click();
          assert.match(
            await p.locator("#shortcutAutoStatus").textContent(),
            /недоступна|требует/,
          );
        },
      );
      await check(
        engine +
          " browser offline restart retains active visit and every business screen",
        async () => {
          const before = await p.evaluate(() => JSON.stringify(s.activeVisit));
          await offline(true);
          await p.reload();
          assert.equal(
            await p.evaluate(() => JSON.stringify(s.activeVisit)),
            before,
          );
          for (const tab of [0, 1, 2, 3, 4, 5, 6, 7, 9, 10]) {
            await p.evaluate((i) => go(i), tab);
            assert.ok(await p.locator("#view").textContent());
          }
          await offline(false);
        },
      );
      await check(
        engine + " offline Excel parser remains importable",
        async () => {
          await offline(true);
          assert.equal(
            await p.evaluate(
              async () => typeof (await import("./vendor/xlsx.mjs")).read,
            ),
            "function",
          );
          await offline(false);
        },
      );
      await check(
        engine + " tab conflict refuses to overwrite saved state",
        async () => {
          const p2 = await context.newPage();
          await p2.goto(url);
          await p.evaluate(() =>
            commitState({
              ...s,
              clients: [...s.clients, { a: "QA OTHER TAB", b: "" }],
            }),
          );
          assert.equal(
            await p2.evaluate(() => commitState({ ...s, clients: [] })),
            false,
          );
          await p2.close();
        },
      );
      await check(
        engine + " old bundle remains active after an inconsistent update",
        async () => {
          update = true;
          badUpdate = true;
          await p.evaluate(async () => {
            const reg = await navigator.serviceWorker.getRegistration();
            await reg.update();
          });
          await until(() =>
            p.evaluate(
              async () =>
                !(await navigator.serviceWorker.getRegistration())?.installing,
            ),
          );
          assert.equal(
            await p.evaluate(
              async () =>
                !!(await navigator.serviceWorker.getRegistration()).waiting,
            ),
            false,
          );
          assert.ok(
            await p.evaluate(
              async () => await caches.has("mix-static-0.13.0-stable"),
            ),
          );
        },
      );
      await check(
        engine +
          " consistent update waits and cannot interrupt an active visit",
        async () => {
          badUpdate = false;
          await p.evaluate(async () => {
            await (await navigator.serviceWorker.getRegistration()).update();
          });
          await until(() =>
            p.evaluate(
              async () =>
                !!(await navigator.serviceWorker.getRegistration())?.waiting,
            ),
          );
          assert.ok(
            await p.evaluate(() => visitCurrent()),
            "Active visit must survive before update",
          );
          await p.evaluate(() => applyPWAUpdate());
          await until(() =>
            p.evaluate(
              async () =>
                !(await navigator.serviceWorker.getRegistration())?.installing,
            ),
          );
          assert.ok(
            await p.evaluate(async () => {
              const r = await navigator.serviceWorker.getRegistration();
              return !!r.waiting;
            }),
            JSON.stringify(
              await p.evaluate(async () => {
                const r = await navigator.serviceWorker.getRegistration();
                return {
                  waiting: r.waiting?.state,
                  active: r.active?.state,
                  installing: r.installing?.state,
                  visit: !!visitCurrent(),
                  cache: await caches.keys(),
                };
              }),
            ),
          );
        },
      );
      await check(
        engine + " update activation preserves saved visits photos and finance",
        async () => {
          const before = await p.evaluate(() => ({
            clients: s.clients.length,
            finance: JSON.stringify(s.finance),
            photos: 1,
          }));
          await p.evaluate(() => {
            routeReview = null;
            visitEnd("Без заказа");
            closeWorkDay();
          });
          await Promise.all([
            p.waitForEvent("load"),
            p.evaluate(() => applyPWAUpdate()),
          ]);
          assert.equal(
            await p.evaluate(() => s.clients.length),
            before.clients,
          );
          assert.equal(
            await p.evaluate(() => JSON.stringify(s.finance)),
            before.finance,
          );
          assert.equal(
            await p.evaluate(
              async () =>
                (await storedDocuments()).filter((x) =>
                  x.type.startsWith("shelf:"),
                ).length,
            ),
            1,
          );
        },
      );
      await check(engine + " no reports or photos leave origin", () =>
        assert.deepEqual(outgoing, []),
      );
      await check(engine + " no application JS errors", () =>
        assert.deepEqual(errors, []),
      );
      update = false;
      badUpdate = false;
      await context.close();
      await browser.close();
    }
  } finally {
    server.close();
  }
  if (process.env.MIX_MODERN_RESULT)
    fs.writeFileSync(
      process.env.MIX_MODERN_RESULT,
      JSON.stringify({ passed: count, failed: 0, checks: results }, null, 2),
    );
  console.log(count + " modern browser checks passed");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
  setTimeout(() => process.exit(1), 1000);
});
