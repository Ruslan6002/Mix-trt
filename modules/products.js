
function compactProduct(name) {
  const p = productInfo(name),
    flavor =
      {
        lemon: "Лимон",
        peach: "Персик",
        raspberry: "Малина",
        mango: p.brand === "Garage" ? "Hardcore Mango" : "Манго и маракуйя",
        "raspberry currant": "Hard Raspberry Currant",
        "black cherry": "Hard Black Cherry",
        soju: "Hardcore Soju",
        blackberry: "Blackberry",
        "strawberry kiwi": "Strawberry-Kiwi",
        light: "Light",
        pilsener: "Pilsener",
        blanc: "Blanc",
        zero: "Безалкогольное",
      }[p.flavor] ||
      flashFlavorLabel(p.flavor) ||
      (p.brand === "Pepsi" ? "Cola" : p.brand || name);
  return (
    flavor +
    (p.volume ? " · " + String(p.volume).replace(".", ",") + " л" : "") +
    (p.container
      ? " · " +
        ({ can: "банка", bottle: "бутылка", pet: "PET" }[p.container] ||
          p.container)
      : "") +
    " · " +
    p.pack +
    " шт./уп."
  );
}

function productInfo(name) {
  const cached = productCache.get(String(name));
  if (cached) return cached;
  const text = String(name || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/хoльстен/g, "хольстен");
  const packMatch = text.match(
    /(\d+(?:[.,]\d+)?)\s*(?:л|l)?\s*[*×xх]\s*(\d+)/i,
  );
  const volumeMatch =
    packMatch ||
    text.match(
      /(?:бан(?:ка)?\.?|бут\.?|pet|пэт|can|glass|bottle)\s*[, .]*\s*(\d+(?:[.,]\d+)?)/i,
    ) ||
    text.match(/(?:^|[^\d])([0-9]+(?:[.,]\d+)?)\s*(?:л|l)(?:\b|\s|$)/i);
  let volume = volumeMatch ? Number(volumeMatch[1].replace(",", ".")) : null;
  if (!(volume > 0 && volume <= 100)) volume = null;
  const pack = packMatch ? Number(packMatch[2]) : 1;
  const keg = /кег|keg/.test(text),
    bib = /биб|\bbib\b/.test(text);
  const container = keg
    ? "keg"
    : bib
      ? "bib"
      : /пэт|\bpet\b/.test(text)
        ? "pet"
        : /бан|\bcan\b/.test(text)
          ? "can"
          : /бут|glass|bottle/.test(text)
            ? "bottle"
            : "";
  const brand = /flash/.test(text)
    ? "Flash"
    : /lipton|липтон/.test(text)
      ? "Lipton"
      : /holsten|хольстен/.test(text)
        ? "Holsten"
        : /carlsberg|карлсберг/.test(text)
          ? "Carlsberg"
          : /garage/.test(text)
            ? "Garage"
            : /somersby/.test(text)
              ? "Somersby"
              : /pepsi|пепси/.test(text)
                ? "Pepsi"
                : /mirinda|миринда/.test(text)
                  ? "Mirinda"
                  : /7\s*[- ]?(?:up|ап)/.test(text)
                    ? "7UP"
                    : /жатецкий|zatecky/.test(text)
                      ? "Жатецкий Гусь"
                      : /kronenbourg|кроненбург|1664/.test(text)
                        ? "1664 Blanc"
                        : /большая кружка/.test(text)
                          ? "Большая Кружка"
                          : "";
  let flavor = "";
  const aliases = [
    ["raspberry currant", /raspberry.*currant/],
    ["black cherry", /black.*cherry/],
    ["strawberry kiwi", /strawberry.*kiwi/],
    ["blackberry", /blackberry/],
    ["soju", /soju/],
    ["bubble gum", /bubble.*gum/],
    ["mojito strawberry", /mojito/],
    ["morning cakes", /morning.*cakes/],
    ["pomegranate", /pomegranate/],
    ["exotic", /exotic/],
    ["night movie", /night.*movie/],
    ["peach pineapple", /peach.*pineapple/],
    ["ultra", /ultra/],
    ["mango", /mango|манго/],
    ["raspberry", /raspberry|малин/],
    ["peach", /peach|персик/],
    ["lemon", /lemon|лимон/],
    ["light", /light/],
    ["pilsener", /pilsener|pilsner|пил[сз]|premium|премиум/],
    ["blanc", /blanc|бланк/],
    ["zero", /zero|№\s*0|безалкоголь|\b0[.,]0\b/],
    ["крепкое", /крепк/],
    ["экспортное", /экспорт/],
    ["мягкое", /мягк|myagk/],
  ];
  flavor = aliases.find(([, re]) => re.test(text))?.[0] || "";
  if (brand === "Flash" && !flavor) {
    const extra = text
      .split(/\d+[.,]\d+/)[0]
      .replace(/flash|up|energy|\ble\b|т\/у|бан\.?|can|[, .]/g, "")
      .trim();
    flavor =
      extra && extra !== "classic" && extra !== "original" ? extra : "classic";
  }
  const discontinued =
    brand === "Flash" &&
    (volume === 0.45 || ["night movie", "peach pineapple"].includes(flavor));
  const cat =
    brand === "Flash"
      ? "FLASH"
      : brand === "Lipton"
        ? "LIPTON"
        : ["Pepsi", "Mirinda", "7UP"].includes(brand)
          ? "CSD"
          : /пиво|пивной|beer/.test(text) ||
              [
                "Holsten",
                "Carlsberg",
                "Garage",
                "Somersby",
                "Жатецкий Гусь",
                "1664 Blanc",
                "Большая Кружка",
              ].includes(brand)
            ? "BEER"
            : "CSD";
  const result = {
    text,
    brand,
    flavor,
    volume,
    pack,
    container,
    keg,
    bib,
    discontinued,
    cat,
  };
  if (productCache.size > 10000) productCache.clear();
  productCache.set(String(name), Object.freeze(result));
  return result;
}

function productMatch(item, name) {
  const p = productInfo(name);
  if (p.discontinued || p.keg || p.bib) return false;
  if (item.flavors && ["classic", "ultra"].includes(p.flavor)) return false;
  if (item.brand && p.brand !== item.brand) return false;
  if (item.flavor && p.flavor !== item.flavor) return false;
  if (item.volume != null && p.volume !== item.volume) return false;
  if (item.container && p.container !== item.container) return false;
  return item.re.test(String(name));
}

function pickStock(item) {
  return (
    currentStock()
      .filter((r) => r.qty > 0 && productMatch(item, r.name))
      .sort(
        (a, b) => b.qty - a.qty || stockKey(a).localeCompare(stockKey(b)),
      )[0] || null
  );
}

function shelfItems(group) {
  return group.items.flatMap((item) => {
    if (
      !currentStock().some((r) => productMatch(item, r.name)) &&
      Object.values(s.stockExcluded || {}).some((r) =>
        productMatch(item, r.name),
      )
    )
      return [];
    if (item.count <= 1)
      return [
        {
          ...item,
          sku: group.key + ":" + item.label,
          name: item.label,
          group: group.key,
        },
      ];
    const candidates = [
      ...currentStock().map((r) => r.name),
      ...(s.detail?.skuCatalog || []),
      ...(s.detail?.shops || []).flatMap((t) => t.known || []),
    ].filter(
      (n) =>
        productMatch(item, n) &&
        !Object.values(s.stockExcluded || {}).some((r) => r.name === n),
    );
    const map = new Map();
    for (const name of candidates) {
      const p = productInfo(name),
        identity = item.flavors
          ? p.flavor
          : [p.flavor, p.volume, p.container].join("|");
      if (!map.has(identity))
        map.set(identity, {
          ...item,
          count: 1,
          volume: item.flavors ? null : p.volume,
          flavor: p.flavor,
          container: item.flavors ? null : p.container,
          sku: group.key + ":choice:" + identity,
          name: item.flavors
            ? "Flash " + flashFlavorLabel(p.flavor)
            : "Flash " +
              flashFlavorLabel(p.flavor) +
              " " +
              String(p.volume || "").replace(".", ",") +
              " л",
          choice: true,
          group: group.key,
        });
    }
    // The shelf checklist stays usable when stock has not been imported.
    if (!map.size && item.flavors)
      for (const flavor of [
        "bubble gum",
        "exotic",
        "mojito strawberry",
        "pomegranate",
        "morning cakes",
      ])
        map.set(flavor, {
          ...item,
          count: 1,
          flavor,
          sku: group.key + ":choice:" + flavor,
          name: "Flash " + flashFlavorLabel(flavor),
          choice: true,
          group: group.key,
        });
    if (!map.size && !item.flavors)
      for (const [flavor, volume] of [
        ["classic", 0.43],
        ["ultra", 0.43],
        ["ultra", 0.25],
        ["exotic", 0.43],
      ]) {
        let identity = [flavor, volume, "can"].join("|");
        map.set(identity, {
          ...item,
          count: 1,
          flavor,
          volume,
          container: "can",
          sku: group.key + ":choice:" + identity,
          name:
            "Flash " +
            flashFlavorLabel(flavor) +
            " " +
            String(volume).replace(".", ",") +
            " л",
          choice: true,
          group: group.key,
        });
      }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"));
  });
}

function flashFlavorLabel(flavor) {
  return (
    {
      classic: "Classic",
      ultra: "Ultra",
      "bubble gum": "Bubble Gum",
      exotic: "Exotic",
      "mojito strawberry": "Mojito Strawberry",
      pomegranate: "Pomegranate",
      "morning cakes": "Morning Cakes",
    }[flavor] || flavor
  );
}

function fitModel(key, day, groups) {
  const checks = fitSnapshot(key, day, s.fitChecks),
    pending = [],
    present = [],
    blocked = [],
    order = [];
  const used = new Set();
  for (const group of groups) {
    const rows = shelfItems(group),
      choice = group.items.find((x) => x.count > 1),
      yesChoices = rows.filter(
        (x) => x.choice && checks[x.sku] === "yes",
      ).length;
    let remaining = choice ? Math.max(0, choice.count - yesChoices) : Infinity;
    for (const row of rows) {
      const value = checks[row.sku] || "",
        candidate = pickStock(row),
        checked = { ...row, candidate };
      if (value === "yes") {
        present.push(checked);
        continue;
      }
      if (value !== "no") {
        pending.push(checked);
        continue;
      }
      if (row.unconfirmed) {
        blocked.push({ ...checked, reason: "Уточнить обязательный объём" });
        continue;
      }
      if (!candidate) {
        blocked.push({
          ...checked,
          reason: currentStock().some((st) => productMatch(row, st.name))
            ? "Нет в наличии на складе"
            : "Нет позиции в складском отчёте",
        });
        continue;
      }
      if (row.choice && remaining <= 0) {
        blocked.push({
          ...checked,
          reason: "Нужное количество SKU на выбор уже отмечено",
        });
        continue;
      }
      const identity = stockKey(candidate);
      if (used.has(identity)) continue;
      used.add(identity);
      if (row.choice) remaining--;
      order.push({
        ...checked,
        name: candidate.name,
        brand:
          productInfo(candidate.name).brand || fitOrderBrand(candidate.name),
        stockId: identity,
      });
    }
  }
  const known = new Set(groups.flatMap((g) => shelfItems(g)).map((r) => r.sku));
  for (const [sku, value] of Object.entries(checks))
    if (!known.has(sku)) {
      const old = {
        sku,
        name: sku.split(":").slice(1).join(":") + " · отметка прошлой версии",
      };
      if (value === "yes") present.push(old);
      else blocked.push({ ...old, reason: "Перепроверьте текущую позицию" });
    }
  return { pending, present, blocked, order };
}
