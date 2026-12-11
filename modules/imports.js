async function loadDetail(file, opened) {
  const status = $("detailstatus");
  if (status) status.textContent = "Читаю Excel…";
  try {
    const x = await import("../vendor/xlsx.mjs"),
      sourceBytes = opened?.bytes || await checkedBytes(file),
      w = opened?.book || x.read(sourceBytes, { type: "array" });
    const read = (name) => {
      if (!w.Sheets[name]) throw Error("Нет листа " + name);
      let rows = [],
        count = 0;
      for (const [address, cell] of Object.entries(w.Sheets[name])) {
        if (!/^[A-Z]+\d+$/.test(address)) continue;
        if (++count > 500000) throw Error("Слишком большой лист");
        const pos = x.utils.decode_cell(address);
        if (pos.r > 20000 || pos.c > 500)
          throw Error("Неподдерживаемый размер листа");
        (rows[pos.r] ??= [])[pos.c] = cell.v;
      }
      return Array.from(rows, (r) => r || []);
    };
    const [a, v, m, b, f] = [
        "Sheet1",
        "Sheet2",
        "Sheet3",
        "Sheet4",
        "Sheet5",
      ].map(read),
      norm = (v) =>
        String(v ?? "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " "),
      num = (v) => typeof v === "number" && Number.isFinite(v);
    const kh = a.findIndex((r) => norm(r[2]) === "kpi"),
      sh = b.findIndex((r) => r.some((c) => norm(c) === "shop id")),
      fh = f.findIndex(
        (r) =>
          r.some((c) => /^(код точки|shop id)$/i.test(norm(c))) &&
          r.some((c) => /торговая точка|наименование тт/i.test(norm(c))),
      );
    if (kh < 0 || sh < 0 || fh < 0)
      throw Error("Не найдены заголовки KPI, Shop Id или FIT");
    const period =
      a
        .slice(0, kh)
        .flat()
        .map((v) => String(v ?? ""))
        .join(" ")
        .match(/\b(0[1-9]|1[0-2])\.(20\d{2})\b/)?.[0] || null;
    if (!period) throw Error("Не определён период KPI");
    const factCol = a[kh].findIndex((c) => norm(c) === "факт"),
      planCol = a[kh].findIndex((c) => norm(c) === "план");
    const kpi = ["BEER", "Flash", "CSD", "Lipton"].map((name) => {
      const row = a
        .slice(kh + 1)
        .find(
          (r) =>
            norm(r[2]).includes(name.toLowerCase()) &&
            num(r[factCol]) &&
            num(r[planCol]),
        );
      if (!row || row[factCol] < 0 || row[planCol] < 0)
        throw Error("Некорректный KPI " + name);
      return { name, fact: row[factCol] * 10, plan: row[planCol] * 10 };
    });
    const visits = { plan: 0, fact: 0 };
    for (const row of v)
      if (row[4] && row[5] && num(row[7]) && num(row[8])) {
        visits.plan += row[7];
        visits.fact += row[8];
      }
    const summary = a.find((r) =>
      /кол-во выполненных визитов/i.test(String(r[2])),
    );
    if (summary && num(summary[factCol]) && num(summary[planCol])) {
      visits.monthPlan = visits.plan;
      visits.fact = summary[factCol];
      visits.plan = summary[planCol];
    }
    const km = m
        .filter((r) => num(r[4]) && r[2])
        .reduce((sum, r) => sum + r[4], 0),
      headers = b[sh];
    const idCol = headers.findIndex((c) => norm(c) === "shop id"),
      nameCol = headers.findIndex((c) => /наименование тт/i.test(norm(c))),
      matrixCol = headers.findIndex((c) => /код матрицы/i.test(norm(c))),
      dateCol = headers.findIndex((c) => /дата визита/i.test(norm(c)));
    if ([idCol, nameCol, matrixCol, dateCol].some((c) => c < 0))
      throw Error("Неполные заголовки ассортимента");
    const catalog = [
        ...new Set(
          headers
            .slice(dateCol + 1, 135)
            .map((c) => String(c || "").trim())
            .filter(Boolean),
        ),
      ],
      shops = new Map();
    let current = null;
    for (const row of b.slice(sh + 1)) {
      if (row[idCol] && row[nameCol]) {
        current = normalizeId(row[idCol]);
        const existing = shops.get(current);
        if (!existing)
          shops.set(current, {
            id: current,
            name: String(row[nameCol]).trim(),
            matrix: String(row[matrixCol] || "").trim(),
            sku: [],
            historical: true,
          });
        else if (!existing.matrix && row[matrixCol])
          existing.matrix = String(row[matrixCol]).trim();
      }
      if (!current || !num(row[dateCol])) continue;
      const t = shops.get(current);
      for (let col = dateCol + 1; col < 135; col++) {
        const name = String(headers[col] || "").trim();
        if (name && num(row[col]) && row[col] > 0 && !t.sku.includes(name))
          t.sku.push(name);
      }
    }
    const flashGroups = [
      ["Ultra", /flash.*ultra.*0[.,]4[35]/i],
      [
        "Classic",
        /flash.*energy(?!.*(?:ultra|bubble|exotic|mojito|pomegranate|morning|night|peach)).*0[.,]4[35]/i,
      ],
      ["0,25", /flash.*0[.,]25/i],
    ];
    const fitHeaders = f[fh],
      fitId = fitHeaders.findIndex((c) =>
        /^(код точки|shop id)$/i.test(norm(c)),
      ),
      fitName = fitHeaders.findIndex((c) =>
        /торговая точка|наименование тт/i.test(norm(c)),
      ),
      beerCol = fitHeaders.findIndex((c) => norm(c) === "total beer"),
      nonCol = fitHeaders.findIndex((c) => norm(c) === "total nonalco");

    const report = {
      name: file.name,
      period,
      kpi,
      visits,
      km,
      importedAt: new Date().toISOString(),
      schemaVersion: 2,
      skuCatalog: catalog,
      shops: [...shops.values()].map((t) => ({
        ...t,
        missing: flashGroups
          .filter(([, re]) => !t.sku.some((n) => re.test(n)))
          .map(([name]) => name),
      })),
      fit: f
        .slice(fh + 1)
        .filter(
          (r) => r[fitId] != null && String(r[fitId]).trim() && r[fitName],
        )
        .map((r) => ({
          id: normalizeId(r[fitId]),
          name: String(r[fitName]).trim(),
          criterionHeaders: Array.from({ length: 21 }, (_, i) =>
            String(fitHeaders[i + 7] || ""),
          ),
          criteria: Array.from({ length: 21 }, (_, i) =>
            num(r[i + 7]) ? r[i + 7] : null,
          ),
          beer: num(r[beerCol]) ? r[beerCol] : null,
          non: num(r[nonCol]) ? r[nonCol] : null,
        })),
    };
    report.fitPending=!report.fit.length; report.assortmentPending=!report.shops.length;
    let salesId = null;
    report.shopSales = [];
    for (const row of b.slice(sh + 1)) {
      if (row[idCol] && row[nameCol]) salesId = normalizeId(row[idCol]);
      if (!salesId || !num(row[dateCol])) continue;
      const parsed = x.SSF.parse_date_code(row[dateCol]),
        date = parsed
          ? String(parsed.y).padStart(4, "0") +
            "-" +
            String(parsed.m).padStart(2, "0") +
            "-" +
            String(parsed.d).padStart(2, "0")
          : null;
      for (let col = dateCol + 1; col < 135; col++)
        if (headers[col] && num(row[col]) && row[col] !== 0)
          report.shopSales.push({
            id: salesId,
            date,
            sku: String(headers[col]),
            value: row[col],
            unit: String(headers[col]).match(/(?:\(|\[|,\s*)(дал|л|шт\.?)(?:\)|\]|\s*$)/i)?.[1] || "ед. исходного отчёта (Sheet4)",
          });
    }
    report.dataAsOf=workbookAsOf(w,x,period);
    if(report.dataAsOf && !report.dataAsOf.startsWith(periodMonth(period)+"-")) report.dataAsOf=null;
    report.sourceHash = await sha256(sourceBytes);
    report.sheetData = normalizedWorkbook(w, x);
    report.dataHash = await sha256(JSON.stringify(report.sheetData));

    await acceptDetail(report);
  } catch (e) {
    salesImportFeedback("Ошибка: " + e.message);
    if (!$(status?.id) && !$("salesImportStatus")) alert("Ошибка: " + e.message);
  }
}

async function importShortcut(manual = false, supplied) {
  try {
    const text =
      supplied ??
      (manual
        ? $("shortcutpaste")?.value
        : await navigator.clipboard.readText());
    if (/<(?:html|table)\b/i.test(text || "")) return monoLoad(text);
    const { bytes } = decodeShortcut(text);
    await importDocument(
      new File([bytes], "Вставленный отчёт", {
        type: "application/octet-stream",
      }),
    );
  } catch (e) {
    const el = $("shortcutstatus") || $("stockstatus") || $("detailstatus");
    if (el) el.textContent = "Ошибка: " + e.message;
    else alert("Ошибка: " + e.message);
  }
}

function decodeReportText(bytes) {
  const prefix = new TextDecoder().decode(bytes.slice(0, 2048));
  if (/charset\s*=\s*["']?windows-1251/i.test(prefix))
    return new TextDecoder("windows-1251").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}

function salesImportFeedback(message) {
  const issue=/^(ошибка|не удалось)/i.test(message)?message:null;
  if ((issue || /сохран[её]н|уже (?:учт[её]н|загружен)|повторный отчёт/i.test(message)) &&
      issue !== (s.lastImportIssue || null) && !storageProblem) commitState({...s,lastImportIssue:issue});

  for (const id of ["salesImportStatus", "shortcutstatus", "detailstatus", "stockstatus", "shortcutAutoStatus", "priceImportStatus"]) {
    const element = $(id);
    if (element) element.textContent = message;
  }
  return message;
}

function appendImportLog(type,date,count,source='',changes=null,warnings=0) {
  const history=s.salesImportLog||[],at=new Date().toISOString();
  const iso=(date||'').replace(/^(\d\d)\.(\d\d)\.(\d{4})$/,'$3-$2-$1');
  const period=validDate(iso)?iso.slice(0,7):null;
  return [...history,{type,date:date||'',count,at,period,source,updatedAt:at,
    revision:1+history.filter(x=>x.type===type && (x.period??null)===period).length,changes,warnings,errors:0}];

}

function salesImportLogUI() {
  const entries = [...(s.salesImportLog || [])].reverse();
  return entries.length ? '<details><summary>История загрузок · ' + entries.length + '</summary>' +
    entries.map(row => '<p><b>' + esc(row.type) + '</b> · ' + esc(row.date || 'дата отчёта не указана') +
      '<br><small>' + esc(new Date(row.at).toLocaleString("ru-RU")) + ' · строк ' + fmt(row.count) + (row.revision?' · версия '+row.revision+' · сохранён · ошибок 0 · предупреждений '+row.warnings:'')+'</small></p>').join('') + '</details>' : '';
}

function salesImportUI() {
  return '<section><h2>Импорт</h2><label for="salesFile">Выбрать отчёт</label><input id="salesFile" type="file" accept=".xlsx,.xls,.html,.htm,.pdf,.csv,.txt,.json" onchange="if(this.files[0])importSelected(this.files[0]);this.value=&quot;&quot;"><small>KPI, Monolit, остатки, прайс, ДЗ, матрицы и маршруты</small><p id="salesImportStatus" role="status"></p>' +
    (s.lastImport ? '<button onclick="undoImport()">Отменить последний импорт</button>' : '') + salesImportLogUI() +
    '<details><summary>Форматы таблиц</summary><p>Клиенты: Название;Адрес;ИП. Можно добавить столбец KPI ID и столбец День для недельного маршрута (Пн–Вс). Матрица: Матрица;Группа;SKU;Условие. Таблицы принимаются в CSV и Excel.</p></details></section>' + shortcutPanel();
}

function tableCandidates(rows,name) {
  const header=rows[0]?.map(v=>String(v??'').toLowerCase().trim())||[], candidates=[];
  if(header.includes('sku')&&(header.includes('матрица')||header.includes('matrix')))
    candidates.push({type:'Матрица FIT',load:()=>importReferenceMatrix(rows,name)});
  if(header.includes('название')&&header.includes('адрес'))
    candidates.push({type:'Клиенты',load:()=>importClientTable(rows)});
  return candidates;
}

async function importCandidate(candidates) {
  let index=0;
  if(candidates.length>1){
    const answer=prompt('Найдено несколько таблиц. Укажите номер для импорта:\n'+candidates.map((c,i)=>(i+1)+'. '+c.type+(c.sheet?' · '+c.sheet:'')).join('\n'),'');
    if(answer===null)return salesImportFeedback('Импорт отменён');
    index=Number(answer)-1;
    if(!Number.isInteger(index)||!candidates[index])throw Error('Тип документа не выбран');
  }
  const result=await candidates[index].load();
  return typeof result==='string'?salesImportFeedback(result):result;
}

function sniffTable(rows,name) {
  const candidates=tableCandidates(rows,name);
  return candidates.length?importCandidate(candidates):null;
}

async function importDocument(file, debtOnly = false) {
  if(file.size>25*1024*1024 && file.size<=100*1024*1024 && file.slice && /^\s*\{/.test(await file.slice(0,512).text()))return restoreMix(file);
  const bytes = new Uint8Array(await checkedBytes(file));
  const prefix = new TextDecoder().decode(bytes.slice(0, 1024));
  const name = file.name || "Отчёт";
  if (/^\s*%PDF-/.test(prefix.replace(/^﻿/, ""))) {
    const lines = await pricePdfLines(bytes);
    if (parsePricePDF(lines)) return savePricePDF(lines,name);
    return loadStock(file, lines);
  }
  if ((bytes[0] === 80 && bytes[1] === 75 && bytes[2] === 3 && bytes[3] === 4) ||
      (bytes[0] === 208 && bytes[1] === 207 && bytes[2] === 17 && bytes[3] === 224)) {
    const x = await import("../vendor/xlsx.mjs"), book = x.read(bytes, {type: "array"});
    const candidates=[];
    if (!debtOnly && ["Sheet1","Sheet2","Sheet3","Sheet4","Sheet5"].every(key => book.Sheets[key])) {
      const kpiHeader=Object.entries(book.Sheets.Sheet1).some(([addr,cell])=>/^C\d+$/.test(addr)&&String(cell.v).trim().toLowerCase()==='kpi');
      if(kpiHeader)candidates.push({type:'Детализация KPI',load:()=>loadDetail(file,{book,bytes})});
    }
    for (const key of book.SheetNames) {
      const sheet = book.Sheets[key], range = sheet["!ref"] && x.utils.decode_range(sheet["!ref"]);
      if (!range || range.e.r > 10000 || range.e.c > 40) continue;
      const rows = x.utils.sheet_to_json(sheet,{header:1,defval:"",blankrows:false,raw:false});
      if (rows.slice(0,10).some(row => /дебиторская задолженность по накладным/i.test(row.join(" ")))) {
        candidates.push({type:"Выписка ДЗ",sheet:key,load:async()=>{
        const report = parseDebt(x.utils.sheet_to_json(sheet,{header:1,defval:"",blankrows:false}));
        if (!contentSame(s.debtReport || null,report)) {
          const lastImport = await stashImportUndo(importUndoState(["debtReport","salesImportLog"]));
          if (!commitState({...s, debtReport:report, lastImport, salesImportLog:appendImportLog("Выписка ДЗ",report.date,report.items.length,name)})) throw Error("Выписка не сохранена");
        }
        go(16);
        return salesImportFeedback("Выписка ДЗ · накладных "+report.items.length);
        }});
      }
      if (debtOnly) continue;
      const priceRows = parsePriceTable(rows);
      if (priceRows)candidates.push({type:"Прайс",sheet:key,load:()=>savePriceRows(priceRows,name)});
      candidates.push(...tableCandidates(rows,name).map(c=>({...c,sheet:key})));
    }
    if(candidates.length)return importCandidate(candidates);
    if (debtOnly) throw Error("В Excel не найдена выписка ДЗ по накладным");
    throw Error("Не найдены листы детализации, таблица клиентов или матрица FIT");
  }
  const text = decodeReportText(bytes);
  if (/^\s*\{/.test(text)) {
    const json=JSON.parse(text);
    if(Array.isArray(json.kpi)&&Array.isArray(json.clients)&&Array.isArray(json.tasks))return restoreMix(file);
    if(json.type==='mix-fit-photos-v1')return fitPhotosImport(file);
    throw Error('Неподдерживаемый документ JSON');
  }
  if (/<(?:html|table)\b/i.test(text)) return monoLoad(text);
  if (shortcutCandidate(text)) return importShortcut(true, text);
  const lines = text.split(/\r?\n/);
  if (parseStock(lines).length) return loadStock(file,lines);
  if (text.includes(";") || text.includes("\t") || text.includes(",")) {
    const table = readDelimited(text), result = sniffTable(table,name);
    if (result !== null) return salesImportFeedback(await result);
    if (table.every(row=>row.length>=2 && row.length<=3 && row[0])) {
      if(confirm('Таблица без заголовков. Импортировать как клиентскую базу (название, адрес, ИП)?'))return salesImportFeedback(await importClientTable(table,true));
      return salesImportFeedback('Импорт таблицы отменён');
    }
  }
  throw Error("Не удалось определить тип файла");
}

function importSelected(file) {
  const execute = async () => {
    try {
      salesImportFeedback("Читаю отчёт…");
      return await importDocument(file);
    } catch (e) {
      const message = "Ошибка: " + e.message;
      if (!$("salesImportStatus") && !$("stockstatus") && !$("detailstatus") && !$("shortcutAutoStatus")) alert(message);
      salesImportFeedback(message);
    }
  };
  pendingFileImport = pendingFileImport.then(execute,execute);
  return pendingFileImport;
}

function contextualPaste(e) {
  const file = Array.from(e.clipboardData.files || [])[0];
  const text = e.clipboardData.getData("text/plain");
  if (!file && !text) return;
  e.preventDefault();
  return file ? importSelected(file) : importText(text);
}

function importText(text) {
  if (/<(?:html|table)\b/i.test(text)) return monoLoad(text);
  return importSelected(
    new File([text], "Вставленный текст.txt", { type: "text/plain" }),
  );
}

async function contextualClipboard() {
  try {
    const text = await navigator.clipboard.readText();
    if (text.trim()) return importText(text);
  } catch {}
  try {
    for (const item of await navigator.clipboard.read()) {
      for (const type of item.types) {
        if (!/pdf|sheet|excel|text\//.test(type)) continue;
        const blob = await item.getType(type);
        return importSelected(new File([blob], "Буфер", { type }));
      }
    }
    throw Error();
  } catch {
    alert(
      "Вставьте содержимое в поле или выберите файл: Safari ограничивает доступ к буферу.",
    );
  }
}

async function acceptDetail(report) {
  const undo=importUndoState();
  const month = periodMonth(report.period),
    now = report.importedAt;
  const previous =
    month === s.activeMonth ? s.detail : s.monthArchives?.[month]?.detail;
  const ledger = structuredClone(s.reportMonths || {}),
    entry = ledger[month] || { versions: [], receipts: [] };
  const same = entry.versions.find((v) => v.dataHash === report.dataHash);
  const legacySame =
    previous &&
    !previous.dataHash &&
    contentSame(
      {
        kpi: previous.kpi,
        shops: previous.shops,
        fit: previous.fit,
        visits: previous.visits,
        km: previous.km,
      },
      {
        kpi: report.kpi,
        shops: report.shops,
        fit: report.fit,
        visits: report.visits,
        km: report.km,
      },
    );
  const duplicate = !!same || previous?.dataHash === report.dataHash;
  if (!duplicate && !report.dataAsOf) report.dataAsOf=reportDate(report);
  const kind = duplicate
    ? "Повторный отчёт"
    : !previous
      ? "Новый месяц"
      : report.dataAsOf &&
          previous.dataAsOf &&
          report.dataAsOf < previous.dataAsOf
        ? "Потенциально устаревший"
        : "Обновлённый отчёт";
  const receipt = {
    at: now,
    name: report.name,
    sourceHash: report.sourceHash,
    dataHash: report.dataHash,
    kind,
    accepted: duplicate,
  };
  entry.receipts.push(receipt);
  if (!duplicate && kind === "Потенциально устаревший") {
    receipt.accepted=false;
    ledger[month]=entry;
    if(!commitState({...s,reportMonths:ledger})) throw Error("История не сохранена");
    detailMessage("Более ранняя дата отчёта. Получение записано, актуальная детализация сохранена.");
    return;
  }
  if (!duplicate && previous) {
    const chronology = report.dataAsOf && previous.dataAsOf;
    if (
      (!chronology || report.dataAsOf <= previous.dataAsOf) &&
      !confirm(
        kind +
          " за " +
          report.period +
          ". " +
          (!chronology
            ? "Хронология по содержимому неоднозначна."
            : "Дата данных не новее сохранённой.") +
          " Снижение может быть возвратом или корректировкой. Применить этот отчёт?",
      )
    ) {
      receipt.accepted = false;
      ledger[month] = entry;
      if (!commitState({ ...s, reportMonths: ledger }))
        throw Error("История не сохранена");
      detailMessage(
        "Отчёт сохранён в журнале получения; актуальные данные не заменены.",
      );
      return;
    }
  }
  if (duplicate) {
    ledger[month] = entry;
    if (!commitState({ ...s, reportMonths: ledger }))
      throw Error("История не сохранена");
    detailMessage(
      "Повторный отчёт уже загружен: данные не изменились. Получение записано; фактическая дата изменения сохранена.",
    );
    return;
  }
  report.changedAt = now;
  report.changes = reportDiff(await detailPayload(previous), report);
  report.changeCount = report.changes.length;
  await storeDetailPayload(report);
  if (typeof indexedDB !== "undefined") {
    delete report.sheetData;
    report.sheetRef = report.dataHash;
    report.changes = report.changes.slice(0, 300);
  }
  entry.versions.push({
    dataHash: report.dataHash,
    sourceHash: report.sourceHash,
    at: now,
  });
  entry.changedAt = now;
  receipt.accepted = true;
  ledger[month] = entry;
  const next = {
    ...s,
    reportMonths: ledger,
    salesImportLog:appendImportLog("Детализация KPI",report.dataAsOf,report.shops.length,report.name,report.changeCount),
    lastImport:await stashImportUndo(undo),
    kpiSnapshots:{...s.kpiSnapshots,[month]:{...s.kpiSnapshots?.[month],[report.dataAsOf]:structuredClone(report.kpi)}},
    detailHistory: [
      ...(s.detailHistory || []),
      ...(previous ? [previous] : []),
    ],
  };
  if (month !== s.activeMonth) {
    next.monthArchives = {
      ...s.monthArchives,
      [month]: {
        ...(s.monthArchives?.[month] || {
          month,
          pay: structuredClone(initial.pay),
          sales: [],
          visits: [],
          travels: [],
          monolit: {},
        }),
        kpi: report.kpi,
        detail: report,
      },
    };
  } else {
    next.detailPrevious = previous || null;
    next.detail = report;
    next.kpi = report.kpi;
    next.forecastDate = report.dataAsOf;
  }
  if (!commitState(next))
    throw Error("Импорт не сохранён. Предыдущие данные оставлены.");
  detailMessage(
    month === s.activeMonth
      ? "Обработано: все листы · " + kind + " · период " + report.period
      : "Отчёт за " +
          report.period +
          " сохранён в архив. Текущие KPI не изменены.",
  );
}

function importUndoState(keys = ['detail','detailPrevious','detailHistory','kpi','monthArchives','reportMonths','kpiSnapshots','monolit','monoIncluded','shipmentStatus','forecastDate','salesImportLog']){return Object.fromEntries(keys.map(k=>[k,structuredClone(s[k]??null)]));}

async function stashImportUndo(undo){if(typeof indexedDB==='undefined')return undo;const raw=JSON.stringify(undo),hash=await sha256(raw),db=await docDB();try{await new Promise((ok,no)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').add({name:'undo-'+hash+'.json',type:'import-undo:'+hash,date:new Date().toISOString(),mime:'application/json',bytes:new TextEncoder().encode(raw).buffer});tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}finally{db.close();}return {document:hash};}

async function undoImport(){if(!s.lastImport)return alert('Нет импорта для отмены');if(!confirm('Отменить последний импорт? Заметки сохранятся.'))return;try{let previous=s.lastImport;if(previous.document){const row=(await storedDocuments()).find(r=>r.type==='import-undo:'+previous.document);if(!row)throw Error('Нет снимка отмены');const text=await row.file.text();if(await sha256(text)!==previous.document)throw Error('Снимок отмены повреждён');previous=JSON.parse(text);}const next={...s};const keys=[...Object.keys(importUndoState()),'clients','weekRoute','stockReport','stockPrevious','stockHistory','priceBook','referenceMatrix','debtReport'];for(const[k,v]of Object.entries(previous)){if(!keys.includes(k))throw Error('Некорректный снимок');if(v===null)delete next[k];else next[k]=v;}delete next.lastImport;if(commitState(validateMix(next)))render();}catch(e){alert('Отмена не выполнена: '+e.message);}}
