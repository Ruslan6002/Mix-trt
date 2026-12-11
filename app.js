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

let pendingFileImport = Promise.resolve();

function openShortage(cat = "Все") {
  stockQuery = "";
  s.stockFilters = { ...stockPrefs(), cat: cat, mode: "shortage", sort: "asc" };
  save();
  go(4);
}

let stockQuery = "";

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


let stockCompareIndex = null;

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
    outletId:$("taskShop")?.value ? s.clients[+$("taskShop").value]?.localId : undefined,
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

function routeScope() {
  return $("routeScope")?.value === "week";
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
    (fit.id?outletSummaryUI(fit.id,fit,r)+clientQuantitiesUI(fit.id):'<small>Потенциал · недостаточно данных</small>')+
    (i!==null?'<details><summary>Координаты точки</summary><p>'+esc(validCoords(coords)?coords.join(", "):"Нет данных")+'</p><button onclick="capturePoint('+i+')">'+(coords?'Обновить GPS':'Сохранить текущее местоположение')+'</button></details>'+fitLinkControlUI(r,i):'')+
    (visitTasks(r)?'<details open><summary>Задачи</summary>'+visitTasks(r)+'</details>':'')+
    '<details><summary>Обещания и фотографии</summary><label>Обещание клиенту<textarea id="cardPromise">'+esc(profile.promise || "")+'</textarea></label>'+
    '<button data-key="'+esc(key)+'" onclick="saveClientPromise(this.dataset.key)">Сохранить обещание</button><label>Фото полок<input type="file" accept="image/*" multiple data-key="'+esc(key)+'" onchange="saveShelfPhotos(this.dataset.key,this.files)"></label>'+
    '<button data-key="'+esc(key)+'" onclick="showShelfPhotos(this.dataset.key)">Показать фото</button><div id="shelfPhotos"></div></details>'+pointHistoryUI(r)+'</section>';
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

let fdWorkerPromise,
  fdCandidates = [];
function fdNorm(t) {
  return String(t || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^а-яa-z0-9]+/g, " ")
    .trim();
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

function forecastPct(v) {return v==null?'—':fmt(v)+'%';}
function forecastLit(v) {return v==null?'—':fmt(v)+' л';}
function signedChange(v,unit) {return v==null?'Нет истории':(v>0?'+':'')+fmt(v)+' '+unit;}

function partialShipmentUI(report) {
  return '<details><summary>Подтверждённая часть в KPI</summary><small>Введите учтённые литры только при наличии документа с привязкой к заявке.</small>' +
    ['BEER','Flash','CSD','Lipton'].filter(c=>salesVolume(report,c)>0).map(c=>{
      const partial=report.accounted?.[c];
      return '<label>'+c+' · из '+forecastLit(salesVolume(report,c))+'<input type="number" min="0" step="0.01" data-lit value="'+(partial?.lit??'')+'"></label><label>Документ<input data-evidence value="'+esc(partial?.evidence||'')+'"></label><button data-day="'+report.date+'" data-cat="'+c+'" onclick="savePartialShipment(this)">Сохранить '+c+'</button>';
    }).join('')+'</details>';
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

const reportFitIndexes = new WeakMap();

function reportFitMetricUI(label,metric) {
  const value=v=>v===null?"Нет данных":fmt(v)+"%";
  const difference=metric.current===null?"Нет данных":metric.previous===null?"Нет истории":
    metric.delta===0?"Без изменений":(metric.delta>0?"↑ +":"↓ −")+fmt(Math.abs(metric.delta))+" п.п.";
  return '<div class="rtfit"><small>'+esc(label)+'</small><strong>'+value(metric.current)+'</strong><small class="fit-'+metric.status+'">'+difference+'</small>'+
    (metric.previous!==null?'<small>Было '+value(metric.previous)+'</small>':'')+'</div>';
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


function setMonoIncluded(day, value) {
  if (
    validDate(day) &&
    commitState({ ...s,...reviewedReports(day), monoIncluded: { ...s.monoIncluded, [day]: !!value } })
  )
    render();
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
      outletId:c.localId,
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
    if (!!reg.waiting !== !!s.updateReady && commitState({...s,updateReady:!!reg.waiting}))updateNotices();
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


function reportDate(report){
 if(report.dataAsOf)return report.dataAsOf;
 const m=String(report.name).match(/(20\d{2})(\d{2})(\d{2})/),named=m?`${m[1]}-${m[2]}-${m[3]}`:null;
 if(validDate(named)&&named.startsWith(periodMonth(report.period)))return named;
 const today=new Date().toLocaleDateString('sv-SE'),month=periodMonth(report.period),candidate=validDate(named)&&named.startsWith(month)?named:today.startsWith(month)?today:month+'-01';
 if(!confirm('Подтвердите дату снимка KPI: '+candidate+'. При неверной дате нажмите Отмена для ввода.')){const answer=prompt('Дата снимка KPI, ГГГГ-ММ-ДД',candidate);if(!validDate(answer)||!answer.startsWith(month))throw Error('Дата снимка не подтверждена');return answer;}return candidate;
}

function bindHomeAccordion(){
 const folds=Array.from(document.querySelectorAll('#view .home-fold'));let active=folds.find(x=>x.open)||null;folds.forEach(x=>{if(x!==active)x.open=false;});
 folds.forEach(el=>{const summary=el.querySelector('summary');summary.addEventListener('click',e=>{e.preventDefault();const opening=!el.open;for(const other of folds){other.getAnimations?.().forEach(a=>a.cancel());other.style.height='';other.style.overflow='';if(other!==el)other.open=false;}el.open=opening;active=opening?el:null;});});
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
