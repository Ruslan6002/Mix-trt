// Shared outlet identity and validation for existing data.
function linkedOutlet(r) {
  if(indexedClients!==s.clients || indexedRoutes!==s.routeOutlets || !currentOutletIndex) {
    const standalone=Object.values(s.routeOutlets||{});
    currentOutletIndex=outletIndex(s.clients);
    const routes=outletIndex(standalone);
    for(const field of ["local","external","alias"]) for(const [key,value] of routes[field]) if(!currentOutletIndex[field].has(key))currentOutletIndex[field].set(key,value);
    indexedRoutes=s.routeOutlets;
    indexedClients=s.clients;
  }
  const idx=currentOutletIndex, id=String(r.kpiId||r.id||'');
  return idx.local.get(r.localId) || (id && idx.external.has(id)?idx.external.get(id):
    idx.alias.get(outletAddressKey(r.name??r.a,r.address??r.b)));
}

function routeKey(r) {
  const outlet=linkedOutlet(r);
  return outlet?'local:'+outlet.localId:outletAddressKey(r.name,r.address);
}

function routeNorm(x, keep = false) {
  let t = String(x || "")
    .toLowerCase()
    .split("(")[0]
    .replace(/ё/g, "е")
    .replace(/[\x60"'«»]/g, "")
    .trim();
  if (!keep) t = t.replace(/^(магазин|маг)\.?\s+/, "");
  return t.replace(/cарлык/g, "сарлык").replace(/\s+/g, "");
}

function routeMatch(rows, name, address = "", id = "") {
  const linked =
    normalizeId(id) ||
    normalizeId(
      s.fitLinks?.[routeNorm(name, true) + "|" + routeNorm(address, true)],
    );
  if (linked) {
    const hits = rows.filter((t) => normalizeId(t.id) === linked);
    return hits.length === 1 ? hits[0] : null;
  }
  let candidates = rows.filter((t) => routeNorm(t.name) === routeNorm(name));
  if (address) {
    const hits = candidates.filter((t) => sameAddress(shopAddress(t), address));
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) return null;
    // An address can resolve name formatting differences, but never an ambiguous address.
    const addressHits = rows.filter((t) =>
      sameAddress(shopAddress(t), address),
    );
    if (addressHits.length === 1) return addressHits[0];
    if (candidates.some((t) => shopAddress(t))) return null;
  }
  const exact = candidates.filter(
    (t) => routeNorm(t.name, true) === routeNorm(name, true),
  );
  if (exact.length === 1) return exact[0];
  return candidates.length === 1 ? candidates[0] : null;
}

function routeFitValue(v) {
  return typeof v === "number" && Number.isFinite(v)
    ? fmt(v * 100) + "%"
    : "Нет данных";
}

function validCoords(p) {
  return (
    Array.isArray(p) &&
    p.length === 2 &&
    p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 90 &&
    Math.abs(p[1]) <= 180
  );
}
