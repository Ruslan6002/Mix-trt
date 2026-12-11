const APP_VERSION = "0.13.5-stable";
const productCache = new Map();
const initial = {
  kpi: ["BEER", "Flash", "CSD", "Lipton"].map((name) => ({
    name,
    fact: 0,
    plan: 0,
  })),
  tasks: [],
  sales: [],
  clients: [],
  stock: [],
  pay: { base: 0, bonus: 0, ho: 0, km: 0, norm: 0, price: 0, amort: 0 },
};
let s,
  persistedRaw = null,
  storageProblem = "";
try {
  let raw = localStorage.getItem("mix-v1");
  persistedRaw = raw;
  s = raw ? validateMix(JSON.parse(raw)) : structuredClone(initial);
} catch (e) {
  s = structuredClone(initial);
  storageProblem =
    "Не удалось прочитать сохранённые данные. Исходная запись сохранена. Восстановите корректную резервную копию в разделе Ещё.";
}
function readUI() {
  try {
    return JSON.parse(sessionStorage.getItem("mix-ui") || "{}") || {};
  } catch {
    return {};
  }
}
const restoredUI = readUI();
let tab =
  Number.isInteger(restoredUI.tab) &&
  restoredUI.tab >= 0 &&
  restoredUI.tab <= 15
    ? restoredUI.tab
    : 0;
if(tab===5) tab=9;
const tabs = [
  "Главная",
  "Задачи",
  "Продажи",
  "Клиенты",
  "Склад",
  "",
  "Документы",
  "Детализация",
  "ChatGPT",
  "Ещё",
  "Маршрут",
  "Прайс",
  "FIT", "Архив отчётов", "Настройки iPhone", "Резервная копия", "Выписка ДЗ",
];
const $ = (id) => document.getElementById(id),
  esc = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  fmt = (x) => Number(x).toLocaleString("ru-RU", { maximumFractionDigits: 2 });
function save() {
  projectionCache=null;
  if (storageProblem) {
    alert(storageProblem);
    return false;
  }
  try {
    if (localStorage.getItem("mix-v1") !== persistedRaw) {
      alert(
        "Данные изменились в другой вкладке. Обновите страницу перед сохранением, чтобы не перезаписать новую версию данных.",
      );
      return false;
    }
    const raw = JSON.stringify(s);
    localStorage.setItem("mix-v1", raw);
    persistedRaw = raw;
    queueCheckpoint();
    return true;
  } catch {
    alert(
      "Не удалось сохранить данные: хранилище заполнено или недоступно. Экспортируйте резервную копию.",
    );
    return false;
  }
}
function go(i) {
  if(!Number.isInteger(i)||i<0||i>=tabs.length||i===5)i=9;
  rememberView();
  tab = i;
  render();
}

const paths = [
  '<path d="M3 10 12 3l9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
  '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="m8 12 2 2 5-5"/>',
  '<path d="M4 20V4m0 16h16M8 15l4-5 4 2 4-7"/>',
  '<circle cx="9" cy="8" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3m2-15a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 5"/>',
  '<path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
  '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 10h18m-5 5h2"/>',
  '<path d="M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h8"/>',
  '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',
  '<path d="M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4Z"/><path d="M8 11h8m-4-4v8"/>',
  '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
];
function ico(i) {
  return (
    '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    (i === 10
      ? '<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M7 5h9a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h9"/>'
      : i === 11 ? '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h2m4 0h2M8 18h2m4 0h2"/>' : i === 12 ? '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v18M4 9h16M4 15h16"/>' : paths[i] || paths[6]) +
    "</svg>"
  );
}
function shortcut(i, label) {
  return (
    '<button class="shortcut" onclick="go(' +
    i +
    ')">' +
    ico(i) +
    esc(label || tabs[i]) +
    "</button>"
  );
}


function manualKpiUI() {
  return '<details><summary>Ручной ввод KPI</summary>' + s.kpi.map((k,i) =>
    '<label>'+esc(k.name)+' · факт / план, л</label><div class="grid"><input type="number" min="0" id="f'+i+'" value="'+k.fact+'"><input type="number" min="0" id="p'+i+'" value="'+k.plan+'"></div>').join('') +
    '<button onclick="updateKpi()">Сохранить</button></details>';
}
var projectionCache=null;
function currentProjection(today) {
  if(projectionCache?.state===s && projectionCache.day===today)return projectionCache.value;
  const value=kpiProjection(s,today,routeRows);
  projectionCache={state:s,day:today,value};
  return value;
}
function compactHomeUI() {
  const today = new Date().toLocaleDateString('sv-SE');
  const projection = currentProjection(today);
  const percent = value => Number.isFinite(value) ? fmt(value)+'%' : '—';
  const valid = periodMonth(s.detail?.period) === today.slice(0,7);
  const cards = ['BEER','Flash','CSD','Lipton'].map(cat => {
    const item = projection?.items.find(k => k.cat === cat);
    const k = s.kpi.find(k => k.name === cat);
    const fact = valid ? s.detail.kpi.find(k => k.name===cat) : k;
    const current = fact?.plan ? 100*fact.fact/fact.plan : null;
    const older = valid && s.detailPrevious?.period===s.detail.period && s.detailPrevious.kpi?.find(k => k.name===cat);
    const delta = current!=null && older?.plan ? current-100*older.fact/older.plan : null;
    return '<article class="sales-kpi"><b>'+esc(cat==='CSD'?'CSD / Pepsi':cat)+'</b><small>Цель '+goalFor(cat)+'%</small><strong>'+percent(current)+'</strong><span>'+ (delta==null?'Нет истории':(delta>0?'+':'')+fmt(delta)+' п.п.')+'</span><footer>Завтра <b>'+percent(item?.next)+'</b><br>Конец месяца <b>'+percent(item?.end)+'</b><br>Нужно в день <b>'+forecastLit(item?.need)+'</b></footer></article>';
  }).join('');
  const stamp = valid ? s.detail.dataAsOf || "Дата неизвестна" : 'Ожидается отчёт за '+today.slice(0,7);
  return '<h2 class="pagehead">'+esc(new Date().toLocaleDateString('ru-RU',{day:'numeric',month:'long',weekday:'long'}))+'</h2><section class="sales-today"><div>Детализация <b>'+esc(stamp)+'</b></div><div>Склад <b>'+esc(s.stockReport?(s.stockReport.sourceDate||'Дата неизвестна'):'Нет отчёта')+'</b></div><button onclick="homeRoute()">Маршрут сегодня · '+routeRows(today).length+' ТТ →</button>'+freshnessUI()+'</section><div class="sales-kpis">'+cards+'</div><section><label for="quickReport"><b>Загрузить отчёт</b></label><input id="quickReport" type="file" onchange="if(this.files[0])importSelected(this.files[0])"><p id="salesImportStatus" role="status"></p><details class="home-fold"><summary>Изменения FIT</summary><div class="fold-body">'+fitChangeSummaryUI()+'</div></details><details class="home-fold"><summary>Другие способы импорта</summary><div class="fold-body">'+shortcut(6,'Файлы и буфер обмена')+'</div></details><div id="noticeList"></div></section>';
}

function render() {
  if (!flushInlineNote()) return;
  rolloverMonth();
  rememberView();
  $("nav").innerHTML = [0, 10, 7, 12, 9]
    .map(
      (i) =>
        '<button class="' +
        (tab === i || (i === 9 && ![0, 10, 7, 12].includes(tab))
          ? "active"
          : "") +
        '" onclick="go(' +
        i +
        ')" aria-label="' +
        tabs[i] +
        '">' +
        ico(i) +
        "<span>" +
        ({ 7: "KPI", 3: "Клиенты", 9: "Ещё" }[i] || tabs[i]) +
        "</span></button>",
    )
    .join("");
  let h = "";
  if (tab === 0) {
    h = compactHomeUI();
  } else if (tab === 2) {
    h = monoUI();
  } else if (tab === 11) {
    h = '<div class="pagehead">Прайс и калькулятор</div><button onclick="go(9)">← Инструменты</button>'+priceBookUI()+priceCalcUI();
  } else if (tab === 12) {
    h = '<div class="pagehead">FIT</div><button onclick="go(9)">← Инструменты</button>'+salesFitGuideUI();
  } else if (tab === 9) {
    h =
      '<div class="pagehead">Все инструменты</div><section><div class="menu">' +
      [4, 11, 16, 6, 2, 3, 1, 8, 13, 14, 15].map((i) => shortcut(i)).join("") +
      '</div></section>';
  } else if (tab === 16) {
    h = debtUI();
  } else if (tab === 14) {
    h=iosSettingsUI();setTimeout(checkPWA,0);
  } else if (tab === 15) {
    h=dataToolsUI()+'<section><h3>Данные</h3><button onclick="backup()">Экспорт резервной копии</button> <button onclick="restorePrevious()">Вернуть состояние до восстановления</button><label>Восстановить JSON</label><input type="file" accept=".json" onchange="if(this.files[0])restoreMix(this.files[0])"><p><small>Данные хранятся в этом браузере. Копия включает данные и сохранённые исходные документы.</small></p></section>';
  } else if (tab === 1) {
    h =
      '<section><h3>Новое поручение</h3><label>Задача</label><textarea id="task"></textarea><label>Торговая точка</label><select id="taskShop"><option value="">Общая задача</option>' +
      s.clients
        .map(
          (r, i) =>
            '<option value="' + i + '">' + esc(r.a + " · " + r.b) + "</option>",
        )
        .join("") +
      '</select><label>Супервайзер</label><input id="boss"><label>Срок</label><input type="date" id="due"><label>Приоритет</label><select id="priority"><option>Обычный</option><option>Высокий</option><option>Срочный</option></select><button onclick="addTask()">Добавить</button></section><section><h3>Реестр задач</h3>' +
      (s.tasks
        .map(
          (t, i) =>
            '<div class="task"><b>' +
            esc(t.name) +
            "</b><br><small>" +
            esc(t.boss) +
            " · " +
            esc(t.due || "Без срока") +
            " · " +
            esc(t.priority) +
            (t.done
              ? " · Выполнено"
              : t.due && t.due < new Date().toLocaleDateString("sv-SE")
                ? " · ПРОСРОЧЕНО"
                : "") +
            '</small><br><button onclick="toggle(' +
            i +
            ')">' +
            (t.done ? "Возобновить" : "Выполнено") +
            "</button> <button onclick=\"del('tasks'," +
            i +
            ')">Удалить</button></div>',
        )
        .join("") || "Пока нет задач") +
      "</section>";
  } else if (tab === 8) {
    h = chatUI();
  } else if (tab === 7) {
    h = kpiProjectionUI() + chartUI() + fitHistoryUI(s.chartMonth || localMonth()) + '<section><p id="detailstatus" role="status"></p>'+manualKpiUI()+'</section>'+reportHistoryUI()+'<button onclick="undoImport()">Отменить последний импорт</button>';
  } else if (tab === 4) {
    h = stockUI();
  } else if (tab === 6) {
    h = salesImportUI();
  } else if (tab === 13) {
    h = reportHistoryUI()+monthArchiveUI()+closeMonthUI()+
      '<section><details open><summary>Сохранить исходные документы</summary><label>Тип документа</label><select id="doctype"><option>Детализация KPI</option><option>Складские остатки</option><option>Клиентская база</option><option>Дневные продажи</option><option>Накладные</option></select><input type="file" id="docfile" multiple accept=".xlsx,.xls,.csv,.pdf,.txt,.html,.htm,image/*"><textarea id="pastezone" placeholder="Нажми сюда и выбери Вставить или Ctrl+V" onpaste="pasteDocs(event)" ondragover="event.preventDefault()" ondrop="dropDocs(event)"></textarea><button onclick="readClipboard()">Вставить из буфера</button> <button onclick="uploadDocs()">Сохранить файлы</button><button onclick="if($(\'docfile\').files[0])importSelected($(\'docfile\').files[0])">Распознать выбранный отчёт</button><p id="docstatus"></p><small>Файлы сохраняются на устройстве. Анализ складского PDF доступен в разделе Склад. Анализ KPI доступен в разделе Детализация.</small></details></section><section id="doclist">Загрузка списка…</section>';
    setTimeout(listDocs, 0);
  } else if (tab === 10) {
    h = routeUI();
  } else if (tab === 3) {
    h =
      clientEditIndex !== null && s.clients[clientEditIndex]
        ? clientSettings()
        : "<section><h3>Клиентская база · " +
          s.clients.length +
          ' ТТ</h3><label>Импорт списка (название; адрес; ИП)</label><input type="file" id="clientfile" accept=".csv,.txt"><button onclick="importClients()">Импортировать</button><input id="clientsearch" placeholder="Поиск точки" oninput="filterClients(this.value)"><label>Название</label><input id="a"><label>Адрес / ИП</label><input id="b"><button onclick="addRow(\'clients\')">Добавить</button></section><section id="clientlist">' +
          clientRows("") +
          "</section>";
  } else {
    let [key, title, a, b] = {
      2: ["sales", "Продажа", "Торговая точка", "Объём, л"],
      3: ["clients", "Клиент", "Название", "Адрес / заметка"],
      4: ["stock", "Остаток", "Товар", "Количество / единица"],
    }[tab];
    h =
      "<section><h3>" +
      title +
      "</h3><label>" +
      a +
      '</label><input id="a"><label>' +
      b +
      '</label><input id="b"><button onclick="addRow(\'' +
      key +
      "')\">Добавить</button></section><section>" +
      (s[key]
        .map(
          (r, i) =>
            '<div class="task"><b>' +
            esc(r.a) +
            "</b><br>" +
            esc(r.b) +
            "<br><small>" +
            esc(r.date) +
            "</small><br><button onclick=\"del('" +
            key +
            "'," +
            i +
            ')">Удалить</button></div>',
        )
        .join("") || "Нет записей") +
      "</section>";
  }
  $("view").innerHTML =
    (storageProblem
      ? '<section role="alert">' + esc(storageProblem) + "</section>"
      : "") + h;
  modernUI();
  $("view").dataset.screen=String(tab);
  bindLabels();
  restoreView();
  bindHomeAccordion();
  updateRouteClock();
  syncRouteGeo();
  syncRouteClock();
  priceCalcTotals();
  priceBookSearch('');
}

let detailTab = "plan",
  detailQuery = "",
  detailGroup = "Все",
  detailOnly = true;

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
async function loadDetail(file, opened) {
  const status = $("detailstatus");
  if (status) status.textContent = "Читаю Excel…";
  try {
    const x = await import("./vendor/xlsx.mjs"),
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
function chatUI() {
  return (
    "<section><h3>Передача в ChatGPT</h3><small>Выберите данные. Они не отправляются автоматически.</small>" +
    [
      ["kpi", "KPI и сравнение"],
      ["shops", "Незакрытый ассортимент"],
      ["stock", "Складские остатки"],
      ["tasks", "Открытые задачи"],
      ["clients", "Клиентская база"],
    ]
      .map(
        ([k, n], i) =>
          '<label style="display:block"><input style="width:auto" type="checkbox" id="chat_' +
          k +
          '" ' +
          (i === 0 || i === 2 ? "checked" : "") +
          ' onchange="prepareChat()">' +
          n +
          "</label>",
      )
      .join("") +
    '<label>Что нужно проанализировать?</label><select id="chatgoal" onchange="prepareChat()"><option>Составь план продаж на день</option><option>Проанализируй выполнение KPI</option><option>Найди точки с незакрытым ассортиментом</option><option>Проверь задачи</option><option>Другой вопрос</option></select><textarea id="chatquestion" placeholder="Дополнительный вопрос" oninput="prepareChat()"></textarea><button onclick="prepareChat()">Сформировать отчёт</button><textarea id="chatreport" rows="12" placeholder="Здесь появится отчёт"></textarea><button onclick="copyChat()">Копировать отчёт</button> <button onclick="shareChat()">Поделиться</button> <button onclick="window.open(\'https://chatgpt.com/\',\'_blank\',\'noopener\')">Открыть ChatGPT</button><p id="chatstatus"></p><small>На iPhone можно попробовать меню Поделиться. Для передачи в существующий проект скопируйте отчёт и вставьте в нужный чат. Проверьте конфиденциальность данных перед отправкой.</small></section>'
  );
}
function prepareChat() {
  let data = {},
    on = (k) => $("chat_" + k).checked;
  if (on("kpi")) {
    data.kpi = s.kpi;
    data.period = s.detail?.period || null;
    data.source = s.detail?.name || "Ручной ввод";
    data.previous = s.detailPrevious?.kpi || null;
    data.previousPeriod = s.detailPrevious?.period || null;
  }
  if (on("shops")) data.shops = s.detail?.shops || [];
  if (on("stock"))
    data.stock = s.stockReport
      ? { source: s.stockReport.name, rows: s.stockReport.rows }
      : s.stock;
  if (on("tasks")) data.tasks = s.tasks.filter((t) => !t.done);
  if (on("clients")) data.clients = s.clients;
  $("chatreport").value =
    "MIX Assistant — рабочий отчёт\nСформирован: " +
    new Date().toLocaleString("ru-RU") +
    "\nЗапрос: " +
    $("chatgoal").value +
    "\n" +
    $("chatquestion").value +
    "\nИспользуй только переданные данные; укажи отсутствующие показатели. KPI в литрах, склад в штуках, зарплата в тенге.\n" +
    JSON.stringify(data, null, 2);
}
async function copyChat() {
  if (!$("chatreport").value) prepareChat();
  try {
    await navigator.clipboard.writeText($("chatreport").value);
    $("chatstatus").textContent = "Скопировано. Вставьте в нужный чат ChatGPT.";
  } catch {
    $("chatreport").focus();
    $("chatreport").select();
    $("chatstatus").textContent = "Выделите и скопируйте текст вручную.";
  }
}
async function shareChat() {
  if (!$("chatreport").value) prepareChat();
  try {
    if (!navigator.share) throw Error();
    await navigator.share({
      title: "MIX Assistant",
      text: $("chatreport").value,
    });
  } catch (e) {
    if (e.name !== "AbortError")
      $("chatstatus").textContent = "Используйте кнопку Копировать отчёт.";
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
function parseDebt(rows) {
  const title = rows.slice(0,10).flat().find(v=>/дебиторская задолженность по накладным/i.test(v));
  const head = rows.findIndex(row=>row.some(v=>/торговый агент/i.test(v)));
  if (!title || head < 0) throw Error("Не найден заголовок выписки ДЗ");
  const col = (row, pattern) => (row || []).findIndex(v=>pattern.test(String(v).trim()));
  const header = rows[head], sub = rows[head+1];
  const label = col(header,/контрагент/i), agent = col(header,/торговый агент/i);
  const plan = col(sub,/^плановая оплата$/i), overdue = col(sub,/^просроченный долг$/i);
  const days = col(header,/дней просрочки/i), seq = col(header,/^№$/);
  if ([label,seq,plan,overdue].includes(-1)) throw Error("Не найдены столбцы накладных или сумм ДЗ");
  const money = value => {
    if (value == null || value === "") return 0;
    const num = Number(String(value).replace(/\s/g,"").replace(",","."));
    if (!Number.isFinite(num)) throw Error("Некорректная сумма в накладной");
    return num;
  };
  const items = [];
  let shop = "";
  for (const row of rows.slice(head+2)) {
    const name = String(row[label] || "").trim();
    if (/^итого/i.test(name)) {shop="";continue;}
    if (row[seq] !== "" && row[seq] != null) {
      if (!/^договор(?:\s|$)/iu.test(name)) shop=name;
      continue;
    }
    if (!/^реализация товаров и услуг/i.test(name)) continue;
    const match = name.match(/^реализация товаров и услуг\s+(\S+)\s+от\s+(\d{2}\.\d{2}\.\d{4})/i);
    if (!shop || !match) throw Error("Не удалось определить точку, номер или дату накладной");
    items.push({shop,agent:String(row[agent] || "").trim().replace(/\s+/g," "),number:match[1],date:match[2],
      planned:money(row[plan]),overdue:money(row[overdue]),days:String(row[days] ?? "").trim()});
  }
  if (!items.length) throw Error("В отчёте ДЗ нет накладных");
  return {date:String(title).match(/\d{2}\.\d{2}\.\d{4}/)?.[0] || "",items};
}
async function importDebtBase64(fromClipboard) {
  let text;
  if (fromClipboard) {
    try { text = await navigator.clipboard.readText(); } catch {}
    if (!text?.trim()) {
      $("debtManual").open = true;
      $("debtPaste").focus();
      return salesImportFeedback("Вставьте Base64 в поле и нажмите «Обработать».");
    }
  } else text = $("debtPaste").value;
  try {
    const {bytes, excel} = decodeShortcut(text);
    if (!excel) throw Error("В Base64 должен быть файл Excel с выпиской ДЗ");
    await importDocument(new File([bytes], "Выписка из буфера.xls"), true);
  } catch (e) {
    salesImportFeedback("Ошибка: " + e.message);
  }
}
function debtUI() {
  const report=s.debtReport;
  let html='<section><h2>Выписка ДЗ</h2><button class="import-confirm" onclick="importDebtBase64(true)">Вставить ДЗ из буфера</button><details id="debtManual"><summary>Вставить Base64 вручную</summary><label>Base64 отчёта<textarea id="debtPaste" rows="2" spellcheck="false" autocapitalize="off"></textarea></label><button onclick="importDebtBase64(false)">Обработать</button></details><label>Загрузить отчёт по накладным<input type="file" accept=".xls,.xlsx" onchange="if(this.files[0])importSelected(this.files[0]);this.value=&quot;&quot;"></label><p role="status" id="salesImportStatus"></p>';
  if (!report?.items?.length) return html+'</section>';
  const agents=[...new Set(report.items.map(row=>row.agent))].sort((a,b)=>a.localeCompare(b,"ru"));
  const selected=agents.indexOf(s.debtAgent);
  html+='<p>Отчёт на '+esc(report.date || "дату без указания")+'</p><label>Торговый агент<select id="debtAgent" onchange="selectDebtAgent(this.value)"><option value="">Выберите фамилию</option>'+
    agents.map((a,i)=>'<option value="'+i+'" '+(selected===i?'selected':'')+'>'+esc(a || "Агент не указан")+'</option>').join("")+'</select></label>';
  if (selected<0) return html+'</section>';
  const groups=new Map();let planned=0,late=0,count=0;
  for (const row of report.items.filter(r=>r.agent===s.debtAgent)) {
    if (!groups.has(row.shop)) groups.set(row.shop,[]);
    groups.get(row.shop).push(row);planned+=row.planned;late+=row.overdue;count++;
  }
  html+='<p><b>Всего '+fmt(planned+late)+' ₸</b><br>Плановая оплата '+fmt(planned)+' ₸ · Просрочено '+fmt(late)+' ₸</p><small>Точек '+groups.size+' · Накладных '+count+'</small>';
  for (const [shop,items] of groups) html+='<details open><summary>'+esc(shop)+'</summary>'+items.map(r=>'<p><b>№ '+esc(r.number)+'</b> от '+esc(r.date)+'<br>'+fmt(r.planned+r.overdue)+' ₸'+(r.overdue?' · Просрочено '+fmt(r.overdue)+' ₸'+(r.days?' · '+esc(r.days)+' дн.':''):'')+'</p>').join("")+'</details>';
  return html+'</section>';
}
function selectDebtAgent(value) {
  const agents=[...new Set(s.debtReport.items.map(row=>row.agent))].sort((a,b)=>a.localeCompare(b,"ru"));
  if (commitState({...s,debtAgent:value===""?null:agents[Number(value)]})) render();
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
    const x = await import("./vendor/xlsx.mjs"), book = x.read(bytes, {type: "array"});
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
  if (text.includes(";") || /\.csv$/i.test(name)) {
    const table = readDelimited(text), result = sniffTable(table,name);
    if (result !== null) return salesImportFeedback(await result);
    if (table.every(row=>row.length>=2 && row.length<=3 && row[0])) {
      if(confirm('Таблица без заголовков. Импортировать как клиентскую базу (название, адрес, ИП)?'))return salesImportFeedback(await importClientTable(table,true));
      return salesImportFeedback('Импорт таблицы отменён');
    }
  }
  const lines = text.split(/\r?\n/);
  if (parseStock(lines).length) return loadStock(file,lines);
  throw Error("Не удалось определить тип файла");
}
let pendingFileImport = Promise.resolve();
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
function openShortage(cat = "Все") {
  stockQuery = "";
  s.stockFilters = { ...stockPrefs(), cat: cat, mode: "shortage", sort: "asc" };
  save();
  go(4);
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
let stockQuery = "";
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
    stockSummary() +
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
    stockSummary() +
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
        (d > 0 ? "+" : "") +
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
      changes.push([r, "Нет строки в новом отчёте · остаток неизвестен"]);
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
          esc(t) +
          "</small></div>",
      )
      .join("") +
    "</details><small>Рост остатка не доказывает поступление, снижение не доказывает продажу.</small></section>"
  );
}
let stockCompareIndex = null;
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
          '</b><button onclick="excludeStock(' +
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
function stockSignature(rows) {
  return JSON.stringify(
    rows
      .map((r) => [stockKey(r), r.qty, r.pack, Boolean(r.keg), Boolean(r.bib)])
      .sort((a, b) => a[0].localeCompare(b[0])),
  );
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
function pasteDocs(e) {
  const shortcutText = e.clipboardData.getData("text/plain");
  if (shortcutCandidate(shortcutText)) {
    e.preventDefault();
    return importShortcut(true, shortcutText);
  }
  let files = Array.from(e.clipboardData.files || []);
  if (!files.length)
    files = Array.from(e.clipboardData.items || [])
      .filter((i) => i.kind === "file")
      .map((i) => i.getAsFile())
      .filter(Boolean);
  if (files.length) {
    e.preventDefault();
    uploadDocs(files);
  } else {
    let t = e.clipboardData.getData("text/plain");
    if (t) {
      e.preventDefault();
      uploadDocs([
        new File([t], "Вставленный текст.txt", { type: "text/plain" }),
      ]);
    }
  }
}
function dropDocs(e) {
  e.preventDefault();
  let files = Array.from(e.dataTransfer.files);
  if (files.length) uploadDocs(files);
}
async function readClipboard() {
  try {
    const t = await navigator.clipboard.readText();
    if (shortcutCandidate(t)) return importShortcut(true, t);
  } catch {}
  try {
    let items = await navigator.clipboard.read(),
      files = [];
    for (let item of items) {
      let type =
        item.types.find((t) => t !== "text/plain" && t !== "text/html") ||
        item.types.find((t) => t === "text/plain");
      if (!type) continue;
      let blob = await item.getType(type),
        ext =
          {
            "image/png": "png",
            "image/jpeg": "jpg",
            "application/pdf": "pdf",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
              "xlsx",
            "text/plain": "txt",
          }[type] || "bin";
      files.push(
        new File(
          [blob],
          "Буфер-" + Date.now() + "-" + files.length + "." + ext,
          { type },
        ),
      );
    }
    if (files.length) uploadDocs(files);
    else alert("Буфер не содержит доступных файлов");
  } catch {
    alert(
      "Браузер не разрешил чтение буфера. Нажмите на поле вставки и выберите Вставить. Если файл не передаётся, используйте выбор файла.",
    );
  }
}
function docDB() {
  return new Promise((ok, no) => {
    let r = indexedDB.open("mix-documents", 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore("files", {
        keyPath: "id",
        autoIncrement: true,
      });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function uploadDocs(incoming) {
  let files = incoming || Array.from($("docfile").files),
    type = $("doctype").value;
  if (!files.length) return alert("Выберите файл");
  try {
    const records = await Promise.all(
      files.map(async (file) => ({
        bytes: await checkedBytes(file, 75 * 1024 * 1024),
        mime: file.type || "application/octet-stream",
        name: file.name,
        type,
        date: new Date().toLocaleString("ru-RU"),
      })),
    );
    let db = await docDB(),
      tx = db.transaction("files", "readwrite");
    for (const record of records) tx.objectStore("files").add(record);
    await new Promise((ok, no) => {
      tx.oncomplete = ok;
      tx.onerror = no;
      tx.onabort = no;
    });
    db.close();
    if ($("docstatus"))
      $("docstatus").textContent = "Сохранено: " + files.length;
    listDocs();
  } catch (e) {
    const message =
      "Не удалось сохранить файлы: " +
      (e?.message || "ошибка транзакции хранилища");
    if ($("docstatus")) $("docstatus").textContent = "Ошибка: " + message;
    alert(message);
  }
}
async function listDocs() {
  try {
    let db = await docDB(),
      r = db.transaction("files").objectStore("files").getAll();
    r.onsuccess = () => {
      if ($("doclist"))
        $("doclist").innerHTML =
          r.result
            .map(
              (d) =>
                '<div class="task"><b>' +
                esc(d.name) +
                "</b><br><small>" +
                esc(d.type) +
                " · " +
                esc(d.date) +
                '</small><br><button onclick="getDoc(' +
                d.id +
                ')">Открыть файл</button> <button onclick="deleteDoc(' +
                d.id +
                ')">Удалить</button></div>',
            )
            .join("") || "Нет документов";
      db.close();
    };
  } catch (e) {
    if ($("doclist")) $("doclist").textContent = "Хранилище недоступно";
  }
}
async function getDoc(id) {
  let db = await docDB(),
    r = db.transaction("files").objectStore("files").get(id);
  r.onsuccess = () => {
    if (r.result) {
      let a = document.createElement("a");
      a.href = URL.createObjectURL(documentFile(r.result));
      a.download = r.result.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    db.close();
  };
}
async function deleteDoc(id) {
  const internal = (await storedDocuments()).find(
    (x) => x.id === id && String(x.type || "").startsWith("kpi-normalized:"),
  );
  if (internal)
    return alert(
      "Это полный снимок истории KPI. Он входит во внешнюю копию и не удаляется как обычное вложение.",
    );
  if (!confirm("Удалить файл?")) return;
  let db = await docDB(),
    tx = db.transaction("files", "readwrite");
  tx.objectStore("files").delete(id);
  tx.oncomplete = () => {
    db.close();
    listDocs();
  };
}
let clientEditIndex =
  Number.isInteger(restoredUI.client) &&
  s.clients[restoredUI.client]?.a === restoredUI.clientName
    ? restoredUI.client
    : null;
function clientOpen(i) {
  clientEditIndex = i;
  render();
  window.scrollTo(0, 0);
}
function clientSettings() {
  const c = s.clients[clientEditIndex];
  return pointCardUI({name:c.a,address:c.b,localId:c.localId,id:c.kpiId || c.id},null);
}
function clientRows(q) {
  return (
    s.clients
      .map((r, i) => ({ r, i }))
      .filter(({ r }) =>
        (r.a + " " + r.b).toLowerCase().includes(q.toLowerCase()),
      )
      .map(
        ({ r, i }) =>
          '<div class="task"><b>' +
          esc(r.a) +
          "</b><br>" +
          esc(r.b) +
          '<br><button onclick="clientOpen(' +
          i +
          ")\">Настройки точки</button> <button onclick=\"del('clients'," +
          i +
          ')">Удалить</button></div>',
      )
      .join("") || "Нет записей"
  );
}
function filterClients(q) {
  $("clientlist").innerHTML = clientRows(q);
}
function readDelimited(text) {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === ";" || c === "\n" || c === "\r")) {
      row.push(cell.trim());
      cell = "";
      if (c !== ";") {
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
  const byKey = new Map(clients.map(c => [key(c),c]));
  for (const row of data) {
    const a = row[nameCol].trim(), b = (row[addressCol] || "").trim() + (row[ipCol]?.trim() ? " · " + row[ipCol].trim() : ""),
      id = String(row[idCol] || "").trim(), candidate = {a,b};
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
  const undoKeys = ["clients","salesImportLog",...(dayCol >= 0 ? ["weekRoute"] : [])];
  const lastImport = await stashImportUndo(importUndoState(undoKeys));
  if (!commitState({...s,clients,...(dayCol >= 0 ? {weekRoute} : {}),lastImport,
      salesImportLog:appendImportLog(type,"",data.length)})) throw Error("Клиентская база не сохранена");
  render();
  return type + " · обработано строк: " + data.length;
}
async function importClients() {
  const file = $("clientfile")?.files[0];
  if (!file) return alert("Выберите файл");
  return importSelected(file);
}
function updateKpi() {
  s.kpi.forEach((k, i) => {
    k.fact = Math.max(0, +$("f" + i).value);
    k.plan = Math.max(0, +$("p" + i).value);
  });
  save();
  render();
}
function addTask() {
  if (!$("task").value.trim()) return;
  s.tasks.push({
    name: $("task").value,
    shop:
      $("taskShop")?.value !== "" && s.clients[+$("taskShop")?.value]
        ? routeKey({
            name: s.clients[+$("taskShop").value].a,
            address: s.clients[+$("taskShop").value].b,
          })
        : "",
    boss: $("boss").value,
    due: $("due").value,
    priority: $("priority").value,
    done: false,
  });
  save();
  render();
}
function toggle(i) {
  s.tasks[i].done = !s.tasks[i].done;
  s.tasks[i].completedAt = s.tasks[i].done ? new Date().toISOString() : null;
  s.tasks[i].history = [
    ...(s.tasks[i].history || []),
    { at: new Date().toISOString(), done: s.tasks[i].done },
  ];
  save();
  render();
}
function del(k, i) {
  if (confirm("Удалить запись?")) {
    s[k]=s[k].filter((_,index)=>index!==i);
    save();
    render();
  }
}
function addRow(k) {
  if (!$("a").value.trim()) return;
  s[k]=[...s[k]];
  s[k].push({
    a: $("a").value,
    b: $("b").value,
    date: new Date().toLocaleDateString("ru-RU"),
  });
  if(k==="clients")s=routeIdentities(s);
  save();
  render();
}
async function backupFile(compact=false) {
  rememberView(); persistUI();
  const state={...s};
  if(compact) delete state.fitGuidePhotos;
  const documents=await exportDocuments(compact);
  const payload={...state,backupVersion:3,appVersion:APP_VERSION,uiState:readUI(),documents,
    backupMode:compact?'compact':'full'};
  const raw=JSON.stringify(payload);
  if(new Blob([raw]).size+128>100*1024*1024) throw Error('Копия превышает 100 МБ. Попробуйте компактную копию.');
  payload.integrity=await sha256(raw);
  return new File([JSON.stringify(payload)],'MIX-'+(compact?'compact':'full')+'-'+new Date().toLocaleDateString('sv-SE')+'-v'+APP_VERSION+'.json',{type:'application/json'});
}
async function backup(compact=false,share=false) {
  try {
    const file=await backupFile(compact);
    if(share && navigator.canShare?.({files:[file]})) {
      await navigator.share({files:[file],title:'Резервная копия MIX'});
      commitState({...s,lastBackupShared:new Date().toISOString()});
    } else {
      const link=document.createElement('a');
      link.href=URL.createObjectURL(file);link.download=file.name;link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
      commitState({...s,lastBackupDownload:new Date().toISOString()});
    }
  } catch(e) {if(e.name!=='AbortError') alert('Не удалось экспортировать копию: '+e.message);}
}

function closeMonthUI() {
  return '<section><details><summary>Закрытие месяца</summary><p>Сохранить текущие показатели за '+esc(s.activeMonth)+' в архив. Исправленные отчёты можно загрузить позже.</p><button onclick="archiveCurrentMonth()">Сохранить итог месяца</button></details></section>';
}
function archiveCurrentMonth() {
  if(!confirm("Сохранить текущий итог месяца в архив?")) return;
  if(commitState({...s,monthArchives:{...s.monthArchives,[s.activeMonth]:monthSnapshot(s.activeMonth)}})) render();
}
function visitTasks(r) {
  return s.tasks
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => !t.done && t.shop === routeKey(r))
    .map(
      ({ t, i }) =>
        '<div class="task"><b>' +
        esc(t.name) +
        "</b><small> " +
        esc(t.due || "") +
        '</small><button onclick="toggle(' +
        i +
        ')">Выполнено</button></div>',
    )
    .join("");
}

function routeDate() {
  return s.routeDay || new Date().toLocaleDateString("sv-SE");
}
var indexedClients, indexedRoutes, currentOutletIndex;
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
  return linkedOutlet(r)?.storageKey || outletAddressKey(r.name,r.address);
}
function routeRows(day) {
  if (s.routes?.[day]) return s.routes[day];
  return (s.weekRoute?.[new Date(day + "T12:00:00").getDay()] || []).map((x) =>
    typeof x === "string" ? { name: x } : { ...x },
  );
}
function routeScope() {
  return $("routeScope")?.value === "week";
}
function routeSearch(q) {
  const rows = routeRows(routeDate()),
    v = q.toLowerCase().trim();
  return (
    s.clients
      .map((r, i) => ({ r, i }))
      .filter(
        ({ r }) =>
          !rows.some(
            (x) =>
              routeKey(x) === routeKey({ name: r.a, address: r.b }) ||
              (!x.address &&
                x.name === r.a &&
                s.clients.filter((y) => y.a === r.a).length === 1),
          ) && (r.a + " " + r.b).toLowerCase().includes(v),
      )
      .map(
        ({ r, i }) =>
          '<div class="task"><b>' +
          esc(r.a) +
          "</b><br><small>" +
          esc(r.b) +
          '</small><br><button onclick="routeAdd(' +
          i +
          ')">Добавить</button></div>',
      )
      .join("") || "<small>Нет доступных точек.</small>"
  );
}
function routePicker() {
  return (
    '<details id="routeEditor"><summary>Добавить или удалить ТТ</summary><label>Область изменения</label><select id="routeScope"><option value="day">Только выбранная дата</option><option value="week">Каждую неделю в этот день</option></select><h3>Уже в маршруте</h3>' +
    (routeRows(routeDate())
      .map(
        (r, i) =>
          '<div class="task"><b>' +
          esc(r.name) +
          "</b><br><small>" +
          esc(r.address || "") +
          '</small><br><button class="rtsecondary" onclick="routeRemove(' +
          i +
          ')">Удалить</button></div>',
      )
      .join("") || "<small>Маршрут пуст.</small>") +
    '<h3>Добавить из клиентской базы</h3><input type="search" placeholder="Название или адрес" oninput="$(\'routeSearchResults\').innerHTML=routeSearch(this.value)"><div id="routeSearchResults">' +
    routeSearch("") +
    "</div></details>"
  );
}
function routeChange(row, remove, weekly) {
  if (remove && visitCurrent()?.key === routeKey(row))
    return alert("Завершите визит перед удалением точки из маршрута");
  let day = routeDate(),
    dow = new Date(day + "T12:00:00").getDay(),
    key = routeKey(row),
    change = (arr) => {
      let a = arr.map((x) => (typeof x === "string" ? { name: x } : x));
      let match = (x) => routeKey(x) === key;
      return remove
        ? a.filter((x) => !match(x))
        : a.some(match)
          ? a
          : [...a, { name: row.name, address: row.address || "",localId:row.localId }];
    };
  s.routes ??= {};
  if (weekly) {
    s.weekRoute ??= {};
    s.weekRoute[dow] = change(s.weekRoute[dow] || []);
    if (
      s.routes[day] &&
      day >= new Date().toLocaleDateString("sv-SE") &&
      !s.closedDays?.[day] &&
      !s.routes[day].some(donePoint)
    )
      s.routes[day] = change(s.routes[day]);
    for (const date of Object.keys(s.routes)) {
      if (
        date > day &&
        date >= new Date().toLocaleDateString("sv-SE") &&
        new Date(date + "T12:00:00").getDay() === dow &&
        !s.closedDays?.[date] &&
        !s.routes[date].some((r) => r.status && r.status !== "Не посещено")
      )
        s.routes[date] = change(s.routes[date]);
    }
  } else {
    s.routes[day] = change(routeRows(day));
  }
  save();
  render();
}
function routeAdd(i) {
  let r = s.clients[i];
  if (r) routeChange({ name: r.a, address: r.b, localId:r.localId }, false, routeScope());
}
function routeRemove(i) {
  let row = routeRows(routeDate())[i];
  if (!row) return;
  let weekly = confirm(
    "Удалить из постоянного маршрута этого дня недели? OK — постоянно, Отмена — выбрать разовое удаление.",
  );
  if (weekly || confirm("Удалить только на выбранную дату?"))
    routeChange(row, true, weekly);
}
function weekUI() {
  return (
    "<details><summary>Постоянный недельный маршрут</summary>" +
    [0, 1, 2, 3, 4, 5, 6]
      .map(
        (d) =>
          "<p>" +
          ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][d] +
          ": " +
          (s.weekRoute?.[d]?.length || 0) +
          " ТТ</p>",
      )
      .join("") +
    '<small>Повторяется каждый месяц. Для редактирования выберите дату нужного дня недели.</small></details>'
  );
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
function routeWeekDay(d) {
  let day = routeDate(),
    dow = new Date(day + "T12:00:00").getDay();
  s.routeDay = monoDay(day, d - (dow || 7));
  save();
  render();
}
function routeFitValue(v) {
  return typeof v === "number" && Number.isFinite(v)
    ? fmt(v * 100) + "%"
    : "Нет данных";
}

let routeFilter = ["all","up","down","same","missing","note"].includes(restoredUI.routeFilter) ? restoredUI.routeFilter : "all",
  routeQuery =
    typeof restoredUI.routeQuery === "string" ? restoredUI.routeQuery : "";
function routeShift(n) {
  if (visitCurrent()) return alert("Сначала завершите текущий визит");
  s.routeDay = monoDay(routeDate(), n);
  save();
  render();
}
function routeFitTile(label, v) {
  let valid = typeof v === "number" && Number.isFinite(v),
    p = valid ? v * 100 : 0;
  return (
    '<div class="rtfit"><small>' +
    label +
    "</small><strong>" +
    routeFitValue(v) +
    '</strong><div class="rttrack"><i style="width:' +
    Math.max(0, Math.min(100, p)) +
    "%;background:" +
    (p >= 100 ? "#66d5ac" : "#79aaff") +
    '"></i></div></div>'
  );
}
// Navigation state is separate from the time record. Reading another date or a
// completed point must never stop a trip or change the active visit.
let routePoint = null, visitConflict = null;
let activeVisit = Object.hasOwn(s, "activeVisit") ? s.activeVisit : restoredUI.visit || null;
let visitCollapsed = true, routeReview = null;

function visitCurrent() {
  return activeVisit && validDate(activeVisit.day) && typeof activeVisit.key === "string" ? activeVisit : null;
}
function pointFinished(row, day) {
  return donePoint(row) || (s.visitHistory || []).some(v =>
    !v.voided && v.day === day && v.key === routeKey(row));
}
function showRoutePoint(day, key) {
  routePoint = {day, key};
  visitConflict = null;
  if (routeDate() !== day && !commitState({...s, routeDay:day})) return;
  render();
}
function addActiveVisit(next, day, i, row, now) {
  Object.assign(next,routeIdentities(next));
  const ident=linkedOutlet(row)||next.routeOutlets?.[outletAddressKey(row.name,row.address)]||next.routeOutlets?.["external:"+row.id];
  finishTravel(next, now,ident?.localId);
  next.activeVisit = {
    id: crypto.randomUUID(), day, i, outletId:ident?.localId, key: routeKey(row), startedAt: new Date(now).toISOString()
  };
}
function startPointVisit(i) {
  const day = routeDate(), rows = routeRows(day), row = rows[i], active = visitCurrent();
  if (!row) return;
  const key = routeKey(row);
  if (day !== new Date().toLocaleDateString("sv-SE") || pointFinished(row,day) ||
      (active?.day === day && active.key === key)) return showRoutePoint(day,key);
  if (active) {
    visitConflict = {day,key,activeId:active.id};
    routePoint = null;
    render();
    document.getElementById("visitConflict")?.scrollIntoView?.({block:"nearest"});
    return;
  }
  const next = {...s, travelHistory:[...(s.travelHistory || [])]};
  addActiveVisit(next,day,i,row,Date.now());
  if (!commitState(next)) return;
  activeVisit = s.activeVisit;
  showRoutePoint(day,key);
}
// Kept as a callable entry point for older sessions/bookmarks.
function visitStart(i) { startPointVisit(i); }

function recordVisit(next, active, end, startTravel) {
  const rows = routeRows(active.day), i = rows.findIndex(r=>routeKey(r) === active.key);
  next.visitHistory = [...(next.visitHistory || [])];
  if (!next.visitHistory.some(v=>v.id === active.id)) {
    next.visitHistory.push({...active, endedAt:new Date(end).toISOString(), status:"Посещено"});
  }
  // Freeze a date-specific route before future weekly edits can change it.
  next.routes = {...next.routes,[active.day]:rows.map(r=>({...r}))};
  if (i >= 0) next.routes[active.day][i].status = "Посещено";
  next.activeVisit = null;
  const remaining = rows.some(r=>routeKey(r) !== active.key && !pointFinished(r,active.day));
  if (startTravel && remaining) {
    next.travelFrom=active.outletId||null;
    next.travelStarted = end;
    next.travelDay = active.day;
  } else {
    delete next.travelStarted;
    delete next.travelDay;
  }
}
function finishPointVisit(startTravel = true) {
  const active = visitCurrent();
  if (!active) return;
  const next = {...s};
  recordVisit(next,active,Math.max(Date.now(),Date.parse(active.startedAt)),startTravel);
  if (!commitState(next)) return;
  activeVisit = null;
  closeRoutePoint();
}
function visitEnd(value) {
  if (!value) return closeRoutePoint();
  finishPointVisit();
}
function closeRoutePoint() {
  routePoint = null;
  visitConflict = null;
  render();
}
function resumePointVisit() {
  const active = visitCurrent();
  if (active) showRoutePoint(active.day,active.key);
}
function resolveVisitConflict(choice) {
  const active = visitCurrent(), target = visitConflict;
  if (!active || !target || target.activeId !== active.id) return closeRoutePoint();
  if (choice === "continue") return resumePointVisit();
  const rows = routeRows(target.day), i = rows.findIndex(r=>routeKey(r)===target.key);
  if (i < 0 || target.day !== new Date().toLocaleDateString("sv-SE") || pointFinished(rows[i],target.day))
    return closeRoutePoint();
  if (choice === "edit") {
    const field = $("visitCorrection");
    field.hidden = false;
    $("visitCorrectEnd").focus();
    return;
  }
  const now = Date.now();
  const end = choice === "corrected" ? new Date($("visitCorrectEnd").value).getTime() : now;
  if (!Number.isFinite(end) || end < Date.parse(active.startedAt) || end > now)
    return alert("Окончание должно быть между началом визита и текущим временем.");
  const next = {...s,travelHistory:[...(s.travelHistory || [])]};
  recordVisit(next,active,end,end < now);
  addActiveVisit(next,target.day,i,rows[i],now);
  if (!commitState(next)) return;
  activeVisit = s.activeVisit;
  showRoutePoint(target.day,target.key);
}
function stopRouteTracking() {
  if (visitCurrent()) return finishPointVisit(false);
  if (!s.travelStarted) return;
  const next = {...s,travelHistory:[...(s.travelHistory || [])]};
  finishTravel(next,Math.max(Date.now(),next.travelStarted));
  if (commitState(next)) render();
}
function visitConflictUI() {
  if (!visitConflict) return "";
  const active = visitCurrent();
  if (!active) return "";
  const now = new Date();
  const localValue = new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,19);
  return '<section role="dialog" aria-label="Другой визит" id="visitConflict"><h3>Открыт визит · '+esc(active.key.split("\u001f")[0])+'</h3>'+
    '<p>Перейти в точку «'+esc(visitConflict.key.split("\u001f")[0])+'»?</p>'+
    '<button data-choice="now" onclick="resolveVisitConflict(\'now\')">Завершить сейчас и перейти</button> '+
    '<button data-choice="edit" onclick="resolveVisitConflict(\'edit\')">Исправить время окончания</button> '+
    '<button data-choice="continue" onclick="resolveVisitConflict(\'continue\')">Продолжить предыдущий визит</button>'+
    '<div id="visitCorrection" hidden><label>Окончание предыдущего визита<input id="visitCorrectEnd" type="datetime-local" step="1" value="'+localValue+'"></label>'+
    '<button id="applyVisitEnd" onclick="resolveVisitConflict(\'corrected\')">Применить и перейти</button></div></section>';
}
const routeFilterLabels = {all:"Все точки", up:"FIT улучшился", down:"FIT снизился", same:"FIT без изменений", note:"Есть заметка", missing:"Нет данных FIT",significant:"Существенное ухудшение FIT"};

function pointClient(r) {
  const linked=linkedOutlet(r); if(linked && s.clients.includes(linked))return linked;
  const same = s.clients.filter(c=>c.a.trim().toLowerCase() === r.name.trim().toLowerCase());
  const hits = r.address ? same.filter(c=>c.b === r.address || (addressKey(r.address) && addressKey(c.b) === addressKey(r.address))) : same;
  return hits.length === 1 ? hits[0] : null;
}
function pointAddress(r) { return r.address || pointClient(r)?.b || ""; }

function pointMatchesFilter(fit,note) {
  const both = [fit.beer,fit.non];
  switch (routeFilter) {
    case "significant": return both.some(v=>v.delta!==null && v.delta<=-(s.fitThreshold||5));
    case "note": return Boolean(note);
    case "missing": return both.some(v=>v.current === null);
    case "same": return both.every(v=>v.status === "same");
    case "up": case "down": return both.some(v=>v.status === routeFilter);
    default: return true;
  }
}
function routeNavLinks(r) {
  const gps = s.pointCoords?.[routeKey(r)], coords = validCoords(gps);
  const query = encodeURIComponent([r.name,pointAddress(r)].filter(Boolean).join(" "));
  const yandex = coords ? "rtext=~"+gps.join(",") : "text="+query;
  const gis = coords ? "https://2gis.kz/geo/"+gps[1]+","+gps[0] : "https://2gis.kz/search/"+query;
  return '<div class="route-map-links"><a rel="noopener" target="_blank" href="https://maps.apple.com/?'+(coords?'daddr='+gps.join(","):'q='+query)+'">Карты Apple</a> · <a rel="noopener" target="_blank" href="https://yandex.ru/maps/?'+yandex+'">Яндекс</a> · <a rel="noopener" target="_blank" href="'+gis+'">2ГИС</a></div>';
}
function noteEditorUI(r,i,note) {
  return '<p class="route-note-text"'+(note?'':' hidden')+'>'+esc(note)+'</p>'+
    '<button class="route-note-toggle" aria-expanded="false" onclick="toggleInlineNote(this)">'+(note?'Изменить заметку':'+ Заметка')+'</button>'+
    '<div class="route-note-editor" hidden><textarea class="route-note-input" aria-label="Постоянная заметка" rows="2" oninput="queueInlineNote(this)" onblur="flushInlineNote()">'+esc(note)+'</textarea>'+
    '<small class="note-save-state" role="status"></small><button class="route-note-delete" onclick="deleteInlineNote(this)"'+(note?'':' hidden')+'>Удалить заметку</button></div>';
}
function pointFitUI(fit) {
  return (fit.comparable===false?'<small>Матрица FIT изменилась</small>':'')+'<div class="route-fit-pair">'+reportFitMetricUI("FIT Beer",fit.beer)+reportFitMetricUI("FIT NonAlco",fit.non)+'</div>';
}
function routeCards() {
  const day = routeDate(), query = routeQuery.trim().toLocaleLowerCase("ru");
  return routeRows(day).map((r,i)=>({r,i,priority:s.routeSort==="potential"?outletPriority(datedOutletSales(s,reportFitId(r)),getReportFit(r),currentProjection(new Date().toLocaleDateString("sv-SE"))):null})).sort(routeComparator).map(({r,i})=>{
    const address = pointAddress(r), fit = getReportFit(r,day.slice(0,7)), note = routeGetNote(r);
    const id = fit.id || r.id || pointClient(r)?.id || "";
    if (!pointMatchesFilter(fit,note) || ![r.name,address,id].join(" ").toLocaleLowerCase("ru").includes(query)) return "";
    const gps = s.pointCoords?.[routeKey(r)];
    return '<article class="sales-route-row compact-route-row" data-route-index="'+i+'" data-row="'+i+'"><div class="sales-route-head"><button class="route-open-point route-open" onclick="startPointVisit('+i+')"><strong>'+esc(r.name)+'</strong><small>'+esc(address || "Адрес не указан")+'</small></button>'+
      (id?'<small class="route-id">ID '+esc(id)+'</small>':'')+'</div>'+pointFitUI(fit)+noteEditorUI(r,i,note)+
      (s.nearby?'<small data-distance="'+i+'">'+esc(distanceLabel(distanceTo(r),validCoords(gps)))+'</small>':'')+'</article>';
  }).join("") || '<p class="route-empty">Нет точек по выбранным условиям.</p>';
}

function routeRefresh() {
  if (!flushInlineNote()) return;
  const el = $("routeCards");
  if (el) el.innerHTML = routeCards();
}
function routeDateLabel(d) {
  return esc(new Date(d+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"long",weekday:"long"}));
}
function routeDateOptions(day) {
  const dow = new Date(day+"T12:00:00").getDay() || 7;
  return ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map((name,i)=>{
    const date = monoDay(day,i+1-dow);
    return '<button data-day="'+date+'" aria-pressed="'+(day===date)+'" onclick="chooseRouteDay(this.dataset.day)">'+name+'</button>';
  }).join("");
}
function currentRouteActivity(card = false) {
  const active = visitCurrent(), travel = Boolean(s.travelStarted);
  if (!active && !travel) return "";
  return '<div class="route-activity">'+(active?'<small>Визит · '+esc(active.key.split("\u001f")[0])+'</small>':'<small>Переезд</small>')+
    (s.showRouteTimer?'<strong id="visitClock"></strong>':'')+
    (active?'<button class="visit-finish" onclick="finishPointVisit()">Завершить визит</button>':'')+
    (active && !card?'<button onclick="resumePointVisit()">К текущей точке</button>':'')+
    '<button class="visit-stop" onclick="stopRouteTracking()">Остановить учёт времени</button></div>';
}
function pointHistoryUI(r) {
  const history = (s.visitHistory || []).filter(v=>v.key===routeKey(r) && !v.voided);
  return '<details><summary>История визитов · '+history.length+'</summary>'+history.slice().reverse().map(v=>
    '<p>'+esc(v.day)+' · '+fmt(Math.max(0,Date.parse(v.endedAt)-Date.parse(v.startedAt))/60000)+' мин <button data-id="'+esc(v.id)+'" onclick="editVisit(this.dataset.id)">Исправить время</button><button data-id="'+esc(v.id)+'" onclick="reopenVisit(this.dataset.id)">Отменить завершение</button><button data-id="'+esc(v.id)+'" onclick="confirmVisitOrder(this.dataset.id)">'+(v.orderConfirmed?'Отменить подтверждение заказа':'Подтвердить заказ')+'</button></p>').join("")+'</details>';
}
function pointCardUI(r,i) {
  const key = routeKey(r), day = i === null ? new Date().toLocaleDateString("sv-SE") : routeDate();
  const active = visitCurrent(), c = pointClient(r), profile = s.clientProfiles?.[key] || {}, fit = getReportFit(r,day.slice(0,7));
  const note = routeGetNote(r), coords = s.pointCoords?.[key], monoId = c?.monolitId;
  const rowData = i===null?' data-client="'+clientEditIndex+'"':' data-row="'+i+'"';
  return '<section class="sales-client-card"'+rowData+'><button class="route-back" onclick="'+(i === null?'clientEditIndex=null;render()':'closeRoutePoint()')+'">← '+(i===null?'Клиенты':'Маршрут')+'</button><h2>'+esc(r.name)+'</h2><p>'+esc(pointAddress(r)||"Адрес не указан")+'</p>'+
    '<small>ID KPI · '+esc(fit.id || "Нет данных")+(monoId?' · ID Monolit '+esc(monoId):'')+'</small>'+
    (i!==null && active?.day === day && active.key === key?currentRouteActivity(true):'')+
    pointFitUI(fit)+noteEditorUI(r,i,note)+routeNavLinks(r)+
    (c?'<details><summary>Идентификаторы источников</summary><small>Локальный ID '+esc(c.localId||'—')+'</small><label>Название<input id="outletName" value="'+esc(c.a)+'"></label><label>Адрес<input id="outletAddress" value="'+esc(c.b)+'"></label><button data-id="'+esc(c.localId)+'" onclick="renameOutlet(this.dataset.id)">Сохранить название и адрес</button><label>ID KPI<input id="cardKpiId" value="'+esc(c.kpiId||'')+'"></label><label>ID Monolit<input id="cardMonoId" value="'+esc(c.monolitId||'')+'"></label><button data-key="'+esc(routeKey({name:c.a,address:c.b}))+'" onclick="saveClientIds(this.dataset.key)">Сохранить подтверждённые ID</button></details>':'')+
    (fit.id?outletSummaryUI(fit.id,fit)+clientQuantitiesUI(fit.id):'<small>Потенциал · недостаточно данных</small>')+
    (i!==null?'<details><summary>Координаты точки</summary><p>'+esc(validCoords(coords)?coords.join(", "):"Нет данных")+'</p><button onclick="capturePoint('+i+')">'+(coords?'Обновить GPS':'Сохранить текущее местоположение')+'</button></details>'+fitLinkControlUI(r,i):'')+
    (visitTasks(r)?'<details open><summary>Задачи</summary>'+visitTasks(r)+'</details>':'')+
    '<details><summary>Обещания и фотографии</summary><label>Обещание клиенту<textarea id="cardPromise">'+esc(profile.promise || "")+'</textarea></label>'+
    '<button data-key="'+esc(key)+'" onclick="saveClientPromise(this.dataset.key)">Сохранить обещание</button><label>Фото полок<input type="file" accept="image/*" multiple data-key="'+esc(key)+'" onchange="saveShelfPhotos(this.dataset.key,this.files)"></label>'+
    '<button data-key="'+esc(key)+'" onclick="showShelfPhotos(this.dataset.key)">Показать фото</button><div id="shelfPhotos"></div></details>'+pointHistoryUI(r)+'</section>';
}
function routeUI() {
  const day = routeDate(), rows = routeRows(day);
  if (routePoint?.day === day) {
    const i = rows.findIndex(r=>routeKey(r)===routePoint.key);
    if (i >= 0) return pointCardUI(rows[i],i);
  }
  return '<section class="sales-route-controls"><div class="rttop"><h2>Маршрут</h2><small>'+rows.length+' ТТ</small></div><div class="rttop"><small>'+routeDateLabel(day)+'</small><button onclick="chooseRouteDay(new Date().toLocaleDateString(\'sv-SE\'))">Сегодня</button></div>'+
    '<div id="routeDays">'+routeDateOptions(day)+'</div><div class="route-search"><input id="routeQuery" type="search" aria-label="Поиск по маршруту" placeholder="Название, адрес или ID" value="'+esc(routeQuery)+'" oninput="routeQuery=this.value;routeRefresh()">'+
    '<select id="routeFilter" aria-label="Фильтр точек" onchange="routeFilter=this.value;routeRefresh()">'+Object.entries(routeFilterLabels).map(([val,label])=>'<option value="'+val+'"'+(routeFilter===val?' selected':'')+'>'+label+'</option>').join("")+'</select></div>'+
    '<details><summary>Настройки маршрута</summary><label>Дата<input type="date" value="'+day+'" onchange="chooseRouteDay(this.value)"></label>'+
    '<label>Порядок точек<select onchange="setRouteSort(this.value)">'+[["default","Как в маршруте"],["name","По названию"],["distance","По расстоянию"],["potential","По потенциалу"]].map(([val,label])=>'<option value="'+val+'"'+((s.nearby?"distance":s.routeSort || "default")===val?' selected':'')+'>'+label+'</option>').join("")+'</select></label>'+
    '<label>Порог ухудшения FIT, п.п.<input type="number" min="0.1" max="100" step="0.1" value="'+(s.fitThreshold||5)+'" onchange="if(+this.value>0 && +this.value<=100 && commitState({...s,fitThreshold:+this.value}))render()"></label><small id="geoStatus"></small><label><input id="routeShowTimer" type="checkbox" onchange="if(commitState({...s,showRouteTimer:this.checked}))render()"'+(s.showRouteTimer?' checked':'')+'> Показывать таймер</label>'+
    routePicker()+'</details></section>'+visitConflictUI()+currentRouteActivity()+'<div id="routeCards">'+routeCards()+'</div>'+dayStatsUI(day);
}
function routeSave() {
  if (visitCurrent()) return alert("Завершите визит перед заменой маршрута");
  let day = s.routeDay || new Date().toLocaleDateString("sv-SE");
  s.routes ??= {};
  let old = routeRows(day);
  s.routes[day] = $("routeNames")
    .value.split(/\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((name) => old.find((r) => r.name === name) || { name });
  save();
  render();
}
function routeStatus(i, v) {
  const day = routeDate(),
    rows = structuredClone(routeRows(day));
  if (!rows[i]) return;
  const ended = (s.visitHistory || [])
    .filter((x) => x.day === day && x.key === routeKey(rows[i]) && !x.voided)
    .at(-1);
  if (v === "Не посещено" && ended) return reopenVisit(ended.id);
  rows[i].status = v;
  if (commitState({ ...s, routes: { ...s.routes, [day]: rows } })) render();
}

function routeNoteKey(r) {
  let name = String(r.name).trim().toLowerCase(),
    same = s.clients.filter((x) => String(x.a).trim().toLowerCase() === name);
  return name + "\u001f" + (same.length > 1 ? r.address || "" : "");
}
function noteAnchor(r) {
  const c = pointClient(r);
  return routeKey(c ? {name:c.a,address:c.b} : r);
}
function noteKey(r) {
  const anchor = noteAnchor(r), id = reportFitId(r);
  return id ? "shop:"+id : s.routeNoteIds?.[anchor] || anchor;
}
function routeGetNote(r) {
  const key = noteKey(r), anchor = noteAnchor(r), notes = s.routeNotes || {};
  const keys = [key,anchor,routeKey(r),routeNoteKey(r)];
  const linked = s.routeNoteIds?.[anchor];
  if (linked && !(linked.startsWith("shop:") && key.startsWith("shop:") && linked!==key)) keys.push(linked);
  for (const candidate of keys) if (Object.hasOwn(notes,candidate)) return notes[candidate];
  // Older versions saved some notes under an implicitly matched report ID.
  // Recover that link only from a unique, exact name *and* address, including
  // archived reports when the current month has no detail yet.
  const address = addressKey(pointAddress(r));
  if (address && Object.keys(notes).some(k=>k.startsWith("shop:"))) {
    const ids = new Set();
    for (const detail of [s.detail,s.detailPrevious,...Object.values(s.monthArchives||{}).map(a=>a.detail)]) {
      for (const t of [...(detail?.fit||[]),...(detail?.shops||[])]) {
        if (t.id && routeNorm(t.name)===routeNorm(r.name) && addressKey(shopAddress(t))===address) ids.add(normalizeId(t.id));
      }
    }
    if (ids.size===1) return notes["shop:"+[...ids][0]] || "";
  }
  return "";
}
function writePointNote(r,value) {
  const anchor = noteAnchor(r), existing = noteKey(r);
  const key = existing===anchor && !Object.hasOwn(s.routeNotes||{},anchor) ? "local:"+(linkedOutlet(r)?.localId||crypto.randomUUID()) : existing;
  return commitState({...s,routeNoteIds:{...s.routeNoteIds,[anchor]:key},routeNotes:{...s.routeNotes,[key]:value.trim()}});
}
function routeNote(i,value) {
  const row = routeRows(routeDate())[i];
  if (row && writePointNote(row,value)) render();
}
let pendingInlineNote = null, inlineNoteTimer = null;
function editorRow(el) {
  const host = el.closest("[data-row],[data-client]");
  if (!host) return null;
  if (host.hasAttribute("data-client")) {
    const c = s.clients[Number(host.dataset.client)];
    return c ? {name:c.a,address:c.b} : null;
  }
  return routeRows(routeDate())[Number(host.dataset.row)];
}
function toggleInlineNote(button) {
  const host = button.parentElement, editor = host.querySelector(".route-note-editor");
  if (!editor.hidden && !flushInlineNote()) return;
  editor.hidden = !editor.hidden;
  button.setAttribute("aria-expanded",String(!editor.hidden));
  const input = editor.querySelector("textarea"), r = editorRow(button);
  if (r) input.value = routeGetNote(r);
  if (!editor.hidden) input.focus();
}
function refreshInlineNote(el,value) {
  const host = el.closest("[data-row],[data-client]");
  if (!host) return;
  const preview = host.querySelector(".route-note-text");
  preview.hidden = !value;
  preview.textContent = value;
  host.querySelector(".route-note-delete").hidden = !value;
  host.querySelector(".route-note-toggle").textContent = value ? "Изменить заметку" : "+ Заметка";
}
function queueInlineNote(el) {
  const row = editorRow(el);
  if (!row) return;
  if (pendingInlineNote && pendingInlineNote.el!==el && !flushInlineNote()) return;
  clearTimeout(inlineNoteTimer);
  pendingInlineNote = {el,row,value:el.value};
  const status = el.parentElement.querySelector(".note-save-state");
  status.textContent = el.value.trim() ? "Сохраняется…" : routeGetNote(row) ? "Для удаления нажмите «Удалить заметку»" : "";
  inlineNoteTimer = setTimeout(flushInlineNote,320);
}
function flushInlineNote() {
  clearTimeout(inlineNoteTimer);
  if (!pendingInlineNote) return true;
  const {el,row,value} = pendingInlineNote;
  const text = value.trim(), previous = routeGetNote(row), status = el.parentElement?.querySelector(".note-save-state");
  if (text && text!==previous && !writePointNote(row,text)) {
    if (status) status.textContent = "Изменение не сохранено";
    return false;
  }
  pendingInlineNote = null;
  if (text && status) status.textContent = "Сохранено";
  refreshInlineNote(el,text || previous);
  return true;
}
function deleteInlineNote(button) {
  const r = editorRow(button);
  if (!r || !confirm("Удалить постоянную заметку этой точки?")) return;
  if (!writePointNote(r,"")) return;
  clearTimeout(inlineNoteTimer);
  pendingInlineNote = null;
  const editor = button.parentElement;
  editor.querySelector("textarea").value = "";
  editor.querySelector(".note-save-state").textContent = "Заметка удалена";
  refreshInlineNote(button,"");
  if (routeFilter==="note" && !routePoint) routeRefresh();
}
function routeMigrateNotes() {
  if (s.routeNotesMigrated) return;
  s.routeNotes ??= {};
  for (let day of Object.keys(s.routes || {}).sort())
    for (let r of s.routes[day])
      if (r.note?.trim()) s.routeNotes[routeNoteKey(r)] = r.note.trim();
  s.routeNotesMigrated = true;
  save();
}

function monoDay(d, n = 0) {
  let t = new Date(d + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
function monoParse(html, year) {
  let doc = new DOMParser().parseFromString(safeReportHTML(html), "text/html"),
    m = doc
      .querySelector("#Table2")
      ?.textContent.match(/за\s+(\d{2})\.(\d{2})/);
  if (!m) throw Error("Не найден день отчёта Monolit");
  if (!/^(?:19|20|21)\d{2}$/.test(String(year)))
    throw Error("Некорректный год отчёта");
  let date = year + "-" + m[2] + "-" + m[1];
  if (monoDay(date) !== date) throw Error("Некорректная дата");
  let num = (t) => Number(t.trim().replace(/\s/g, "").replace(",", ".")),
    rows = [...doc.querySelectorAll('#Table5 tr[id="t0"]')].map((tr) => {
      let [id, name, q, , dal, , sum] = [...tr.cells].map((t) =>
        t.textContent.trim(),
      );
      let qty = num(q),
        money = num(sum),
        reported = num(dal) * 10,
        v = name.match(/(?:бан|бут|pet|пэт|кег[аи]?|keg)\.?\s*(\d+(?:[.,]\d+)?)/i),
        lit = v ? qty * Number(v[1].replace(",", ".")) : reported,
        cat = /(?:^|\s)(?:тара|пустая кега|залог)(?:\s|$)/i.test(name) ? "Прочее" : /flash/i.test(name)
          ? "Flash"
          : /lipton/i.test(name)
            ? "Lipton"
            : /pepsi|пепси|7\s*[- ]?(?:up|ап)|mirinda|миринда|mountain dew/i.test(name)
              ? "CSD"
              : /пиво|пивной напиток|grimbergen|beerkhan|аббатское|пенная кружка|лещ светлое|гост-3473|легенда №10|алма-ата жигулевское|holsten|carlsberg|kronenbourg|карлсберг|х[оo]льстен|жатецкий|zatecky|большая кружка|дербес|кроненбург|garage|somersby/i.test(
                    name,
                  )
                ? "BEER"
                : "Прочее";
      if (/(?:^|\s)(?:тара|пустая кега|залог)(?:\s|$)/i.test(name))lit=0;
      if (![qty, money, lit, reported].every(Number.isFinite))
        throw Error("Ошибка строки " + id);
      return {
        id,
        name,
        qty,
        money,
        lit,
        cat,
        reported, volumeSource:v?"package":"dal",
        volumeWarning:!!v && cat!=="Прочее" && Math.abs(lit-reported)>5*Math.pow(10,-(dal.split(/[.,]/)[1]?.length||0))+1e-8,
        promo: /sell[\s-]*in/i.test(name),
      };
    });
  if (!rows.length) throw Error("Нет товарных строк");
  let footer = doc.querySelector('#Table5 tr[id="t1"]');
  if (!footer) throw Error("Нет итоговой строки");
  let f = [...footer.cells].map((t) => t.textContent),
    total = rows.reduce((a, r) => a + r.money, 0);
  if (
    !Number.isFinite(num(f[5])) || Math.abs(total - num(f[5])) > 0.05 ||
    rows.reduce((a, r) => a + r.qty, 0) !== num(f[1])
  )
    throw Error("Итоги не совпадают");
  return { date, rows, total };
}
async function monoLoad(html) {
  try {
    const doc=new DOMParser().parseFromString(safeReportHTML(html),'text/html');
    const header=doc.querySelector('#Table2')?.textContent||'';
    const found=header.match(/за\s+(\d{2})\.(\d{2})(?:\.(\d{4}))?\b/i);
    if(!found) throw Error('Не найден день отчёта Monolit');
    const today=new Date().toLocaleDateString('sv-SE');
    let year=found[3];
    if(!year) {
      const recent=[today.slice(0,4),String(Number(today.slice(0,4))-1)].find(y=>{
        const d=y+'-'+found[2]+'-'+found[1];
        return validDate(d)&&d<=today&&d>=monoDay(today,-7);
      });
      year=recent||prompt('В отчёте '+found[1]+'.'+found[2]+' нет года. Укажите год Monolit',today.slice(0,4));
      if(year===null) return salesImportFeedback('Импорт Monolit отменён');
    }
    const report=monoParse(html,year),day=report.date,month=day.slice(0,7);
    const previous=s.monolit?.[day]||s.monthArchives?.[month]?.monolit?.[day];
    const fingerprint=await sha256(JSON.stringify([day,report.rows,report.total]));
    const sameRows=(a,b)=>a.length===b.length && a.every((r,i)=>['id','name','qty','money','lit','cat','promo'].every(k=>r[k]===b[i][k]));
    if(previous && (previous.receipts?.includes(fingerprint)||sameRows(previous.rows,report.rows))) return salesImportFeedback('Monolit · '+day+' · повторный отчёт, строки уже учтены');
    const receivedAt=new Date().toISOString();
    if(previous && !confirm('Это накопительный отчёт за '+day+'? ОК — заменить итог дня. Отмена — уточнить отдельную партию.')) {
      if(!confirm('Прибавить файл как отдельную партию? Отмена сохранит прежний отчёт.')) return salesImportFeedback('Импорт отменён');
      report.rows=previous.rows.concat(report.rows);
      report.total+=previous.total;
    }
    report.stage='interim';
    if(previous?.accounted)report.accounted={...previous.accounted};
    report.receipts=[...(previous?.receipts||[]),fingerprint];
    const categories=['BEER','Flash','CSD','Lipton','Прочее'];
    const volumes=Object.fromEntries(categories.map(k=>[k,salesVolume(report,k)]));
    const delta=Object.fromEntries(categories.map(k=>[k,volumes[k]-salesVolume(previous,k)]));
    report.versions=[...(previous?.versions||[]),{at:receivedAt,stage:report.stage,rows:report.rows.length,total:report.total,volumes,delta}];
    report.review=!!previous && (previous.review || previous.accounted || s.monoIncluded?.[day] || ['notIncluded','shippedNotIncluded','cancelled'].includes(s.shipmentStatus?.[day])) && categories.some(k=>Math.abs(delta[k])>(s.reconciliationTolerance??1));
    const keys=['monolit','monoIncluded','shipmentStatus','salesImportLog'];
    const archive=s.monthArchives?.[month];
    if(archive) keys.push('monthArchives');
    const lastImport=await stashImportUndo(importUndoState(keys));
    const next={...s,lastImport,monolit:{...s.monolit,[day]:report},
      monoIncluded:{...s.monoIncluded},shipmentStatus:{...s.shipmentStatus},
      salesImportLog:appendImportLog('Monolit',day,report.rows.length,'Monolit HTML',delta,report.rows.filter(r=>r.volumeWarning).length)};
    if(archive) next.monthArchives={...s.monthArchives,[month]:{...archive,monolit:{...archive.monolit,[day]:report}}};
    if(!commitState(next)) throw Error('Отчёт не сохранён');
    render();
    return salesImportFeedback('Monolit · '+day+' · '+month+' · строк '+report.rows.length+' · сохранён · ошибок 0 · расхождений объёма '+report.rows.filter(r=>r.volumeWarning).length);
  } catch(e) {
    const msg='Ошибка Monolit: '+e.message;
    if(!$('salesImportStatus')&&!$('detailstatus')&&!$('shortcutstatus')) alert(msg);
    return salesImportFeedback(msg);
  }
}

let fdWorkerPromise,
  fdCandidates = [];
function fdNorm(t) {
  return String(t || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^а-яa-z0-9]+/g, " ")
    .trim();
}
function reconciliationUI(r) {
  if(!r)return '<p>Нет сопоставимой пары снимков и ожидаемых заявок для сверки.</p>';
  return '<p>Сверка '+esc(r.from)+' → '+esc(r.to)+' · ожидалось '+forecastLit(r.expected)+
    ' · прирост KPI '+forecastLit(r.actual)+' · разница '+signedChange(r.difference,'л')+'<br>'+
    (r.within?'В пределах допуска. Совпадение агрегатов не подтверждает отдельную отгрузку.':'Проверьте сроки вывоза, возвраты и статус учёта.')+'</p>';
}
function calendarUI() {
  const today = new Date().toLocaleDateString('sv-SE');
  return '<details><summary>Рабочий календарь</summary><p>Заявки: пятидневка, праздники и переносы Казахстана за 2026 год. Для других лет используется пятидневка. Отгрузка: календарная задержка с отдельными исключениями.</p>' +
    '<label>Дата<input type="date" id="workDate" value="'+today+'"></label><label>Календарь<select id="workKind"><option value="orders">Заявки</option><option value="dispatch">Отгрузки</option></select></label>' +
    '<label>День<select id="workType">'+['По умолчанию','Рабочий','Выходной','Праздник','Перенесённый рабочий','Внеплановый рабочий','Отпуск','Сокращённый'].map(t=>'<option>'+t+'</option>').join('')+'</select></label>' +
    '<label>Доля сокращённого дня<input type="number" id="workPart" min="0.01" max="1" step="0.01" value="0.5"></label><button onclick="editCalendar()">Сохранить день</button>' +
    ['orders','dispatch'].flatMap(kind=>Object.entries(s.workCalendar?.[kind]||{}).sort().map(([d,v])=>'<p>'+esc(d)+' · '+(kind==='orders'?'заявки':'отгрузки')+' · '+esc(v.type)+' · '+fmt(v.fraction)+'</p>')).join('')+'</details>';
}
function editCalendar() {
  const day=$('workDate').value, kind=$('workKind').value, type=$('workType').value;
  const fraction=type==='Сокращённый'?Number($('workPart').value):Number(!['Выходной','Праздник','Отпуск'].includes(type));
  if (!validDate(day)||!['orders','dispatch'].includes(kind)||!Number.isFinite(fraction)||fraction<0||fraction>1||(type==='Сокращённый'&&fraction===0)) return alert('Проверьте дату и долю дня');
  const exceptions={...s.workCalendar?.[kind]};
  if(type==='По умолчанию') delete exceptions[day]; else exceptions[day]={type,fraction};
  if(commitState({...s,workCalendar:{...s.workCalendar,[kind]:exceptions}})) render();
}

function forecastControls() {
  const p = s.forecastPrefs || {};
  return (
    '<section><h3>Уточнение прогноза</h3>'+calendarUI()+'<label>Допуск сверки, л<input type="number" min="0" step="0.1" value="'+(s.reconciliationTolerance??1)+'" onchange="if(this.value && +this.value>=0 && commitState({...s,reconciliationTolerance:+this.value}))render()"></label><label>Дней от заявки до отгрузки</label><input type="number" min="0" max="7" value="' +
    (p.ship ?? 1) +
    '" onchange="setForecastPref(\'ship\',this.value)"><label>Дней от отгрузки до детализации</label><input type="number" min="0" max="7" value="' +
    (p.lag ?? 1) +
    '" onchange="setForecastPref(\'lag\',this.value)"><small>Настраиваемые допущения, не подтверждённые правила KPI. Старые неотмеченные отчёты показываются отдельно, чтобы не удваивать факт.</small></section>'
  );
}
function setForecastPref(key, value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 7) return;
  if (commitState({ ...s, forecastPrefs: { ...s.forecastPrefs, [key]: n } }))
    render();
}
function kpiGoalSelect(cat,value) {
  const n=Number(value);
  if(!kpiCategory(cat)||!Number.isFinite(n)||n<0||n>300) return;
  if(commitState({...s,monthGoals:{...s.monthGoals,[cat]:n}})) render();
}
function forecastPct(v) {return v==null?'—':fmt(v)+'%';}
function forecastLit(v) {return v==null?'—':fmt(v)+' л';}
function signedChange(v,unit) {return v==null?'Нет истории':(v>0?'+':'')+fmt(v)+' '+unit;}
function kpiProjectionUI() {
  const p=currentProjection(new Date().toLocaleDateString('sv-SE'));
  if(!p) return '<section><h3>Прогноз KPI</h3><p>Ожидается датированная детализация текущего месяца.</p><button onclick="go(6)">Загрузить отчёт</button></section>';
  const cards=p.items.map(x=>{
    const goals=[90,100,120].map(v=>'<button aria-pressed="'+(v===x.goal)+'" class="'+(v===x.goal?'selected':'')+'" onclick="kpiGoalSelect(\''+x.cat+'\','+v+')">'+v+'%</button>').join('');
    return '<article class="task forecast-card"><div class="stocktop"><h3>'+(x.cat==='CSD'?'CSD / Pepsi':x.cat)+'</h3><b>'+forecastPct(x.now)+'</b></div>'+
      '<small>Цель '+forecastPct(x.goal)+'</small><div class="stockchips">'+goals+'</div>'+
      '<div class="grid"><div><small>После вывоза</small><h3>'+forecastPct(x.next)+'</h3></div><div><small>Конец месяца</small><h3>'+forecastPct(x.end)+'</h3></div></div>'+
      '<p>'+forecastLit(x.fact)+' из '+forecastLit(x.plan)+' · '+signedChange(x.deltaLit,'л')+'</p>'+
      '<details><summary>Темп, заявки и сценарии</summary>'+reconciliationUI(x.reconciliation)+'<p>Заявки сегодня · '+(x.hasToday?forecastLit(x.todayLit):'Нет отчёта')+
      '<br>Ожидаемый вывоз завтра · '+forecastLit(x.tomorrowLit)+'<br>Ожидается в этом месяце · '+forecastLit(x.pending)+' (Sell-in '+forecastLit(x.sellin)+')'+
      '<br>Предположительно учтено · '+forecastLit(x.uncertain)+'</p><p>До цели от факта · '+forecastLit(x.leftFromFact)+'<br>С учётом ожидаемого · '+forecastLit(x.left)+
      '<br>Достоверность · '+esc(x.confidence)+'<br>Изменение темпа (3 против 10 рабочих дней) · '+signedChange(x.trend,'л/день')+'<br>Темп итоговых заявок · '+forecastLit(x.orderRate)+'<br>Актуальный темп · '+forecastLit(x.rate)+'/раб. день<br>Нужно в день для новых заявок · '+(x.days===0 && x.left>0?'Рабочие дни закончились':forecastLit(x.need))+'</p><p>Среднее по интервалам · '+forecastLit(x.pace.mean)+'<br>Последние 3 / 5 / 10 рабочих дней · '+[x.pace.last3,x.pace.last5,x.pace.last10].map(forecastLit).join(' / ')+'</p>'+
      (x.end===null?'<p>Недостаточно данных для прогноза закрытия.</p>':'<p>Консервативный · '+forecastPct(x.low)+'<br>Наиболее вероятный · '+forecastPct(x.end)+'<br>Оптимистичный · '+forecastPct(x.high)+'<br>К цели · '+signedChange(x.variance,'л')+'</p>')+
      '<label>Своя цель, %<input type="number" min="0" max="300" value="'+x.goal+'" onchange="if(this.value)kpiGoalSelect(\''+x.cat+'\',this.value)"></label>'+
      categoryUnitsUI(x.cat,x.left??0,x.days)+'</details></article>';
  });
  return '<section><h3>Прогноз KPI</h3><small>Факт на '+p.asOf+' · рабочих дней для новых заявок '+p.days+'</small>'+cards.join('')+
    '<details><summary>Сравнение детализаций</summary>'+kpiComparisonUI(p)+'</details>'+
    '<details><summary>Как рассчитан прогноз</summary><p>Даты вывоза и отражения задаются в настройках. Заявка исключается из ожидаемых, когда её расчётная дата отражения достигнута в загруженной детализации. Спорные отчёты можно уточнить в истории Monolit.</p>'+
    '<p>Заявки относятся к месяцу вывоза. В прогноз после завтрашнего вывоза входят ожидаемые заявки этого месяца со сроком до завтра. Sell-in входит в объём один раз.</p>'+
    '<p>При наличии трёх проверочных интервалов выбирается наименьшая суммарная абсолютная ошибка последовательных прогнозов между общим средним, пятидневным средним и медианой окон. При короткой истории темп — медиана доступных средних по всем интервалам и окнам в 3, 5 и 10 рабочих дней. При трёх итоговых Monolit за последние 14 дней темп усредняется с медианой до пяти последних итоговых заявок. Равные веса — рабочее допущение. Заявки за сегодня вычитаются из оставшейся возможности сегодняшнего дня. Разброс — медианное абсолютное отклонение интервальных темпов. Это расчётные сценарии без оценки вероятности. Для новых заявок остаются рабочие дни без итогового Monolit, если вывоз успевает до конца месяца.</p></details>'+
    '<details><summary>История прогнозов</summary>'+forecastHistoryUI()+'<button onclick="saveForecast()">Сохранить прогноз</button></details></section>';
}
function kpiComparisonUI(p){
  if(!p?.previousDate) return '<p>Нет предыдущей датированной детализации за этот месяц.</p>';
  return '<p>'+esc(p.previousDate)+' → '+esc(p.asOf)+'</p>'+p.items.map(x=>'<p><b>'+x.cat+'</b> · '+forecastLit(x.previousFact)+' → '+forecastLit(x.fact)+' ('+signedChange(x.deltaLit,'л')+')<br>'+forecastPct(x.previousPct)+' → '+forecastPct(x.now)+' ('+signedChange(x.deltaPP,'п.п.')+')</p>').join('');
}
function monoForecast(){
  const p=currentProjection(new Date().toLocaleDateString('sv-SE'));
  return (p?.items||[]).map(x=>({cat:x.cat,goal:x.goal,a:x.now,b:x.next,c:x.next,left:x.left,plan:x.plan,uncertain:x.uncertain}));
}

function monoSummary() {
  let f = monoForecast();
  return (
    "<section><h3>Прогноз KPI</h3>" +
    (f.length
      ? f
          .map(
            (x) =>
              "<div>" +
              esc(x.cat) +
              " · <b>" +
              fmt(x.c) +
              "%</b> · " +
              fmt(x.c - x.a) +
              " п.п.</div>",
          )
          .join("")
      : "<small>Загрузите детализацию и подтвердите её дату.</small>") +
    '<p><button onclick="go(2)">Открыть прогноз</button></p></section>'
  );
}
function partialShipmentUI(report) {
  return '<details><summary>Подтверждённая часть в KPI</summary><small>Введите учтённые литры только при наличии документа с привязкой к заявке.</small>' +
    ['BEER','Flash','CSD','Lipton'].filter(c=>salesVolume(report,c)>0).map(c=>{
      const partial=report.accounted?.[c];
      return '<label>'+c+' · из '+forecastLit(salesVolume(report,c))+'<input type="number" min="0" step="0.01" data-lit value="'+(partial?.lit??'')+'"></label><label>Документ<input data-evidence value="'+esc(partial?.evidence||'')+'"></label><button data-day="'+report.date+'" data-cat="'+c+'" onclick="savePartialShipment(this)">Сохранить '+c+'</button>';
    }).join('')+'</details>';
}
function savePartialShipment(button) {
  const day=button.dataset.day,cat=kpiCategory(button.dataset.cat),report=s.monolit?.[day];
  if(!report||!cat)return;
  const evidence=button.previousElementSibling.querySelector('input').value.trim();
  const value=button.previousElementSibling.previousElementSibling.querySelector('input').value;
  const lit=Number(value),accounted={...report.accounted};
  if(!value) delete accounted[cat];
  else if(!evidence || !Number.isFinite(lit)||lit<0||lit>salesVolume(report,cat))return alert('Проверьте литры и укажите подтверждающий документ');
  else accounted[cat]={lit,evidence,at:new Date().toISOString()};
  const updated={...report,accounted},month=day.slice(0,7),archive=s.monthArchives?.[month];
  const next={...s,monolit:{...s.monolit,[day]:updated}};
  if(archive?.monolit?.[day])next.monthArchives={...s.monthArchives,[month]:{...archive,monolit:{...archive.monolit,[day]:updated}}};
  if(commitState(next))render();
}
function setMonoStage(day,final) {
  const report=s.monolit?.[day];
  if(!report || !validDate(day)) return;
  const stage=final?'final':'interim';
  const updated={...report,stage,versions:[...(report.versions||[]),{at:new Date().toISOString(),stage,rows:report.rows.length,total:report.total}]};
  const next={...s,monolit:{...s.monolit,[day]:updated}};
  const month=day.slice(0,7),archive=s.monthArchives?.[month];
  if(archive?.monolit?.[day]) next.monthArchives={...s.monthArchives,[month]:{...archive,monolit:{...archive.monolit,[day]:updated}}};
  if(commitState(next))render();
}
function monoUI() {
  const reports=Object.values(s.monolit||{}).sort((a,b)=>b.date.localeCompare(a.date));
  return '<section><h3>Отчёты Monolit</h3><small>Литры с учётом Sell-in. Учёт в детализации можно уточнить для отдельного отчёта.</small>'+
    (reports.length ? reports.map(r => {
      const day=r.date,status=s.shipmentStatus?.[day]||'unknown';
      return '<details><summary>'+day+' · '+fmt(r.total)+' ₸</summary>'+
        '<label><input type="checkbox" '+(r.stage==='final'?'checked':'')+' onchange="setMonoStage(\''+day+'\',this.checked)"> Итоговый отчёт дня</label>' +
        partialShipmentUI(r)+(r.review?'<p>Объём изменился. Проверьте статус учёта отгрузки.</p>':'')+
        (r.versions||[]).map(v=>'<small>'+esc(v.at)+' · '+(v.stage==='final'?'итоговый':'промежуточный')+' · строк '+fmt(v.rows)+' · '+fmt(v.total)+' ₸</small>').join('')+
        ['BEER','Flash','CSD','Lipton','Прочее'].map(cat=>'<p>'+cat+' · '+forecastLit(salesVolume(r,cat))+'</p>').join('')+
        '<p>В том числе Sell-in · '+forecastLit(r.rows.reduce((n,x)=>n+(x.promo?x.lit:0),0))+'</p>'+
        '<label><input type="checkbox" style="width:auto" '+(s.monoIncluded?.[day]?'checked':'')+' onchange="setMonoIncluded(\''+day+'\',this.checked)"> Уже учтён в факте KPI</label>'+
        '<label>Учёт заявки<select onchange="setShipmentStatus(\''+day+'\',this.value)">'+
        [['unknown','По датам отчётов'],['notIncluded','Точно ещё не учтена'],['shippedNotIncluded','Отгружена и ещё не учтена'],['cancelled','Заявка отменена']].map(([v,label])=>'<option value="'+v+'" '+(status===v?'selected':'')+'>'+label+'</option>').join('')+
        '</select></label></details>';
    }).join('') : '<p>Пока нет загруженных отчётов.</p>')+'</section>';
}

if (!s.weekRoute) {
  s.weekRoute = {};
  save();
}

function homeRoute() {
  routePoint = null; visitConflict = null;
  delete s.routeDay;
  routeFilter = "all";
  routeQuery = "";
  save();
  go(10);
}
function fitRules(type, beer) {
  const rules = [],
    add = (key, label, idx, max, items) =>
      rules.push({ key, label, idx, max, items });
  const item = (label, re, count = 1) => ({ label, re, count });
  const pepsi = (v) => new RegExp("pepsi(?!.*zero).*" + v, "i");
  const lip = (taste, v) => {
    const aliases = {
      манго: "(?:манго|mango)",
      персик: "(?:персик|peach)",
      лимон: "(?:лимон|lemon)",
      малина: "(?:малин|raspberry)",
    };
    const volume = v === "1[.,]0" ? "1(?:[.,]0)?" : v;
    return new RegExp(
      "(?=.*(?:lipton|липтон))(?=.*" +
        (aliases[taste] || taste) +
        ")(?=.*(?:^|[^\\d.,])" +
        volume +
        "(?=\\s*(?:л|l|литр|[*×xх]|$)))",
      "i",
    );
  };
  const flash = [
    item("Flash Ultra 0,43 / 0,45 л", /flash.*ultra.*0[.,]4[35]/i),
    item(
      "Flash Classic 0,43 / 0,45 л",
      /flash.*energy(?!.*(?:ultra|bubble|exotic|mojito|pomegranate|night|peach|morning|berry|tropical|mango|apple)).*0[.,]4[35]/i,
    ),
    item("Flash Ultra 0,25 л", /flash.*ultra.*0[.,]25/i),
    item("Два дополнительных вкуса Flash", /flash/i, 2),
  ];
  if (type === "pepsi" || type === "flex") {
    add("csd", "CSD", 11, 40, [
      ...["2[.,]0", "1[.,]0", "0[.,]5", "0[.,]45"].map((v, i) =>
        item(
          ["Pepsi 2 л", "Pepsi 1 л", "Pepsi 0,5 л", "Pepsi 0,45 л"][i],
          pepsi(v),
        ),
      ),
      item("Mirinda 1 л", /mirinda.*1(?:[.,]0)?\s*(?:л|l|\*)/i),
    ]);
    add("lipton", "Lipton", 12, 20, [
      item("Lipton персик 1 л", lip("персик", "1[.,]0")),
      item("Lipton лимон 1 л", lip("лимон", "1[.,]0")),
      ...(type === "flex"
        ? []
        : [
            item("Lipton малина 1 л", lip("малина", "1[.,]0")),
            item("Lipton манго 1 л", lip("манго", "1[.,]0")),
          ]),
    ]);
    add("flash", "Flash", 15, 20, flash);
    add("focusNon", "Focus + NPD", 13, 10, [
      {
        ...item("Pepsi Zero · объём уточнить", /pepsi.*zero.*0[.,](?:5|45)/i),
        unconfirmed: true,
      },
      item("7UP 0,45 л", /7up.*0[.,]45/i),
      {
        ...item("Mirinda · объём уточнить", /mirinda.*0[.,](?:5|45)/i),
        unconfirmed: true,
      },
      item("Lipton лимон 0,5 л", lip("лимон", "0[.,]5")),
      item("Lipton персик 0,5 л", lip("персик", "0[.,]5")),
    ]);
    add("taste", "Taste", 14, 10, [
      item("Lipton малина 0,5 л", lip("малина", "0[.,]5")),
      item("Lipton манго 0,5 л", lip("манго", "0[.,]5")),
    ]);
  } else if (type === "flash" || type === "none") {
    add("csd", "CSD", 11, 40, [
      item("Pepsi 2 л", pepsi("2[.,]0")),
      item("Pepsi 1 л", pepsi("1[.,]0")),
    ]);
    add("lipton", "Lipton", 12, 30, [
      item("Lipton персик 1 л", lip("персик", "1[.,]0")),
      item("Lipton лимон 1 л", lip("лимон", "1[.,]0")),
    ]);
    add(
      "flash",
      "Flash",
      15,
      30,
      type === "none" ? [item("Два SKU Flash на выбор", /flash/i, 2)] : flash,
    );
  }
  if (beer === "yes" || beer === "none") {
    add("national", "Beer · национальная", 0, beer === "yes" ? 30 : 92, [
      item("Большая Кружка Мягкое 0,43 л", /большая кружка.*мягк.*0[.,]43/i),
      item("Жатецкий Гусь крепкое 0,43 л", /жатецкий.*крепкое.*0[.,]43/i),
      item("Жатецкий Гусь экспортное 0,43 л", /жатецкий.*экспортное.*0[.,]43/i),
      item(
        "Жатецкий Гусь классический 0,43 л",
        /жатецкий гусь(?!.*(?:new year|крепк|экспорт|мягк|№0|пшенич|светл)).*бан.*0[.,]43/i,
      ),
      item(
        "Карлсберг банка 0,43 / 0,45 л",
        /(?:carlsberg|карлсберг)(?!.*(?:безалкоголь|0[.,]0)).*(?:бан|can).*0[.,]4[35]/i,
      ),
      item(
        "Хольстен Light банка 0,43 л",
        /(?:holsten|хольстен).*light.*бан.*0[.,]43/i,
      ),
    ]);
    add("afb", "AFB", 3, beer === "yes" ? 11 : 5, [
      item("Жатецкий Гусь №0", /жатецкий.*№0/i),
    ]);
    if (beer === "yes") {
      add("npd", "NPD", 2, 15, [
        item(
          "Garage Raspberry Currant",
          /(?=.*garage)(?=.*raspberry.*currant)(?=.*(?:бут|glass|bottle))/i,
        ),
        item(
          "Garage Hardcore Soju",
          /(?=.*garage)(?=.*soju)(?=.*(?:бан|can))/i,
        ),
      ]);
      add("focusBeer", "Beer Focus", 1, 20, [
        item(
          "Carlsberg бутылка",
          /(?:carlsberg|карлсберг)(?!.*(?:0[.,]0|безалкоголь)).*бут/i,
        ),
        item("Holsten Light бутылка", /(?:holsten|хольстен).*light.*бут/i),
        item("1664 Blanc бутылка", /(?:1664|кроненбург|kronenbourg).*бут/i),
        item("Garage Black Cherry 0,4 л", /garage.*black cherry.*бут/i),
        item("1664 Blanc банка", /(?:1664|кроненбург|kronenbourg).*бан/i),
        item(
          "Holsten Premium банка",
          /(?:holsten|хольстен).*(?:premium|pilsener|pilsner|пилс|премиум).*бан/i,
        ),
        item("Garage Hardcore Mango 0,43 л", /garage.*mango.*бан/i),
        item(
          "Жатецкий Гусь мягкое банка",
          /(?:жатецкий|zatecky).*(?:мягк|myagk).*бан/i,
        ),
        item("Somersby Blackberry 0,43 л", /somersby.*blackberry/i),
        item(
          "Holsten Premium бутылка",
          /(?:holsten|хольстен).*(?:premium|pilsener|pilsner|пилс|премиум).*бут/i,
        ),
      ]);
    }
  }
  return rules.map((g) => ({
    ...g,
    items: g.items.map((x) => {
      const p = productInfo(x.label);
      return {
        ...x,
        brand: p.brand || null,
        flavor: x.count > 1 ? null : p.flavor || null,
        volume: x.count > 1 || x.label.includes("/") ? null : p.volume,
        container: p.container || null,
        flavors: x.count > 1 && x.label.includes("дополнительных"),
      };
    }),
  }));
}
function fitCriterion(fm, g) {
  const patterns = {
    national: /^Нац.*группа.*ХО/i,
    focusBeer: /^Focus.*ХО/i,
    npd: /^NPD/i,
    afb: /^AFB/i,
    csd: /CSD/i,
    lipton: /Lipton/i,
    focusNon: /^Focus\+NPD/i,
    taste: /Tast[ye]/i,
    flash: /^Flash/i,
  };
  const index = fm.criterionHeaders?.findIndex((h) => patterns[g.key].test(h));
  return fm.criteria[index >= 0 ? index : g.idx];
}
function skuKey(name) {
  return name
    .toLowerCase()
    .replace(/0[.,]4[35]/g, "0.4")
    .replace(/[^\p{L}\p{N}]/gu, "");
}



function fitKey(r, t) {
  return t?.id ? "shop:" + t.id : routeKey(r);
}






function fitLink(name, address, id) {
  const old = routeKey({ name, address });
  s.fitLinks ??= {};
  const key = routeNorm(name, true) + "|" + routeNorm(address, true);
  if (id) {
    s.fitLinks[key] = id;
    s.fitEquipment ??= {};
    if (s.fitEquipment[old] && !s.fitEquipment["shop:" + id])
      s.fitEquipment["shop:" + id] = { ...s.fitEquipment[old] };
  } else delete s.fitLinks[key];
  save();
  render();
}

function canonicalShelfKey(key) {
  if (String(key).startsWith("shop:")) return key;
  const [name, address = ""] = String(key).split("\u001f");
  const { t, fm } = resolveShop({ name, address });
  return fitKey({ name, address }, t || fm);
}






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




async function pricePdfLines(data){
      let lines=[];
      const pdfjs = await import(
        "./vendor/pdf/pdf.min.mjs"
      );
      pdfjs.GlobalWorkerOptions.workerSrc =
        "./vendor/pdf/pdf.worker.min.mjs";
      const pdf = await pdfjs.getDocument({
        data: new Uint8Array(data),
        isEvalSupported: false,
      }).promise;
      try {
        if (pdf.numPages > 100) throw Error("Слишком много страниц");
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i),
            tc = await page.getTextContent(),
            groups = [];
          for (const item of tc.items) {
            if (!item.str?.trim()) continue;
            let g = groups.find((g) => Math.abs(g.y - item.transform[5]) < 2);
            if (!g) {
              g = { y: item.transform[5], items: [] };
              groups.push(g);
            }
            g.items.push(item);
          }
          for (const g of groups.sort((a, b) => b.y - a.y))
            lines.push(
              g.items
                .sort((a, b) => a.transform[4] - b.transform[4])
                .map((x) => x.str)
                .join(" "),
            );
        }
      } finally {
        await pdf.destroy();
      }

 return lines;
}

function parsePricePDF(lines){
 const header=lines.some(l=>/прайс-лист\s+mix/i.test(l))&&lines.some(l=>/цена,\s*KZT/i.test(l)&&/шт\.\/уп\./i.test(l));
 if(!header)return null;
 const rows=[];
 for(const l of lines){
 const m=l.trim().match(/^(.+?)\s+(\d+(?:[.,]\d+)?|—)\s+(\d+|—)\s+(\d+[.,]\d{2})$/u);
 if(!m)continue;
 const price=Number(m[4].replace(",",".")),pack=m[3]==="—"?null:Number(m[3]),volume=m[2]==="—"?null:Number(m[2].replace(",","."));
 if(!Number.isFinite(price)||price<0||pack!==null&&pack<1)throw Error("Некорректная строка прайса");
 rows.push({name:m[1],volume,pack,price,multi:/мультипак/i.test(m[1])});
 }
 if(!rows.length)throw Error("Не найдены цены в прайсе");
 return rows;
}
function parsePriceTable(table) {
  const header=(table[0] || []).map(v=>String(v).trim().toLowerCase());
  const [name,volume,pack,price,unit,category]=["наименование","объём, л","шт. в упаковке","цена, kzt","ед.","категория"].map(k=>header.indexOf(k));
  if ([name,volume,pack,price].includes(-1)) return null;
  const number=v=>v==null || v==="" || v==="—" ? null : Number(String(v).replace(/\s/g,"").replace(",","."));
  return table.slice(1).filter(r=>r.some(v=>String(v??"").trim())).map(r=>{
    const item={name:String(r[name]||"").trim(),volume:number(r[volume]),pack:number(r[pack]),price:number(r[price]),unit:String(r[unit]||""),group:String(r[category]||""),multi:/мультипак/i.test(r[name])};
    if (!item.name || !Number.isFinite(item.price) || item.price<0 || item.volume!==null && !(Number.isFinite(item.volume)&&item.volume>0) || item.pack!==null && !(Number.isInteger(item.pack)&&item.pack>0)) throw Error("Некорректная строка прайса Excel");
    return item;
  });
}
function listedPrices() {
  const rows=s.priceBook?.rows || [];
  const extra=[["Pepsi",2.5],["Mirinda",2],["7UP",2]].filter(([brand,volume])=>!rows.some(r=>productInfo(r.name).brand===brand && r.volume===volume && !r.multi && !/zero|без сахара/i.test(r.name)));
  return [...rows,...extra.map(([name,volume])=>({name,volume,price:null,pack:null}))];
}
async function savePricePDF(lines,name) {
  const rows = parsePricePDF(lines);
  if (!rows) throw Error("Нужен текстовый PDF в формате Прайс-лист MIX");
  return savePriceRows(rows,name);
}
async function savePriceRows(rows,name) {
  if (!rows.length) throw Error("Пустой прайс");
  if (contentSame(s.priceBook?.rows,rows)) return salesImportFeedback("Прайс уже загружен · " + rows.length + " позиций");
  if (s.priceBook && !confirm("Заменить текущий прайс? Новых позиций: " + rows.length)) return salesImportFeedback("Замена прайса отменена");
  const lastImport = await stashImportUndo(importUndoState(["priceBook","salesImportLog"]));
  if (!commitState({...s,lastImport,priceBook:{name,rows,importedAt:new Date().toISOString()},
      salesImportLog:appendImportLog("Прайс","",rows.length,name)})) throw Error("Прайс не сохранён");
  render();
  return salesImportFeedback("Прайс · " + rows.length + " позиций");
}
function priceImport(file) { return importSelected(file); }
function priceBookUI() {
  return '<section><h3>Прайс</h3><small>' + esc(s.priceBook?.name || "Прайс не загружен") +
    ' · ' + listedPrices().length + ' позиций</small><details><summary>Обновить прайс Excel или PDF</summary><input type="file" accept=".xlsx,.xls,.pdf" onchange="if(this.files[0])priceImport(this.files[0])"></details><p id="priceImportStatus" role="status"></p>' +
    '<label for="priceQuery">Поиск товара</label><input type="search" id="priceQuery" placeholder="Название или объём" oninput="priceBookSearch(this.value)"><label for="priceCategory">Категория</label><select id="priceCategory" onchange="priceBookSearch(document.getElementById(&quot;priceQuery&quot;).value)"><option>Все</option><option>FLASH</option><option>BEER</option><option>CSD</option><option>LIPTON</option><option>Прочее</option></select><div id="priceBookResults"></div></section>';
}
function priceSearchText(value) {
  return value.toLowerCase().replace(/,/g,".").replace(/(\d+)\.0+(?!\d)/g,"$1")
    .replace(/пепси/g,"pepsi").replace(/миринда/g,"mirinda").replace(/7[ -]?(?:ап|up)/g,"7up");
}
function priceGroup(row) {
  if (/^пиво/i.test(row.group)) return "BEER";
  if (/концентраты|стаканчики/i.test(row.group)) return "Прочее";
  return productInfo(row.name).cat;
}
function priceBookSearch(q,limit = 30) {
  const el = $("priceBookResults");
  if (!el) return;
  const tokens = priceSearchText(q.trim()).split(/\s+/);
  const category = $("priceCategory")?.value || "Все";
  const rows = listedPrices().map((r,i) => ({r,i})).filter(({r}) => {
    const text = priceSearchText(r.name + " " + (r.volume ?? "") + " л " + (r.unit || ""));
    const info = productInfo(r.name);
    return !info.discontinued && (category === "Все" || category === priceGroup(r)) && tokens.every(token => text.includes(token));
  });
  el.innerHTML = rows.slice(0,limit).map(({r,i}) => '<div class="task"><b>' + esc(r.name) + ' ' + esc(r.volume ?? "") +
    '</b><small> · ' + (r.price==null?'Цена не указана':fmt(r.price)+' ₸') + (r.pack ? ' · ' + r.pack + ' шт./уп.' : '') +
    '</small><button onclick="priceBookAdd(' + i + ')">+ Добавить</button></div>').join("") || "<small>Нет товаров</small>";
  if (rows.length > limit) el.insertAdjacentHTML('beforeend','<button onclick="priceBookSearch(document.getElementById(&quot;priceQuery&quot;).value,' + (limit + 30) + ')">Ещё товары</button>');
}
function priceBookAdd(i){
 const r=listedPrices()[i];if(!r)return;
 const item={name:r.name+" "+(r.volume??"")+(r.multi?" (комплект)":""),price:r.price==null?"":String(r.price),qty:"1",pack:r.multi||!r.pack?"":String(r.pack),mode:"unit",multi:r.multi,unknownPack:!r.pack||r.multi};
 if(priceCalcRows.length===1&&!priceCalcRows[0].name&&!priceCalcRows[0].price)priceCalcRows[0]=item;else priceCalcRows.push(item);
 priceCalcRefresh();
}


async function fitPhotosImport(file){
 try{
 if(file.size>2000000)throw Error("Слишком большой файл фотографий");
 const p=JSON.parse(await file.text());
 if(p.type!=="mix-fit-photos-v1"||!p.images||Object.keys(p.images).length!==21||!Object.values(p.images).every(v=>typeof v==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)))throw Error("Некорректный комплект FIT");
 if(commitState({...s,fitGuidePhotos:p.images}))render();
 }catch(e){alert(e.message);}
}
const FIT_BUILTIN_PHOTOS = {
  "Большая Кружка Мягкое": "icons/fit/sku-01.jpg",
  "Жатецкий Гусь экспортное": "icons/fit/sku-02.jpg",
  "Жатецкий Гусь крепкое": "icons/fit/sku-03.jpg",
  "Жатецкий Гусь классический": "icons/fit/sku-04.jpg",
  "Carlsberg банка": "icons/fit/sku-05.jpg",
  "Holsten Light банка": "icons/fit/sku-06.jpg",
  "Carlsberg бутылка": "icons/fit/sku-07.jpg",
  "Holsten Light бутылка": "icons/fit/sku-08.jpg",
  "1664 Blanc бутылка": "icons/fit/sku-09.jpg",
  "Garage Black Cherry бутылка": "icons/fit/sku-10.jpg",
  "1664 Blanc банка": "icons/fit/sku-11.jpg",
  "Holsten Premium банка": "icons/fit/sku-12.jpg",
  "Garage Hardcore Mango банка": "icons/fit/sku-13.jpg",
  "Жатецкий Гусь мягкое банка": "icons/fit/sku-14.jpg",
  "Somersby Blackberry банка": "icons/fit/sku-15.jpg",
  "Somersby Strawberry-Kiwi банка": "icons/fit/sku-16.jpg",
  "Holsten Premium бутылка": "icons/fit/sku-17.jpg",
  "Garage Raspberry Currant бутылка": "icons/fit/sku-18.jpg",
  "Garage Hardcore Soju банка": "icons/fit/sku-19.jpg",
  "Жатецкий Гусь №0 пшеничное": "icons/fit/sku-20.jpg",
  "Жатецкий Гусь №0 светлое": "icons/fit/sku-21.jpg"
};
function fitGuidePhoto(n){
 const keys=n==="Жатецкий Гусь №0 пшеничное ИЛИ светлое"?["Жатецкий Гусь №0 пшеничное","Жатецкий Гусь №0 светлое"]:[n];
 return keys.map(k=>/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s.fitGuidePhotos?.[k])?s.fitGuidePhotos[k]:FIT_BUILTIN_PHOTOS[k]).filter(Boolean).map(v=>'<img loading="lazy" alt="" src="'+v+'" style="width:48px;height:92px;object-fit:contain;background:white;border-radius:6px">').join("");
}

function reportFitDay(report) {
  const month=periodMonth(report?.period);
  return month && validDate(report?.dataAsOf) && report.dataAsOf.startsWith(month+"-") ? report.dataAsOf : null;
}
function fitReportPair(month = s.activeMonth) {
  const current = month===s.activeMonth ? s.detail : s.monthArchives?.[month]?.detail;
  if (!current || periodMonth(current.period)!==month) return {current:null,previous:null};
  const candidate = month===s.activeMonth ? s.detailPrevious : null;
  const previous = candidate && periodMonth(candidate.period)===month ? candidate :
    (s.detailHistory||[]).findLast(r=>periodMonth(r.period)===month && (!r.dataHash || r.dataHash!==current.dataHash));
  return {current,previous:previous||null};
}
function reportFitId(row) {
  const name=row.name??row.a??"", address=row.address??row.b??"";
  const explicit=s.fitLinks?.[routeNorm(name,true)+"|"+routeNorm(address,true)] || row.kpiId || row.shopId || row.id;
  if(explicit) return normalizeId(explicit);
  const linked=linkedOutlet(row); if(linked?.kpiId || linked?.id)return normalizeId(linked.kpiId||linked.id);
  const clients=(s.clients||[]).filter(c=>c.a===name && c.b===address);
  return clients.length===1 ? normalizeId(clients[0].kpiId) : "";
}
const reportFitIndexes = new WeakMap();
function reportFitIndex(report) {
  if(!Array.isArray(report?.fit)) return new Map();
  if(reportFitIndexes.has(report.fit))return reportFitIndexes.get(report.fit);
  const index=new Map();
  for(const row of report.fit) {
    const id=normalizeId(row.id);
    if(id)index.set(id,index.has(id) ? null : row);
  }
  reportFitIndexes.set(report.fit,index);
  return index;
}
function fitMetric(previous,current,field) {
  const percent=value=>Number.isFinite(value) ? Math.round(value*1000000)/10000 : null;
  const before=percent(previous?.[field]), after=percent(current?.[field]);
  const delta=before!==null && after!==null ? Math.round((after-before)*10000)/10000 : null;
  const status=after===null?"missing":before===null?"new":delta>0?"up":delta<0?"down":"same";
  return {current:after,previous:before,delta,status};
}
function getReportFit(row, month=s.activeMonth) {
  const {current,previous}=fitReportPair(month), id=reportFitId(row);
  const before=reportFitIndex(previous).get(id), after=reportFitIndex(current).get(id);
  const comparable=!before?.criterionHeaders || !after?.criterionHeaders || contentSame(before.criterionHeaders,after.criterionHeaders);
  return {id,comparable,currentDate:reportFitDay(current),previousDate:reportFitDay(previous),beer:fitMetric(comparable?before:null,after,"beer"),non:fitMetric(comparable?before:null,after,"non")};
}
function fitLinkControlUI(row,index) {
  if(!s.detail?.fit?.length)return "";
  const id=reportFitId(row), valid=[...reportFitIndex(s.detail)].filter(([_,r])=>r);
  if(!valid.length)return "";
  const name=routeNorm(row.name), address=addressKey(row.address);
  const candidates=valid.filter(([_,r])=>routeNorm(r.name.split("(")[0])===name && address && address===addressKey(shopAddress(r)));
  const options=[...candidates,...valid.filter(x=>!candidates.includes(x))];
  return '<details class="fit-link"><summary>'+(id?'Сопоставление с KPI':'Сопоставить с детализацией')+'</summary><label>Точка в отчёте<select><option value="">Выберите точку</option>'+
    options.map(([k,r])=>'<option value="'+esc(k)+'" '+(id===k?'selected':'')+'>'+esc(r.name)+' · '+esc(k)+'</option>').join('')+
    '</select></label><button onclick="confirmReportFitLink('+Number(index)+',this.previousElementSibling.querySelector(\'select\').value)">Подтвердить</button></details>';
}
function confirmReportFitLink(index,id) {
  const row=routeRows(routeDate())[index];
  if(!row || !reportFitIndex(s.detail).get(id))return;
  const key=routeNorm(row.name,true)+"|"+routeNorm(row.address,true);
  if(commitState({...s,fitLinks:{...s.fitLinks,[key]:id}}))render();
}
function reportFitMetricUI(label,metric) {
  const value=v=>v===null?"Нет данных":fmt(v)+"%";
  const difference=metric.current===null?"Нет данных":metric.previous===null?"Нет истории":
    metric.delta===0?"Без изменений":(metric.delta>0?"↑ +":"↓ −")+fmt(Math.abs(metric.delta))+" п.п.";
  return '<div class="rtfit"><small>'+esc(label)+'</small><strong>'+value(metric.current)+'</strong><small class="fit-'+metric.status+'">'+difference+'</small>'+
    (metric.previous!==null?'<small>Было '+value(metric.previous)+'</small>':'')+'</div>';
}
function fitSummary(current,previous) {
  const now=reportFitIndex(current), before=reportFitIndex(previous), result={};
  for(const field of ["beer","non"]) {
    let total=0,count=0;
    const counts={up:0,down:0,same:0,new:0,missing:0};
    for(const id of new Set([...now.keys(),...before.keys()])) {
      const m=fitMetric(before.get(id),now.get(id),field);
      counts[m.status]++;
      if(m.current!==null){total+=m.current;count++;}
    }
    result[field]={...counts,count,mean:count?total/count:null};
  }
  return result;
}
function fitChangeSummaryUI(month=s.activeMonth) {
  const {current,previous}=fitReportPair(month);
  if(!current)return "<p>Нет данных FIT за месяц.</p>";
  const result=fitSummary(current,previous);
  return '<p><small>'+(previous?esc(reportFitDay(previous)||"Дата неизвестна")+" → ":"")+esc(reportFitDay(current)||"Дата неизвестна")+'</small></p>'+
    ["beer","non"].map(k=>{const d=result[k];return '<p><b>FIT '+(k==="beer"?"Beer":"NonAlco")+'</b><br>'+
      (previous?'<span class="fit-up">↑ '+d.up+'</span> · <span class="fit-down">↓ '+d.down+'</span> · без изменений '+d.same+' · новые '+d.new:'Нет истории · со значением '+d.count)+' · нет данных '+d.missing+'</p>';}).join("");
}
function fitHistoryUI(month=s.chartMonth||s.activeMonth) {
  const daily=new Map(), pair=fitReportPair(month);
  for(const r of [...(s.detailHistory||[]),pair.previous,pair.current]) {
    if(periodMonth(r?.period)===month && reportFitDay(r))daily.set(reportFitDay(r),r);
  }
  const samples=[...daily].sort(([a],[b])=>a.localeCompare(b)).map(([day,r],i,all)=>({day,...fitSummary(r,i?all[i-1][1]:null)}));
  if(!samples.some(p=>p.beer.count||p.non.count))return '<section><h3>Динамика FIT</h3><p>Нет данных FIT за выбранный месяц.</p></section>';
  const x=d=>22+(Number(d.slice(-2))-1)*294/(new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()-1);
  const y=v=>134-v*1.08,colors={beer:"#248d74",non:"#587fd6"};
  return '<section><h3>Динамика FIT</h3><small>Среднее по точкам с указанным значением. Состав точек может меняться.</small><svg viewBox="0 0 340 160" role="group" aria-label="Среднее FIT по дням" style="width:100%"><path d="M20 24V134H320 M20 80H320" fill="none" stroke="currentColor" opacity=".18"/>'+
    ["beer","non"].map(k=>{let last=null;return samples.map(p=>{const m=p[k];if(!m.count){last=null;return "";}
      const cx=x(p.day),cy=y(m.mean),line=last?'<path d="M'+last[0]+' '+last[1]+' L'+cx+' '+cy+'" stroke="'+colors[k]+'" fill="none" stroke-width="2"/>':"";
      last=[cx,cy];const label=p.day+' · FIT '+(k==="beer"?"Beer":"NonAlco")+' '+fmt(m.mean)+'% · '+m.count+' ТТ';
      return line+'<g role="button" tabindex="0" aria-label="'+label+'" onclick="this.ownerSVGElement.nextElementSibling.textContent=this.getAttribute(\'aria-label\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.ownerSVGElement.nextElementSibling.textContent=this.getAttribute(\'aria-label\')}"><title>'+label+'</title><circle cx="'+cx+'" cy="'+cy+'" r="8" fill="transparent"/><circle cx="'+cx+'" cy="'+cy+'" r="3.5" fill="'+colors[k]+'"/></g>';
    }).join("");}).join("")+'</svg><output aria-live="polite">Beer — зелёный · NonAlco — синий</output><details><summary>Значения по датам</summary>'+
    samples.map(p=>'<p>'+esc(p.day)+' · '+["beer","non"].map(k=>(k==="beer"?"Beer ":"NonAlco ")+(p[k].count?fmt(p[k].mean)+'% ('+p[k].count+' ТТ)':'Нет данных')).join(' · ')+'</p>').join("")+'</details></section>';
}

function regionalFitDirectory() {
  const groups=[
    ["Национальный ассортимент",["Большая Кружка Мягкое","Жатецкий Гусь экспортное","Жатецкий Гусь крепкое","Жатецкий Гусь классический","Carlsberg банка","Holsten Light банка"],"Urban · все 6 SKU"],
    ["Focus",["Carlsberg бутылка","Holsten Light бутылка","1664 Blanc бутылка","Garage Black Cherry бутылка","1664 Blanc банка","Holsten Premium банка","Garage Hardcore Mango банка","Жатецкий Гусь мягкое банка","Somersby Blackberry банка"],"Основной пул Focus"],
    ["Focus",["Somersby Strawberry-Kiwi банка","Holsten Premium бутылка"],"Расширенный вариант Focus"],
    ["NPD",["Garage Raspberry Currant бутылка","Garage Hardcore Soju банка"],"Оба SKU"],
    ["AFB",["Жатецкий Гусь №0 пшеничное ИЛИ светлое"],"Один из вариантов"],
    ["DIOT",["Большая Кружка Мягкое","Алма-Ата Жигулёвское","Beerkhan №4 Мягкое","Дербес Прага"],"Разливной ассортимент · один SKU из регионального пула"]
  ];
  const beverageGroups={csd:"CSD",lipton:"Lipton",flash:"Flash",focusNon:"Focus + NPD",taste:"Taste"};
  for (const rule of fitRules("pepsi","")) {
    const labels=rule.items.filter(item=>!item.unconfirmed).map(item=>item.label.replace(/0,43 \/ 0,45 л/g,"0,43 л"));
    if(rule.key==="csd")labels.push("7UP 1 л");
    groups.push([beverageGroups[rule.key]||rule.label,labels,"По соответствующей матрице NonAlco"]);
  }
  return groups.flatMap(([group,items,requirement])=>items.map(sku=>({matrix:"Urban · ноябрь 2026",group,sku,requirement})));
}
function referenceMatrixHead(row) {
  const labels = row.map(v=>String(v??"").trim().toLowerCase());
  const col = (...aliases)=>labels.findIndex(x=>aliases.includes(x));
  return {matrix:col("матрица","matrix"),group:col("группа","group"),sku:col("sku"),requirement:col("условие","requirement")};
}
async function importReferenceMatrix(rows, filename) {
  if (!Array.isArray(rows) || !rows.length || rows.length>10001) throw Error("Ожидается таблица матрицы до 10 000 строк");
  const cols = referenceMatrixHead(rows[0]);
  if ([cols.matrix,cols.group,cols.sku].some(i=>i<0)) throw Error("Нужны заголовки Матрица, Группа и SKU");
  const entries=[], seen=new Set();
  for (const row of rows.slice(1)) {
    if(!row.some(v=>v!=null&&String(v).trim()))continue;
    const item=Object.fromEntries(Object.entries(cols).map(([k,i])=>[k,String(row[i]??"").trim()]));
    if (!item.matrix || !item.group || !item.sku || Object.values(item).some(v=>v.length>500)) throw Error("Пустые или слишком длинные значения в матрице");
    const key=JSON.stringify(item);
    if (!seen.has(key)){seen.add(key);entries.push(item);}
  }
  if(!entries.length) throw Error("В матрице нет SKU");
  const groups=new Set(entries.map(r=>r.matrix));
  const previous=s.referenceMatrix?.entries||[];
  const retained=previous.filter(r=>!groups.has(r.matrix));
  const compare=a=>a.map(r=>[r.matrix,r.group,r.sku,r.requirement].join("\u001f")).sort();
  if(contentSame(compare(previous.filter(r=>groups.has(r.matrix))),compare(entries))) return "Повторная матрица FIT · без изменений";
  if (previous.length!==retained.length && !confirm("Заменить загруженные требования по совпадающим матрицам?")) return "Замена матрицы отменена";
  if(retained.length+entries.length>20000) throw Error("В справочнике больше 20 000 строк");
  const lastImport=await stashImportUndo(importUndoState(["referenceMatrix","salesImportLog"]));
  const next={...s,lastImport,referenceMatrix:{name:String(filename).slice(0,255),at:new Date().toISOString(),entries:[...retained,...entries]},
    salesImportLog:appendImportLog("Матрица FIT","",entries.length)};
  if(!commitState(next)) throw Error("Матрица FIT не сохранена");
  return "Матрица FIT · "+entries.length+" строк · "+groups.size+" матриц";
}
let salesFitGroup="", salesFitQuery="";
let beerMatrix="1d",fitGuideType="pepsi",fitGuideSection="beer";
function urbanFacing(g,label,type){
 const l=label.toLowerCase();
  if (g.key === "csd" || g.key === "lipton") {
    if (type === "flash" || type === "none") return "OSA";
    if (g.key === "lipton") return "1 фейс";
    if (l === "pepsi 1 л") return (type === "flex" ? 4 : 6) + " фейс.";
    if (l === "pepsi 0,5 л") return "3 фейс.";
    return "1 фейс";
  }
  if (g.key === "flash") {
    if (type === "none") return "2 SKU по OSA";
    if (l.includes("дополнительных")) return "2 SKU × 1 фейс";
    return l.includes("ultra") && !l.includes("0,25") ? "2 фейс." : "1 фейс";
  }
  return "";
}
function urbanGuideUI(){
 return '<section><h3>Справочник FIT · Urban</h3><small>Ноябрь 2026 · Жезказган</small><p><small>21 подтверждённое фото SKU</small></p><select aria-label="Раздел FIT" onchange="fitGuideSection=this.value;refreshUrbanGuide()"><option value="beer" '+(fitGuideSection==="beer"?"selected":"")+'>Beer</option><option value="non" '+(fitGuideSection==="non"?"selected":"")+'>NonAlco</option></select><div id="urbanGuideBody">'+urbanGuideBody()+'</div></section>';
}
function refreshUrbanGuide(){const el=$("urbanGuideBody");if(el)el.innerHTML=urbanGuideBody();}
function urbanGuideBody(){
 const group=(name,items,note="")=>'<details open style="margin:12px 0;border:1px solid #526176;border-radius:12px;padding:10px"><summary style="font-size:18px;font-weight:750;padding:6px 0">'+esc(name)+'</summary>'+items.map(([n,v])=>'<div style="display:grid;grid-template-columns:minmax(0,1fr) 88px;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid #52617655"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">'+fitGuidePhoto(n)+'<b style="font-size:16px;line-height:1.3;flex:1;min-width:80px">'+esc(n)+'</b></div><div style="text-align:center;background:#233b58;color:#dbeaff;border-radius:10px;padding:8px 3px">'+( /^\d+\s+фейс/.test(v)?'<strong style="font-size:32px;line-height:1">'+esc(v.split(" ")[0])+'</strong><div style="font-size:11px">фейсингов</div>':'<strong style="font-size:18px">'+esc(v)+'</strong>')+'</div></div>').join("")+(note?'<p style="font-size:14px;line-height:1.4">'+esc(note)+'</p>':'')+'</details>';
 if(fitGuideSection==="beer"){
 const d=beerMatrix,none=d==="none",two=d==="2d";
 const names=["Большая Кружка Мягкое","Жатецкий Гусь экспортное","Жатецкий Гусь крепкое","Жатецкий Гусь классический","Carlsberg банка","Holsten Light банка"],counts=two?[6,4,3,7,2,3]:[4,3,2,4,1,2];
 const focus=["Carlsberg бутылка","Holsten Light бутылка","1664 Blanc бутылка","Garage Black Cherry бутылка","1664 Blanc банка","Holsten Premium банка","Garage Hardcore Mango банка","Жатецкий Гусь мягкое банка","Somersby Blackberry банка",...(two?["Somersby Strawberry-Kiwi банка","Holsten Premium бутылка"]:[])];
 return '<label>Вариант матрицы Beer</label><select aria-label="Матрица Beer" onchange="beerMatrix=this.value;refreshUrbanGuide()">'+[["1d","1 дверь"],["2d","2 двери"],["none","Без ХО"]].map(([v,n])=>'<option value="'+v+'" '+(v===d?"selected":"")+'>'+n+'</option>').join("")+'</select>'+group("Национальная группа · "+(none?92:30)+"%",names.map((n,i)=>[n,none?"OSA":counts[i]+" фейс."]),"Все 6 SKU, без отклонений.")+(!none?group("Focus · 20%",focus.map(n=>[n,"SKU"]),two?"11 SKU":"9 SKU, допускается отсутствие 3. Вкусы Garage и Somersby — региональная настройка.")+group("NPD · 15%",[["Garage Raspberry Currant бутылка","SKU"],["Garage Hardcore Soju банка","SKU"]],"Оба обязательны."):"")+group("AFB · "+(none?5:11)+"%",[["Жатецкий Гусь №0 пшеничное ИЛИ светлое","1 SKU"]],"Carlsberg 0.0 не обязателен в Жезказгане.")+(!none?group("Другие критерии", [["Лидирование в дверях","3%"],["Лучшее место","3%"],["Планограмма","5%"],["Наполненность ≥80%","5%"],["Ценники ≥70%","5%"],["FEFO","3%"]]):group("FEFO",[["Чистый, неповреждённый продукт","3%"]]));
 }
 const t=fitGuideType;
 return '<label>Вариант матрицы NonAlco</label><select aria-label="Матрица NonAlco" onchange="fitGuideType=this.value;refreshUrbanGuide()">'+[["pepsi","Pepsi / Lipton"],["flex","Flex 400"],["flash","Flash"],["none","Без ХО"]].map(([v,n])=>'<option value="'+v+'" '+(v===t?"selected":"")+'>'+n+'</option>').join("")+'</select>'+fitRules(t,"").map(g=>group(g.label+" · "+g.max+"%",[...g.items.filter(x=>!x.unconfirmed && !/flash.*(?:night movie|peach pineapple)/i.test(x.label)).map(x=>[x.label.replace(/0,43 \/ 0,45 л/g,"0,43 л"),urbanFacing(g,x.label,t)||"SKU"]),...(g.key==="csd"&&["pepsi","flex"].includes(t)?[["7UP 1 л","1 фейс."]]:[])])).join("");
}

function salesFitGuideUI() {
  const groups=[...new Set([...regionalFitDirectory(),...(s.referenceMatrix?.entries||[])].map(x=>x.group))];
  return urbanGuideUI()+'<section><details><summary>Поиск SKU и загруженные матрицы</summary><details><summary>Фотографии справочника</summary><input type="file" accept=".json" onchange="if(this.files[0])fitPhotosImport(this.files[0])"></details><label>Поиск SKU<input type="search" placeholder="Название или матрица" value="'+esc(salesFitQuery)+'" oninput="salesFitQuery=this.value;fitGuideRefresh()"></label>'+
    '<label>Группа<select onchange="salesFitGroup=this.value;fitGuideRefresh()"><option value="">Все группы</option>'+
    groups.map(g=>'<option value="'+esc(g)+'" '+(g===salesFitGroup?'selected':'')+'>'+esc(g)+'</option>').join('')+
    '</select></label><div id="fitGuideBody">'+fitGuideBody()+'</div></details></section>';
}
function fitGuideUI(){return salesFitGuideUI();}
function fitGuideRefresh(){const el=$("fitGuideBody");if(el)el.innerHTML=fitGuideBody();}
function fitGuideBody(){
  const imported=s.referenceMatrix?.entries||[], query=salesFitQuery.trim().toLowerCase();
  const rows=[...imported,...regionalFitDirectory()].filter(row=>(!salesFitGroup||row.group===salesFitGroup) &&
    [row.sku,row.matrix,row.group].some(v=>v.toLowerCase().includes(query)) && !/flash.*(?:night movie|peach pineapple|0[.,]45)/i.test(row.sku));
  const byMatrix=new Map();
  for(const row of rows){const key=row.matrix+" · "+row.group;if(!byMatrix.has(key))byMatrix.set(key,[]);byMatrix.get(key).push(row);}
  return [...byMatrix.entries()].map(([name,items])=>'<details '+(query||salesFitGroup?'open':'')+'><summary>'+esc(name)+' · '+items.length+'</summary>'+
    items.map(i=>'<div class="fit-guide-sku">'+fitGuidePhoto(i.sku)+'<div><b>'+esc(i.sku)+'</b><small>'+esc(i.requirement)+'</small></div></div>').join('')+'</details>').join("") || "<p>Нет данных по запросу</p>";
}

let priceCalcRows=[{name:"",price:"",qty:"1",pack:"1",mode:"unit"}],priceCalcCons=false;
function priceCalcUI(){
 return '<section id="priceCalc"><h3>Корзина · '+priceCalcRows.length+' поз.</h3><label>Тип оплаты</label><select onchange="priceCalcCons=this.value===\'cons\';priceCalcTotals()"><option value="normal" '+(!priceCalcCons?'selected':'')+'>Обычная цена</option><option value="cons" '+(priceCalcCons?'selected':'')+'>Консигнация (+5 ₸/шт.)</option></select>'+priceCalcRows.map((r,i)=>'<div class="task" style="padding:10px 0"><div style="display:flex;align-items:center;gap:8px"><input aria-label="Товар" placeholder="Название товара" value="'+esc(r.name)+'" oninput="priceCalcRows['+i+'].name=this.value"><button aria-label="Удалить товар" style="width:auto;flex-shrink:0" onclick="priceCalcRows.splice('+i+',1);priceCalcRefresh()">×</button></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label>Цена, ₸</label><input type="number" min="0" step=".01" value="'+esc(r.price)+'" oninput="priceCalcSet('+i+',\'price\',this.value)"></div><div><label>Единица</label><select onchange="priceCalcSet('+i+',\'mode\',this.value);priceCalcRefresh()"><option value="unit" '+(r.mode==="unit"?'selected':'')+'>Шт.</option><option value="pack" '+(r.mode==="pack"?'selected':'')+'>Уп.</option></select></div></div>'+(r.mode==="pack"?'<label>Штук в упаковке</label><input type="number" min="1" step="1" value="'+esc(r.pack)+'" oninput="priceCalcSet('+i+',\'pack\',this.value)">':'')+'<label>Количество</label><div style="display:grid;grid-template-columns:44px 1fr 44px;gap:8px;align-items:center"><button onclick="priceStep('+i+',-1)">−</button><input aria-label="Количество" type="number" min="0" step="1" value="'+esc(r.qty)+'" oninput="priceCalcSet('+i+',\'qty\',this.value)"><button onclick="priceStep('+i+',1)">+</button></div><p style="font-size:20px;font-weight:700;text-align:right" id="priceLine'+i+'"></p></div>').join("")+'<button onclick="priceCalcRows.push({name:\'\',price:\'\',qty:\'1\',pack:\'1\',mode:\'unit\'});priceCalcRefresh()">+ Ввести вручную</button> <button onclick="if(confirm(\'Очистить корзину?\')){priceCalcRows=[];priceCalcRefresh()}">Очистить</button><div id="priceCalcTotal" style="position:sticky;bottom:0;background:var(--card,#19212c);padding:12px;border-radius:12px;z-index:2"></div></section>';
}
function priceStep(i,n){priceCalcRows[i].qty=String(Math.max(0,Math.floor(Number(priceCalcRows[i].qty)||0)+n));priceCalcRefresh();}
function priceCalcSet(i,k,v){priceCalcRows[i][k]=v;priceCalcTotals();}
function priceCalcRefresh(){const el=$("priceCalc");if(el){el.outerHTML=priceCalcUI();priceCalcTotals();}}
function priceCalcTotals(){
 let total=0,units=0,invalid=false;
 priceCalcRows.forEach((r,i)=>{const p=Number(r.price),q=Number(r.qty),pack=r.mode==="pack"?Number(r.pack):1,ok=r.price!==""&&r.qty!==""&&Number.isFinite(p)&&p>=0&&Number.isInteger(q)&&q>=0&&Number.isInteger(pack)&&pack>0,n=ok?q*pack:0,sum=ok?Math.round((p+(priceCalcCons?5*(r.multi?4:1):0))*n*100)/100:0;invalid ||= !ok;total+=sum;units+=n*(r.multi?4:1);const el=$("priceLine"+i);if(el)el.textContent=ok?n+" шт. · "+fmt(sum)+" ₸":"Введите корректную цену и количество";});
 const el=$("priceCalcTotal");if(el)el.innerHTML="<p>Единиц: "+units+" · Надбавка: "+fmt(priceCalcCons?units*5:0)+" ₸</p><h2>Итого: "+fmt(total)+" ₸</h2>"+(invalid?"<small>Незаполненные позиции не включены.</small>":"");
}

async function restoreMix(file) {
  try {
    if (file.size > 100 * 1024 * 1024) throw Error("Слишком большая копия");
    const parsed = JSON.parse(await file.text());
    if(parsed.integrity!==undefined || parsed.backupMode!==undefined) {
      const checksum=parsed.integrity;
      delete parsed.integrity;
      if(typeof checksum!=='string'||await sha256(JSON.stringify(parsed))!==checksum) throw Error('Контрольная сумма копии не совпадает');
      if(!['compact','full'].includes(parsed.backupMode)) throw Error('Неизвестный режим копии');
      delete parsed.backupMode;
    }
    const docs = decodeDocuments(parsed.documents);
    delete parsed.documents;
    const v = validateMix(parsed);
    Object.assign(v,routeIdentities(v));
    await ensureReportPayloads(v, docs);
    if (
      !confirm(
        "Восстановить данные и документы из копии? Текущее состояние будет сохранено перед восстановлением. Существующие документы останутся на устройстве.",
      )
    )
      return;
    const current = localStorage.getItem("mix-v1");
    if (current !== null && current !== persistedRaw && !storageProblem)
      throw Error("Данные изменились в другой вкладке. Обновите страницу.");
    if (current !== null) localStorage.setItem("mix-before-restore", current);
    localStorage.setItem("mix-v1", JSON.stringify(v));
    try {
      await restoreDocuments(docs);
    } catch (e) {
      if (current === null) localStorage.removeItem("mix-v1");
      else localStorage.setItem("mix-v1", current);
      throw e;
    }
    s = v;
    persistedRaw = localStorage.getItem("mix-v1");
    storageProblem = "";
    activeVisit = v.activeVisit || null;
    routePoint = null; visitConflict = null;
    const ui = v.uiState || {};
    tab =
      Number.isInteger(ui.tab) && ui.tab >= 0 && ui.tab <= 12
        ? ui.tab
        : activeVisit
          ? 10
          : 0;
    viewStates = ui.views || {};
    renderedScope = null;
    routeFilter = Object.hasOwn(routeFilterLabels,ui.routeFilter)?ui.routeFilter:"all";
    routeQuery = ui.routeQuery || "";
    clientEditIndex =
      Number.isInteger(ui.client) && s.clients[ui.client] ? ui.client : null;
    try {
      sessionStorage.removeItem("mix-ui");
      sessionStorage.removeItem("mix-scroll");
    } catch {}
    rolloverMonth();
    routeMigrateNotes();
    render();
    alert("Резервная копия восстановлена.");
  } catch (e) {
    alert("Копия не восстановлена: " + e.message);
  }
}
function restorePrevious() {
  let raw = localStorage.getItem("mix-before-restore");
  if (!raw) return alert("Нет предыдущего состояния");
  return restoreMix({ text: async () => raw });
}
function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  try {
    return monoDay(value) === value;
  } catch {
    return false;
  }
}
function validateMix(v) {
  const object = (x) =>
    x !== null && typeof x === "object" && !Array.isArray(x);
  const fail = () => {
    throw Error("Некорректная резервная копия MIX");
  };
  if (v?.workCalendar && Object.entries(v.workCalendar).some(([kind,entries])=>!['orders','dispatch'].includes(kind)||!object(entries)||Object.entries(entries).some(([day,val])=>!validDate(day)||!object(val)||!Number.isFinite(val.fraction)||val.fraction<0||val.fraction>1))) fail();
  if (
    !object(v) ||
    !Array.isArray(v.kpi) ||
    !Array.isArray(v.clients) ||
    !Array.isArray(v.tasks)
  )
    fail();
  if (
    v.kpi.length !== 4 ||
    !v.kpi.every(
      (k) =>
        object(k) &&
        typeof k.name === "string" &&
        Number.isFinite(k.fact) &&
        k.fact >= 0 &&
        Number.isFinite(k.plan) &&
        k.plan >= 0,
    )
  )
    fail();
  for (let key of ["clients", "stock", "sales"])
    if (
      v[key] !== undefined &&
      (!Array.isArray(v[key]) ||
        !v[key].every(
          (r) =>
            object(r) && typeof r.a === "string" && typeof r.b === "string",
        ))
    )
      fail();
  for(const [k,max] of Object.entries({visitLimit:240,fitThreshold:100,receiptHour:23,reconciliationTolerance:Number.MAX_SAFE_INTEGER})) if(v[k]!==undefined && (!Number.isFinite(v[k])||v[k]<0||v[k]>max)) fail();
  if(v.reportAgeLimits && (!object(v.reportAgeLimits)||Object.values(v.reportAgeLimits).some(n=>!Number.isInteger(n)||n<0||n>365)))fail();
  if(v.warningLog && (!object(v.warningLog)||Object.values(v.warningLog).some(w=>!object(w)||typeof w.open!=="boolean")))fail();
  for(const r of Object.values(v.monolit||{})){if(r?.accounted && (!object(r.accounted)||Object.entries(r.accounted).some(([k,a])=>!kpiCategory(k)||!object(a)||!Number.isFinite(a.lit)||a.lit<0||typeof a.evidence!=="string")))fail();if(r?.versions && (!Array.isArray(r.versions)||r.versions.some(x=>!object(x)||!Number.isFinite(x.total))))fail();}
  if(v.routeOutlets && (!object(v.routeOutlets)||Object.values(v.routeOutlets).some(c=>!object(c)||typeof c.localId!=="string"||typeof c.storageKey!=="string"||!Array.isArray(c.addressAliases)))) fail();
  if(v.clients.some(c=>(c.localId!==undefined&&typeof c.localId!=="string")||(c.storageKey!==undefined&&typeof c.storageKey!=="string")||(c.addressAliases!==undefined&&(!Array.isArray(c.addressAliases)||!c.addressAliases.every(a=>typeof a==="string")))))fail();
  if(v.priceBook!==undefined&&(!object(v.priceBook)||!Array.isArray(v.priceBook.rows)||!v.priceBook.rows.every(r=>object(r)&&typeof r.name==="string"&&Number.isFinite(r.price)&&r.price>=0&&(r.pack===null||Number.isInteger(r.pack)&&r.pack>0))))fail();
  if (!v.tasks.every((t) => object(t) && typeof t.name === "string")) fail();
  if (
    v.pay !== undefined &&
    (!object(v.pay) ||
      Object.values(v.pay).some((n) => !Number.isFinite(Number(n))))
  )
    fail();
  const route = (r) => object(r) && typeof r.name === "string";
  for (let key of ["routes", "weekRoute"])
    if (
      v[key] !== undefined &&
      (!object(v[key]) ||
        !Object.values(v[key]).every(
          (a) =>
            Array.isArray(a) &&
            a.every(
              (r) => (key === "weekRoute" && typeof r === "string") || route(r),
            ),
        ))
    )
      fail();
  if (v.routeNoteIds !== undefined && (!object(v.routeNoteIds) || Object.values(v.routeNoteIds).some(x=>typeof x!=="string"))) fail();
  if (v.showRouteTimer !== undefined && typeof v.showRouteTimer!=="boolean") fail();
  for (let key of ["routeNotes", "fitEquipment", "stockFilters", "detailPrefs"])
    if (v[key] !== undefined && !object(v[key])) fail();
  if (
    v.routeNotes &&
    Object.values(v.routeNotes).some((x) => typeof x !== "string")
  )
    fail();
  if (v.fitEquipment && Object.values(v.fitEquipment).some((x) => !object(x)))
    fail();
  for (let key of ["detail", "detailPrevious"])
    if (v[key] != null) {
      let d = v[key];
      if (
        !object(d) ||
        !Array.isArray(d.kpi) ||
        !Array.isArray(d.shops) ||
        !Array.isArray(d.fit) ||
        !object(d.visits)
      )
        fail();
      if (
        !d.kpi.every(
          (k) =>
            object(k) &&
            typeof k.name === "string" &&
            Number.isFinite(k.fact) &&
            Number.isFinite(k.plan),
        )
      )
        fail();
      if (
        !d.shops.every(
          (t) =>
            object(t) && typeof t.name === "string" && Array.isArray(t.missing),
        )
      )
        fail();
      if (!d.fit.every((t) => object(t) && typeof t.name === "string")) fail();
    }
  for (let key of ["stockReport", "stockPrevious"])
    if (
      v[key] != null &&
      (!object(v[key]) ||
        !Array.isArray(v[key].rows) ||
        !v[key].rows.every(
          (r) =>
            object(r) &&
            typeof r.name === "string" &&
            Number.isFinite(r.qty) &&
            Number.isFinite(r.pack) &&
            r.pack > 0,
        ))
    )
      fail();
  if (v.forecastDate && !validDate(v.forecastDate)) fail();
  if (v.routeDay !== undefined && !validDate(v.routeDay)) fail();
  if (v.routes && Object.keys(v.routes).some((d) => !validDate(d))) fail();
  if (
    v.weekRoute &&
    Object.keys(v.weekRoute).some((d) => !/[0-6]/.test(d) || d.length !== 1)
  )
    fail();
  for (let key of ["detail", "detailPrevious"])
    if (v[key]) {
      let d = v[key];
      if (d.period != null && !/^(0[1-9]|1[0-2])\.\d{4}$/.test(d.period))
        fail();
      for (let t of d.shops)
        for (let field of ["sku", "known"])
          if (
            t[field] !== undefined &&
            (!Array.isArray(t[field]) ||
              !t[field].every((n) => typeof n === "string"))
          )
            fail();
      for (let t of d.fit) {
        if (
          t.criteria !== undefined &&
          (!Array.isArray(t.criteria) ||
            !t.criteria.every((n) => n === null || Number.isFinite(n)))
        )
          fail();
        if (
          t.criterionHeaders !== undefined &&
          (!Array.isArray(t.criterionHeaders) ||
            !t.criterionHeaders.every(
              (n) => n == null || typeof n === "string",
            ))
        )
          fail();
      }
    }
  if (
    v.monolit !== undefined &&
    (!object(v.monolit) ||
      !Object.values(v.monolit).every(
        (r) =>
          object(r) &&
          validDate(r.date) &&
          Number.isFinite(r.total) &&
          Array.isArray(r.rows) &&
          r.rows.every(
            (x) =>
              object(x) && typeof x.cat === "string" && Number.isFinite(x.lit),
          ),
      ))
  )
    fail();
  validatePilotState(v, fail);
  validateAuditState(v, fail);
  validateModernState(v, fail);
  return {
    ...structuredClone(initial),
    ...v,
    pay: { ...initial.pay, ...v.pay },
  };
}
function validatePilotState(v, fail) {
  const obj = (x) => x && typeof x === "object" && !Array.isArray(x),
    strings = (a) => Array.isArray(a) && a.every((x) => typeof x === "string");
  const report = (r) => {
    if (
      !obj(r) ||
      !Array.isArray(r.kpi) ||
      !Array.isArray(r.shops) ||
      !Array.isArray(r.fit) ||
      !obj(r.visits)
    )
      fail();
    if (
      !r.kpi.every(
        (k) =>
          obj(k) &&
          typeof k.name === "string" &&
          Number.isFinite(k.fact) &&
          Number.isFinite(k.plan),
      )
    )
      fail();
    if (r.skuCatalog && !strings(r.skuCatalog)) fail();
  };
  if (v.detailHistory !== undefined) {
    if (!Array.isArray(v.detailHistory)) fail();
    v.detailHistory.forEach(report);
  }
  if (
    v.stockHistory !== undefined &&
    (!Array.isArray(v.stockHistory) ||
      !v.stockHistory.every(
        (r) =>
          obj(r) &&
          Array.isArray(r.rows) &&
          r.rows.every(
            (x) =>
              obj(x) &&
              typeof x.name === "string" &&
              Number.isFinite(x.qty) &&
              Number.isFinite(x.pack) &&
              x.pack > 0,
          ),
      ))
  )
    fail();
  if (
    v.fitLinks !== undefined &&
    (!obj(v.fitLinks) ||
      Object.values(v.fitLinks).some(
        (id) => typeof id !== "string" && typeof id !== "number",
      ))
  )
    fail();
  if (v.fitChecks !== undefined) {
    if (!obj(v.fitChecks)) fail();
    for (const [key, checks] of Object.entries(v.fitChecks)) {
      let pair;
      try {
        pair = JSON.parse(key);
      } catch {
        fail();
      }
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        typeof pair[0] !== "string" ||
        !validDate(pair[1]) ||
        !obj(checks) ||
        Object.values(checks).some((x) => x !== "yes" && x !== "no")
      )
        fail();
    }
  }
  const visit = (a) => {
    if (
      !obj(a) ||
      !validDate(a.day) ||
      typeof a.key !== "string" ||
      !Number.isInteger(a.i) ||
      a.i < 0
    )
      fail();
  };
  if (v.activeVisit != null) visit(v.activeVisit);
  if (v.visitHistory !== undefined) {
    if (!Array.isArray(v.visitHistory)) fail();
    v.visitHistory.forEach(visit);
  }
  if (v.uiState !== undefined && !obj(v.uiState)) fail();
  for (const key of ["stockFilters", "detailPrefs"])
    if (v[key]) {
      for (const [field, value] of Object.entries(v[key])) {
        if (
          ["limit", "goal", "days"].includes(field) &&
          (!Number.isFinite(value) || value <= 0)
        )
          fail();
      }
    }
  for (const r of Object.values(v.monolit || {}))
    if (
      !r.rows.every(
        (x) =>
          typeof x.name === "string" &&
          Number.isFinite(x.qty) &&
          Number.isFinite(x.money),
      )
    )
      fail();
}
function bindLabels() {
  let index = 0;
  document.querySelectorAll("#view label").forEach((label) => {
    let input = label.querySelector("input,select,textarea");
    if (!input) {
      let next = label.nextElementSibling;
      input = next?.matches("input,select,textarea") ? next : null;
    }
    if (input) {
      if (!input.id) {
        while (document.getElementById("field-" + index)) index++;
        input.id = "field-" + index++;
      }
      label.htmlFor = input.id;
    }
  });
}

// Shared identities for the importers, shelf checks and order list.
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
function normalizeId(value) {
  return value == null ? "" : String(value).trim().replace(/\.0$/, "");
}
function addressKey(value) {
  return String(value || "")
    .split(" · ")[0]
    .normalize("NFKC")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/(?:^|[^\p{L}\p{N}])(?:улица|ул\.?|дом|д\.?)(?=\s|\d|$)/gu, " ")
    .replace(/[^\p{L}\p{N}/]/gu, "");
}
function sameAddress(a, b) {
  const x = addressKey(a),
    y = addressKey(b);
  return Boolean(x && y && (x === y || x.endsWith(y) || y.endsWith(x)));
}
function shopAddress(row) {
  return row.address || String(row.name || "").match(/\(([^)]*)\)/)?.[1] || "";
}
function resolveShop(r) {
  const shops = s.detail?.shops || [],
    fit = s.detail?.fit || [];
  let t = routeMatch(shops, r.name, r.address, r.id || r.shopId),
    fm =
      (t?.id
        ? fit.find((x) => normalizeId(x.id) === normalizeId(t.id))
        : null) || routeMatch(fit, r.name, r.address, r.id || r.shopId);
  if (!t && fm)
    t = shops.find((x) => normalizeId(x.id) === normalizeId(fm.id)) || null;
  return { t, fm };
}
function matrixText(t, fm) {
  return (
    t?.matrix ||
    (fm
      ? "нет строки матрицы в Sheet4 для найденной ТТ"
      : "точка не сопоставлена")
  );
}
function commitState(next) {
  const previous = s;

  if(next.clients!==previous.clients || next.routes!==previous.routes || next.weekRoute!==previous.weekRoute)next=routeIdentities(next);
  const reason=forecastChangeReason(previous,next);
  s = reason ? appendForecastSnapshot(next,reason) : next;
  if (save()) return true;
  s = previous;
  return false;
}
function contentSame(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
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
// View state is session-only; business data and an active visit are in mix-v1.
let renderedScope = null,
  viewStates =
    restoredUI.views && typeof restoredUI.views === "object"
      ? restoredUI.views
      : {};
function viewScope() {
  return (
    String(tab) +
    "|" +
    (tab === 10
      ? routeDate() + "|" + (routePoint?.key || "")
      : tab === 3 && clientEditIndex != null
        ? routeKey({
            name: s.clients[clientEditIndex]?.a,
            address: s.clients[clientEditIndex]?.b,
          })
        : "")
  );
}
function detailPath(el) {
  const parts = [];
  for (let node = el; node && node.id !== "view"; node = node.parentElement) {
    if (node.matches?.("details")) {
      const summary = node.querySelector("summary");
      parts.unshift(
        (node.dataset.fitKey || "") + ":" + (summary?.textContent || ""),
      );
    }
  }
  return parts.join("/");
}
function rememberView() {
  if (!renderedScope || !$("view")) return;
  const details = {};
  $("view")
    .querySelectorAll("details")
    .forEach((el) => (details[detailPath(el)] = el.open));
  const drafts = {};
  $("view")
    .querySelectorAll(
      "textarea,input[type=search],#task,#boss,#due,#a,#b,#clientsearch",
    )
    .forEach((el) => {
      if (el.id) drafts[el.id] = el.value;
    });
  viewStates[renderedScope] = {
    y: Math.max(0, Number(window.scrollY) || 0),
    details,
    drafts,
  };
}
function persistUI() {
  try {
    sessionStorage.setItem(
      "mix-ui",
      JSON.stringify({
        tab,
        visit: activeVisit,
        visitCollapsed,
        client: clientEditIndex,
        clientName: s.clients[clientEditIndex]?.a,
        views: viewStates,
        routeQuery,
        routeFilter,
      }),
    );
  } catch {}
}
function restoreView() {
  renderedScope = viewScope();
  const saved = viewStates[renderedScope];
  if (saved) {
    $("view")
      .querySelectorAll("details")
      .forEach((el) => {
        if (Object.hasOwn(saved.details || {}, detailPath(el)))
          el.open = Boolean(saved.details[detailPath(el)]);
      });
    for (const [id, value] of Object.entries(saved.drafts || {})) {
      const el = $(id);
      if (el && typeof value === "string") el.value = value;
    }
  }
  if ($("clientlist") && $("clientsearch"))
    filterClients($("clientsearch").value);
  persistUI();
  if (typeof requestAnimationFrame === "function")
    requestAnimationFrame(() => window.scrollTo(0, saved?.y || 0));
}
function shelfHistoryKey(key, day) {
  return JSON.stringify([key, day]);
}
function persistVisit() {
  s.activeVisit = activeVisit ? structuredClone(activeVisit) : null;
  save();
  persistUI();
}

function documentFile(row) {
  if (row.file && typeof row.file.arrayBuffer === "function") return row.file;
  if (row.bytes && Number.isFinite(row.bytes.byteLength))
    return new File([row.bytes], row.name, {
      type: row.mime || "application/octet-stream",
    });
  throw Error("Повреждён оригинал документа: " + row.name);
}
async function storedDocuments() {
  if (typeof indexedDB === "undefined") return [];
  const db = await docDB();
  try {
    return await new Promise((ok, no) => {
      const r = db.transaction("files").objectStore("files").getAll();
      r.onsuccess = () => {
        try {
          ok(r.result.map((row) => ({ ...row, file: documentFile(row) })));
        } catch (e) {
          no(e);
        }
      };
      r.onerror = () => no(r.error);
    });
  } finally {
    db.close();
  }
}
async function exportDocuments(compact=false) {
  const rows = await storedDocuments(),
    out = [];
  for (const row of rows) {
    if(compact && !/^(?:kpi-normalized:|import-undo:)/.test(row.type)) continue;
    if(row.file.size>52.5*1024*1024) throw Error("Документ превышает предел восстановления");
    const bytes = new Uint8Array(await row.file.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 32768)
      binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    out.push({
      name: row.name,
      type: row.type,
      date: row.date,
      mime: row.file.type || "application/octet-stream",
      base64: btoa(binary),
    });
  }
  return out;
}
function decodeDocuments(docs) {
  if (docs === undefined) return [];
  if (!Array.isArray(docs)) throw Error("Некорректные документы в копии");
  let total = 0;
  return docs.map((row) => {
    if (
      !row ||
      typeof row.name !== "string" ||
      typeof row.base64 !== "string" ||
      row.base64.length > 70 * 1024 * 1024
    )
      throw Error("Некорректный документ в копии");
    const raw = atob(row.base64);
    total += raw.length;
    if (total > 75 * 1024 * 1024)
      throw Error("Слишком много документов в копии");
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    return {
      name: row.name,
      type: String(row.type || ""),
      date: String(row.date || ""),
      file: new File([bytes], row.name, {
        type: row.mime || "application/octet-stream",
      }),
    };
  });
}
async function restoreDocuments(rows) {
  if (!rows.length) return;
  const current = await storedDocuments(),
    add = [];
  for (const row of rows) {
    let same = false;
    for (const old of [...current, ...add]) {
      if (old.name !== row.name || old.file.size !== row.file.size) continue;
      const a = new Uint8Array(await old.file.arrayBuffer()),
        b = new Uint8Array(await row.file.arrayBuffer());
      if (a.every((v, i) => v === b[i])) {
        same = true;
        break;
      }
    }
    if (!same) add.push(row);
  }
  if (!add.length) return;
  const records = await Promise.all(
    add.map(async (row) => ({
      name: row.name,
      type: row.type,
      date: row.date,
      bytes: await row.file.arrayBuffer(),
      mime: row.file.type || "application/octet-stream",
    })),
  );
  const db = await docDB();
  try {
    await new Promise((ok, no) => {
      const tx = db.transaction("files", "readwrite");
      for (const row of records) tx.objectStore("files").add(row);
      tx.oncomplete = ok;
      tx.onerror = () => no(tx.error);
      tx.onabort = () => no(tx.error || Error("Не восстановлены документы"));
    });
  } finally {
    db.close();
  }
}

// FIT DIOT: November 2026 cascade, pages 3 and 8, Zhezkazgan.
// Applicability and sale must be confirmed by the user, never inferred from a name.
function diotCandidates() {
  const pool = [
    /большая кружка.*мягк/i,
    /алма.?ата.*жигул/i,
    /beerkhan.*(?:мягк|№?\s*4)/i,
    /дербес.*прага/i,
  ];
  return effectiveStock().filter(
    (r) => r.keg && pool.some((re) => re.test(r.name)),
  );
}
function diotMark(key, day, field, value) {
  if (!validDate(day) || !["sold", "posm", "taps", "labels"].includes(field))
    return;
  const id = shelfHistoryKey(key, day),
    previous = s.diotChecks?.[id] || {};
  let next = { ...previous };
  if (field === "sold") {
    const row = diotCandidates().find(
      (r) => stockKey(r) === value && r.qty > 0,
    );
    if (value && !row) return;
    if (row)
      next.sold = {
        sku: stockKey(row),
        name: row.name,
        at: new Date().toISOString(),
      };
    else delete next.sold;
  } else {
    if (!["yes", "no", ""].includes(value)) return;
    if (value) next[field] = value;
    else delete next[field];
  }
  if (commitState({ ...s, diotChecks: { ...s.diotChecks, [id]: next } }))
    render();
}
function diotUI(key, day, eq = {}) {
  const args = (...xs) => xs.map((x) => esc(JSON.stringify(x))).join(","),
    checks = s.diotChecks?.[shelfHistoryKey(key, day)] || {};
  const labels = [
    ["posm", "POSM по стандарту PICOS, исправность / своевременная заявка", 15],
    ["taps", "Лидирование по атрибутам кранов ТТ подтверждено", 10],
    ["labels", "Проливаемые сорта соответствуют медальонам и ценникам", 15],
  ];
  const rows = diotCandidates();
  return (
    '<details data-panel="diot"><summary>FIT DIOT · разливное пиво</summary><label>В точке есть кеговое оборудование?</label><select onchange="fitSetKey(' +
    args(key, "diot") +
    ',this.value)">' +
    [
      ["", "Не определено"],
      ["yes", "Да — проверить DIOT"],
      ["no", "Нет"],
    ]
      .map(
        ([v, n]) =>
          '<option value="' +
          v +
          '" ' +
          (eq.diot === v ? "selected" : "") +
          ">" +
          n +
          "</option>",
      )
      .join("") +
    "</select>" +
    (eq.diot === "yes"
      ? "<p>Жезказган · каскад ноября 2026. Продать минимум один SKU из пула (60%): Большая Кружка Мягкое, Алма-Ата Жигулевское, Beerkhan №4 Мягкое, Дербес Прага. Только кеги.</p>" +
        (checks.sold
          ? "<p>✓ Продажа подтверждена вручную: " +
            esc(checks.sold.name) +
            '</p><button onclick="diotMark(' +
            args(key, day, "sold", "") +
            ')">Отменить подтверждение</button>'
          : rows
              .filter((r) => r.qty > 0)
              .map(
                (r) =>
                  "<p>" +
                  esc(r.name) +
                  " · " +
                  fmt(r.qty) +
                  ' кег</p><button onclick="diotMark(' +
                  args(key, day, "sold", stockKey(r)) +
                  ')">Подтвердить продажу этого SKU</button>',
              )
              .join("") ||
            "<p>В складе нет доступного SKU из подтверждённого пула. Другие сорта Beerkhan не считаются эквивалентными №4 Мягкое.</p>") +
        labels
          .map(
            ([field, label, weight]) =>
              "<label>" +
              esc(label) +
              " · " +
              weight +
              '%</label><select onchange="diotMark(' +
              args(key, day, field) +
              ',this.value)">' +
              [
                ["", "Не проверено"],
                ["yes", "Да"],
                ["no", "Нет"],
              ]
                .map(
                  ([v, n]) =>
                    '<option value="' +
                    v +
                    '" ' +
                    (checks[field] === v ? "selected" : "") +
                    ">" +
                    n +
                    "</option>",
                )
                .join("") +
              "</select>",
          )
          .join("") +
        "<small>Отметки визита не заменяют подтверждённый факт KPI из детализации.</small>"
      : "<small>Без подтверждения оборудования DIOT не применяется автоматически.</small>") +
    "</details>"
  );
}

function setCategorySku(category, id) {
  if (!s.kpi.some((k) => k.name === category)) return;
  if (
    id &&
    !currentStock().some(
      (r) =>
        r.cat.toLowerCase() === category.toLowerCase() && stockKey(r) === id,
    )
  )
    return;
  if (commitState({ ...s, categorySku: { ...s.categorySku, [category]: id } }))
    render();
}
function categoryUnits(category, litres, days) {
  const row = currentStock().find(
    (r) => stockKey(r) === s.categorySku?.[category],
  );
  if (!row || !(row.volume > 0) || !(row.pack > 0) || !(days > 0)) return null;
  const units = Math.ceil(Math.max(0, litres) / days / row.volume - 1e-9);
  return {
    units,
    packs: Math.ceil(units / row.pack),
    pack: row.pack,
    volume: row.volume,
    name: row.name,
  };
}
function categoryUnitsUI(category, left, days) {
  const rows = currentStock().filter(
      (r) => r.cat.toLowerCase() === category.toLowerCase() && r.volume > 0,
    ),
    value = s.categorySku?.[category] || "",
    x = categoryUnits(category, left, days);
  return (
    "<details><summary>Штуки и упаковки в день</summary><label>SKU для расчёта " +
    esc(category) +
    '</label><select onchange="setCategorySku(' +
    esc(JSON.stringify(category)) +
    ',this.value)"><option value="">Выберите товар со склада</option>' +
    rows
      .map(
        (r) =>
          '<option value="' +
          esc(stockKey(r)) +
          '" ' +
          (stockKey(r) === value ? "selected" : "") +
          ">" +
          esc(r.name) +
          "</option>",
      )
      .join("") +
    "</select>" +
    (x
      ? "<p>" +
        x.units +
        " шт. · " +
        x.packs +
        " полных уп. по " +
        x.pack +
        " шт. в день · " +
        fmt(x.volume) +
        " л/шт.</p>"
      : "<small>Укажите доступный SKU и рабочие дни для точного перевода литров в штуки и упаковки.</small>") +
    (value ? '<label>Симулятор · упаковки<input type="number" min="0" step="1" data-category="'+esc(category)+'" oninput="simulatePacks(this)"></label><output></output>' : '') +
    "</details>"
  );
}

function simulatePacks(input) {
  const category=input.dataset.category, row=currentStock().find(r=>stockKey(r)===s.categorySku?.[category]);
  const k=s.detail?.kpi.find(k=>k.name===category), count=input.valueAsNumber;
  const litres=row?.pack*row?.volume*count;
  input.parentElement.nextElementSibling.textContent=Number.isInteger(count)&&count>=0&&row?.pack>0&&row?.volume>0 ?
    fmt(litres)+' л'+(k?.plan?' · факт с условной продажей '+fmt(100*(k.fact+litres)/k.plan)+'%':'') : '';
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
function stockLevel(r) {
  const packs = Math.floor(r.qty / r.pack);
  return r.qty === 0
    ? "zero"
    : packs === 0
      ? "critical"
      : packs <= 30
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
const exclusionReasons = [
  "Не производится",
  "Дубликат",
  "Старый артикул",
  "Не мой ассортимент",
  "Ошибка распознавания",
  "Другое",
];
let excludingStock = null;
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

let routeLocation = null,
  geoWatch = null,
  geoGeneration = 0,
  geoBlocked = false,
  lastGeoRefresh = 0,
  routeClockInterval = null;
function setRouteSort(mode) {
  if (!["default", "name", "distance","potential"].includes(mode)) return;
  if (!commitState({ ...s, routeSort: mode, nearby: mode === "distance" }))
    return;
  geoBlocked = false;
  render();
}
function donePoint(r) {
  return ["Посещено", "Без заказа", "Закрыто"].includes(r.status);
}
function routeComparator(a, b) {
  if(s.routeSort==="potential" && !s.nearby)return (b.priority?.rank??-1)-(a.priority?.rank??-1)||a.i-b.i;
  if (!s.nearby && s.routeSort !== "name") return a.i - b.i;
  if (s.nearby) {
    const da = distanceTo(a.r),
      db = distanceTo(b.r);
    return da === db ? a.i - b.i : da < db ? -1 : 1;
  }
  return (
    a.r.name.localeCompare(b.r.name, "ru", {
      numeric: true,
      sensitivity: "base",
    }) || a.i - b.i
  );
}
function distanceTo(r) {
  const p = s.pointCoords?.[routeKey(r)];
  if (!validCoords(p) || !routeLocation) return Infinity;
  const rad = (x) => (x * Math.PI) / 180,
    a =
      Math.sin(rad(p[0] - routeLocation[0]) / 2) ** 2 +
      Math.cos(rad(p[0])) *
        Math.cos(rad(routeLocation[0])) *
        Math.sin(rad(p[1] - routeLocation[1]) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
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
function distanceLabel(d, saved = false) {
  return Number.isFinite(d)
    ? d < 0.05
      ? "Рядом"
      : d < 1
        ? Math.floor(d * 1000) + " м"
        : d.toFixed(1) + " км"
    : saved
      ? "GPS сохранён"
      : "Нет GPS";
}
function stopRouteGeo() {
  geoGeneration++;
  if (geoWatch !== null) {
    navigator.geolocation?.clearWatch(geoWatch);
    geoWatch = null;
  }
  routeLocation = null;
}
function refreshRouteDistances() {
  const rows = routeRows(routeDate()),
    list = $("routeCards");
  if (!list) return;
  list.querySelectorAll("[data-distance]").forEach((el) => {
    const r = rows[+el.dataset.distance];
    if (r)
      el.textContent = distanceLabel(
        distanceTo(r),
        !!s.pointCoords?.[routeKey(r)],
      );
  });
  // Move existing nodes; never replace inputs, details, focus or scroll on GPS callbacks.
  if (document.activeElement && list.contains(document.activeElement)) return;
  const y = window.scrollY;
  Array.from(list.querySelectorAll(".compact-route-row"))
    .map((node) => ({
      node,
      i: +node.dataset.routeIndex,
      r: rows[+node.dataset.routeIndex],
    }))
    .filter((x) => x.r)
    .sort(routeComparator)
    .forEach((x) => list.appendChild(x.node));
  window.scrollTo(0, y);
}
function syncRouteGeo() {
  const el = $("geoStatus");
  if (document.hidden || tab !== 10 || routePoint || !s.nearby) {
    stopRouteGeo();
    return;
  }
  if (!navigator.geolocation) {
    if (el) el.textContent = "GPS недоступен";
    return;
  }
  if (geoBlocked) {
    if (el)
      el.textContent =
        "Нет доступа к GPS. Повторите выбор сортировки после разрешения доступа.";
    return;
  }
  if (el)
    el.textContent = routeLocation
      ? "GPS активен · расстояние по прямой"
      : "Получаю GPS…";
  if (geoWatch !== null) return;
  const token = ++geoGeneration;
  try {
    geoWatch = navigator.geolocation.watchPosition(
      (p) => {
        if (
          token !== geoGeneration ||
          document.hidden ||
          tab !== 10 ||
          !s.nearby
        )
          return;
        const next = [p.coords.latitude, p.coords.longitude];
        if (!validCoords(next)) return;
        if (
          routeLocation &&
          (Date.now() - lastGeoRefresh < 10000 ||
            Math.abs(next[0] - routeLocation[0]) +
              Math.abs(next[1] - routeLocation[1]) <
              0.0002)
        )
          return;
        routeLocation = next;
        lastGeoRefresh = Date.now();
        if ($("geoStatus"))
          $("geoStatus").textContent = "GPS активен · расстояние по прямой";
        refreshRouteDistances();
      },
      (e) => {
        if (token !== geoGeneration) return;
        if (e.code === 1) {
          geoBlocked = true;
          stopRouteGeo();
        }
        if ($("geoStatus"))
          $("geoStatus").textContent =
            e.code === 1
              ? "Нет доступа к GPS"
              : "Не удалось получить GPS. Ожидаю повторное обновление.";
      },
      { enableHighAccuracy: false, maximumAge: 30000, timeout: 15000 },
    );
  } catch {
    geoWatch = null;
    geoBlocked = true;
    if (el) el.textContent = "GPS недоступен";
  }
}
function capturePoint(i) {
  const day = routeDate(),
    r = routeRows(day)[i];
  if (!r || document.hidden || tab !== 10) return;
  if (!s.nearby)
    return alert(
      "Для сохранения GPS включите сортировку по расстоянию в меню маршрута.",
    );
  if (!navigator.geolocation) return alert("GPS недоступен");
  if (!confirm("Вы сейчас у этой торговой точки?")) return;
  const key = routeKey(r);
  navigator.geolocation.getCurrentPosition(
    (p) => {
      if (document.hidden || tab !== 10 || !s.nearby) return;
      const coords = [p.coords.latitude, p.coords.longitude];
      if (!validCoords(coords)) return alert("Некорректные координаты GPS");
      if (
        commitState({ ...s, pointCoords: { ...s.pointCoords, [key]: coords } })
      )
        render();
    },
    () => alert("Не удалось получить GPS"),
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 0 },
  );
}
function chooseRouteDay(day) {
  if (!validDate(day)) return;
  if (!flushInlineNote()) return;
  routePoint = null;
  visitConflict = null;
  if (commitState({ ...s, routeDay: day })) render();
}
function finishTravel(next, now, destination=null) {
  if (!next.travelStarted) return;
  const start = next.travelStarted,
    day = next.travelDay || new Date(start).toLocaleDateString("sv-SE");
  next.travelHistory ??= [];
  if (!next.travelHistory.some((x) => x.startedAt === start))
    next.travelHistory.push({
      day,
      fromOutlet:next.travelFrom||null,toOutlet:destination,
      startedAt: start,
      endedAt: now,
      ms: Math.max(0, now - start),
    });
  delete next.travelStarted;
  delete next.travelFrom;
  delete next.travelDay;
}
function dayStats(day, now = Date.now()) {
  const visits = (s.visitHistory || []).filter(
      (x) => x.day === day && !x.voided,
    ),
    travel = (s.travelHistory || []).filter((x) => x.day === day);
  const ms = (x) =>
    Math.max(
      0,
      (Date.parse(x.endedAt) || now) - (Date.parse(x.startedAt) || now),
    );
  const visitTotal = visits.reduce((a, x) => a + ms(x), 0),
    travelTotal = travel.reduce((a, x) => a + x.ms, 0);
  const work = s.workDays?.[day];
  return {
    visits: visits.length,
    travels: travel.length,
    visitTotal,
    travelTotal,
    visitAvg: visits.length ? visitTotal / visits.length : 0,
    travelAvg: travel.length ? travelTotal / travel.length : 0,
    workTotal: work
      ? Math.max(
          0,
          Math.min(
            work.endedAt || now,
            new Date(monoDay(day, 1) + "T00:00:00").getTime(),
          ) - work.startedAt,
        )
      : 0,
    visitOver: visits.reduce((a, x) => a + Math.max(0, ms(x) - 13 * 60000), 0),
    travelOver: travel.reduce((a, x) => a + Math.max(0, x.ms - 5 * 60000), 0),
  };
}



function routeWeekAnalytics(day){
 const end=day,start=monoDay(day,-6),prevStart=monoDay(day,-13),prevEnd=monoDay(day,-7);
 const calc=(a,b)=>{const visits=(s.visitHistory||[]).filter(v=>v.day>=a&&v.day<=b&&!v.voided),travel=(s.travelHistory||[]).filter(v=>v.day>=a&&v.day<=b),ms=visits.reduce((sum,v)=>sum+Math.max(0,Date.parse(v.endedAt)-Date.parse(v.startedAt)),0);return {count:visits.length,visited:visits.filter(v=>v.status==="Посещено").length,closed:visits.filter(v=>v.status==="Закрыто").length,no:visits.filter(v=>v.status==="Без заказа").length,avg:visits.length?ms/visits.length/60000:0,travel:travel.length?travel.reduce((sum,v)=>sum+v.ms,0)/travel.length/60000:0};};
 const x=calc(start,end),p=calc(prevStart,prevEnd);
 return '<details><summary>Аналитика за 7 дней</summary><small>'+start+' — '+end+'</small><p>Визиты: '+x.count+' (предыдущие 7 дней: '+p.count+')</p><p>Посещено: '+x.visited+' · Без заказа: '+x.no+' · Закрыто: '+x.closed+'</p><p>Средний визит: '+fmt(x.avg)+' мин (было '+fmt(p.avg)+')</p><p>Средний переезд: '+fmt(x.travel)+' мин (было '+fmt(p.travel)+')</p></details>';
}

function dayStatsUI(day) {
  const x = dayStats(day), minutes = ms => fmt(ms / 60000)+" мин";
  const log = [
    ...(s.visitHistory || []).filter(v=>v.day===day && !v.voided).map(v=>({from:Date.parse(v.startedAt),end:Date.parse(v.endedAt),name:v.key.split("\u001f")[0]})),
    ...(s.travelHistory || []).filter(v=>v.day===day).map(v=>({from:Number(v.startedAt),end:Number(v.endedAt),name:"Переезд"}))
  ].filter(v=>Number.isFinite(v.from) && Number.isFinite(v.end)).sort((a,b)=>a.from-b.from);
  const clock = t=>new Date(t).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});
  return '<section><details><summary>Статистика маршрута</summary><p>Визиты · '+x.visits+' · '+minutes(x.visitTotal)+' всего · '+(x.visits?minutes(x.visitAvg):"—")+' в среднем</p><p>Переезды · '+x.travels+' · '+minutes(x.travelTotal)+' всего · '+(x.travels?minutes(x.travelAvg):"—")+' в среднем</p><details><summary>История за день</summary>'+
    (log.map(v=>'<p>'+esc(v.name)+' · '+clock(v.from)+'–'+clock(v.end)+' · '+minutes(v.end-v.from)+'</p>').join("") || '<p>Нет записей</p>')+'</details></details></section>';
}
function timerState(now = Date.now()) {
  const a = visitCurrent(),
    start = a ? Date.parse(a.startedAt) : s.travelStarted;
  const sec = start ? Math.max(0, Math.floor((now - start) / 1000)) : 0;
  return {
    active: !!start,
    sec,
    visit: !!a,
    color:
      sec > (a ? 780 : 300)
        ? "#ff929b"
        : a && sec >= 600
          ? "#f4c36b"
          : "#66d5ac",
  };
}
let dismissedTravelReminder = null, dismissedVisitReminder = null;
function travelReminder() {
  const visit=visitCurrent(), start=visit?Date.parse(visit.startedAt):s.travelStarted;
  const key=visit?(visit.id||start):start, kind=visit?"visit":"travel";
  const overdue=!document.hidden&&start&&Date.now()-start>(visit?780000:300000)&&(visit?dismissedVisitReminder:dismissedTravelReminder)!==key;
  let banner=document.getElementById("travelReminder");
  if(banner&&(!overdue||banner.dataset.key!==kind+":"+key)){banner.remove();banner=null;}
  if(!overdue)return;
  if(!banner){
    banner=document.createElement("aside");
    banner.id="travelReminder";
    banner.dataset.key=kind+":"+key;
    banner.setAttribute("role","alert");
    banner.style.cssText="position:fixed;top:calc(env(safe-area-inset-top, 0px) + 8px);left:12px;right:12px;max-width:480px;margin:auto;z-index:9999;background:#792b32;color:white;padding:12px;border-radius:12px;box-shadow:0 4px 16px #0005";
    banner.innerHTML='<b>'+(visit?'Визит больше 13 минут':'Переезд больше 5 минут')+'</b><div id="travelReminderTime"></div><button type="button" style="margin-top:6px;color:#222;background:#fff">Понятно</button>';
    banner.querySelector("button").onclick=()=>{if(visit)dismissedVisitReminder=key;else dismissedTravelReminder=key;banner.remove();};
    document.body.appendChild(banner);
  }
  const seconds=Math.floor((Date.now()-start)/1000);
  banner.querySelector("#travelReminderTime").textContent=(visit?"В точке: ":"В пути: ")+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}
function updateRouteClock() {
  const el = $("visitClock");
  if (!el || !s.showRouteTimer) return;
  const x = timerState();
  el.textContent = x.active ? Math.floor(x.sec / 60) + ":" + String(x.sec % 60).padStart(2,"0") : "";
}
function syncRouteClock() {
  if (routeClockInterval !== null) {
    clearInterval(routeClockInterval);
    routeClockInterval = null;
  }
  if (!document.hidden && s.showRouteTimer && $("visitClock") && (visitCurrent() || s.travelStarted)) {
    updateRouteClock();
    routeClockInterval = setInterval(updateRouteClock,1000);
  }
}
function localMonth(date = new Date()) {
  return date.toLocaleDateString("sv-SE").slice(0, 7);
}
function periodMonth(period) {
  return /^(0[1-9]|1[0-2])\.\d{4}$/.test(period || "")
    ? period.slice(3) + "-" + period.slice(0, 2)
    : null;
}
function setMonoIncluded(day, value) {
  if (
    validDate(day) &&
    commitState({ ...s,...reviewedReports(day), monoIncluded: { ...s.monoIncluded, [day]: !!value } })
  )
    render();
}
function goalFor(name) {
  return s.monthGoals?.[name] ?? (/flash/i.test(name) ? 100 : 120);
}
function monthSnapshot(month, state = s) {
  return {
    month,
    archivedAt: new Date().toISOString(),
    kpi: structuredClone(state.kpi),
    detail: structuredClone(state.detail || null),
    pay: structuredClone(state.pay),
    finance: structuredClone(state.finance?.[month] || null),
    sales: structuredClone(state.sales || []),
    forecastDate: state.forecastDate || "",
    monolit: Object.fromEntries(
      Object.entries(state.monolit || {}).filter(([day]) =>
        day.startsWith(month),
      ),
    ),
    visits: (state.visitHistory || []).filter((x) => x.day.startsWith(month)),
    travels: (state.travelHistory || []).filter((x) => x.day.startsWith(month)),
  };
}
function rolloverMonth(now = new Date()) {
  if (storageProblem) return false;
  const current = localMonth(now),
    previous = s.activeMonth || periodMonth(s.detail?.period) || current;
  if (previous >= current) {
    if (!s.activeMonth) return commitState({ ...s, activeMonth: previous });
    return false;
  }
  const next = {
    ...s,
    activeMonth: current,
    monthArchives: { ...s.monthArchives, [previous]: monthSnapshot(previous) },
    kpi: structuredClone(initial.kpi),
    detail: null,
    detailPrevious: null,
    sales: [],
    forecastDate: "",
  };
  // Date-keyed visits, FIT checks, reports and routes are historical records, not counters.
  // Keep them; new dates start empty. An unfinished visit is preserved until explicitly ended.
  if (!next.activeVisit && next.travelStarted) {
    const td =
      next.travelDay ||
      new Date(next.travelStarted).toLocaleDateString("sv-SE");
    const midnight = new Date(monoDay(td, 1) + "T00:00:00").getTime();
    next.travelHistory = [...(next.travelHistory || [])];
    finishTravel(next, Math.min(now.getTime(), midnight));
  }
  if (!next.activeVisit && next.routeDay?.slice(0, 7) < current)
    delete next.routeDay;
  return commitState(next);
}
function monthArchiveUI() {
  const months = Object.keys(s.monthArchives || {})
    .sort()
    .reverse();
  return (
    "<section><details><summary>Архив месяцев · " +
    months.length +
    "</summary>" +
    months
      .map((m) => {
        const a = s.monthArchives[m];
        return (
          "<details><summary>" +
          esc(m) +
          "</summary>" +
          a.kpi
            .map(
              (k) =>
                "<p>" +
                esc(k.name) +
                ": " +
                fmt(k.fact) +
                " / " +
                fmt(k.plan) +
                " л</p>",
            )
            .join("") +
          "<p>Отчётов Monolit: " + Object.keys(a.monolit || {}).length + "</p>" +
          (a.detail
            ? "<details><summary>Детализация " +
              esc(a.detail.period) +
              "</summary><p>Матриц: " +
              a.detail.shops.length +
              " · FIT: " +
              a.detail.fit.length +
              "</p>" +
              a.detail.fit
                .map(
                  (t) =>
                    "<p>" +
                    esc(t.name) +
                    " · Beer " +
                    routeFitValue(t.beer) +
                    " · NonAlco " +
                    routeFitValue(t.non) +
                    "</p>",
                )
                .join("") +
              "</details>"
            : "") +
          "</details>"
        );
      })
      .join("") +
    "</details></section>"
  );
}
function validateAuditState(v, fail) {
  const obj = (x) => x !== null && typeof x === "object" && !Array.isArray(x),
    month = (x) => /^\d{4}-(0[1-9]|1[0-2])$/.test(x);
  if (v.activeMonth !== undefined && !month(v.activeMonth)) fail();
  if (
    v.pointCoords !== undefined &&
    (!obj(v.pointCoords) ||
      Object.values(v.pointCoords).some((x) => !validCoords(x)))
  )
    fail();
  if (
    v.stockExcluded !== undefined &&
    (!obj(v.stockExcluded) ||
      Object.values(v.stockExcluded).some(
        (x) =>
          !obj(x) || typeof x.name !== "string" || typeof x.reason !== "string",
      ))
  )
    fail();
  if (
    v.travelStarted !== undefined &&
    (!Number.isFinite(v.travelStarted) || v.travelStarted <= 0)
  )
    fail();
  if (v.travelDay !== undefined && !validDate(v.travelDay)) fail();
  if (
    v.travelHistory !== undefined &&
    (!Array.isArray(v.travelHistory) ||
      v.travelHistory.some(
        (x) =>
          !obj(x) || !validDate(x.day) || !Number.isFinite(x.ms) || x.ms < 0,
      ))
  )
    fail();
  if (
    v.workDays !== undefined &&
    (!obj(v.workDays) ||
      Object.entries(v.workDays).some(
        ([d, x]) =>
          !validDate(d) ||
          !obj(x) ||
          !Number.isFinite(x.startedAt) ||
          (x.endedAt !== undefined &&
            (!Number.isFinite(x.endedAt) || x.endedAt < x.startedAt)),
      ))
  )
    fail();
  for (const x of [v.activeVisit, ...(v.visitHistory || [])])
    if (x?.startedAt !== undefined && !Number.isFinite(Date.parse(x.startedAt)))
      fail();
  if (v.monthArchives !== undefined) {
    if (!obj(v.monthArchives)) fail();
    for (const [m, a] of Object.entries(v.monthArchives)) {
      if (
        !month(m) ||
        !obj(a) ||
        !Array.isArray(a.kpi) ||
        a.kpi.some(
          (k) =>
            !obj(k) ||
            typeof k.name !== "string" ||
            !Number.isFinite(k.fact) ||
            !Number.isFinite(k.plan),
        )
      )
        fail();
      if (a.detail) validateMix({ ...initial, detail: a.detail });
      if (a.visits !== undefined && !Array.isArray(a.visits)) fail();
      if (a.travels !== undefined && !Array.isArray(a.travels)) fail();
    }
  }
  if (v.diotChecks !== undefined) {
    if (!obj(v.diotChecks)) fail();
    for (const [id, x] of Object.entries(v.diotChecks)) {
      let pair;
      try {
        pair = JSON.parse(id);
      } catch {
        fail();
      }
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        typeof pair[0] !== "string" ||
        !validDate(pair[1]) ||
        !obj(x)
      )
        fail();
      for (const field of ["posm", "taps", "labels"])
        if (x[field] !== undefined && !["yes", "no"].includes(x[field])) fail();
      if (
        x.sold !== undefined &&
        (!obj(x.sold) ||
          typeof x.sold.sku !== "string" ||
          typeof x.sold.name !== "string" ||
          !Number.isFinite(Date.parse(x.sold.at)))
      )
        fail();
    }
  }
  if (
    v.categorySku !== undefined &&
    (!obj(v.categorySku) ||
      Object.values(v.categorySku).some((x) => typeof x !== "string"))
  )
    fail();
  if (
    v.monoIncluded !== undefined &&
    (!obj(v.monoIncluded) ||
      Object.entries(v.monoIncluded).some(
        ([day, x]) => !validDate(day) || typeof x !== "boolean",
      ))
  )
    fail();
  if (
    v.monthGoals !== undefined &&
    (!obj(v.monthGoals) ||
      Object.values(v.monthGoals).some(
        (x) => !Number.isFinite(x) || x < 0 || x > 300,
      ))
  )
    fail();
}

// v0.13: all report identity is derived from workbook cells, never attachment names.
async function sha256(value) {
  const bytes =
    typeof value === "string" ? new TextEncoder().encode(value) : value;
  if (!globalThis.crypto?.subtle)
    throw Error("SHA-256 недоступен: откройте сайт по HTTPS");
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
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
function forecastModel(today = new Date().toLocaleDateString("sv-SE"), horizon = null) {
  const p = kpiProjection(s,today,routeRows,horizon);
  if (!p) return {waiting:true,rows:[],days:[],confidence:"Нет актуальной детализации"};
  return {waiting:false,today,end:p.endDate,days:p.workDates,
    confidence:p.items.every(x=>x.samples>=2)?"По датированным снимкам":"Ограниченная достоверность: мало датированных снимков",
    rows:p.items.map(x=>({...x,target:x.plan*x.goal/100,remaining:x.days,
      conservative:x.low===null?null:x.low*x.plan/100,likely:x.monthLit,optimistic:x.high===null?null:x.high*x.plan/100,
      perDay:x.need,daily:x.rate,ambiguous:x.uncertain,cutoff:p.asOf}))};
}

function reviewedReports(day) {
  const report=s.monolit?.[day],archive=s.monthArchives?.[day.slice(0,7)];
  if(!report?.review)return {};
  const updated={...report,review:false};
  return {monolit:{...s.monolit,[day]:updated},...(archive?.monolit?.[day]?{monthArchives:{...s.monthArchives,[day.slice(0,7)]:{...archive,monolit:{...archive.monolit,[day]:updated}}}}:{})};
}
function setShipmentStatus(day, value) {
  if (
    !validDate(day) ||
    !["unknown", "notIncluded", "shippedNotIncluded", "cancelled"].includes(
      value,
    )
  )
    return;
  if (
    commitState({ ...s,...reviewedReports(day), shipmentStatus: { ...s.shipmentStatus, [day]: value } })
  )
    render();
}


function forecastChangeReason(previous,next) {
  const inputs = [
    ['detail','Детализация KPI'],['monolit','Отчёт Monolit'],['monoIncluded','Учёт отгрузки'],
    ['shipmentStatus','Статус отгрузки'],['monthGoals','Цель KPI'],['workCalendar','Рабочий календарь'],
    ['forecastPrefs','Задержки отгрузок']
  ];
  return inputs.find(([key])=>previous[key]!==next[key])?.[1];
}
function appendForecastSnapshot(state,reason,today=new Date().toLocaleDateString('sv-SE')) {
  const p=kpiProjection(state,today,routeRows);
  if(!p || !p.items.length) return state;
  const month=today.slice(0,7);
  const reports={...monthlyOrders(state,monoDay(month+'-01',-1).slice(0,7)),...monthlyOrders(state,month)};
  const sources={detail:state.detail.dataHash||p.asOf,monolit:Object.values(reports)
    .filter(r=>validDate(r.date)&&r.date<=today&&shipmentDay(state.workCalendar,r.date,state.forecastPrefs?.ship??1).startsWith(month))
    .map(r=>[r.date,r.receipts?.at(-1)||r.total,r.stage||'unknown']).sort((a,b)=>a[0].localeCompare(b[0]))};
  const rows=p.items.map(x=>({...x,target:x.plan*x.goal/100,likely:x.monthLit,
    conservative:x.low===null?null:x.low*x.plan/100,optimistic:x.high===null?null:x.high*x.plan/100,
    confidence:x.confidence}));
  const history=state.forecastHistory||[],prev=history.at(-1);
  if(prev?.day===today && prev.algorithm==='pace-1' && contentSame(prev.rows,rows) && contentSame(prev.sources,sources)) return state;
  const initial=!history.some(h=>h.month===month && h.workWeights);
  const workWeights={};
  if(initial)for(let d=month+'-01';d<=p.endDate;d=monoDay(d,1)){
    const weight=calendarFraction(state.workCalendar,d);
    if(weight>0 && shipmentDay(state.workCalendar,d,state.forecastPrefs?.ship??1)<=p.endDate)workWeights[d]=weight;
  }
  const entry={...(initial?{workWeights}:{}),at:new Date().toISOString(),day:today,month,targetDate:p.endDate,algorithm:'pace-1',dayFraction:calendarFraction(state.workCalendar,today),reason,sources,rows};
  return {...state,forecastHistory:[...history,entry]};
}
function refreshForecastDay() {
  const day=new Date().toLocaleDateString('sv-SE');
  if(s.forecastHistory?.at(-1)?.day===day) return;
  const next=appendForecastSnapshot(s,'Первое открытие за день',day);
  if(next!==s) commitState(next);
}
function saveForecast() {
  const next=appendForecastSnapshot(s,'Ручной снимок');
  if(next===s) return alert('Новых данных для снимка нет');
  if(commitState(next))render();
}
function forecastHistoryUI() {
  const history = s.forecastHistory || [], totals = new Map(), lookup = new Map();
  const details = history.map((h, index) => {
    const visible = index >= history.length - 30;
    const lines = h.rows.map(row => {
      const cat = kpiCategory(row.cat), key = h.month + '/' + cat;
      if (!lookup.has(key)) lookup.set(key, datedKpiPoints(s, h.month, cat));
      const result = evaluateForecast(row, lookup.get(key), h.targetDate);
      const label = esc(row.cat) + ' · прогноз ' + forecastLit(row.likely);
      if (!result) {
        const points=lookup.get(key),before=points.filter(p=>p.day<h.targetDate).at(-1),after=points.find(p=>p.day>h.targetDate);
        return label+' · нет точного результата на '+esc(h.targetDate)+(before&&after?' · наблюдаемый интервал '+before.day+' ('+forecastLit(before.k.fact)+') — '+after.day+' ('+forecastLit(after.k.fact)+'). В статистику ошибок не включён.':'');
      }
      const total = totals.get(cat) || {count:0, absolute:0, bias:0, hits:0, ranges:0};
      total.count++;
      total.absolute += result.absolute;
      total.bias += result.error;
      if (result.inRange !== null) {total.ranges++; total.hits += Number(result.inRange);}
      totals.set(cat, total);
      return visible ? label + ' · факт ' + forecastLit(result.actual) +
        ' · ошибка ' + signedChange(result.error,'л') + ' · ' + signedChange(result.pp,'п.п.') +
        ' · абсолютная ' + forecastLit(result.absolute) +
        (result.percentage === null ? '' : ' (' + forecastPct(result.percentage) + ')') +
        (result.inRange === null ? '' : result.inRange ? ' · в диапазоне' : ' · вне диапазона') : '';
    });
    return visible ? '<p>' + esc(h.at) + ' → ' + esc(h.targetDate) + ' · ' + esc(h.reason || 'Ручной снимок') + '<br>' + lines.join('<br>') + '</p>' : '';
  });
  const stats = [...totals].map(([cat,t]) => '<p><b>' + esc(cat) + '</b> · оценено ' + t.count +
    ' · средняя абсолютная ошибка ' + forecastLit(t.absolute/t.count) + ' · смещение ' +
    signedChange(t.bias/t.count,'л') + ' · в диапазоне ' + t.hits + '/' + t.ranges + '</p>');
  return stats.concat(details.reverse()).join('') || 'Нет сохранённых прогнозов';
}
function previousMonth(month = localMonth()) {
  return monoDay(month + "-01", -1).slice(0, 7);
}
function distributionSkus() {
  return [
    "Ultra 0,25",
    "Ultra 0,43",
    "Classic 0,43",
    ...(s.distributionSkus || []),
  ];
}
function flashDistUI() {
  return (
    '<section><details id="distributionPanel"><summary>Flash · дистрибуция по фото</summary><label>Недостающий SKU</label><select id="fdSku">' +
    distributionSkus()
      .map((x) => "<option>" + esc(x) + "</option>")
      .join("") +
    '</select><button onclick="addDistributionSku()">Добавить SKU</button><label>Фотографии (до 8 за раз)</label><input type="file" accept="image/*" multiple onchange="flashReadPhotos(this.files)"><label>Поворот фото</label><select id="fdRotation"><option value="0">Без поворота (EXIF автоматически)</option><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select><small>Локальный OCR rus+eng. Фотографии не отправляются на сервер. Плохой результат исправьте в тексте или поверните фото. Задачи требуют явного выбора.</small><textarea id="fdText" placeholder="Название, адрес или подтверждённый ID точки"></textarea><label>Дата маршрута</label><input type="date" id="fdDate" value="' +
    new Date().toLocaleDateString("sv-SE") +
    '"><label><input type="checkbox" id="fdToday" checked> Только выбранный маршрут</label><button onclick="flashMatch()">Сопоставить</button><p id="fdStatus" role="status"></p><div id="fdMatches"></div></details></section>'
  );
}
function addDistributionSku() {
  const sku = prompt("Название и объём SKU");
  if (!sku?.trim() || distributionSkus().includes(sku.trim())) return;
  if (
    commitState({
      ...s,
      distributionSkus: [
        ...(s.distributionSkus || []),
        sku.trim().slice(0, 120),
      ],
    })
  )
    render();
}
function visualOcrText(t) {
  return String(t).replace(
    /[авсенкмортху]/g,
    (c) =>
      ({
        а: "a",
        в: "b",
        с: "c",
        е: "e",
        н: "h",
        к: "k",
        м: "m",
        о: "o",
        р: "p",
        т: "t",
        х: "x",
        у: "y",
      })[c],
  );
}
function fuzzySimilarity(a, b) {
  a = visualOcrText(fdNorm(a)).replace(/^(магазин|маг|ип|тоо) /, "");
  b = visualOcrText(fdNorm(b)).replace(/^(магазин|маг|ип|тоо) /, "");
  if (!a || !b) return 0;
  if (a === b) return 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const row = [i + 1];
    for (let j = 0; j < b.length; j++)
      row.push(
        Math.min(
          row[j] + 1,
          prev[j + 1] + 1,
          prev[j] + (a[i] === b[j] ? 0 : 1),
        ),
      );
    prev = row;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}
function matchDistributionLine(line, clients = s.clients) {
  const norm = fdNorm(line),
    words = " " + norm + " ";
  if (!norm) return { line, kind: "none", options: [] };
  const hits = clients
    .map((c, i) => {
      const name = fdNorm(c.a),
        addr = fdNorm(c.b),
        ids = [c.kpiId, c.monolitId, ...Object.values(c.sourceIds || {})]
          .filter(Boolean)
          .map((x) => fdNorm(x));
      const id = ids.some((x) => x && words.includes(" " + x + " ")),
        nameHit = name && words.includes(" " + name + " "),
        address = addr && norm.includes(addr);
      let score = id
        ? 1
        : nameHit
          ? address
            ? 1
            : 0.95
          : Math.max(
              fuzzySimilarity(line, c.a),
              ...norm
                .split(/\s/)
                .filter((x) => x.length >= 4)
                .map((x) => fuzzySimilarity(x, c.a)),
            ) * 0.85;
      return { i, score, exact: !!(id || nameHit), address: !!address };
    })
    .filter((x) => x.score >= 0.55)
    .sort((a, b) => b.score - a.score);
  const exact = hits.filter((x) => x.exact),
    resolved = exact.filter((x) => x.address);
  const options =
    resolved.length === 1
      ? [resolved[0]]
      : exact.length
        ? exact
        : hits.slice(0, 3);
  return {
    line,
    kind:
      options.length === 1 && options[0].exact
        ? "exact"
        : options.length > 1 &&
            Math.abs(options[0].score - options[1].score) < 0.12
          ? "ambiguous"
          : options.length
            ? "probable"
            : "none",
    options,
  };
}
function flashMatch() {
  const lines = $("fdText")
      .value.split(/\n/)
      .map((x) => x.trim())
      .filter(Boolean),
    day = $("fdDate").value || new Date().toLocaleDateString("sv-SE"),
    only = $("fdToday").checked;
  fdCandidates = lines.map((line) => matchDistributionLine(line));
  const route = routeRows(day),
    allowed = (i) =>
      !only ||
      route.some(
        (r) =>
          routeKey(r) ===
          routeKey({ name: s.clients[i].a, address: s.clients[i].b }),
      );
  $("fdMatches").innerHTML =
    fdCandidates
      .map(
        (m, i) =>
          '<div class="task"><p>' +
          esc(m.line) +
          " · " +
          {
            exact: "Точное",
            probable: "Вероятное",
            ambiguous: "Неоднозначное",
            none: "Не распознано",
          }[m.kind] +
          '</p><label>Подтверждённая точка</label><select id="fdChoice' +
          i +
          '"><option value="">Не создавать задачу</option>' +
          s.clients
            .map((c, j) =>
              allowed(j)
                ? '<option value="' +
                  j +
                  '">' +
                  (m.options.some((x) => x.i === j) ? "Кандидат: " : "") +
                  esc(c.a) +
                  " · " +
                  esc(c.b) +
                  "</option>"
                : "",
            )
            .join("") +
          "</select></div>",
      )
      .join("") +
    (lines.length
      ? '<button onclick="flashCreateTasks()">Создать задачи для выбранных точек</button>'
      : "");
  $("fdStatus").textContent =
    "Строк: " +
    lines.length +
    ". Точных: " +
    fdCandidates.filter((x) => x.kind === "exact").length +
    ". Выберите точку для каждой строки, сверившись с фото.";
}
function flashCreateTasks() {
  const sku = $("fdSku").value,
    day = $("fdDate").value || new Date().toLocaleDateString("sv-SE"),
    tasks = [...s.tasks];
  let added = 0;
  fdCandidates.forEach((m, i) => {
    const value = $("fdChoice" + i)?.value;
    if (value == null || value === "") return;
    const c = s.clients[+value];
    if (!c) return;
    const shop = routeKey({ name: c.a, address: c.b }),
      name = "Flash " + sku + " — дистрибуция";
    if (
      tasks.some(
        (t) => !t.done && t.shop === shop && (t.sku === sku || t.name === name),
      )
    )
      return;
    tasks.push({
      id: "dist-" + Date.now().toString(36) + "-" + i,
      kind: "distribution",
      sku,
      shop,
      name,
      boss: "Flash",
      due: day,
      priority: "Обычный",
      done: false,
      createdAt: new Date().toISOString(),
      history: [],
    });
    added++;
  });
  const stock = currentStock().filter((x) => distributionStockMatch(sku, x));
  if (commitState({ ...s, tasks })) {
    alert(
      "Добавлено задач: " +
        added +
        (stock.some((x) => x.qty > 0)
          ? ""
          : "\nПредупреждение: SKU отсутствует на складе или не сопоставлен."),
    );
    render();
  }
}
function distributionStockMatch(sku, row) {
  const p = productInfo(row.name),
    n = fdNorm(sku);
  return (
    /flash/i.test(row.name) &&
    !p.discontinued &&
    ((n.includes("ultra") && /ultra/i.test(row.name)) ||
      (n.includes("classic") &&
        !/ultra|bubble|exotic|mojito|pomegranate|morning|night|peach/i.test(
          row.name,
        ))) &&
    Math.abs(
      (row.volume || p.volume) -
        Number((sku.match(/\d[.,]\d+/) || ["0"])[0].replace(",", ".")),
    ) < 0.001
  );
}
async function flashReadPhotos(files) {
  const status = $("fdStatus"),
    area = $("fdText");
  if (!files.length) return;
  if (files.length > 8)
    return (status.textContent = "Выберите не более 8 фото");
  let worker;
  try {
    if (fdWorkerPromise)
      return (status.textContent = "Распознавание уже выполняется");
    fdWorkerPromise = (async () => {
      if (!window.Tesseract)
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "./vendor/ocr/tesseract.min.js";
          script.onload = resolve;
          script.onerror = () => reject(Error("Не загружена библиотека OCR"));
          document.head.appendChild(script);
        });
      return window.Tesseract.createWorker("rus+eng", 1, {
        workerPath: new URL("./vendor/ocr/worker.min.js", location.href).href,
        corePath: new URL("./vendor/ocr/", location.href).href,
        langPath: new URL("./vendor/ocr/", location.href).href,
        workerBlobURL: false,
        logger: (m) => {
          if (status)
            status.textContent =
              "OCR: " +
              m.status +
              " " +
              Math.round((m.progress || 0) * 100) +
              "%";
        },
      });
    })();
    worker = await fdWorkerPromise;
    await worker.setParameters({ tessedit_pageseg_mode: "6" });
    for (const file of Array.from(files)) {
      if (file.size > 15 * 1024 * 1024) throw Error("Фото больше 15 МБ");
      status.textContent = "Распознавание: " + file.name;
      const image = await prepareImage(
        file,
        2200,
        Number($("fdRotation")?.value || 0),
      );
      const result = await worker.recognize(image);
      area.value += (area.value ? "\n" : "") + result.data.text;
    }
    status.textContent = "Проверьте текст и сопоставьте точки.";
  } catch (e) {
    status.textContent =
      "OCR: " + e.message + ". Вставьте или исправьте текст вручную.";
  } finally {
    if (worker) await worker.terminate();
    fdWorkerPromise = null;
  }
}
async function prepareImage(file, max = 1600, rotation = 0) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(Error("Изображение повреждено"));
      i.src = url;
    });
    if (img.width * img.height > 60000000)
      throw Error("Слишком большое разрешение фото");
    const scale = Math.min(1, max / Math.max(img.width, img.height)),
      w = Math.round(img.width * scale),
      h = Math.round(img.height * scale),
      canvas = document.createElement("canvas");
    canvas.width = rotation % 180 ? h : w;
    canvas.height = rotation % 180 ? w : h;
    const c = canvas.getContext("2d");
    c.fillStyle = "#fff";
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.translate(canvas.width / 2, canvas.height / 2);
    c.rotate((rotation * Math.PI) / 180);
    c.drawImage(img, -w / 2, -h / 2, w, h);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
function outletSummaryUI(id,fit) {
  const history=datedOutletSales(s,id),priority=outletPriority(history,fit,currentProjection(new Date().toLocaleDateString('sv-SE')));
  const details=history.map(([day,row],i)=>{
    const prev=i && history[i-1][0].slice(0,7)===day.slice(0,7)?history[i-1]:null;
    const cats=Object.entries(row.totals);
    return '<p>'+day+' · '+(cats.length?cats.map(([k,v])=>esc(k)+' '+forecastLit(v)+
      (prev && Number.isFinite(prev[1].totals[k])?' ('+signedChange(v-prev[1].totals[k],'л')+' с '+esc(prev[0])+')':'')).join(' · '):'Нет подтверждённой единицы объёма')+
      (cats.length && !row.unknown?' · всего '+forecastLit(cats.reduce((n,[,v])=>n+v,0)):'')+
      (row.unknown?' · строк без пересчёта в литры '+row.unknown:'')+'</p>';
  });
  return '<details><summary>Потенциал · '+esc(priority.label)+'</summary>'+esc(priority.reasons.join(' · '))+'</details>'+
    '<details><summary>История продаж по категориям</summary>'+details.reverse().join('')+'</details>';
}
function clientQuantitiesUI(id) {
  const reports = [
      s.detail,
      ...(s.detailHistory || []).slice().reverse(),
      ...Object.values(s.monthArchives || {}).map((a) => a.detail),
    ].filter(Boolean),
    seen = new Set(),
    blocks = [];
  for (const r of reports) {
    const identity = r.dataHash || r.importedAt;
    if (identity && seen.has(identity)) continue;
    seen.add(identity);
    const values = indexedShopSales(r).get(normalizeId(id))||[];
    if (values.length)
      blocks.push(
        "<details><summary>Продажи SKU · " +
          esc(r.period) +
          " · снимок " +
          esc(r.dataAsOf || r.importedAt?.slice(0, 10)) +
          "</summary>" +
          values
            .slice(-100)
            .map(
              (x) =>
                "<p>" +
                esc(x.date) +
                " · " +
                esc(x.sku) +
                " · " +
                fmt(x.value) +
                " " +
                esc(x.unit) +
                "</p>",
            )
            .join("") +
          "</details>",
      );
  }
  return blocks.length
    ? blocks.join("")
    : "<p>Количественная история продаж по этой точке отсутствует. Monolit без подтверждённой связи не приписывается клиенту.</p>";
}



function renameOutlet(id) {
  const c=s.clients.find(x=>x.localId===id),a=$('outletName').value.trim(),b=$('outletAddress').value.trim();
  if(!c||!a)return;
  const aliases=currentOutletIndex?.alias;
  const key=outletAddressKey(a,b);
  if(aliases?.has(key)&&aliases.get(key)!==c)return alert('Название и адрес уже связаны с другой точкой');
  const update=r=>{
    const row=typeof r==='string'?{name:r}:r;
    return linkedOutlet(row)===c?{...row,name:a,address:b,localId:id}:r;
  };
  const weekRoute=Object.fromEntries(Object.entries(s.weekRoute||{}).map(([day,rows])=>[day,rows.map(update)]));
  const today=new Date().toLocaleDateString('sv-SE');
  const routes=Object.fromEntries(Object.entries(s.routes||{}).map(([day,rows])=>[day,day<today?rows:rows.map(update)]));
  if(commitState({...s,clients:s.clients.map(x=>x===c?{...c,a,b}:x),weekRoute,routes}))render();
}
function saveClientIds(key) {
  const clients = structuredClone(s.clients),
    c = clients.find((x) => routeKey({ name: x.a, address: x.b }) === key);
  if (!c) return alert("Добавьте точку в клиентскую базу");
  c.monolitId = $("cardMonoId").value.trim();
  c.kpiId = $("cardKpiId").value.trim();
  c.idsConfirmedAt = new Date().toISOString();
  if (
    commitState({
      ...s,
      clients,
      fitLinks: {
        ...s.fitLinks,
        [routeNorm(c.a, true) + "|" + routeNorm(c.b, true)]: c.kpiId,
      },
    })
  )
    render();
}
function saveClientPromise(key) {
  if (
    commitState({
      ...s,
      clientProfiles: {
        ...s.clientProfiles,
        [key]: { ...s.clientProfiles?.[key], promise: $("cardPromise").value },
      },
    })
  )
    render();
}
function editVisit(id) {
  const v = s.visitHistory?.find((v) => v.id === id);
  if (!v) return;
  const start = prompt(
    "Начало визита: ISO дата и время с часовым поясом",
    v.startedAt,
  );
  if (start === null) return;
  const end = prompt(
    "Окончание визита: ISO дата и время с часовым поясом",
    v.endedAt,
  );
  if (end === null) return;
  if (
    !Number.isFinite(Date.parse(start)) ||
    !Number.isFinite(Date.parse(end)) ||
    Date.parse(end) < Date.parse(start)
  )
    return alert("Некорректное время");
  const a = new Date(start).toLocaleDateString("sv-SE"),
    b = new Date(end).toLocaleDateString("sv-SE");
  if (a !== v.day || b !== v.day)
    return alert(
      "Редактирование ограничено датой визита. Для смены даты отмените завершение.",
    );
  const next = structuredClone(s),
    x = next.visitHistory.find((x) => x.id === id);
  x.corrections = [
    ...(x.corrections || []),
    {
      at: new Date().toISOString(),
      startedAt: x.startedAt,
      endedAt: x.endedAt,
    },
  ];
  x.startedAt = new Date(start).toISOString();
  x.endedAt = new Date(end).toISOString();
  if (commitState(next)) render();
}
function reopenVisit(id) {
  const v = s.visitHistory?.find((v) => v.id === id);
  if (!v || v.voided) return;
  if (visitCurrent()?.key === v.key)
    return alert("Сначала завершите активный визит этой точки");
  if (
    !confirm(
      "Отменить завершение? Запись останется в истории корректировок. Таймер начнётся только при явном старте нового визита.",
    )
  )
    return;
  const next = structuredClone(s),
    x = next.visitHistory.find((x) => x.id === id);
  x.voided = true;
  x.corrections = [
    ...(x.corrections || []),
    { at: new Date().toISOString(), action: "reopen", status: x.status },
  ];
  next.routes ??= {};
  next.routes[v.day] ??= structuredClone(routeRows(v.day));
  const row = next.routes[v.day].find((r) => routeKey(r) === v.key);
  if (row) row.status = "Не посещено";
  routeReview = null;
  if (commitState(next)) render();
}
function confirmVisitOrder(id) {
  const next = structuredClone(s),
    v = next.visitHistory?.find((x) => x.id === id);
  if (!v) return;
  v.orderConfirmed = !v.orderConfirmed;
  if (commitState(next)) render();
}
function shelfOutletKeys(key) {
  const [name,address]=String(key).split('\u001f');
  const c=linkedOutlet({name,address});
  return c?.localId?['local:'+c.localId,c.storageKey,...(c.addressAliases||[])]:[key];
}
async function saveShelfPhotos(key, files) {
  if (files.length > 8) return alert("Не более 8 фото за раз");
  try {
    const rows = await storedDocuments(),
      used = rows
        .filter((x) => String(x.type || "").startsWith("shelf:"))
        .reduce((a, x) => a + x.file.size, 0);
    let added = 0;
    const records = [];
    for (const file of files) {
      if (file.size > 15 * 1024 * 1024) throw Error("Фото больше 15 МБ");
      const data = await prepareImage(file),
        raw = atob(data.split(",")[1]),
        bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
      added += bytes.length;
      if (used + added > 40 * 1024 * 1024)
        throw Error("Лимит фотографий 40 МБ. Удалите старые после экспорта.");
      records.push({
        name: "shelf-" + Date.now() + "-" + records.length + ".jpg",
        type: "shelf:" + shelfOutletKeys(key)[0],
        date: new Date().toISOString(),
        bytes: bytes.buffer,
        mime: "image/jpeg",
      });
    }
    const db = await docDB();
    try {
      await new Promise((ok, no) => {
        const tx = db.transaction("files", "readwrite");
        for (const r of records) tx.objectStore("files").add(r);
        tx.oncomplete = ok;
        tx.onerror = () => no(tx.error);
        tx.onabort = () => no(tx.error);
      });
    } finally {
      db.close();
    }
    await showShelfPhotos(key);
  } catch (e) {
    alert("Фото не сохранены: " + e.message);
  }
}
async function showShelfPhotos(key) {
  const el = $("shelfPhotos");
  if (!el) return;
  try {
    const types=new Set(shelfOutletKeys(key).map(k=>"shelf:"+k));
    const rows = (await storedDocuments()).filter(
      (x) => types.has(x.type),
    );
    el.innerHTML =
      "<p>" +
      rows.length +
      " фото · " +
      fmt(rows.reduce((a, x) => a + x.file.size, 0) / 1024 / 1024) +
      " МБ</p>" +
      rows
        .map((x) => {
          const url = URL.createObjectURL(x.file);
          shelfObjectURLs.push(url);
          return (
            '<div><img loading="lazy" style="max-width:100%" src="' +
            url +
            '" alt="Фото полки"><p>' +
            esc(x.date) +
            '</p><button onclick="deleteShelfPhoto(' +
            x.id +
            ')">Удалить фото</button></div>'
          );
        })
        .join("");
  } catch (e) {
    el.textContent = e.message;
  }
}
const shelfObjectURLs = [];
async function deleteShelfPhoto(id) {
  if (!confirm("Удалить фото с этого устройства?")) return;
  const db = await docDB();
  try {
    await new Promise((ok, no) => {
      const tx = db.transaction("files", "readwrite");
      tx.objectStore("files").delete(id);
      tx.oncomplete = ok;
      tx.onerror = () => no(tx.error);
    });
    render();
  } catch (e) {
    alert(e.message);
  } finally {
    db.close();
  }
}
function analyticsData(from, to) {
  const visits = (s.visitHistory || []).filter(
      (v) => !v.voided && v.day >= from && v.day <= to,
    ),
    travels = (s.travelHistory || []).filter(
      (v) => v.day >= from && v.day <= to,
    ),
    tasks = s.tasks.filter(
      (t) =>
        t.done &&
        t.completedAt &&
        t.completedAt.slice(0, 10) >= from &&
        t.completedAt.slice(0, 10) <= to,
    ),
    activityMinutes = (visits.reduce((sum,v)=>sum+Math.max(0,Date.parse(v.endedAt)-Date.parse(v.startedAt)),0)+travels.reduce((sum,t)=>sum+t.ms,0))/60000;
  return {
    from,
    to,
    visits: visits.length,
    productive: visits.filter((v) => v.orderConfirmed).length,
    closed: visits.filter((v) => v.status === "Закрыто").length,
    noOrder: visits.filter((v) => v.status === "Без заказа").length,
    avgVisit: visits.length
      ? visits.reduce(
          (a, v) => a + Date.parse(v.endedAt) - Date.parse(v.startedAt),
          0,
        ) /
        visits.length /
        60000
      : null,
    avgTravel: travels.length
      ? travels.reduce((a, v) => a + v.ms, 0) / travels.length / 60000
      : null,
    workMinutes: activityMinutes,
    tasks: tasks.length,
    distribution: tasks.filter((t) => t.kind === "distribution").length,
  };
}
function analyticsText(a) {
  return (
    a.from +
    " — " +
    a.to +
    "\nВизиты: " +
    a.visits +
    "; подтверждённые результативные: " +
    a.productive +
    "; закрыто: " +
    a.closed +
    "; без заказа: " +
    a.noOrder +
    "\nСредний визит: " +
    (a.avgVisit === null ? "нет данных" : fmt(a.avgVisit) + " мин") +
    "; переезд: " +
    (a.avgTravel === null ? "нет данных" : fmt(a.avgTravel) + " мин") +
    "\nВ точках и дороге: " +
    fmt(a.workMinutes) +
    " мин; задачи: " +
    a.tasks +
    "; дистрибуция: " +
    a.distribution
  );
}
function analyticsUI() {
  const today = new Date().toLocaleDateString("sv-SE"),
    week = monoDay(today, -((new Date(today + "T12:00:00").getDay() + 6) % 7)),
    month = today.slice(0, 7) + "-01";
  const a = analyticsData(week, today),
    p = analyticsData(monoDay(week, -7), monoDay(week, -1)),
    m = analyticsData(month, today),
    prev = previousMonth();
  const reports = [
    ...(s.detailHistory || []),
    ...Object.values(s.monthArchives || {}).map((a) => a.detail),
    s.detail,
  ]
    .filter(Boolean)
    .sort((a, b) => a.importedAt.localeCompare(b.importedAt));
  return (
    '<section><details><summary>Аналитика эффективности</summary><h3>Текущая неделя</h3><p class="prewrap">' +
    esc(analyticsText(a)) +
    "</p><p>Предыдущая неделя: " +
    p.visits +
    " визитов · изменение " +
    (a.visits - p.visits) +
    '</p><h3>Текущий месяц</h3><p class="prewrap">' +
    esc(analyticsText(m)) +
    "</p><p>Предыдущий месяц: " +
    analyticsData(prev + "-01", monoDay(month, -1)).visits +
    " визитов</p><details><summary>Динамика продаж и FIT по детализациям</summary>" +
    reports
      .slice(-20)
      .map(
        (r) =>
          "<p>" +
          esc(r.period) +
          " · " +
          esc(r.dataAsOf || r.importedAt) +
          "<br>" +
          r.kpi.map((k) => esc(k.name) + " " + fmt(k.fact) + " л").join(" · ") +
          "<br>FIT Beer: " +
          (fitSummary(r,null).beer.count ? fmt(fitSummary(r,null).beer.mean)+"%" : "нет данных") +
          "</p>",
      )
      .join("") +
    '</details><h3>Итог дня</h3><p class="prewrap">' +
    esc(analyticsText(analyticsData(today, today))) +
    "</p><p>На следующий рабочий день: " +
    s.tasks.filter(
      (t) =>
        !t.done &&
        (t.priority === "Срочный" || (t.due && t.due <= monoDay(today, 1))),
    ).length +
    " срочных/просроченных задач. Приоритет KPI: " +
    forecastModel()
      .rows.filter((r) => r.left > 0)
      .sort((a, b) => (b.perDay || 0) - (a.perDay || 0))
      .map((r) => esc(r.cat))
      .join(", ") +
    "</p><details><summary>Точки, требующие внимания</summary>" +
    s.clients
      .filter(
        (c) =>
          s.tasks.some(
            (t) => !t.done && t.shop === routeKey({ name: c.a, address: c.b }),
          ) || resolveShop({ name: c.a, address: c.b }).t?.missing?.length,
      )
      .map((c) => "<p>" + esc(c.a) + " · " + esc(c.b) + "</p>")
      .join("") +
    '</details><button onclick="exportAnalytics()">Экспорт недельного отчёта</button></details></section>'
  );
}
function downloadText(name, text, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportAnalytics() {
  const today = new Date().toLocaleDateString("sv-SE"),
    week = monoDay(today, -((new Date(today + "T12:00:00").getDay() + 6) % 7));
  downloadText(
    "mix-week-" + today + ".txt",
    analyticsText(analyticsData(week, today)),
  );
}
// Checkpoints are local recovery only. They deliberately use a separate database from originals.
var checkpointQueued = false,
  lastCheckpoint = 0,
  checkpointIssue = "";
function checkpointDB() {
  return new Promise((ok, no) => {
    const r = indexedDB.open("mix-checkpoints", 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore("snapshots", { keyPath: "at" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
function queueCheckpoint() {
  if (
    typeof indexedDB === "undefined" ||
    checkpointQueued ||
    Date.now() - lastCheckpoint < 3600000
  )
    return;
  checkpointQueued = true;
  setTimeout(
    () =>
      createCheckpoint()
        .catch((e) => {
          checkpointIssue = e.message;
        })
        .finally(() => {
          checkpointQueued = false;
        }),
    1000,
  );
}
async function createCheckpoint(force = false) {
  if (!force && Date.now() - lastCheckpoint < 3600000) return;
  const captured = persistedRaw;
  if (!captured || storageProblem) return;
  const state = validateMix(JSON.parse(captured)),
    documents = await exportDocuments(),
    at = Date.now();
  if (persistedRaw !== captured)
    throw Error("Состояние изменилось; снимок отложен");
  const snapshot = {
    at,
    state,
    documents,
    hash: await sha256(JSON.stringify({ state, documents })),
  };
  const db = await checkpointDB();
  try {
    await new Promise((ok, no) => {
      const tx = db.transaction("snapshots", "readwrite"),
        st = tx.objectStore("snapshots"),
        r = st.getAll();
      r.onsuccess = () => {
        const old = r.result.sort((a, b) => b.at - a.at);
        for (const x of old)
          if (x.at < at - 7 * 86400000 || old.indexOf(x) >= 6) st.delete(x.at);
        st.put(snapshot);
      };
      tx.oncomplete = ok;
      tx.onerror = () => no(tx.error);
      tx.onabort = () => no(tx.error);
    });
    lastCheckpoint = at;
    checkpointIssue = "";
    return snapshot;
  } finally {
    db.close();
  }
}
async function checkpoints() {
  const db = await checkpointDB();
  try {
    return await new Promise((ok, no) => {
      const r = db.transaction("snapshots").objectStore("snapshots").getAll();
      r.onsuccess = () => ok(r.result.sort((a, b) => b.at - a.at));
      r.onerror = () => no(r.error);
    });
  } finally {
    db.close();
  }
}
async function showCheckpoints() {
  const el = $("checkpointList");
  try {
    el.textContent = "Читаю снимки…";
    const list = await checkpoints();
    el.innerHTML =
      list
        .map(
          (x) =>
            "<p>" +
            new Date(x.at).toLocaleString("ru-RU") +
            ' <button onclick="restoreCheckpoint(' +
            x.at +
            ')">Восстановить</button></p>',
        )
        .join("") || "Снимков пока нет";
  } catch (e) {
    el.textContent = e.message;
  }
}
async function restoreCheckpoint(at) {
  try {
    const x = (await checkpoints()).find((x) => x.at === at);
    if (
      !x ||
      (await sha256(
        JSON.stringify({ state: x.state, documents: x.documents }),
      )) !== x.hash
    )
      throw Error("Снимок повреждён");
    await restoreMix(
      new File(
        [JSON.stringify({ ...x.state, documents: x.documents })],
        "checkpoint.json",
        { type: "application/json" },
      ),
    );
  } catch (e) {
    alert("Не удалось восстановить: " + e.message);
  }
}
function shareBackup() { return backup(false,true); }
async function requestPersistentStorage() {
  const el=$('storageUsage');
  try {el.textContent=await navigator.storage?.persist?.()?'Устойчивое хранение разрешено браузером':'Браузер не предоставил устойчивое хранение';}
  catch {el.textContent='Запрос недоступен';}
}
async function storageUsage() {
  const el=$('storageUsage');
  if(!el)return;
  try {
    const estimate=await navigator.storage?.estimate?.();
    const rows=await storedDocuments(),stateBytes=new Blob([JSON.stringify(s)]).size;
    const photos=rows.filter(r=>r.type.startsWith('shelf:')).reduce((a,r)=>a+r.file.size,0);
    const bytes=rows.reduce((a,r)=>a+r.file.size,0);
    const mb=n=>fmt(n/1048576)+' МБ';
    const info=['Данные приложения '+mb(stateBytes),'Фото полок '+mb(photos),'Остальные документы и снимки '+mb(bytes-photos),
      'Оценка полной JSON-копии '+mb(stateBytes+rows.reduce((a,r)=>a+4*Math.ceil(r.file.size/3),0))];
    if(estimate && Number.isFinite(estimate.quota)&&Number.isFinite(estimate.usage))
      info.push('Браузер использует '+mb(estimate.usage)+' из приблизительной квоты '+mb(estimate.quota)+' · доступно в пределах квоты '+mb(Math.max(0,estimate.quota-estimate.usage)));
    if(s.lastBackupShared)info.push('Последняя передача копии '+s.lastBackupShared);
    if(s.lastBackupDownload)info.push('Последний запуск скачивания '+s.lastBackupDownload);
    el.textContent=info.join(' · ');
  }catch(e){el.textContent='Не удалось оценить хранилище: '+e.message;}
}
function dataToolsUI() {
  return (
    '<section><details><summary>Надёжность и внешняя копия</summary><button onclick="shareBackup()">Полная копия со всеми документами и фото</button><button onclick="backup(true,true)">Компактная копия</button><small>Компактная копия сохраняет учёт, историю и данные для сверки и отмены. Фотографии и исходные файлы в неё не включаются.</small><button onclick="requestPersistentStorage()">Запросить устойчивое хранение</button><button onclick="createCheckpoint(true).then(showCheckpoints).catch(e=>alert(e.message))">Создать контрольный снимок</button><button onclick="showCheckpoints()">Локальные снимки</button><div id="checkpointList"></div><p>До 7 снимков за 7 дней, автоматически при записи с интервалом не чаще часа. Они включают фотографии и документы. При очистке Safari могут исчезнуть вместе с данными; регулярно сохраняйте внешнюю JSON-копию.</p><p role="status">' +
    esc(checkpointIssue) +
    '</p><button onclick="storageUsage()">Оценить занятое место</button><p id="storageUsage"></p></details></section>'
  );
}
function notificationPrefs() {
  return {
    visit10: false,
    visit13: false,
    travel: false,
    tasks: true,
    detail: true,
    stock: true,
    month: false,
    ...s.notificationPrefs,
  };
}
function notices(now = Date.now()) {
  const p = notificationPrefs(),
    today = new Date(now).toLocaleDateString("sv-SE"),
    timer = timerState(now),
    items = [];
  if (p.visit10 && timer.visit && timer.sec >= 600)
    items.push("Визит длится более 10 минут");
  if (p.visit13 && timer.visit && timer.sec >= 780)
    items.push("Визит длится более 13 минут");
  if (
    p.travel &&
    timer.active &&
    !timer.visit &&
    timer.sec >= (s.travelLimit || 15) * 60
  )
    items.push("Длительный переезд");
  if (p.tasks && s.tasks.some((t) => !t.done && t.due && t.due <= today))
    items.push("Есть незавершённые задачи со сроком сегодня или раньше");

  if (p.month && +today.slice(8) >= 25)
    items.push("Приближается окончание месяца");
  return items;
}
function freshnessUI() {
  const rows=reportHealth(s);
  return '<details><summary>Актуальность отчётов · '+rows.filter(r=>r.status==='Актуальный').length+' из '+rows.length+'</summary>'+
    rows.map(r=>'<label>'+esc(r.name)+' · '+esc(r.status)+' · '+esc(r.date||'—')+
    '<small>Допустимый возраст, дней</small><input type="number" min="0" max="365" value="'+fmt(r.max)+'" data-key="'+esc(r.key)+'" onchange="setReportLimit(this.dataset.key,this.value)"></label>').join('')+
    '<label>Ожидать утренние отчёты к часу<input type="number" min="0" max="23" value="'+(s.receiptHour??9)+'" onchange="if(this.value && +this.value>=0 && +this.value<=23 && commitState({...s,receiptHour:+this.value}))render()"></label></details>';
}
function setReportLimit(key,value) {
  const n=Number(value);
  if(!value||!Number.isInteger(n)||n<0||n>365||!reportHealth(s).some(r=>r.key===key))return;
  if(commitState({...s,reportAgeLimits:{...s.reportAgeLimits,[key]:n}}))render();
}
function updateNotices() {
  const el=$('noticeList'); if(!el)return;
  const now=new Date(),day=now.toLocaleDateString('sv-SE');
  const active=timeAnomalies(s,now.getTime());
  for(const r of reportHealth(s)) if(['Устаревший','Ошибка','Отсутствует'].includes(r.status))
    active.push({id:'report/'+r.key,category:r.name,subject:r.date||r.name,description:r.status,action:'Проверьте дату исходного отчёта и загрузите свежую версию',level:'Требует внимания'});
  for(const msg of notices()) active.push({id:'notice/'+msg,category:'Напоминание',subject:day,description:msg,action:'Откройте связанный раздел',level:'Информация'});
  const p=currentProjection(day);
  for(const x of p?.items||[])if(x.reconciliation && !x.reconciliation.within)
    active.push({id:'kpi/'+p.asOf+'/'+x.cat,category:'KPI / Monolit',subject:x.cat,description:'Расхождение '+forecastLit(x.reconciliation.difference),action:'Откройте сверку в разделе KPI',level:'Требует внимания'});
  if(storageProblem)active.unshift({id:'storage',category:'Хранилище',subject:day,description:storageProblem,action:'Откройте резервные копии',level:'Критическая ошибка'});
  const old=s.warningLog||{},next={...old},ids=new Set(active.map(w=>w.id));
  for(const w of active){const prev=old[w.id];next[w.id]={...w,first:prev?.open?prev.first:day,open:true};}
  for(const [id,w] of Object.entries(old))if(w.open&&!ids.has(id))next[id]={...w,open:false,resolved:day};
  if(!storageProblem && !contentSame(old,next))commitState({...s,warningLog:next});
  const visible=Object.values(next).filter(w=>w.open),resolved=Object.values(next).filter(w=>!w.open);
  const line=w=>'<p><b>'+esc(w.category)+' · '+esc(w.subject)+'</b><br>'+esc(w.description)+' · '+esc(w.first)+' · '+esc(w.level)+'<br>'+esc(w.action)+'</p>';
  el.innerHTML='<details><summary>Предупреждения · '+visible.length+'</summary>'+visible.map(line).join('')+
    (resolved.length?'<details><summary>Устранены · '+resolved.length+'</summary>'+resolved.map(w=>line(w)+'<small>'+esc(w.resolved)+'</small>').join('')+'</details>':'')+'</details>'+
    (visible[0]?'<small>'+esc(visible[0].category)+' · '+esc(visible[0].description)+'</small>':'');
}
function setNotice(k, v) {
  const valid = [
    "visit10",
    "visit13",
    "travel",
    "tasks",
    "detail",
    "stock",
    "day",
    "month",
    "salary",
  ];
  if (
    valid.includes(k) &&
    commitState({
      ...s,
      notificationPrefs: { ...notificationPrefs(), [k]: !!v },
    })
  )
    render();
}
function iosSettingsUI() {
  const p = notificationPrefs();
  return (
    "<section><details><summary>iPhone · уведомления, PWA и таймер</summary><p>Напоминания ниже работают внутри открытого приложения. Доставка на заблокированный экран веб-версией не реализована. Для визита используйте системный таймер через команду iPhone.</p>" +
    Object.entries({
      visit10: "Визит более 10 минут",
      visit13: "Визит более 13 минут",
      travel: "Длительный переезд",
      tasks: "Задачи",
      detail: "Актуальная детализация",
      stock: "Склад",
      month: "Конец месяца",
    })
      .map(
        ([k, l]) =>
          '<label><input type="checkbox" ' +
          (p[k] ? "checked" : "") +
          " onchange=\"setNotice('" +
          k +
          "',this.checked)\"> " +
          l +
          "</label>",
      )
      .join("") +
    '<label>Порог длинного визита, мин<input type="number" min="1" max="240" value="'+(s.visitLimit||13)+'" onchange="if(+this.value>=1 && +this.value<=240 && commitState({...s,visitLimit:+this.value}))render()"></label><label>Лимит переезда, мин</label><input type="number" min="1" max="180" value="' +
    (s.travelLimit || 15) +
    '" onchange="if(+this.value>=1&&+this.value<=180){s.travelLimit=+this.value;save()}"><p><a href="shortcuts://run-shortcut?name=MIX%20Timer">Запустить команду MIX Timer</a></p><small>Сначала создайте команду: «Спросить число» → «Запустить таймер» на введённое количество минут. Системный таймер виден на экране блокировки. Название точки и прогресс маршрута в Dynamic Island веб-приложение передать не может.</small><p>Установка: Safari → Поделиться → На экран «Домой». Откройте установленное приложение онлайн, дождитесь статуса автономной готовности и импортируйте данные в этом же экземпляре.</p><p id="pwaStatus">Проверка автономности…</p><button onclick="checkPWA(true)">Проверить обновление</button><button id="pwaUpdate" hidden onclick="applyPWAUpdate()">Установить доступное обновление</button></details></section>'
  );
}
function shortcutPanel() {
  return '<section id="shortcutPanel"><h3>Импорт MIX Assist</h3><button class="import-confirm" onclick="shortcutImportClick()">Импортировать файл из буфера</button><p id="shortcutAutoStatus" role="status">Если Safari запросит разрешение, нажмите «Вставить».</p><details><summary>Ручная вставка</summary><textarea id="shortcutpaste" onpaste="contextualPaste(event)" placeholder="Вставьте Base64 или HTML"></textarea><button onclick="importShortcut(true)">Обработать</button></details></section>';
}
async function shortcutImportClick() {
  const el = $("shortcutAutoStatus");
  try {
    const text = await navigator.clipboard.readText();
    if (!text?.trim()) throw Error("Буфер пуст");
    await importShortcut(true, text);

  } catch (e) {
    if (el)
      el.textContent =
        "Автоматическая вставка недоступна. Нажмите и удерживайте поле ручной вставки → «Вставить», либо выберите файл.";
  }
}
var pwaRegisterStarted = false;
async function initModern() {
  if (typeof location !== "undefined" && location.hash === "#mix-import") {
    go(6);
    if (!$("shortcutPanel")) $("view").insertAdjacentHTML("afterbegin", shortcutPanel());
    try {
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text?.trim()) await importShortcut(true, text);
      }
    } catch {
      const el = $("shortcutAutoStatus");
      if (el)
        el.textContent =
          "Safari требует нажатия: импортируйте большой кнопкой.";
    }
  }
  if (navigator.serviceWorker && !pwaRegisterStarted) {
    pwaRegisterStarted = true;
    try {
      const reg = await navigator.serviceWorker.register("./sw.js", {
        updateViaCache: "none",
      });
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w?.addEventListener("statechange", () => {
          if (w.state === "installed") checkPWA();
        });
      });
      await checkPWA();
    } catch (e) {
      const el = $("pwaStatus");
      if (el) el.textContent = "Автономная загрузка не готова: " + e.message;
    }
  }
}
async function checkPWA(refresh = false) {
  const el = $("pwaStatus"),
    button = $("pwaUpdate");
  if (!navigator.serviceWorker) {
    if (el) el.textContent = "Service Worker недоступен";
    return;
  }
  const reg = await navigator.serviceWorker.getRegistration();
  if (reg) {
    if (refresh) await reg.update().catch(() => {});
    if (el)
      el.textContent = reg.active
        ? "Ресурсы сохранены для автономной работы. Версия " +
          APP_VERSION +
          (reg.waiting ? " · доступно обновление" : "")
        : "Подготовка автономных ресурсов…";
    if (button) button.hidden = !reg.waiting;
  }
}
async function applyPWAUpdate() {
  if (!flushInlineNote()) return;
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg?.waiting) return;
  rememberView();
  persistUI();
  navigator.serviceWorker.addEventListener(
    "controllerchange",
    () => location.reload(),
    { once: true },
  );
  reg.waiting.postMessage({ type: "ACTIVATE" });
}
function modernUI() {
  while (shelfObjectURLs.length) URL.revokeObjectURL(shelfObjectURLs.pop());
  const view = $("view");
  if (tab === 9)
    view.insertAdjacentHTML(
      "beforeend",
      flashDistUI() + analyticsUI(),
    );

  updateNotices();
}
function validateModernState(v, fail) {
  if (v.referenceMatrix !== undefined) {
    const directory=v.referenceMatrix;
    if (!directory || typeof directory.name !== "string" || !Array.isArray(directory.entries) || directory.entries.length>20000 ||
        !directory.entries.every(entry=>entry && ["matrix","group","sku","requirement"].every(k=>typeof entry[k]==="string" && entry[k].length<=500))) fail();
  }
  if(v.kpiSnapshots!==undefined){if(!v.kpiSnapshots||typeof v.kpiSnapshots!=="object"||Array.isArray(v.kpiSnapshots))fail();for(const [month,rows]of Object.entries(v.kpiSnapshots)){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!rows||typeof rows!=="object")fail();for(const [day,ks]of Object.entries(rows)){if(!validDate(day)||!day.startsWith(month)||!Array.isArray(ks)||ks.some(k=>!k||typeof k.name!=="string"||!Number.isFinite(k.fact)||!Number.isFinite(k.plan)))fail();}}}

  const obj = (x) => x && typeof x === "object" && !Array.isArray(x),
    arr = (key) => {
      if (v[key] !== undefined && !Array.isArray(v[key])) fail();
    },
    map = (key) => {
      if (v[key] !== undefined && !obj(v[key])) fail();
    };
  for (const key of [
    "reportMonths",
    "finance",
    "bonusRules",
    "shipmentStatus",
    "notificationPrefs",
    "clientProfiles",
    "forecastPrefs",
  ])
    map(key);
  for (const key of ["distributionSkus", "forecastHistory"]) arr(key);
  if (v.distributionSkus?.some((x) => typeof x !== "string" || x.length > 120))
    fail();
  for (const [m, e] of Object.entries(v.reportMonths || {})) {
    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(m) ||
      !obj(e) ||
      !Array.isArray(e.versions) ||
      !Array.isArray(e.receipts)
    )
      fail();
    for (const x of [...e.versions, ...e.receipts])
      if (
        !obj(x) ||
        !Number.isFinite(Date.parse(x.at)) ||
        typeof x.dataHash !== "string" ||
        !/^[a-f0-9]{64}$/.test(x.dataHash)
      )
        fail();
  }
  for (const [m, p] of Object.entries(v.finance || {})) {
    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(m) ||
      !obj(p) ||
      !["Начисляется", "Ожидается выплата", "Выплачена"].includes(p.status)
    )
      fail();
    for (const k of [
      "base",
      "bonus",
      "ho",
      "km",
      "norm",
      "price",
      "amort",
      "extra",
      "deductions",
      "actual",
    ])
      if (p[k] != null && (!Number.isFinite(p[k]) || p[k] < 0)) fail();
    if (p.paidAt && !validDate(p.paidAt)) fail();
    if(p.status === "Выплачена" && (p.actual == null || !validDate(p.paidAt))) fail();
  }
  for (const x of Object.values(v.shipmentStatus || {}))
    if (
      !["unknown", "notIncluded", "shippedNotIncluded", "cancelled"].includes(x)
    )
      fail();
  for (const x of Object.values(v.notificationPrefs || {}))
    if (typeof x !== "boolean") fail();
  for (const x of Object.values(v.forecastPrefs || {}))
    if (!Number.isInteger(x) || x < 0 || x > 7) fail();
  for (const x of v.forecastHistory || [])
    if (
      !obj(x) ||
      !Number.isFinite(Date.parse(x.at)) ||
      !validDate(x.targetDate) ||
      !Array.isArray(x.rows) ||
      x.rows.some(
        (r) =>
          !obj(r) ||
          !["fact", "likely", "conservative", "optimistic"].every((k) =>
            Number.isFinite(r[k]) || (x.algorithm==='pace-1' && k!=='fact' && r[k]===null),
          ),
      )
    )
      fail();
  for (const x of Object.values(v.clientProfiles || {}))
    if (!obj(x) || typeof x.promise !== "string") fail();
  for (const x of Object.values(v.bonusRules || {})) {
    if (!obj(x)) fail();
    for (const k of ["base", "cap"])
      if (x[k] != null && (!Number.isFinite(x[k]) || x[k] < 0)) fail();
    if (x.confirmed !== undefined && typeof x.confirmed !== "boolean") fail();
  }
}

function reportDate(report){
 if(report.dataAsOf)return report.dataAsOf;
 const m=String(report.name).match(/(20\d{2})(\d{2})(\d{2})/),named=m?`${m[1]}-${m[2]}-${m[3]}`:null;
 if(validDate(named)&&named.startsWith(periodMonth(report.period)))return named;
 const today=new Date().toLocaleDateString('sv-SE'),month=periodMonth(report.period),candidate=validDate(named)&&named.startsWith(month)?named:today.startsWith(month)?today:month+'-01';
 if(!confirm('Подтвердите дату снимка KPI: '+candidate+'. При неверной дате нажмите Отмена для ввода.')){const answer=prompt('Дата снимка KPI, ГГГГ-ММ-ДД',candidate);if(!validDate(answer)||!answer.startsWith(month))throw Error('Дата снимка не подтверждена');return answer;}return candidate;
}
function importUndoState(keys = ['detail','detailPrevious','detailHistory','kpi','monthArchives','reportMonths','kpiSnapshots','monolit','monoIncluded','shipmentStatus','forecastDate','salesImportLog']){return Object.fromEntries(keys.map(k=>[k,structuredClone(s[k]??null)]));}
async function stashImportUndo(undo){if(typeof indexedDB==='undefined')return undo;const raw=JSON.stringify(undo),hash=await sha256(raw),db=await docDB();try{await new Promise((ok,no)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').add({name:'undo-'+hash+'.json',type:'import-undo:'+hash,date:new Date().toISOString(),mime:'application/json',bytes:new TextEncoder().encode(raw).buffer});tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}finally{db.close();}return {document:hash};}
async function undoImport(){if(!s.lastImport)return alert('Нет импорта для отмены');if(!confirm('Отменить последний импорт? Заметки сохранятся.'))return;try{let previous=s.lastImport;if(previous.document){const row=(await storedDocuments()).find(r=>r.type==='import-undo:'+previous.document);if(!row)throw Error('Нет снимка отмены');const text=await row.file.text();if(await sha256(text)!==previous.document)throw Error('Снимок отмены повреждён');previous=JSON.parse(text);}const next={...s};const keys=[...Object.keys(importUndoState()),'clients','weekRoute','stockReport','stockPrevious','stockHistory','priceBook','referenceMatrix','debtReport'];for(const[k,v]of Object.entries(previous)){if(!keys.includes(k))throw Error('Некорректный снимок');if(v===null)delete next[k];else next[k]=v;}delete next.lastImport;if(commitState(validateMix(next)))render();}catch(e){alert('Отмена не выполнена: '+e.message);}}
function kpiCategory(name) {
  const labels = {beer:"BEER", flash:"Flash", csd:"CSD", pepsi:"CSD", "csd / pepsi":"CSD", lipton:"Lipton"};
  return Object.hasOwn(labels,String(name).trim().toLowerCase()) ? labels[String(name).trim().toLowerCase()] : null;
}
function datedKpiPoints(state, month, cat) {
  const byDay=new Map();
  function add(day,rows) {
    if(!validDate(day)||day.slice(0,7)!==month) return;
    const k=rows?.find(k=>kpiCategory(k.name)===cat);
    if(k && Number.isFinite(k.fact) && Number.isFinite(k.plan)) byDay.set(day,{day,k});
  }
  for(const r of state.detailHistory||[]) if(periodMonth(r.period)===month) add(r.dataAsOf,r.kpi);
  for(const [day,rows] of Object.entries(state.kpiSnapshots?.[month]||{})) add(day,rows);
  for(const r of [state.monthArchives?.[month]?.detail,state.detail])
    if(r && periodMonth(r.period)===month) add(r.dataAsOf,r.kpi);
  return [...byDay.values()].sort((a,b)=>a.day.localeCompare(b.day));
}
function salesVolume(report,cat,promoOnly=false) {
  return (report?.rows||[]).reduce((n,row)=>n+(row.cat===cat && (!promoOnly||row.promo)?row.lit:0),0);
}
function monthlyOrders(state,month) {
  return {...state.monthArchives?.[month]?.monolit,...Object.fromEntries(Object.entries(state.monolit||{}).filter(([day])=>day.startsWith(month+'-')))};
}
function kpiProjection(state,today,route,horizon) {
  const month=today.slice(0,7),detail=state.detail,asOf=detail?.dataAsOf||state.forecastDate;
  if(periodMonth(detail?.period)!==month||!validDate(asOf)||asOf.slice(0,7)!==month||asOf>today) return null;
  const ship=state.forecastPrefs?.ship??1,lag=state.forecastPrefs?.lag??1,tomorrow=monoDay(today,1);
  const monthEnd=month+'-'+new Date(+month.slice(0,4),+month.slice(5,7),0).getDate();
  const endDate=horizon && horizon<monthEnd?horizon:monthEnd;
  const reports={...monthlyOrders(state,monoDay(month+'-01',-1).slice(0,7)),...monthlyOrders(state,month)};
  const planned=[],fractions=new Map();
  for(let d=month+'-01';d<=endDate;d=monoDay(d,1)) {const f=calendarFraction(state.workCalendar,d);fractions.set(d,f);if(f>0)planned.push(d);}
  // Only explicitly final reports close the order opportunity.
  const workDates=planned.filter(d=>d>=today&&shipmentDay(state.workCalendar,d,ship)<=endDate);
  const orderDates=workDates.filter(d=>reports[d]?.stage!=='final');
  const shipments=Object.values(reports).filter(r=>validDate(r.date)&&r.date<=today).map(report=>{
    const dispatch=shipmentDay(state.workCalendar,report.date,ship),reflected=monoDay(dispatch,lag),status=state.shipmentStatus?.[report.date]||'unknown';
    const excluded=state.monoIncluded?.[report.date]||status==='cancelled';
    const probable=!excluded&&(report.review || (status==='unknown'&&reflected<=asOf));
    return {report,dispatch,probable,pending:!excluded&&!probable};
  });
  const inPeriod=shipments.filter(o=>o.dispatch.startsWith(month)&&o.dispatch<=endDate);
  const previous=state.detailPrevious?.period===detail.period?state.detailPrevious:null;
  let previousDate=previous?.dataAsOf||null;
  const fullDays=Object.values(reports).filter(r=>r.stage==='final' && r.date<=today && r.date>=monoDay(today,-14) && state.shipmentStatus?.[r.date]!=='cancelled').sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);
  const available=orderDates.reduce((sum,d)=>sum+fractions.get(d),0);
  const items=detail.kpi.flatMap(k=>{
    const cat=kpiCategory(k.name);
    if(!cat||!Number.isFinite(k.fact)||!Number.isFinite(k.plan)) return [];
    const fact=k.fact,plan=k.plan,pct=v=>plan>0?100*v/plan:null;
    const sum=(os,promo=false)=>os.reduce((n,o)=>n+salesVolume(o.report,cat,promo),0);
    const isPartial=o=>o.report.accounted?.[cat] && !o.report.review && !state.monoIncluded?.[o.report.date] && state.shipmentStatus?.[o.report.date]!=='cancelled';
    const pendingVolume=o=>{const total=salesVolume(o.report,cat);return isPartial(o)?Math.max(0,total-o.report.accounted[cat].lit):total;};
    const pendingSum=os=>os.reduce((n,o)=>n+pendingVolume(o),0);
    const pendingOrders=inPeriod.filter(o=>o.pending || isPartial(o)),pending=pendingSum(pendingOrders);
    const eligible=pendingOrders.filter(o=>o.dispatch<=tomorrow);
    const tomorrowLit=pendingSum(shipments.filter(o=>(o.pending||isPartial(o))&&o.dispatch===tomorrow));
    const uncertain=sum(inPeriod.filter(o=>o.probable && !isPartial(o))),goal=state.monthGoals?.[cat]??(cat==='Flash'?100:120);
    const points=datedKpiPoints(state,month,cat).filter(p=>p.day<=asOf),earlier=points.filter(p=>p.day<asOf).at(-1);
    const prior=previous && previous.dataAsOf<=asOf?previous.kpi.find(k=>kpiCategory(k.name)===cat):earlier?.k;
    if(!previousDate) previousDate=earlier?.day||null;
    const previousPct=prior?.plan>0?100*prior.fact/prior.plan:null;
    const samples=[];
    for(let i=1;i<points.length;i++) {
      const before=points[i-1],after=points[i];
      const n=planned.filter(d=>d>before.day&&d<=after.day).reduce((sum,d)=>sum+fractions.get(d),0);
      if(n) samples.push({days:n,delta:after.k.fact-before.k.fact});
    }
    const pace=calibratedPace(samples);
    const expectedReports=previousDate && previousDate<asOf?inPeriod.filter(o=>{
      const reflected=monoDay(o.dispatch,lag);
      return reflected>previousDate && reflected<=asOf && state.shipmentStatus?.[o.report.date]!=='cancelled';
    }):[];
    const expectedDelta=sum(expectedReports);
    const reconciliation=prior && expectedReports.length ? {from:previousDate,to:asOf,expected:expectedDelta,
      actual:fact-prior.fact,difference:fact-prior.fact-expectedDelta,
      within:Math.abs(fact-prior.fact-expectedDelta)<=(state.reconciliationTolerance??1)}:null;
    const bookedRates=fullDays.map(r=>salesVolume(r,cat)/(calendarFraction(state.workCalendar,r.date)||1)).sort((a,b)=>a-b);
    const orderRate=bookedRates.length>=3?(bookedRates[(bookedRates.length-1)>>1]+bookedRates[bookedRates.length>>1])/2:null;
    // A new order is evidence of pace, never an extra forecast shipment.
    const rate=pace.rate!==null && orderRate!==null ? (pace.rate+orderRate)/2 : pace.rate;
    const trend=pace.last3===null || pace.last10===null?null:pace.last3-pace.last10;
    const confidence=samples.length<3?'Мало сопоставимых интервалов':asOf<monoDay(today,-3)?'Детализация требует обновления':'По наблюдаемым интервалам';

    const days=available,baseline=fact+pending;
    const bookedToday=orderDates.includes(today)?Math.max(0,salesVolume(reports[today],cat)):0;
    const future=r=>days ? r*(days-(orderDates.includes(today)?calendarFraction(state.workCalendar,today):0)) + (orderDates.includes(today)?Math.max(0,r*calendarFraction(state.workCalendar,today)-bookedToday):0) : 0;
    const estimable=(days===0 && planned.length>0)||samples.length>=2;
    const monthLit=estimable?baseline+future(rate??0):null;
    const target=plan>0?plan*goal/100:null,left=target===null?null:Math.max(0,target-baseline);
    return [{cat,goal,plan,fact,now:pct(fact),previousFact:prior?.fact??null,previousPct,
      deltaLit:prior?fact-prior.fact:null,deltaPP:previousPct!==null&&plan>0?pct(fact)-previousPct:null,
      pending,todayLit:salesVolume(reports[today],cat),hasToday:!!reports[today],tomorrowLit,
      next:pct(fact+pendingSum(eligible)),afterPending:baseline,left,leftFromFact:target===null?null:Math.max(0,target-fact),
      days,rate,pace,orderRate,trend,confidence,reconciliation,need:requiredDailyVolume(target,fact,pending,days),
      end:monthLit===null?null:pct(monthLit),monthLit,
      low:estimable?pct(baseline+future(rate-pace.spread)):null,
      high:estimable?pct(baseline+future(rate+pace.spread)):null,
      uncertain,sellin:sum(pendingOrders,true),samples:samples.length,variance:monthLit!==null&&target!==null?monthLit-target:null}];
  });
  return {asOf,previousDate,today,tomorrow,endDate,workDates,days:available,items};
}

function bindHomeAccordion(){
 const folds=Array.from(document.querySelectorAll('#view .home-fold'));let active=folds.find(x=>x.open)||null;folds.forEach(x=>{if(x!==active)x.open=false;});
 folds.forEach(el=>{const summary=el.querySelector('summary');summary.addEventListener('click',e=>{e.preventDefault();const opening=!el.open;for(const other of folds){other.getAnimations?.().forEach(a=>a.cancel());other.style.height='';other.style.overflow='';if(other!==el)other.open=false;}el.open=opening;active=opening?el:null;});});
}
function chartUI() {
  const today = new Date().toLocaleDateString('sv-SE'), current = today.slice(0,7);
  const months = [...new Set([current,...Object.keys(s.kpiSnapshots||{}),...Object.keys(s.monthArchives||{}),...Object.keys(s.monolit||{}).map(d=>d.slice(0,7))])].filter(m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m)).sort().reverse();
  const month = months.includes(s.chartMonth) ? s.chartMonth : current;
  const cat = kpiCategory(s.chartCat) || 'BEER';
  const points = datedKpiPoints(s, month, cat), last = points.at(-1);
  const proj = month===current ? currentProjection(today) : null;
  const p = proj?.items.find(v=>v.cat===cat);
  const monthEnd = new Date(+month.slice(0,4),+month.slice(5,7),0).getDate();
  const opening=(s.forecastHistory||[]).find(h=>h.month===month&&h.day)?.rows.find(r=>r.cat===cat);
  const goalLit = opening?.target ?? (points[0]?.k.plan>0 && month===current ? points[0].k.plan*goalFor(cat)/100 : null);
  const values = [0,goalLit,p?.plan*p?.goal/100,p?.monthLit,...points.map(v=>v.k.fact),p?.next==null?null:p.next*p.plan/100].filter(Number.isFinite);
  const min=Math.min(...values), max=Math.max(min+1,...values);
  const x=day=>34+(+day.slice(8)-1)/(monthEnd-1)*268, y=value=>145-(value-min)/(max-min)*121;
  const path=(ds,stroke,dash='')=>'<path d="'+ds+'" fill="none" stroke="'+stroke+'" stroke-width="2.5" '+(dash?'stroke-dasharray="'+dash+'"':'')+'/>';
  const line=points.map((v,i)=>(i?'L':'M')+x(v.day)+' '+y(v.k.fact)).join(' ');
  const observed=points.map(v=>'<circle tabindex="0" role="button" aria-label="'+v.day+' · '+fmt(v.k.fact)+' л" cx="'+x(v.day)+'" cy="'+y(v.k.fact)+'" r="5" fill="#29886e" data-day="'+v.day+'" data-lit="'+v.k.fact+'" data-plan="'+v.k.plan+'" onclick="showChartPoint(this.dataset.day,+this.dataset.lit,+this.dataset.plan)" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.click()}"><title>'+v.day+' · '+fmt(v.k.fact)+' л</title></circle>').join('');
  const anchor=last?'M'+x(last.day)+' '+y(last.k.fact):'';
  const work=[];
  for(let i=1;i<=monthEnd;i++) {
    const d=month+'-'+String(i).padStart(2,'0');
    if(calendarFraction(s.workCalendar,d)>0) work.push(d);
  }
  const frozen=(s.forecastHistory||[]).find(h=>h.month===month && h.workWeights)?.workWeights;
  const scheduled=frozen||Object.fromEntries(work.map(d=>[d,calendarFraction(s.workCalendar,d)]));
  const totalDays=Object.values(scheduled).reduce((n,v)=>n+v,0);
  let elapsed=0;
  const goalPath=Object.entries(scheduled).sort(([a],[b])=>a.localeCompare(b)).map(([day,w])=>{elapsed+=w;return 'L'+x(day)+' '+y(goalLit*elapsed/totalDays);}).join(' ');
  const header='<div class="stocktop"><h3>Динамика KPI</h3><select aria-label="Месяц графика" onchange="s.chartMonth=this.value;save();render()">'+months.map(m=>'<option '+(m===month?'selected':'')+'>'+m+'</option>').join('')+'</select></div><div class="stockchips">'+['BEER','Flash','CSD','Lipton'].map(c=>'<button class="'+(cat===c?'selected':'')+'" onclick="s.chartCat=\''+c+'\';save();render()">'+c+'</button>').join('')+'</div>';
  const axis='<g fill="currentColor" font-size="10"><text x="2" y="20">л</text><text x="2" y="38">'+fmt(max)+'</text><text x="31" y="166">01</text><text x="293" y="166">'+monthEnd+'</text></g>';
  const chart = last ? '<svg viewBox="0 0 330 174" role="group" aria-label="Факт и прогноз '+cat+'" style="width:100%">'+axis+
    path('M34 '+y(0)+'H302','#94a3b8','1 4')+
    (goalLit!==null && work.length ? path('M34 '+y(0)+' '+goalPath,'#ae7918','2 4') : '')+
    (p && p.days>0?path(anchor+' L302 '+y(Math.max(p.afterPending,p.plan*p.goal/100)),'#bf672c','4 3'):'')+path(line,'#29886e')+(p?.next!=null && proj.tomorrow.startsWith(month)?path(anchor+' L'+x(proj.tomorrow)+' '+y(p.next*p.plan/100),'#9376ce','2 3'):'')+
    (p?.monthLit!=null?path(anchor+' L302 '+y(p.monthLit),'#4385c0','7 4'):'')+observed+'</svg>'+
    '<small>Зелёный — факт · золотой — первоначальная цель по рабочим дням · оранжевый — текущая траектория к цели · фиолетовый — вывоз · синий — закрытие месяца</small><p id="chartPoint" role="status">Нажмите на дату на графике</p>':'<p>Нет снимков KPI за этот месяц.</p>';
  return '<section id="kpiCharts">'+header+chart+'<details><summary>Ежедневные продажи и заявки</summary>'+dailySalesChart(month,cat,points,p)+'</details></section>';
}
function dailySalesChart(month,cat,points,p) {
  const reports=monthlyOrders(s,month);
  const snapshots=(s.forecastHistory||[]).filter(x=>x.month===month && validDate(x.day));
  const plans=new Map();
  for(const snap of snapshots) {
    const row=snap.rows.find(r=>r.cat===cat);
    if(!row || !(snap.dayFraction??calendarFraction(s.workCalendar,snap.day))) continue;
    if(!plans.has(snap.day)) plans.set(snap.day,{opening:row,latest:row,reason:snap.reason});
    Object.assign(plans.get(snap.day),{latest:row,reason:snap.reason});
  }
  const dates=[...new Set([...plans.keys(),...points.map(v=>v.day),...Object.keys(reports).filter(d=>d.startsWith(month))])].sort();
  if (!dates.length) return '<p>Нет датированных данных.</p>';
  const data=dates.map(day=>{
    const i=points.findIndex(v=>v.day===day);
    return {day,from:i>0?points[i-1].day:null,actual:i>0?points[i].k.fact-points[i-1].k.fact:null,orders:reports[day]?salesVolume(reports[day],cat):null};
  });
  const values=[0,...[...plans.values()].map(d=>d.opening.need),p?.rate,...data.flatMap(r=>[r.actual,r.orders])].filter(Number.isFinite);
  const min=Math.min(...values),max=Math.max(min+1,...values),y=v=>125-(v-min)/(max-min)*105;
  const lastDay=new Date(+month.slice(0,4),+month.slice(5,7),0).getDate(),step=290/lastDay;
  const hitAreas=data.map(d=>'<rect tabindex="0" role="button" aria-label="Расчёт за '+d.day+'" x="'+(22+(Number(d.day.slice(8))-1)*step)+'" width="'+step+'" height="130" fill="transparent" data-day="'+d.day+'" onclick="openDailyPlan(this.dataset.day)" onkeydown="if(event.key===\'Enter\'){this.click()}"/>').join('');
  const bars=data.map(d=>[d.actual,d.orders].map((value,j)=>value===null?'':'<rect x="'+(22+(+d.day.slice(8)-1)*step+j*step/2)+'" y="'+Math.min(y(0),y(value))+'" width="'+(step/2-0.7)+'" height="'+Math.abs(y(0)-y(value))+'" fill="'+(j?'#578cc7':'#29886e')+'"><title>'+d.day+' · '+(j?'заявки':'изменение с '+d.from)+' '+fmt(value)+' л</title></rect>').join('')).join('');
  const line=(v,color)=>v==null?'':'<path stroke="'+color+'" stroke-dasharray="5 3" d="M20 '+y(v)+'H318"/>';
  let previousDay=null;
  const steps=[...plans].sort(([a],[b])=>a.localeCompare(b)).map(([day,d])=>{
    if(!Number.isFinite(d.opening.need)){previousDay=null;return '';}
    const x=22+(Number(day.slice(8))-1)*step, yy=y(d.opening.need);
    const path=(previousDay && monoDay(previousDay,1)===day?'V'+yy:'M'+x+' '+yy)+'H'+(x+step);
    previousDay=day; return path;
  }).join(' ');
  return '<svg viewBox="0 0 330 148" role="img" aria-label="Прирост KPI, заявки и дневной темп" style="width:100%"><path stroke="#94a3b8" d="M20 '+y(0)+'H318"/>'+bars+line(p?.rate,'#8c6bc4')+'<path fill="none" stroke="#be8220" stroke-width="2.5" d="'+steps+'"/>'+hitAreas+'<g fill="currentColor" font-size="10"><text x="3" y="13">л</text><text x="18" y="143">01</text><text x="306" y="143">'+lastDay+'</text></g></svg>'+
    '<small>Зелёный — прирост между снимками · синий — заявки · фиолетовый — темп факта · золотой — необходимый темп</small>'+
    (p?'<p>Средний темп '+forecastLit(p.rate)+' · необходимый '+forecastLit(p.need)+' за рабочий день.</p>':'')+
    '<details><summary>Данные по датам</summary>'+data.map(r=>'<details id="plan-'+r.day+'"><summary>'+r.day+'</summary><p>'+(r.actual===null?'нет прироста':signedChange(r.actual,'л')+' с '+r.from)+' · заявки '+(r.orders===null?'нет отчёта':forecastLit(r.orders))+'</p>'+planDayDetails(plans.get(r.day))+'</details>').join('')+'</details>';
}
function openDailyPlan(day) {
  const el=$('plan-'+day);if(!el)return;
  for(let node=el;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
  el.scrollIntoView?.({block:'nearest'});
}
function planDayDetails(entry) {
  if(!entry) return '<small>Снимка плана за этот день нет.</small>';
  const {opening,latest,reason}=entry;
  return '<p>Первый снимок дня · '+forecastLit(opening.need)+' · факт '+forecastLit(opening.fact)+
    ' · ожидалось '+forecastLit(opening.pending)+'<br>Заявки '+forecastLit(latest.todayLit)+
    ' · отклонение заявок от плана '+(opening.need===null?'—':signedChange(latest.todayLit-opening.need,'л'))+
    '<br>Остаток '+forecastLit(latest.left)+' · рабочих дней '+fmt(latest.days)+
    ' · новый темп '+forecastLit(latest.need)+' · '+esc(reason)+'</p>';
}
function showChartPoint(day,lit,plan) {
  $('chartPoint').textContent=day+' · '+forecastLit(lit)+' · '+(plan>0?forecastPct(100*lit/plan):'нет плана');
}

let monthTimer = null;
function scheduleMonthCheck() {
  if (monthTimer !== null) clearTimeout(monthTimer);
  if (document.hidden) {
    monthTimer = null;
    return;
  }
  const now = new Date(),
    next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  monthTimer = setTimeout(
    () => {
      rolloverMonth(); refreshForecastDay(); render();
      scheduleMonthCheck();
    },
    Math.max(1000, next - now + 1000),
  );
}
document.addEventListener("visibilitychange", () => { if (document.hidden) flushInlineNote(); scheduleMonthCheck(); });
scheduleMonthCheck();
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopRouteGeo();
    syncRouteClock();
  } else {
    rolloverMonth(); refreshForecastDay();
    syncRouteGeo();
    syncRouteClock();
  }
});
window.addEventListener("pagehide", () => {
  flushInlineNote();
  stopRouteGeo();
  if (routeClockInterval !== null) {
    clearInterval(routeClockInterval);
    routeClockInterval = null;
  }
  rememberView();
  persistUI();
});
window.addEventListener("pageshow", () => {
  rolloverMonth();
  syncRouteGeo();
  syncRouteClock();
});
window.addEventListener("hashchange", () => {
  if (location.hash === "#mix-import") initModern();
});
if(!storageProblem){const migrated=routeIdentities(s);if(migrated!==s)commitState(migrated);}
rolloverMonth();
refreshForecastDay();
routeMigrateNotes();
render();
initModern();
