// Full browser-process restart with a synthetic persistent profile.
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  http = require("node:http"),
  assert = require("node:assert/strict");
const engines = require("playwright"),
  root = path.resolve(__dirname, "..");
async function main() {
  let passed = 0;
  const server = http.createServer((q, r) => {
    const name = new URL(q.url, "http://qa").pathname,
      file = path.resolve(root, "." + (name === "/" ? "/index.html" : name));
    if (!file.startsWith(root + path.sep)) {
      r.statusCode = 403;
      return r.end();
    }
    try {
      r.setHeader(
        "Content-Type",
        file.endsWith(".js")
          ? "application/javascript"
          : file.endsWith(".css")
            ? "text/css"
            : "text/html",
      );
      r.end(fs.readFileSync(file));
    } catch {
      r.statusCode = 404;
      r.end();
    }
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const url = "http://127.0.0.1:" + server.address().port;
  try {
    for (const name of (process.env.MIX_BROWSERS || "chromium,webkit").split(
      ",",
    )) {
      const profile = fs.mkdtempSync(path.join(os.tmpdir(), "mix-qa-"));
      let ctx;
      let options = {
        headless: true,
        viewport: { width: 393, height: 852 },
        timezoneId: "Asia/Almaty",
      };
      if (name === "chromium" && process.env.MIX_CHROMIUM_MODULE) {
        const moduleValue = require(process.env.MIX_CHROMIUM_MODULE),
          mod = moduleValue.default || moduleValue;
        options = {
          ...options,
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
      try {
        ctx = await engines[name].launchPersistentContext(profile, options);
        let p = ctx.pages()[0] || (await ctx.newPage());
        await p.clock.install({ time: new Date("2026-11-28T10:00:00Z") });
        await p.goto(url);
        await p.evaluate(async () => {
          s.routeDay = "2026-11-28";
          s.routes = {
            [s.routeDay]: [{ name: "QA persisted", address: "Test 1" }],
          };
          s.pointCoords = { "QA persisted\u001fTest 1": [0, 0] };
          go(10);
          visitStart(0);
          routeNote(0, "QA persistent note");
          go(6);
          await uploadDocs([
            new File(["QA original bytes"], "synthetic.txt", {
              type: "text/plain",
            }),
          ]);
        });
        const id = await p.evaluate(() => s.activeVisit.id);
        assert.equal(
          (await p.evaluate(() => exportDocuments()))[0].base64,
          Buffer.from("QA original bytes").toString("base64"),
        );
        await ctx.close();
        ctx = undefined;
        // Closing the persistent context exits the browser process.
        ctx = await engines[name].launchPersistentContext(profile, options);
        p = ctx.pages()[0] || (await ctx.newPage());
        await p.clock.install({ time: new Date("2026-11-28T10:05:00Z") });
        await p.goto(url);
        assert.equal(await p.evaluate(() => s.activeVisit.id), id);
        const elapsed = await p.evaluate(() => timerState().sec);
        assert.ok(
          elapsed >= 299 && elapsed <= 301,
          "Five minutes must elapse across browser restart",
        );
        assert.deepEqual(
          await p.evaluate(() => s.pointCoords["QA persisted\u001fTest 1"]),
          [0, 0],
        );
        assert.equal(
          await p.evaluate(() => routeGetNote(routeRows(routeDate())[0])),
          "QA persistent note",
        );
        assert.equal(
          (await p.evaluate(() => exportDocuments()))[0].base64,
          Buffer.from("QA original bytes").toString("base64"),
        );
        passed++;
        console.log(
          "PASS persistence",
          name,
          "browser process restart: visit, GPS, note, original document",
        );
      } finally {
        if (ctx) await ctx.close();
        fs.rmSync(profile, { recursive: true, force: true });
      }
    }
  } finally {
    server.close();
  }
  console.log(passed + " browser persistence checks passed");
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
