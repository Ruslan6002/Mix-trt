const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  path = require("node:path");
const root = path.resolve(__dirname, ".."),
  pkg = require("../package.json"),
  manifest = require("../ASSET_HASHES.json");
assert.equal(pkg.version, manifest.version);
assert.ok(
  fs
    .readFileSync(path.join(root, "app.js"), "utf8")
    .includes('const APP_VERSION = "' + pkg.version + '"'),
);
assert.ok(
  fs
    .readFileSync(path.join(root, "index.html"), "utf8")
    .includes("v" + pkg.version),
);
for (const a of manifest.assets) {
  const data = fs.readFileSync(path.join(root, a.url));
  assert.equal(
    crypto.createHash("sha256").update(data).digest("hex"),
    a.hash,
    a.url,
  );
}
console.log(manifest.assets.length + " release assets verified");

assert.equal(fs.readFileSync(path.join(root,'modules/runtime.js'),'utf8'),require('./module-bundle.cjs')(root),'Runtime must match source modules');
