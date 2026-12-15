function stockAlert() {
  if (!s.stockReport)
    return '<section><h3>Склад</h3><button onclick="go(4)">Загрузить остатки</button></section>';
  let f = stockPrefs(),
    rows = stockBase()
      .filter((r) => stockLevel(r) !== "sufficient")
      .sort((a, b) => a.qty / a.pack - b.qty / b.pack);
  return (
    '<section class="stockalert"><h3>Дефицит на складе</h3><small>' +
    esc(s.stockReport.name) +
    "</small>" +
    [
      ["FLASH", "Flash"],
      ["CSD", "Pepsi / 7UP / Mirinda"],
      ["LIPTON", "Lipton"],
      ["BEER", "Пиво"],
    ]
      .map(([k, n]) => {
        let rr = rows.filter((r) => r.cat === k);
        return (
          '<div class="stockgroup"><div class="stocktop"><b>' +
          n +
          "</b><small>" +
          rr.length +
          " поз.</small></div>" +
          (rr.length
            ? rr
                .slice(0, 3)
                .map(
                  (r) =>
                    '<div class="alertrow"><span style="color:' +
                    (stockLevel(r) === "low" ? "#f4c36b" : "#ff929b") +
                    '">●</span><span>' +
                    esc(r.name) +
                    "</span><strong>" +
                    (r.qty === 0
                      ? "Нет"
                      : Math.floor(r.qty / r.pack) +
                        " уп. · " +
                        fmt(r.qty) +
                        " шт.") +
                    "</strong></div>",
                )
                .join("") +
              "<button onclick=\"openShortage('" +
              k +
              "')\">Все позиции · " +
              rr.length +
              "</button>"
            : '<small style="color:#66d5ac">Дефицита нет</small>') +
          "</div>"
        );
      })
      .join("") +
    "</section>"
  );
}

function stockPrefs() {
  return {
    limit: 30,
    cat: "Все",
    keg: false,
    bib: false,
    dup: false,
    dis: true,
    mode: "all",
    sort: "brand",
    ...s.stockFilters,
    ...(s.stockFilters?.revision === 3
      ? {}
      : { limit: 30, mode: "all", sort: "brand", keg: true, bib: true }),
    revision: 3,
  };
}

function stockUI() {
  let f = stockPrefs(),
    report = s.stockReport;
  return (
    '<div class="pagehead">Склад</div><section><small>Последний отчёт</small><h3>' +
    esc(report?.name || "Нет отчёта") +
    "</h3>" +
    (report
      ? "<small>Загружено: " +
        esc(new Date(report.date).toLocaleString("ru-RU")) +
        " · " +
        report.rows.length +
        " позиций</small>"
      : "") +
    "<details " +
    (report ? "" : "open") +
    '><summary>Загрузить новые остатки</summary><input type="file" id="stockfile" accept=".pdf,.txt,.xlsx,.xls,.html,.htm" onchange="if(this.files[0])importSelected(this.files[0])"><textarea placeholder="Вставить PDF или текст" onpaste="stockPaste(event)"></textarea><button onclick="stockClipboard()">Из буфера</button></details><p id="stockstatus" role="status"></p></section><div id="stocksummary">' +
    stockSettingsUI() + stockSummary() +
    stockExclusionEditor() +
    excludedStockUI() +
    stockChanges() +
    '</div><section><input type="search" placeholder="Поиск: Pepsi, Ultra, 0.43…" id="stocksearch" value="' +
    esc(stockQuery) +
    '" oninput="stockQuery=this.value;refreshStock()"><div class="stockchips">' +
    ["Все", "FLASH", "CSD", "BEER", "LIPTON", "KEG", "BIB"]
      .map(
        (x) =>
          '<button data-cat="' +
          x +
          '" class="' +
          (x === f.cat ? "selected" : "") +
          "\" onclick=\"stockSet('cat','" +
          x +
          "')\">" +
          x +
          "</button>",
      )
      .join("") +
    '</div><div class="stockchips">' +
    [
      ["shortage", "Дефицит"],
      ["all", "Все товары"],
      ["available", "В наличии"],
      ["critical", "Критично"],
      ["low", "Мало"],
      ["sufficient", "Достаточно"],
      ["zero", "Нет"],
    ]
      .map(
        ([k, n]) =>
          '<button data-mode="' +
          k +
          '" class="' +
          (k === f.mode ? "selected" : "") +
          "\" onclick=\"stockSet('mode','" +
          k +
          "')\">" +
          n +
          "</button>",
      )
      .join("") +
    '</div><label>Сортировка</label><select id="stocksort" onchange="stockSet(\'sort\',this.value)">' +
    [
      ["brand", "По категориям и брендам"],
      ["name", "По названию"],
      ["asc", "Сначала мало"],
      ["desc", "Сначала много"],
    ]
      .map(
        ([k, n]) =>
          '<option value="' +
          k +
          '" ' +
          (f.sort === k ? "selected" : "") +
          ">" +
          n +
          "</option>",
      )
      .join("") +
    '</select><details><summary>Дополнительные фильтры</summary><label>Малый остаток — менее упаковок</label><input type="number" min="1" value="' +
    f.limit +
    '" onchange="stockSet(\'limit\',Math.max(1,+this.value))">' +
    [
      ["keg", "Показывать кеги"],
      ["bib", "Показывать БИБ"],

      ["dis", "Скрывать снятые Flash"],
    ]
      .map(
        ([k, t]) =>
          '<label style="display:block"><input style="width:auto" type="checkbox" ' +
          (f[k] ? "checked" : "") +
          " onchange=\"stockSet('" +
          k +
          "',this.checked)\"> " +
          t +
          "</label>",
      )
      .join("") +
    '</details><button onclick="copyStock()">Копировать выбранный список</button></section><div id="stockresults">' +
    stockResults() +
    "</div>"
  );
}

function stockBase() {
  let f = stockPrefs();
  return effectiveStock()
    .filter(
      (r) =>
        (f.keg || !r.keg) &&
        (f.bib || !r.bib) &&
        (!f.dis || !productInfo(r.name).discontinued),
    )
    .map((r) => ({ ...r, cat: r.bib ? "BIB" : r.keg ? "KEG" : r.cat }));
}

function stockChanges() {
  const history = s.stockHistory || [],
    current = s.stockReport;
  if (!current) return "";
  const reports = history.length
    ? history
    : s.stockPrevious
      ? [s.stockPrevious]
      : [];
  if (!reports.length) return "";
  const idx = Math.min(
      stockCompareIndex ?? reports.length - 1,
      reports.length - 1,
    ),
    old = reports[idx];
  const key = (r) =>
    r.name.toLowerCase().replace(/,/g, ".").replace(/\s+/g, " ").trim();
  const a = new Map(old.rows.map((r) => [key(r), r])),
    b = new Map(current.rows.map((r) => [key(r), r]));
  const changes = [];
  for (const [k, r] of b) {
    const p = a.get(k);
    if (!p) changes.push([r, "Новая строка · " + fmt(r.qty) + " шт."]);
    else if (r.qty !== p.qty) {
      const d = r.qty - p.qty;
      changes.push([
        r,
        (p.qty===0 && r.qty>0?"Снова в наличии · ":"") + (d > 0 ? "+" : "") +
          fmt(d) +
          " шт. · " +
          (d > 0 ? "+" : "−") +
          Math.floor(Math.abs(d) / r.pack) +
          " уп. + " +
          fmt(Math.abs(d) % r.pack) +
          " шт.",
      ]);
    }
  }
  for (const [k, r] of a)
    if (!b.has(k))
      changes.push([r, current.complete ? "Отсутствует в подтверждённом полном отчёте" : "Нет строки в новом отчёте · остаток неизвестен"]);
  return (
    '<section><h3>История остатков</h3><label>Сравнить с отчётом</label><select onchange="stockCompareIndex=+this.value;refreshStock()">' +
    reports
      .map(
        (r, i) =>
          '<option value="' +
          i +
          '" ' +
          (i === idx ? "selected" : "") +
          ">" +
          esc(r.name) +
          " · " +
          esc(new Date(r.date).toLocaleString("ru-RU")) +
          "</option>",
      )
      .join("") +
    "</select><details><summary>Изменения: " +
    changes.length +
    "</summary>" +
    changes
      .map(
        ([r, t]) =>
          '<div class="task">' +
          esc(r.name) +
          "<br><small>" +
          esc(t) + esc(stockRiskHint(r,b.get(key(r))||(current.complete?{...r,qty:0}:null),current)) +
          "</small></div>",
      )
      .join("") +
    "</details><small>Рост остатка не доказывает поступление, снижение не доказывает продажу.</small></section>"
  );
}

function stockSummary() {
  let f = stockPrefs(),
    rows = stockBase().filter((r) => f.cat === "Все" || r.cat === f.cat);
  return (
    '<div class="grid stockstats">' +
    [
      ["all", "Позиций", rows.length],
      ["available", "В наличии", rows.filter((r) => r.qty > 0).length],
      ["low", "Мало", rows.filter((r) => stockLevel(r) === "low").length],
      [
        "critical",
        "Критично",
        rows.filter((r) => stockLevel(r) === "critical").length,
      ],
      ["zero", "Нет", rows.filter((r) => r.qty === 0).length],
    ]
      .map(
        ([k, n, v]) =>
          '<button class="stat ' +
          (f.mode === k ? "selected" : "") +
          "\" onclick=\"stockSet('mode','" +
          k +
          "')\"><small>" +
          n +
          "</small><strong>" +
          v +
          "</strong></button>",
      )
      .join("") +
    "</div>"
  );
}

function filteredStock() {
  let f = stockPrefs(),
    q = stockQuery.toLowerCase().replace(/,/g, ".").trim(),
    rows = stockBase().filter(
      (r) =>
        (f.cat === "Все" || r.cat === f.cat) &&
        q.split(/\s+/).every(token => r.name.toLowerCase().replace(/,/g, ".").includes(token)) &&
        (f.mode === "all" ||
          (f.mode === "shortage" && stockLevel(r) !== "sufficient") ||
          (f.mode === "available" && r.qty > 0) ||
          (["critical", "low", "sufficient"].includes(f.mode) &&
            stockLevel(r) === f.mode) ||
          (f.mode === "zero" && r.qty === 0)),
    );
  return rows.sort((a, b) =>
    f.sort === "asc"
      ? a.qty / a.pack - b.qty / b.pack
      : f.sort === "desc"
        ? b.qty / b.pack - a.qty / a.pack
        : a.name.localeCompare(b.name, "ru"),
  );
}

function stockResults() {
  if (!s.stockReport) return "<section>Загрузите отчёт</section>";
  let f = stockPrefs(),
    rows = filteredStock(),
    prev = new Map((s.stockPrevious?.rows || []).map((r) => [r.name, r.qty]));
  let last = "";
  if (f.sort === "brand") rows.sort(
    (a, b) =>
      ["FLASH", "CSD", "LIPTON", "BEER", "KEG", "BIB"].indexOf(a.cat) -
      ["FLASH", "CSD", "LIPTON", "BEER", "KEG", "BIB"].indexOf(b.cat),
  );
  return (
    "<p><small>Найдено: " +
    rows.length +
    "</small></p>" +
    rows
      .map((r) => {
        let low = stockLevel(r) !== "sufficient",
          tone = ["zero", "critical"].includes(stockLevel(r))
            ? "#ff929b"
            : low
              ? "#f4c36b"
              : "#66d5ac",
          delta = prev.has(r.name) ? r.qty - prev.get(r.name) : null;
        let heading =
          f.sort === "brand" && last !== r.cat
            ? '<h3 class="stockheading">' +
              ({
                FLASH: "Flash",
                CSD: "Pepsi / 7UP / Mirinda",
                LIPTON: "Lipton",
                BEER: "Пиво",
                KEG: "Кеги",
                BIB: "Сиропы BIB",
              }[r.cat] || r.cat) +
              "</h3>"
            : "";
        last = r.cat;
        return (
          heading +
          '<section class="stockitem"><div class="stocktop"><small>' +
          esc(r.cat) +
          '</small><small style="color:' +
          tone +
          '">' +
          (r.qty === 0
            ? "Нет в наличии"
            : low
              ? Math.floor(r.qty / r.pack) === 0
                ? "Критический остаток"
                : "Малый остаток"
              : "В наличии") +
          "</small></div><b>" +
          esc(r.name) +
          '</b><small>'+esc(stockRiskHint(r,r,s.stockReport))+'</small><button onclick="excludeStock(' +
          s.stockReport.rows.findIndex((x) => stockKey(x) === stockKey(r)) +
          ')">⋯ Исключить</button><div class="stocktop stocknumbers"><div><strong>' +
          fmt(r.keg || r.cat === "BIB" ? r.qty : Math.floor(r.qty / r.pack)) +
          "</strong><small> " +
          (r.keg ? "кег" : r.cat === "BIB" ? "BIB" : "уп.") +
          "</small></div>" +
          (r.keg || r.cat === "BIB"
            ? ""
            : "<div><strong>" +
              fmt(r.qty % r.pack) +
              "</strong><small> шт. россыпью</small></div>") +
          "</div><small>" +
          (r.keg || r.cat === "BIB" ? "" : r.pack + " шт. в упаковке") +
          (delta === null
            ? ""
            : " · Δ " +
              (delta > 0 ? "+" : "") +
              fmt(delta) +
              (r.keg ? " кег" : r.cat === "BIB" ? " BIB" : " шт.")) +
          "</small></section>"
        );
      })
      .join("") +
    (rows.length
      ? ""
      : "<section>Нет товаров по выбранным фильтрам</section>") +
    "<small>Пустое количество в строке товара считается нулём. Отсутствующие строки не считаются нулевыми.</small>"
  );
}

function parseStock(lines) {
  const rows = [],
    seen = new Set();
  for (const line of lines) {
    const m = line
      .trim()
      .match(
        /^(.*?),\s*(бан|бут\.?|кега|кег|шт\.?|can|bottle)(?:\s+(-?[\d \u00a0\u202f]+)(?:[,.](\d{1,3}))?)?\s*$/i,
      );
    if (!m) continue;
    const name = m[1].trim(),
      info = productInfo(name),
      qty = m[3]
        ? Number(m[3].replace(/\s/g, "")) + (m[4] ? Number("0." + m[4]) : 0)
        : 0;
    if (!Number.isFinite(qty) || qty < 0 || info.pack < 1)
      throw Error("Некорректное количество товара");
    const row = {
      name,
      qty,
      pack: info.pack,
      cat: info.cat,
      keg: /кег|keg/i.test(m[2]) || info.keg,
      bib: info.bib,
      volume: info.volume,
    };
    row.id = stockKey(row);
    if (seen.has(row.id)) throw Error("Повторяющаяся строка товара в отчёте");
    seen.add(row.id);
    rows.push(row);
  }
  return rows;
}

async function loadStock(file, providedLines) {
  try {
    let lines = providedLines;
    if (!lines) {
      const bytes = await checkedBytes(file);
      lines = /\.pdf$/i.test(file.name) || file.type === "application/pdf"
        ? await pricePdfLines(bytes)
        : decodeReportText(new Uint8Array(bytes)).split(/\r?\n/);
    }
    const rows = parseStock(lines);
    if (!rows.length) throw Error("Не найдены строки складских остатков");
    const contentDate=lines.slice(0,30).join(' ').match(/(?:остатки на|по состоянию на|дата отч[её]та)\s*:?\s*(\d{2})\.(\d{2})\.(20\d{2})/i);
    const dm = contentDate || file.name.match(/(\d{2})\.(\d{2})\.(20\d{2})/);
    const date = dm && [dm[3],dm[2],dm[1]].join("-");
    const sourceDate = date && validDate(date) ? date : null;
    const same = s.stockReport && stockSignature(s.stockReport.rows) === stockSignature(rows);
    if (same && (!sourceDate || sourceDate === s.stockReport.sourceDate))
      return salesImportFeedback("Этот складской отчёт уже загружен · " + rows.length + " позиций");
    if (sourceDate && s.stockReport?.sourceDate && sourceDate < s.stockReport.sourceDate &&
        !confirm("Дата склада раньше текущего отчёта. Заменить остатки?"))
      return salesImportFeedback("Загрузка отменена. Текущие остатки сохранены.");
    const report = { name:file.name, rows, date:new Date().toISOString(), sourceDate };
    const lastImport = await stashImportUndo(importUndoState(["stockReport","stockHistory","stockPrevious","salesImportLog"]));
    if (!commitState({...s, lastImport, stockReport:report,
        stockPrevious:s.stockReport || s.stockPrevious,
        stockHistory:s.stockReport ? [...(s.stockHistory || []),s.stockReport] : (s.stockHistory || []),
        salesImportLog:appendImportLog("Склад",sourceDate,rows.length,file.name)})) throw Error("Импорт не сохранён");
    render();
    return salesImportFeedback("Склад · " + (sourceDate || "дата отчёта не указана") + " · Распознано позиций: " + rows.length);
  } catch (e) {
    const message = "Ошибка: " + e.message;
    if (!$("stockstatus") && !$("salesImportStatus")) alert(message);
    return salesImportFeedback(message);
  }
}

function stockKey(row) {
  return (
    row.id ||
    String(row.name)
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[,.](?=\d)/g, ".")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function currentStock() {
  return effectiveStock().filter(
    (r) => !productInfo(r.name).discontinued && !r.keg && !r.bib,
  );
}

function stockLevel(r) {
  const threshold=s.stockThresholds?.[r.cat] ?? s.stockThresholds?.all;
  if(Number.isInteger(threshold)) return r.qty===0?"zero":r.qty>threshold?"sufficient":r.qty<r.pack?"critical":"low";
  const packs = Math.floor(r.qty / r.pack);
  return r.qty === 0
    ? "zero"
    : packs === 0
      ? "critical"
      : packs <= stockPrefs().limit
        ? "low"
        : "sufficient";
}

function effectiveStock() {
  return stockAliases(
    (s.stockReport?.rows || []).filter(
      (r) =>
        !Object.hasOwn(s.stockExcluded || {}, stockKey(r)) &&
        !productInfo(r.name).discontinued,
    ),
  );
}

function openShortage(cat = "Все") {
  stockQuery = "";
  s.stockFilters = { ...stockPrefs(), cat: cat, mode: "shortage", sort: "asc" };
  save();
  go(4);
}

function stockSet(k, v) {
  s.stockFilters = { ...stockPrefs(), [k]: v };
  save();
  refreshStock();
}

function refreshStock() {
  let f = stockPrefs();
  document
    .querySelectorAll("[data-cat]")
    .forEach((b) => b.classList.toggle("selected", b.dataset.cat === f.cat));
  document
    .querySelectorAll("[data-mode]")
    .forEach((b) => b.classList.toggle("selected", b.dataset.mode === f.mode));
  $("stocksummary").innerHTML =
    stockSettingsUI() + stockSummary() +
    stockExclusionEditor() +
    excludedStockUI() +
    stockChanges();
  $("stockresults").innerHTML = stockResults();
}

function stockAliases(rows) {
  // Only these confirmed aliases, in the same can size and pack, are equivalent.
  const groups = [
    /жатецкий гусь\s*(?:(?:№\s*)?9|\(v3\))\s*крепкое/i,
    /(?:zatecky gus myagky|жатецкий гусь\s*(?:\(v3\)\s*)?мягкое)/i,
    /жатецкий гусь\s*(?:7|\(v3\))\s*экспортное/i,
  ];
  const winners = new Map();
  for (const r of rows) {
    const group = groups.findIndex((re) => re.test(r.name));
    if (group < 0 || !/0[.,]43\s*\*\s*24/i.test(r.name)) continue;
    if (!winners.has(group) || r.qty > winners.get(group).qty)
      winners.set(group, r);
  }
  return rows.filter((r) => {
    const group = groups.findIndex((re) => re.test(r.name));
    return (
      group < 0 ||
      !/0[.,]43\s*\*\s*24/i.test(r.name) ||
      winners.get(group) === r
    );
  });
}

function stockSignature(rows) {
  return JSON.stringify(
    rows
      .map((r) => [stockKey(r), r.qty, r.pack, Boolean(r.keg), Boolean(r.bib)])
      .sort((a, b) => a[0].localeCompare(b[0])),
  );
}

function stockPaste(e) {
  return contextualPaste(e);
}

async function stockClipboard() {
  return contextualClipboard();
}

async function copyStock() {
  let rows = filteredStock(),
    t = [
      "Остатки " + (s.stockReport?.name || ""),
      ...rows.map(
        (r) =>
          r.cat +
          " | " +
          r.name +
          " — " +
          r.qty +
          " шт. / " +
          Math.floor(r.qty / r.pack) +
          " уп.",
      ),
    ].join("\n");
  try {
    await navigator.clipboard.writeText(t);
    alert("Список скопирован");
  } catch {
    alert("Не удалось скопировать");
  }
}

function excludeStock(i) {
  if (s.stockReport?.rows[i]) {
    excludingStock = i;
    render();
  }
}

function stockExclusionEditor() {
  const r = s.stockReport?.rows[excludingStock];
  if (!r || excludingStock === null) return "";
  return (
    '<section role="region" aria-label="Исключение товара"><h3>' +
    esc(r.name) +
    '</h3><label>Причина</label><select id="excludeReason">' +
    exclusionReasons.map((x) => "<option>" + esc(x) + "</option>").join("") +
    '</select><label>Комментарий</label><textarea id="excludeComment"></textarea><label>Заменяющий артикул (при необходимости)</label><input id="excludeReplacement" list="stockReplacements"><datalist id="stockReplacements">' +
    (s.stockReport?.rows || [])
      .filter((x) => x !== r)
      .map((x) => '<option value="' + esc(x.name) + '"></option>')
      .join("") +
    '</datalist><button onclick="confirmStockExclusion()">Исключить товар</button><button onclick="excludingStock=null;render()">Отмена</button><small>Оригинал складского отчёта сохраняется.</small></section>'
  );
}

function confirmStockExclusion(
  reason = $("excludeReason")?.value,
  comment = $("excludeComment")?.value || "",
  replacement = $("excludeReplacement")?.value || "",
) {
  const r = s.stockReport?.rows[excludingStock];
  if (!r || !exclusionReasons.includes(reason)) return;
  const entry = {
    name: r.name,
    reason,
    comment,
    replacement,
    date: new Date().toISOString(),
  };
  if (
    !commitState({
      ...s,
      stockExcluded: { ...s.stockExcluded, [stockKey(r)]: entry },
    })
  )
    return;
  excludingStock = null;
  render();
}

function restoreStock(i) {
  const key = Object.keys(s.stockExcluded || {})[i];
  if (key === undefined) return;
  const next = { ...s, stockExcluded: { ...s.stockExcluded } };
  delete next.stockExcluded[key];
  if (commitState(next)) render();
}

function excludedStockUI() {
  return (
    "<details><summary>Исключённые товары · " +
    Object.keys(s.stockExcluded || {}).length +
    "</summary>" +
    Object.values(s.stockExcluded || {})
      .map(
        (r, i) =>
          "<p>" +
          esc(r.name) +
          " · " +
          esc(r.reason) +
          "<small>" +
          esc(r.comment || "") +
          (r.replacement ? " · Замена: " + esc(r.replacement) : "") +
          '</small><button onclick="restoreStock(' +
          i +
          ')">Восстановить</button></p>',
      )
      .join("") +
    "</details>"
  );
}

function stockSettingsUI() {
  return (s.stockReport?'<p>'+esc(reportHealth(s).find(r=>r.key==='stock')?.status||'')+' · '+(s.stockReport.complete?'Полный отчёт':'Полнота не подтверждена')+'</p><label><input type="checkbox" '+(s.stockReport.complete?'checked':'')+' onchange="if(commitState({...s,stockReport:{...s.stockReport,complete:this.checked}}))render()"> Подтверждаю полноту отчёта</label>':'')+'<details><summary>Пороги малого остатка, шт.</summary><small>Пустое поле категории использует общий порог. Без настроек действует порог в упаковках.</small>'+
    ['all','FLASH','BEER','CSD','LIPTON','KEG','BIB'].map(cat=>'<label>'+ (cat==='all'?'Общий':cat)+'<input type="number" min="0" step="1" data-cat="'+cat+'" value="'+(s.stockThresholds?.[cat]??'')+'" onchange="saveStockThreshold(this)"></label>').join('')+'</details>';
}
function saveStockThreshold(input) {
  const thresholds={...s.stockThresholds};
  if(input.value==='')delete thresholds[input.dataset.cat];
  else if(Number.isSafeInteger(+input.value)&&+input.value>=0)thresholds[input.dataset.cat]=+input.value;
  else return alert('Введите целое число от нуля');
  if(commitState({...s,stockThresholds:thresholds}))render();
}
function stockRiskHint(before,row,report) {
  if(!row || stockLevel(row)==='sufficient')return '';
  if(stockAlternatives?.state!==s){
    const groups=new Map();
    for(const r of effectiveStock())if(stockLevel(r)==='sufficient'&&!productInfo(r.name).discontinued){
      if(!groups.has(r.cat))groups.set(r.cat,[]);
      groups.get(r.cat).push(r);
    }
    stockAlternatives={state:s,groups};
  }
  const alternatives=(stockAlternatives.groups.get(row.cat)||[]).slice(0,3);
  const demand=stockDemandIndex(s.detail).get(stockKey({name:row.name}));
  return (demand?' · Подтверждённые продажи: '+fmt(demand)+' шт. за период':'')+' · Риск для ассортимента FIT и объёма '+row.cat+' · По отчёту '+(report.sourceDate||'без даты')+
    (alternatives.length?' · В наличии по категории: '+alternatives.map(x=>x.name).join(', '):' · Нет подтверждённой альтернативы');
}

let stockAlternatives;
const stockDemandCache=new WeakMap();
function stockDemandIndex(report) {
  if(!Array.isArray(report?.shopSales))return new Map();
  if(stockDemandCache.has(report))return stockDemandCache.get(report);
  const result=new Map();
  for(const line of report.shopSales)if(/^шт\.?$/i.test(line.unit)&&Number.isFinite(line.value)){
    const key=stockKey({name:line.sku.replace(/\s*[(\[,]\s*шт\.?[)\]]?$/i,'')});
    result.set(key,(result.get(key)||0)+line.value);
  }
  stockDemandCache.set(report,result);return result;
}
