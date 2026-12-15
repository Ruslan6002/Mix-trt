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
    const next={...s,reportMonths:ledger};
    if(month===s.activeMonth && previous?.dataHash===report.dataHash)freezeMorning(next,new Date().toLocaleDateString('sv-SE'));
    if (!commitState(next))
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
    freezeMorning(next,new Date().toLocaleDateString('sv-SE'));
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

function importUndoState(keys = ['morningPlans','detail','detailPrevious','detailHistory','kpi','monthArchives','reportMonths','kpiSnapshots','monolit','monoIncluded','shipmentStatus','forecastDate','salesImportLog']){return Object.fromEntries(keys.map(k=>[k,structuredClone(s[k]??null)]));}

async function stashImportUndo(undo){if(typeof indexedDB==='undefined')return undo;const raw=JSON.stringify(undo),hash=await sha256(raw),db=await docDB();try{await new Promise((ok,no)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').add({name:'undo-'+hash+'.json',type:'import-undo:'+hash,date:new Date().toISOString(),mime:'application/json',bytes:new TextEncoder().encode(raw).buffer});tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}finally{db.close();}return {document:hash};}

async function undoImport(){if(!s.lastImport)return alert('Нет импорта для отмены');if(!confirm('Отменить последний импорт? Заметки сохранятся.'))return;try{let previous=s.lastImport;if(previous.document){const row=(await storedDocuments()).find(r=>r.type==='import-undo:'+previous.document);if(!row)throw Error('Нет снимка отмены');const text=await row.file.text();if(await sha256(text)!==previous.document)throw Error('Снимок отмены повреждён');previous=JSON.parse(text);}const next={...s};const keys=[...Object.keys(importUndoState()),'clients','clientSourceDate','weekRoute','stockReport','stockPrevious','stockHistory','priceBook','referenceMatrix','debtReport'];for(const[k,v]of Object.entries(previous)){if(!keys.includes(k))throw Error('Некорректный снимок');if(v===null)delete next[k];else next[k]=v;}delete next.lastImport;if(commitState(validateMix(next)))render();}catch(e){alert('Отмена не выполнена: '+e.message);}}

function detailMetrics(goal, days) {
  let d = s.detail,
    p = s.detailPrevious;
  return d.kpi
    .map((k) => {
      let old =
          d.period && p?.period === d.period
            ? p.kpi.find((x) => x.name === k.name)
            : null,
        left = Math.max(0, (k.plan * goal) / 100 - k.fact),
        pct = k.plan ? (k.fact / k.plan) * 100 : 0,
        tone =
          pct >= goal ? "#66d5ac" : pct >= goal * 0.9 ? "#f4c36b" : "#ff929b";
      return (
        '<section class="kpi" style="--tone:' +
        tone +
        '"><div class="stocktop"><b>' +
        esc(k.name) +
        "</b><small>" +
        (left === 0 ? "Цель закрыта" : "В работе") +
        "</small></div><h2>" +
        fmt(pct) +
        '%</h2><progress max="' +
        goal +
        '" value="' +
        Math.min(goal, pct) +
        '"></progress><div class="stocktop"><small>Факт: ' +
        fmt(k.fact) +
        " л</small><small>План 100%: " +
        fmt(k.plan) +
        ' л</small></div><div class="grid detailnumbers"><div><small>До ' +
        goal +
        "%</small><strong>" +
        fmt(left) +
        " л</strong></div><div><small>В день</small><strong>" +
        (days ? fmt(left / days) + " л" : left ? "Нет рабочих дней" : "0 л") +
        "</strong></div></div>" +
        (days > 0 && k.name.toLowerCase().includes("flash")
          ? '<div class="detailpack">' +
            (categoryUnits(k.name, left, days)?.packs ?? "Выберите SKU") +
            " уп. выбранного SKU в день</div>"
          : "") +
        (old
          ? "<small>К предыдущему отчёту: " +
            (k.fact >= old.fact ? "+" : "") +
            fmt(k.fact - old.fact) +
            " л</small>"
          : "") +
        "</section>"
      );
    })
    .join("");
}

function shopRows(q) {
  let rows = s.detail.shops.filter(
    (t) =>
      t.name.toLowerCase().includes(q.toLowerCase()) &&
      (!detailOnly || t.missing.length) &&
      (detailGroup === "Все" || t.missing.includes(detailGroup)),
  );
  return (
    "<p><small>Точек: " +
    rows.length +
    "</small></p>" +
    rows
      .map(
        (t) =>
          '<section class="stockitem"><b>' +
          esc(t.name) +
          '</b><div class="stockchips">' +
          (t.missing
            .map((n) => '<span class="missingchip">' + esc(n) + "</span>")
            .join("") || "<small>Все группы закрыты</small>") +
          "</div></section>",
      )
      .join("")
  );
}

function detailShops(q) {
  $("dshops").innerHTML = shopRows(q);
}

function detailPaste(e) {
  return contextualPaste(e);
}

async function detailClipboard() {
  return contextualClipboard();
}

function readDelimited(text) {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  text = text.replace(/^\uFEFF/, "");
  const header=text.split(/\r?\n/,1)[0];
  const delimiter=header.includes(";")?";":header.includes("\t")?"\t":",";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === delimiter || c === "\n" || c === "\r")) {
      row.push(cell.trim());
      cell = "";
      if (c !== delimiter) {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (c === "\r" && text[i + 1] === "\n") i++;
      }
    } else cell += c;
  }
  if (quoted) throw Error("Незакрытая кавычка в CSV");
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function parseClientsCSV(text) {
  const rows = readDelimited(text);
  const data = rows.filter((r) => !/^название$/i.test(r[0]));
  if (
    !data.length ||
    data.length > 10000 ||
    data.some((r) => r.length < 2 || r.length > 3 || !r[0])
  )
    throw Error("Ожидается CSV: название; адрес; ИП (до 10 000 строк)");
  return data.map(([a, address, ip]) => ({
    a,
    b: address + (ip ? " · " + ip : ""),
  }));
}

async function importClientTable(table, headerless = false) {
  if (!table.length || table.length > 10001) throw Error("Ожидается до 10 000 строк CSV");
  const header = headerless ? ["название","адрес","ип"] : table[0].map(v => String(v).trim().toLowerCase());
  const data = headerless ? table : table.slice(1);
  const nameCol = header.indexOf("название"), addressCol = header.indexOf("адрес"),
    dayCol = header.indexOf("день"), ipCol = header.indexOf("ип"), idCol = header.indexOf("kpi id");
  if (!data.length || nameCol < 0 || addressCol < 0 || data.some(r => !r[nameCol]?.trim() || r.length < 2 || r.length > header.length))
    throw Error("Проверьте таблицу клиентов: Название;Адрес;ИП");
  const clients = s.clients.map(c => ({...c})), days = {};
  const key = row => row.a.trim().toLowerCase() + "\u001f" + row.b.trim().toLowerCase();
  const byKey = new Map();
  for(const c of clients)byKey.set(key(c),byKey.has(key(c))?null:c);
  for (const row of data) {
    const a = row[nameCol].trim(), b = (row[addressCol] || "").trim() + (row[ipCol]?.trim() ? " · " + row[ipCol].trim() : ""),
      id = String(row[idCol] || "").trim(), candidate = {a,b};
    if(byKey.has(key(candidate)) && !byKey.get(key(candidate)))throw Error("Неоднозначная точка в базе: "+a+" · "+b);
    let client = byKey.get(key(candidate));
    if (client?.id && id && String(client.id) !== id) throw Error("Для одной точки указаны разные KPI ID");
    if (id && clients.some(c => String(c.id) === id && key(c) !== key(candidate))) throw Error("KPI ID относится к разным точкам");
    if (!client) {
      client = {...candidate,date:new Date().toLocaleDateString("ru-RU")};
      clients.push(client); byKey.set(key(client),client);
    }
    if (id) client.id = id;
    if (dayCol >= 0) {
      const week = ["вс","пн","вт","ср","чт","пт","сб"];
      const full = ["воскресенье","понедельник","вторник","среда","четверг","пятница","суббота"];
      const value = String(row[dayCol] || "").toLowerCase().trim(), day = full.includes(value) ? full.indexOf(value) : week.indexOf(value);
      if (day < 0) throw Error("Укажите день недели, например Пн");
      const route = days[day] ||= [];
      if (!route.some(r => r.name === a && r.address === b)) route.push({name:a,address:b,...(client.id ? {id:client.id} : {})});
    }
  }
  const type = dayCol >= 0 ? "Клиенты и маршрут" : "Клиенты";
  const weekRoute = {...s.weekRoute,...days};
  if (contentSame(s.clients, clients) && Object.keys(days).every(day => contentSame(s.weekRoute?.[day],days[day])))
    return type + ": этот список уже загружен";
  if (Object.keys(days).some(day => s.weekRoute?.[day]?.length && !contentSame(s.weekRoute[day],days[day])) &&
      !confirm("Заменить недельный маршрут только для дней из файла?")) return "Замена маршрута отменена";
  const undoKeys = ["clients","salesImportLog","clientSourceDate",...(dayCol >= 0 ? ["weekRoute"] : [])];
  const lastImport = await stashImportUndo(importUndoState(undoKeys));
  if (!commitState({...s,clients,clientSourceDate:null,...(dayCol >= 0 ? {weekRoute} : {}),lastImport,
      salesImportLog:appendImportLog(type,"",data.length)})) throw Error("Клиентская база не сохранена");
  render();
  return type + " · обработано строк: " + data.length;
}

async function importClients() {
  const file = $("clientfile")?.files[0];
  if (!file) return alert("Выберите файл");
  return importSelected(file);
}

function safeReportHTML(value) {
  return String(value)
    .replace(/<!--[^]*?-->/g, "")
    .replace(/<(script|style)[^>]*>[^]*?<\/\1\s*>/gi, "")
    .replace(/<[^>]*>/g, (tag) => {
      const m = tag.match(/^<\s*(\/?)\s*([a-z][\w:-]*)/i);
      if (
        !m ||
        ![
          "html",
          "head",
          "body",
          "title",
          "table",
          "thead",
          "tbody",
          "tfoot",
          "tr",
          "td",
          "th",
          "caption",
          "span",
          "div",
          "p",
          "br",
          "b",
          "i",
          "strong",
          "small",
        ].includes(m[2].toLowerCase())
      )
        return "";
      const id = tag.match(/\bid\s*=\s*(?:"([\w:-]+)"|'([\w:-]+)'|([\w:-]+))/i);
      return (
        "<" +
        m[1] +
        m[2].toLowerCase() +
        (id && !m[1] ? ' id="' + (id[1] || id[2] || id[3]) + '"' : "") +
        ">"
      );
    });
}

async function checkedBytes(file, limit = 25 * 1024 * 1024) {
  if (file.size > limit) throw Error("Слишком большой файл");
  const bytes = await file.arrayBuffer();
  if (!bytes.byteLength) throw Error("Пустой файл");
  if (bytes.byteLength > limit) throw Error("Слишком большой файл");
  return bytes;
}

async function loadMonolitFile(file) {
  try {
    const bytes = await checkedBytes(file);
    let prefix = new TextDecoder().decode(bytes.slice(0, 512)),
      encoding = /charset\s*=\s*["']?windows-1251/i.test(prefix)
        ? "windows-1251"
        : "utf-8";
    await monoLoad(decodeReportText(new Uint8Array(bytes)));
  } catch (e) {
    alert("Ошибка: " + e.message);
  }
}

function decodeShortcut(value) {
  let text = String(value || "").trim();
  if (!text) throw Error("Буфер пуст");
  if (text.length > 36 * 1024 * 1024) throw Error("Слишком большой отчёт");
  if (/<(?:html|table)\b/i.test(text) && /Table2/i.test(text))
    return { bytes: new TextEncoder().encode(text), pdf: false, excel: false };
  text = text.replace(/^data:[^,]*;base64\s*,/i, "").replace(/\s/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 === 1)
    throw Error("Некорректный Base64");
  let raw = atob(text),
    bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  return {
    bytes,
    pdf: /^(?:\uFEFF|\xef\xbb\xbf)?\s*%PDF-/.test(raw.slice(0, 1024)),
    excel: raw.startsWith("PK\x03\x04") || raw.startsWith("\xd0\xcf\x11\xe0"),
  };
}

function shortcutCandidate(t) {
  const text = String(t || "").trim();
  if (/<(?:html|table)\b/i.test(text)) return true;
  try {
    const x = decodeShortcut(text);
    return (
      x.pdf || x.excel || /<(?:html|table)\b/i.test(decodeReportText(x.bytes))
    );
  } catch {
    return false;
  }
}

function normalizedWorkbook(book, x) {
  let count = 0;
  return book.SheetNames.slice()
    .sort()
    .map((name) => ({
      name,
      cells: Object.entries(book.Sheets[name])
        .filter(([a, c]) => /^[A-Z]+\d+$/.test(a) && c.v != null && c.v !== "")
        .map(([a, c]) => {
          if (++count > 500000) throw Error("Слишком большой отчёт");
          const pos = x.utils.decode_cell(a);
          if (pos.r > 20000 || pos.c > 500) throw Error("Слишком большой лист");
          return [
            a,
            typeof c.v === "string"
              ? c.v.normalize("NFC").replace(/\r\n/g, "\n").trim()
              : c.v,
          ];
        })
        .sort((a, b) => a[0].localeCompare(b[0])),
    }));
}

function workbookAsOf(w, x, period) {
  // Only an explicitly labelled report cutoff is chronology evidence. Visit dates are not.
  const candidates = [];
  for (const sheet of Object.values(w.Sheets))
    for (const [address, c] of Object.entries(sheet)) {
      if (!/^[A-Z]+\d+$/.test(address) || typeof c.v !== "string") continue;
      const m = c.v.match(
        /(?:данные\s+на|по\s+состоянию\s+на|дата\s+(?:отч[её]та|актуальности))\s*:?\s*(\d{2})\.(\d{2})\.(20\d{2})/i,
      );
      if (m) {
        const date = `${m[3]}-${m[2]}-${m[1]}`;
        if (validDate(date)) candidates.push(date);
      }
    }
  return [...new Set(candidates)].length === 1 ? candidates[0] : null;
}

function reportDiff(old, r) {
  if (!old) return [];
  const rows = [];
  const add = (label, a, b, unit = "") => {
    if (a !== b)
      rows.push({
        label,
        before: a ?? null,
        after: b ?? null,
        delta: typeof a === "number" && typeof b === "number" ? b - a : null,
        unit,
      });
  };
  for (const k of r.kpi) {
    const p = old.kpi.find((x) => x.name === k.name);
    if (!p) continue;
    add(k.name + " · факт", p.fact, k.fact, "л");
    add(k.name + " · план", p.plan, k.plan, "л");
    if (p.plan && k.plan)
      add(
        k.name + " · выполнение",
        (p.fact / p.plan) * 100,
        (k.fact / k.plan) * 100,
        "п.п.",
      );
    if (p.fact && p.fact !== k.fact)
      rows.push({
        label: k.name + " · изменение факта",
        before: null,
        after: null,
        delta: ((k.fact - p.fact) / Math.abs(p.fact)) * 100,
        unit: "%",
      });
  }
  add("Визиты · факт", old.visits?.fact, r.visits?.fact);
  add("Визиты · план", old.visits?.plan, r.visits?.plan);
  add("Пробег", old.km, r.km, "км");
  for (const f of r.fit) {
    const p = old.fit.find((x) => x.id === f.id);
    if (!p) continue;
    for (const k of ["beer", "non"])
      if (typeof f[k] === "number" && typeof p[k] === "number")
        add(f.name + " · FIT " + k, p[k] * 100, f[k] * 100, "п.п.");
  }
  // This captures every available numeric SKU, visit and other cell, including sheets not rendered by the old UI.
  if (old.sheetData && r.sheetData) {
    const previous = new Map(
      old.sheetData.map((sh) => [sh.name, new Map(sh.cells)]),
    );
    for (const sh of r.sheetData) {
      const p = previous.get(sh.name) || new Map(),
        n = new Map(sh.cells);
      for (const addr of new Set([...p.keys(), ...n.keys()]))
        if (p.get(addr) !== n.get(addr))
          rows.push({
            label: sh.name + "!" + addr,
            before: p.get(addr) ?? null,
            after: n.get(addr) ?? null,
            delta:
              typeof p.get(addr) === "number" && typeof n.get(addr) === "number"
                ? n.get(addr) - p.get(addr)
                : null,
            unit: "исходная единица",
          });
    }
  }
  return rows;
}

async function detailPayload(report) {
  if (
    !report ||
    report.sheetData ||
    !report.sheetRef ||
    typeof indexedDB === "undefined"
  )
    return report;
  const rows = await storedDocuments(),
    row = rows.find((x) => x.type === "kpi-normalized:" + report.sheetRef);
  if (!row)
    throw Error(
      "Не найден полный снимок предыдущего отчёта. Восстановите документы из внешней копии.",
    );
  return JSON.parse(await row.file.text());
}

async function ensureReportPayloads(state, incoming) {
  const reports = [
      state.detail,
      state.detailPrevious,
      ...(state.detailHistory || []),
      ...Object.values(state.monthArchives || {}).map((a) => a.detail),
    ].filter((r) => r?.sheetRef),
    refs = [...new Set(reports.map((r) => r.sheetRef))];
  if (!refs.length) return;
  const current = await storedDocuments();
  for (const hash of refs) {
    const row = [...incoming, ...current].find(
      (r) => r.type === "kpi-normalized:" + hash,
    );
    if (!row) throw Error("В копии нет полного снимка KPI " + hash.slice(0, 8));
    const r = JSON.parse(await row.file.text());
    if ((await sha256(JSON.stringify(r.sheetData))) !== hash)
      throw Error("Повреждён полный снимок KPI");
  }
}

async function storeDetailPayload(report) {
  if (typeof indexedDB === "undefined") return;
  const type = "kpi-normalized:" + report.dataHash,
    rows = await storedDocuments();
  if (rows.some((r) => r.type === type)) return;
  const bytes = new TextEncoder().encode(JSON.stringify(report)),
    db = await docDB();
  try {
    await new Promise((ok, no) => {
      const tx = db.transaction("files", "readwrite");
      tx.objectStore("files").add({
        name: "kpi-" + report.dataHash + ".json",
        type,
        date: report.importedAt,
        mime: "application/json",
        bytes: bytes.buffer,
      });
      tx.oncomplete = ok;
      tx.onerror = () => no(tx.error);
      tx.onabort = () => no(tx.error);
    });
  } finally {
    db.close();
  }
}

function detailMessage(text) {
  render();
  return salesImportFeedback(text);
}

function reportHistoryUI() {
  return (
    "<section><details><summary>История детализаций и изменений</summary>" +
    Object.entries(s.reportMonths || {})
      .sort()
      .reverse()
      .map(([m, e]) => {
        const r = m === s.activeMonth ? s.detail : s.monthArchives?.[m]?.detail;
        return (
          "<details><summary>" +
          esc(m) +
          " · версий " +
          e.versions.length +
          " · получений " +
          e.receipts.length +
          "</summary><p>Последнее получение: " +
          esc(e.receipts.at(-1)?.at) +
          "<br>Фактическое изменение: " +
          esc(e.changedAt || r?.importedAt || "нет данных") +
          "</p>" +
          e.receipts
            .slice(-15)
            .reverse()
            .map(
              (x) =>
                "<p>" +
                esc(x.at) +
                " · " +
                esc(x.name) +
                " · " +
                esc(x.kind) +
                (x.accepted ? "" : " · не применён") +
                "</p>",
            )
            .join("") +
          "<details><summary>Сравнение с предыдущей версией · " +
          (r?.changes?.length || 0) +
          "</summary>" +
          (r?.changes || [])
            .slice(0, 300)
            .map(
              (x) =>
                "<p>" +
                esc(x.label) +
                ": " +
                esc(x.before) +
                " → " +
                esc(x.after) +
                (x.delta !== null
                  ? " · " + fmt(x.delta) + " " + esc(x.unit)
                  : "") +
                "</p>",
            )
            .join("") +
          ((r?.changeCount || r?.changes?.length || 0) > 300
            ? "<p>На экране первые 300 строк; полное сравнение в документе kpi-*.json и внешней копии.</p>"
            : "") +
          "</details></details>"
        );
      })
      .join("") +
    "<small>Контрольные суммы SHA-256: байты файла и значения всех листов. Время получения не доказывает дату данных. Порог 1 л на SKU не подтверждён и не применяется.</small></details></section>"
  );
}

function reportDate(report){
 if(report.dataAsOf)return report.dataAsOf;
 const m=String(report.name).match(/(20\d{2})(\d{2})(\d{2})/),named=m?`${m[1]}-${m[2]}-${m[3]}`:null;
 const today=new Date().toLocaleDateString('sv-SE'),month=periodMonth(report.period),candidate=validDate(named)&&named.startsWith(month)?named:today.startsWith(month)?today:month+'-01';
 if(!confirm('Подтвердите дату снимка KPI: '+candidate+'. При неверной дате нажмите Отмена для ввода.')){const answer=prompt('Дата снимка KPI, ГГГГ-ММ-ДД',candidate);if(!validDate(answer)||!answer.startsWith(month))throw Error('Дата снимка не подтверждена');return answer;}return candidate;
}
