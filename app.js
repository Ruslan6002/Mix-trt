const APP_VERSION = "0.13.0-stable";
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
  restoredUI.tab <= 12
    ? restoredUI.tab
    : 0;
const tabs = [
  "Главная",
  "Задачи",
  "Продажи",
  "Клиенты",
  "Склад",
  "Зарплата",
  "Документы",
  "Детализация",
  "ChatGPT",
  "Ещё",
  "Маршрут",
  "Прайс",
  "FIT",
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
  rememberView();
  tab = i;
  render();
}

function mixBonusRows() {
  const period = new Date().toLocaleDateString("sv-SE").slice(0, 7),
    valid = s.detail?.period === period.slice(5) + "." + period.slice(0, 4);
  return [
    ["BEER", 28744],
    ["Lipton", 14372],
    ["CSD", 28744],
    ["Flash", 21558],
    ["FIT", 28744],
    ["АКБ + дистрибуция", 28744],
  ].map(([name, base], i) => {
    const k = s.kpi.find((k) => k.name.toLowerCase() === name.toLowerCase());
    const p =
      i < 4
        ? valid && k?.plan
          ? (100 * k.fact) / k.plan
          : null
        : (s.mixBonus?.[period]?.[i] ?? null);
    return {
      name,
      base,
      p,
      amount: p === null ? null : (base * Math.min(100, Math.max(0, p))) / 100,
    };
  });
}
function mixBonusSet(i, v) {
  const period = new Date().toLocaleDateString("sv-SE").slice(0, 7);
  s.mixBonus ??= {};
  s.mixBonus[period] ??= {};
  if (v === "") delete s.mixBonus[period][i];
  else if (Number.isFinite(+v) && +v >= 0) s.mixBonus[period][i] = +v;
  save();
  render();
}
function mixBonusUI() {
  const rows = mixBonusRows(),
    sum = rows.reduce((a, r) => a + (r.amount ?? 0), 0);
  return (
    "<section><h3>Премия MIX TRT</h3><small>Предварительный пропорциональный расчёт до 100%. Шкала выплат ниже и выше 100% не подтверждена. Не прибавляется автоматически к общей зарплате во избежание двойного учёта.</small>" +
    rows
      .map(
        (r, i) =>
          '<div class="task"><b>' +
          esc(r.name) +
          "</b><small> · " +
          fmt(r.base) +
          " ₸ за 100%</small>" +
          (i >= 4
            ? '<label>Выполнение, %</label><input type="number" min="0" value="' +
              (r.p ?? "") +
              '" onchange="mixBonusSet(' +
              i +
              ',this.value)">'
            : "<p>" +
              (r.p === null ? "Нет актуальной детализации" : fmt(r.p) + "%") +
              "</p>") +
          "<p>" +
          (r.amount === null ? "Нет данных" : fmt(r.amount) + " ₸") +
          "</p></div>",
      )
      .join("") +
    "<h2>" +
    fmt(sum) +
    " ₸</h2><small>Из 150 906 ₸ · заполнено " +
    rows.filter((r) => r.p !== null).length +
    " из 6</small></section>"
  );
}

function pay() {
  let p = s.pay;
  return (
    +p.base + +p.bonus + +p.ho + ((+p.km * +p.norm) / 100) * +p.price + +p.amort
  );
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
      : i === 11 ? '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h2m4 0h2M8 18h2m4 0h2"/>' : i === 12 ? '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v18M4 9h16M4 15h16"/>' : paths[i]) +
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


function compactHomeUI(){
 const day=new Date().toLocaleDateString("sv-SE"), rows=routeRows(day), done=rows.filter(r=>r.status&&r.status!=="Не посещено").length, tasks=s.tasks.filter(t=>!t.done).length;
 const valid=s.detail?.period===day.slice(5,7)+"."+day.slice(0,4), projection=kpiProjection(s,day,routeRows);
 const cards=s.kpi.map(k=>{
 const cat=/flash/i.test(k.name)?"Flash":/lipton/i.test(k.name)?"Lipton":/csd|pepsi/i.test(k.name)?"CSD":"BEER", goal=goalFor(cat), p=k.plan?k.fact/k.plan*100:0, forecast=projection?.items.find(x=>x.cat===cat);
 return '<section class="kpi" style="margin:0;min-width:0;--tone:'+(p>=goal?"#66d5ac":"#a8c7ff")+'"><small>'+esc(cat)+'</small><h2 style="margin:6px 0">'+(k.plan?fmt(p)+"%":"—")+'</h2><progress max="'+Math.max(1,goal)+'" value="'+Math.max(0,Math.min(goal,p))+'"></progress><small>До '+goal+'%</small>'+(forecast?.end!=null?'<div><small>Прогноз '+fmt(forecast.end)+'%</small></div>':'')+'</section>';
 }).join("");
 const fold=(title,html)=>'<details class="home-fold"><summary>'+title+'</summary><div class="fold-body">'+html+'</div></details>';
 return '<div class="pagehead">Рабочий день</div><small>'+esc(new Date().toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long"}))+'</small><section class="rthero"><div class="rttop"><div><small>Маршрут сегодня</small><h2 style="margin:6px 0">'+done+' / '+rows.length+' ТТ</h2><small>Осталось '+(rows.length-done)+'</small></div><button onclick="homeRoute()">Открыть</button></div><progress style="width:100%" max="'+Math.max(1,rows.length)+'" value="'+done+'"></progress></section><div class="rttop"><h3>KPI</h3><button onclick="go(7)">Подробнее</button></div>'+(!valid?'<small>Нет детализации текущего месяца</small>':'')+'<div class="grid kpis" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">'+cards+'</div><section><h3>Быстрые действия</h3><div class="menu">'+shortcut(6,"Импорт")+shortcut(4,"Склад")+shortcut(11,"Прайс")+shortcut(5,"Зарплата")+'</div><button style="width:100%;margin-top:8px" onclick="go(1)">Задачи · '+tasks+' →</button></section><section><h3>Рабочие инструменты</h3>'+fold("Импорт из буфера или файла",'<section><h3>Импорт отчёта</h3><input type="file" accept=".pdf,.txt,.xlsx,.xls,.html,.htm" onchange="if(this.files[0])importSelected(this.files[0])"><button onclick="contextualClipboard()">Вставить отчёт из буфера</button><details><summary>Если вставка не работает</summary><textarea id="shortcutpaste" placeholder="Вставьте код из команды"></textarea><button onclick="importShortcut(true)">Обработать</button></details><p id="shortcutstatus" role="status"></p></section>')+fold("План действий и заметки",homeActions())+fold("Распределение Flash",flashDistUI())+fold("Закрытие месяца",closeMonthUI())+fold("История месяцев",monthArchiveUI())+fold("Остатки и предупреждения",stockAlert())+fold("Подробный прогноз",kpiProjectionUI())+fold("Ручное обновление KPI",'<section><details open><summary>Факт и план</summary>'+s.kpi
        .map(
          (k, i) =>
            "<label>" +
            k.name +
            ': факт / план, л</label><div class="grid"><input type="number" min="0" id="f' +
            i +
            '" value="' +
            k.fact +
            '"><input type="number" min="0" id="p' +
            i +
            '" value="' +
            k.plan +
            '"></div>',
        )
        .join("") +
      '<button onclick="updateKpi()">Сохранить</button></details></section><button onclick="backup()">Экспорт данных</button>')+'<button onclick="backup()">Экспорт данных</button>'+shortcut(8,"ChatGPT")+'</section>';
}

function render() {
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
    h = '<div class="pagehead">FIT</div><button onclick="go(9)">← Инструменты</button>'+fitGuideUI();
  } else if (tab === 9) {
    h =
      '<div class="pagehead">Все инструменты</div><section><div class="menu">' +
      [11, 12, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => shortcut(i)).join("") +
      '</div></section><section><h3>Данные</h3><button onclick="backup()">Экспорт резервной копии</button> <button onclick="restorePrevious()">Вернуть состояние до восстановления</button><label>Восстановить JSON</label><input type="file" accept=".json" onchange="if(this.files[0])restoreMix(this.files[0])"><p><small>Данные хранятся в этом браузере. Копия включает данные и сохранённые исходные документы.</small></p></section>';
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
  } else if (tab === 5) {
    h =
      financeUI() +
      '<section><h3>Расчёт начислений</h3><label>Импорт авторасчёта ЦОТ (Excel)</label><input type="file" accept=".xlsx" onchange="if(this.files[0])readPayroll(this.files[0])"><div id="payimport"></div>' +
      Object.entries({
        base: "Оклад, ₸",
        bonus: "Премии, ₸",
        ho: "Премия ХО, ₸",
        km: "Пробег, км",
        norm: "Норма топлива, л/100 км",
        price: "Цена топлива, ₸/л",
        amort: "Амортизация, ₸",
      })
        .map(
          ([k, v]) =>
            "<label>" +
            v +
            '</label><input type="number" min="0" id="pay_' +
            k +
            '" value="' +
            s.pay[k] +
            '">',
        )
        .join("") +
      '<button onclick="updatePay()">Пересчитать</button><h2 class="money">' +
      fmt(pay()) +
      " ₸</h2><small>Налоги не учтены.</small></section>";
  } else if (tab === 8) {
    h = chatUI();
  } else if (tab === 7) {
    h = kpiProjectionUI() + chartUI() + detailUI()+'<button onclick="undoImport()">Отменить последний импорт</button>';
  } else if (tab === 4) {
    h = stockUI();
  } else if (tab === 6) {
    h =
      '<section><h3>Загрузка документов</h3><label>Тип документа</label><select id="doctype"><option>Детализация KPI</option><option>Складские остатки</option><option>Клиентская база</option><option>Дневные продажи</option><option>Накладные</option></select><input type="file" id="docfile" multiple accept=".xlsx,.xls,.csv,.pdf,.txt,.html,.htm,image/*"><textarea id="pastezone" placeholder="Нажми сюда и выбери Вставить или Ctrl+V" onpaste="pasteDocs(event)" ondragover="event.preventDefault()" ondrop="dropDocs(event)"></textarea><button onclick="readClipboard()">Вставить из буфера</button> <button onclick="uploadDocs()">Сохранить файлы</button><button onclick="if($(\'docfile\').files[0])importSelected($(\'docfile\').files[0])">Распознать выбранный отчёт</button><p id="docstatus"></p><small>Файлы сохраняются на устройстве. Анализ складского PDF доступен в разделе Склад. Анализ KPI доступен в разделе Детализация.</small></section><section id="doclist">Загрузка списка…</section>';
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

let payrollRows = [];
async function readPayroll(file) {
  let el = $("payimport");
  el.textContent = "Читаю Excel…";
  try {
    let x = await import("./vendor/xlsx.mjs"),
      w = x.read(await file.arrayBuffer(), { type: "array" }),
      sheet = w.SheetNames.find((n) => n.includes("Авторасчет ЦОТ"));
    if (!sheet) throw Error("Не найден лист авторасчёта ЦОТ");
    let a = x.utils.sheet_to_json(w.Sheets[sheet], { header: 1, defval: null }),
      h = a[0],
      idx = (t) => h.findIndex((v) => String(v).trim() === t);
    if (idx("Маршрут") < 0 || idx("Окладная часть") < 0)
      throw Error("Не найдены обязательные столбцы");
    payrollRows = a
      .slice(1)
      .filter((r) => r[idx("Маршрут")] && r[idx("Окладная часть")])
      .map((r) => ({
        name: r[idx("Маршрут")],
        base: r[idx("Окладная часть")],
        bonus: r[idx("Тотал стоимость услуг")],
        travel: r[45],
        km: r[idx("пройдено км")],
        metrics: ["BEER", "LIPTON", "CSD", " Flash-Up"].map((n) => ({
          name: n.trim(),
          plan: r[idx("Вторичные продажи " + n + ", план")],
          fact: r[idx("Вторичные продажи " + n + ", факт")],
          amount: r[idx("Вторичные продажи " + n + ", сумма")],
        })),
      }));
    el.innerHTML =
      '<label>Выберите свой маршрут</label><select id="payroute" onchange="previewPayroll()"><option value="">Выберите</option>' +
      payrollRows
        .map((r, i) => '<option value="' + i + '">' + esc(r.name) + "</option>")
        .join("") +
      '</select><div id="paypreview"></div>';
  } catch (e) {
    el.textContent = "Ошибка: " + e.message;
  }
}
function previewPayroll() {
  let v = $("payroute").value,
    el = $("paypreview");
  if (v === "") {
    el.textContent = "";
    return;
  }
  let r = payrollRows[+v];
  el.innerHTML =
    "<p>Оклад: " +
    fmt(r.base) +
    " ₸ · Начисления KPI: " +
    fmt(r.bonus) +
    " ₸ · ГСМ и амортизация: " +
    fmt(r.travel) +
    " ₸</p>" +
    r.metrics
      .map(
        (m) =>
          "<div>" +
          esc(m.name) +
          ": " +
          fmt(m.fact) +
          " / " +
          fmt(m.plan) +
          " · " +
          fmt(m.amount) +
          " ₸</div>",
      )
      .join("") +
    "<p><small>Исторический расчёт. Не заменяет текущие KPI и прогноз.</small></p>";
}

let detailTab = "plan",
  detailQuery = "",
  detailGroup = "Все",
  detailOnly = true;
function detailUI() {
  let d = s.detail,
    p = {goal: s.detailPrefs?.goal ?? 100, days: workDays(new Date().toLocaleDateString("sv-SE"), routeRows, s.closedDays).length};
  return (
    '<div class="pagehead">Детализация KPI</div><section><small>Последний отчёт</small><h3>' +
    esc(d?.name || "Не загружен") +
    "</h3><details " +
    (d ? "" : "open") +
    '><summary>Обновить отчёт</summary><input type="file" accept=".pdf,.txt,.xlsx,.xls,.html,.htm" onchange="if(this.files[0])importSelected(this.files[0])"><button onclick="contextualClipboard()">Из WhatsApp / буфера</button><details><summary>Вставить вручную</summary><textarea id="shortcutpaste" placeholder="Base64 или HTML" onpaste="contextualPaste(event)"></textarea><button onclick="importShortcut(true)">Обработать</button></details></details><p id="detailstatus" role="status"></p></section>' +
    reportHistoryUI() +
    (d
      ? '<div class="stockchips">' +
        [
          ["plan", "Планы"],
          ["shops", "Точки Flash"],
          ["fit", "FIT"],
          ["visits", "Визиты"],
        ]
          .map(
            ([k, n]) =>
              '<button class="' +
              (detailTab === k ? "selected" : "") +
              '" onclick="detailTab=\'' +
              k +
              "';render()\">" +
              n +
              "</button>",
          )
          .join("") +
        "</div>" +
        (detailTab === "plan"
          ? '<section><div class="grid"><div><label>Цель, %</label><select id="dgoal" onchange="detailResults()">' +
            [90, 100, 120]
              .map(
                (v) =>
                  "<option " +
                  (v === p.goal ? "selected" : "") +
                  ">" +
                  v +
                  "</option>",
              )
              .join("") +
            '</select></div><div><label>Рабочих дней осталось</label><input id="ddays" type="number" readonly value="' +
            p.days +
            '" aria-label="Автоматически по маршруту"><small>По маршруту до конца месяца</small></div></div></section><div id="dresults">' +
            detailMetrics(p.goal, p.days) +
            "</div>"
          : detailTab === "shops"
            ? '<section><h3>Незакрытые позиции Flash</h3><small>По положительным значениям в отчёте за месяц, не по фактическим остаткам магазина.</small><input type="search" placeholder="Название магазина" value="' +
              esc(detailQuery) +
              '" oninput="detailQuery=this.value;detailShops(this.value)"><div class="stockchips">' +
              ["Все", ...new Set(d.shops.flatMap((t) => t.missing))]
                .map(
                  (n) =>
                    '<button class="' +
                    (detailGroup === n ? "selected" : "") +
                    '" data-group="' +
                    esc(n) +
                    '" onclick="detailGroup=this.dataset.group;render()">' +
                    esc(n) +
                    "</button>",
                )
                .join("") +
              '</div><label><input type="checkbox" style="width:auto" ' +
              (detailOnly ? "checked" : "") +
              ' onchange="detailOnly=this.checked;detailShops(detailQuery)"> Только незакрытые точки</label></section><div id="dshops">' +
              shopRows(detailQuery) +
              "</div>"
            : detailTab === "fit"
              ? '<section><h3>FIT по точкам</h3><input type="search" placeholder="Поиск точки" oninput="fitRows(this.value)"><div id="fitlist">' +
                fitHTML("") +
                "</div></section>"
              : '<div class="grid"><section><small>Пробег</small><h2>' +
                fmt(d.km) +
                " км</h2></section><section><small>Визиты</small><h2>" +
                fmt(d.visits.fact) +
                " / " +
                fmt(d.visits.plan) +
                "</h2>" +
                (d.visits.monthPlan !== undefined
                  ? "<small>План по дням за весь месяц: " +
                    fmt(d.visits.monthPlan) +
                    "</small>"
                  : "") +
                "</section></div>")
      : "")
  );
}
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
function detailResults() {
  let goal = +$("dgoal").value,
    days = workDays(new Date().toLocaleDateString("sv-SE"), routeRows, s.closedDays).length;
  s.detailPrefs = { goal, days };
  save();
  $("dresults").innerHTML = detailMetrics(goal, days);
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
function fitHTML(q) {
  return (
    s.detail.fit
      .filter((t) => t.name.toLowerCase().includes(q.toLowerCase()))
      .map((fm) => {
        let t =
            s.detail.shops.find((t) => t.id === fm.id) ||
            routeMatch(s.detail.shops, fm.name),
          r = { name: fm.name };
        return (
          '<div class="task"><b>' +
          esc(fm.name) +
          "</b><br>Beer: " +
          routeFitValue(fm.beer) +
          " · NonAlco: " +
          routeFitValue(fm.non) +
          fitAdvice(r, t, fm, null) +
          "</div>"
        );
      })
      .join("") || "Нет точек"
  );
}
function fitRows(q) {
  $("fitlist").innerHTML = fitHTML(q);
  bindLabels();
}
function detailPaste(e) {
  return contextualPaste(e);
}
async function detailClipboard() {
  return contextualClipboard();
}
async function loadDetail(file) {
  const status = $("detailstatus");
  if (status) status.textContent = "Читаю Excel…";
  try {
    const x = await import("./vendor/xlsx.mjs"),
      sourceBytes = await checkedBytes(file),
      w = x.read(sourceBytes, { type: "array" });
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
    const fitHasRows = f.slice(fh + 1).some(r => r[fitId] && r[fitName]);
    if (fitHasRows && (beerCol < 0 || nonCol < 0)) throw Error("Нет итоговых критериев FIT при наличии строк ТТ");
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
          (r) => r[fitId] && r[fitName] && (num(r[beerCol]) || num(r[nonCol])),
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
            unit: "ед. исходного отчёта (Sheet4)",
          });
    }
    report.dataAsOf=workbookAsOf(w,x,period)||reportDate(report);
    report.sourceHash = await sha256(sourceBytes);
    report.sheetData = normalizedWorkbook(w, x);
    report.dataHash = await sha256(JSON.stringify(report.sheetData));

    await acceptDetail(report);
  } catch (e) {
    if ($(status?.id)) $(status.id).textContent = "Ошибка: " + e.message;
    else alert("Ошибка: " + e.message);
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
      ["pay", "Прогноз зарплаты"],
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
    '<label>Что нужно проанализировать?</label><select id="chatgoal" onchange="prepareChat()"><option>Составь план продаж на день</option><option>Проанализируй выполнение KPI</option><option>Найди точки с незакрытым ассортиментом</option><option>Проанализируй зарплату</option><option>Проверь задачи</option><option>Другой вопрос</option></select><textarea id="chatquestion" placeholder="Дополнительный вопрос" oninput="prepareChat()"></textarea><button onclick="prepareChat()">Сформировать отчёт</button><textarea id="chatreport" rows="12" placeholder="Здесь появится отчёт"></textarea><button onclick="copyChat()">Копировать отчёт</button> <button onclick="shareChat()">Поделиться</button> <button onclick="window.open(\'https://chatgpt.com/\',\'_blank\',\'noopener\')">Открыть ChatGPT</button><p id="chatstatus"></p><small>На iPhone можно попробовать меню Поделиться. Для передачи в существующий проект скопируйте отчёт и вставьте в нужный чат. Проверьте конфиденциальность данных перед отправкой.</small></section>'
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
  if (on("pay")) data.pay = { ...s.pay, estimatedGross: pay() };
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
async function importDocument(file) {
  const bytes = new Uint8Array(await checkedBytes(file));
  const prefix = new TextDecoder().decode(bytes.slice(0, 1024));
  const name = file.name || "Отчёт";
  if (/^\s*%PDF-/.test(prefix.replace(/^\uFEFF/, ""))) {
    const lines=await pricePdfLines(bytes.slice());
    if(parsePricePDF(lines))return savePricePDF(lines,name);
    go(4);
    return loadStock(
      new File([bytes], /\.pdf$/i.test(name) ? name : name + ".pdf", {
        type: "application/pdf",
      }),
    );
  }
  if (
    (bytes[0] === 80 && bytes[1] === 75 && bytes[2] === 3 && bytes[3] === 4) ||
    (bytes[0] === 208 &&
      bytes[1] === 207 &&
      bytes[2] === 17 &&
      bytes[3] === 224)
  ) {
    go(7);
    return loadDetail(
      new File([bytes], /\.xlsx?$/i.test(name) ? name : name + ".xlsx"),
    );
  }
  const text = decodeReportText(bytes);
  if (/<(?:html|table)\b/i.test(text)) return monoLoad(text);
  if (shortcutCandidate(text)) return importShortcut(true, text);
  if (parseStock(text.split(/\r?\n/)).length) {
    go(4);
    return loadStock(new File([text], name + ".txt", { type: "text/plain" }));
  }
  throw Error("Не распознан складской PDF/текст, Excel KPI или HTML Monolit");
}
async function importSelected(file) {
  try {
    await importDocument(file);
  } catch (e) {
    alert("Ошибка: " + e.message);
  }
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
        r.name.toLowerCase().replace(/,/g, ".").includes(q) &&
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
  rows.sort(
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
          last !== r.cat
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
async function loadStock(file) {
  const status = $("stockstatus");
  if (status) status.textContent = "Читаю отчёт…";
  try {
    const data = await checkedBytes(file);
    let lines = [];
    if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
      const pdfjs = await import("./vendor/pdf/pdf.min.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = "./vendor/pdf/pdf.worker.min.mjs";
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
    } else if (/\.(txt|csv)$/i.test(file.name) || file.type === "text/plain")
      lines = new TextDecoder().decode(data).split(/\r?\n/);
    else throw Error("Выберите складской PDF или TXT");
    const rows = parseStock(lines);
    if (!rows.length)
      throw Error(
        "Не найдены строки остатков. Нужен складской отчёт с текстовым слоем.",
      );
    if (
      s.stockReport &&
      stockSignature(s.stockReport.rows) === stockSignature(rows)
    ) {
      if (status)
        status.textContent = "Этот отчёт уже загружен. Остатки не задвоены.";
      return;
    }
    const dm = file.name.match(/(\d{2})\.(\d{2})\.(20\d{2})/),
      sourceDate = dm ? dm[3] + "-" + dm[2] + "-" + dm[1] : null;
    if (
      sourceDate &&
      s.stockReport?.sourceDate &&
      sourceDate < s.stockReport.sourceDate &&
      !confirm("Дата склада раньше текущего отчёта. Заменить остатки?")
    )
      return;
    const report = {
      name: file.name,
      rows,
      date: new Date().toISOString(),
      sourceDate,
    };
    if (
      !commitState({
        ...s,
        stockPrevious: s.stockReport || s.stockPrevious,
        stockHistory: s.stockReport
          ? [...(s.stockHistory || []), s.stockReport]
          : s.stockHistory || [],
        stockReport: report,
      })
    )
      throw Error("Импорт не сохранён");
    if (tab === 4) {
      render();
      $("stockstatus").textContent = "Распознано позиций: " + rows.length;
    }
  } catch (e) {
    if ($(status?.id)) $(status.id).textContent = "Ошибка: " + e.message;
    else alert("Ошибка: " + e.message);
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
  const x = s.clients[clientEditIndex],
    r = { name: x.a, address: x.b || "" };
  const { t, fm } = resolveShop(r);
  return (
    '<section><button onclick="clientEditIndex=null;render()">← Клиенты</button><h2>' +
    esc(x.a) +
    "</h2><p>" +
    esc(x.b) +
    "</p>" +
    fitAdvice(r, t, fm, null) +
    '<label>Заметка</label><textarea id="clientmemo">' +
    esc(routeGetNote(r)) +
    '</textarea><button onclick="clientSaveNote()">Сохранить заметку</button></section>'
  );
}
function clientSaveNote() {
  const x = s.clients[clientEditIndex];
  s.routeNotes ??= {};
  s.routeNotes[noteKey({ name: x.a, address: x.b || "" })] =
    $("clientmemo").value.trim();
  save();
  render();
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
function parseClientsCSV(text) {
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
async function importClients() {
  const f = $("clientfile").files[0];
  if (!f) return alert("Выберите файл");
  try {
    if (f.size > 5 * 1024 * 1024) throw Error("CSV превышает 5 МБ");
    const rows = parseClientsCSV(await f.text()),
      clients = [...s.clients];
    let n = 0;
    for (const row of rows) {
      if (
        !clients.some(
          (r) =>
            r.a.trim().toLowerCase() === row.a.toLowerCase() &&
            r.b.trim().toLowerCase() === row.b.toLowerCase(),
        )
      ) {
        clients.push({ ...row, date: new Date().toLocaleDateString("ru-RU") });
        n++;
      }
    }
    if (!commitState({ ...s, clients }))
      throw Error("Не удалось сохранить клиентскую базу");
    render();
    alert("Добавлено: " + n);
  } catch (e) {
    alert("Ошибка импорта: " + e.message);
  }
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
    s[k].splice(i, 1);
    save();
    render();
  }
}
function addRow(k) {
  if (!$("a").value.trim()) return;
  s[k].push({
    a: $("a").value,
    b: $("b").value,
    date: new Date().toLocaleDateString("ru-RU"),
  });
  save();
  render();
}
function updatePay() {
  Object.keys(s.pay).forEach(
    (k) => (s.pay[k] = Math.max(0, +$("pay_" + k).value)),
  );
  s.finance = {
    ...s.finance,
    [s.activeMonth]: { ...financeRecord(s.activeMonth), ...s.pay },
  };
  save();
  render();
}
async function backup() {
  try {
    rememberView();
    persistUI();
    const value = {
      ...s,
      backupVersion: 3,
      appVersion: APP_VERSION,
      uiState: readUI(),
      documents: await exportDocuments(),
    };
    const data = JSON.stringify(value, null, 2);
    if (new Blob([data]).size > 100 * 1024 * 1024)
      throw Error("Размер копии больше 100 МБ");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([data], { type: "application/json" }),
    );
    link.download = "mix-backup.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch (e) {
    alert("Не удалось экспортировать копию: " + e.message);
  }
}

function workDays(today, rows, closed) {
  const d = new Date(today + "T12:00:00"),
    month = d.getMonth(),
    out = [];
  for (; d.getMonth() === month; d.setDate(d.getDate() + 1)) {
    const day = d.toLocaleDateString("sv-SE"),
      rr = rows(day);
    if (
      !closed?.[day] &&
      rr.length &&
      (day !== today || rr.some((r) => !r.status || r.status === "Не посещено"))
    )
      out.push(day);
  }
  return out;
}
function closeMonthUI() {
  const today = new Date().toLocaleDateString("sv-SE"),
    days = workDays(today, routeRows, s.closedDays),
    valid = s.detail?.period === today.slice(5, 7) + "." + today.slice(0, 4);
  return (
    "<section><h3>Закрытие месяца</h3><b>" +
    days.length +
    " рабочих дней</b><small> · по маршруту, включая сегодня до завершения</small>" +
    (!valid
      ? "<p>Загрузите детализацию текущего месяца.</p>"
      : s.kpi
          .map((k, i) => {
            const goal =
                s.monthGoals?.[k.name] ?? (/flash/i.test(k.name) ? 100 : 120),
              left = Math.max(0, (k.plan * goal) / 100 - k.fact);
            return (
              '<div class="task"><b>' +
              esc(k.name) +
              '</b><label>Цель, %</label><input type="number" min="0" max="300" value="' +
              goal +
              '" onchange="monthGoal(' +
              i +
              ',this.value)"><small>Остаток: ' +
              fmt(left) +
              " л · в день: " +
              (days.length
                ? fmt(left / days.length) + " л"
                : left
                  ? "нет рабочих дней"
                  : "0 л") +
              "</small>" +
              categoryUnitsUI(k.name, left, days.length) +
              "</div>"
            );
          })
          .join("")) +
    "</section>"
  );
}
function monthGoal(i, v) {
  if (v === "" || !Number.isFinite(+v) || +v < 0 || +v > 300) return;
  s.monthGoals ??= {};
  s.monthGoals[s.kpi[i].name] = +v;
  save();
  render();
}
function closeWorkDay() {
  const day = routeDate();
  if (visitCurrent()) return alert("Сначала завершите текущий визит");
  const next = structuredClone(s);
  next.closedDays ??= {};
  next.workDays ??= {};
  if (next.closedDays[day]) {
    delete next.closedDays[day];
    if (next.workDays[day]) delete next.workDays[day].endedAt;
  } else {
    if (!confirm("Завершить рабочий день?")) return;
    next.closedDays[day] = true;
    finishTravel(next, Date.now());
    if (next.workDays[day]) next.workDays[day].endedAt = Date.now();
  }
  if (commitState(next)) render();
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
  return (
    (typeof activeVisit !== "undefined" ? activeVisit?.day : null) ||
    s.routeDay ||
    new Date().toLocaleDateString("sv-SE")
  );
}
function routeKey(r) {
  return r.name + "\u001f" + (r.address || "");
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
          : [...a, { name: row.name, address: row.address || "" }];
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
  if (r) routeChange({ name: r.a, address: r.b }, false, routeScope());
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
    '<button onclick="closeWorkDay()">Завершить / открыть рабочий день</button><small>Повторяется каждый месяц. Для редактирования выберите дату нужного дня недели.</small></details>'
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

let routeFilter = restoredUI.routeFilter || "all",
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
let activeVisit = Object.hasOwn(s, "activeVisit")
  ? s.activeVisit
  : restoredUI.visit || null;
function visitStart(i) {
  const day = routeDate(),
    r = routeRows(day)[i],
    pending = visitCurrent();
  if (!r) return;
  if (donePoint(r)) {
    routeReview = { day, key: routeKey(r) };
    render();
    window.scrollTo(0, 0);
    return;
  }
  routeReview = null;
  if (pending) {
    if (pending.day !== day || pending.key !== routeKey(r))
      return alert("Сначала завершите текущий визит");
    visitCollapsed = false;
    render();
    return;
  }
  if (s.closedDays?.[day])
    return alert("Рабочий день завершён. Откройте его в настройках маршрута.");
  const next = structuredClone(s),
    now = Date.now(),
    { t, fm } = resolveShop(r),
    key = fitKey(r, t || fm);
  next.fitChecks ??= {};
  next.fitChecks[shelfHistoryKey(key, day)] ??= {
    ...fitSnapshot(key, day, s.fitChecks),
  };
  finishTravel(next, now);
  next.workDays ??= {};
  next.workDays[day] ??= { startedAt: now };
  delete next.workDays[day].endedAt;
  next.activeVisit = {
    day,
    i,
    key: routeKey(r),
    shopKey: key,
    id: now.toString(36) + "-" + Math.random().toString(36).slice(2, 8),
    startedAt: new Date(now).toISOString(),
  };
  if (!commitState(next)) return;
  activeVisit = structuredClone(s.activeVisit);
  visitCollapsed = false;
  persistUI();
  render();
  window.scrollTo(0, 0);
}
function visitCurrent() {
  if (
    !activeVisit ||
    !validDate(activeVisit.day) ||
    typeof activeVisit.key !== "string"
  )
    return null;
  const i = routeRows(activeVisit.day).findIndex(
    (r) => routeKey(r) === activeVisit.key,
  );
  if (i < 0) return null;
  activeVisit.i = i;
  return activeVisit;
}
function visitEnd(value) {
  const a = visitCurrent();
  if (!a) return;
  if (!value) {
    visitCollapsed = true;
    persistUI();
    render();
    return;
  }
  if (!["Посещено", "Без заказа", "Закрыто"].includes(value)) return;
  const next = structuredClone(s),
    now = Date.now(),
    row = routeRows(a.day)[a.i];
  const shop =
    a.shopKey || fitKey(row, resolveShop(row).t || resolveShop(row).fm);
  next.visitHistory ??= [];
  if (!next.visitHistory.some((v) => v.id === a.id))
    next.visitHistory.push({
      ...structuredClone(a),
      endedAt: new Date(now).toISOString(),
      status: value,
      checks: structuredClone(fitSnapshot(shop, a.day, s.fitChecks)),
    });
  next.routes ??= {};
  next.routes[a.day] ??= structuredClone(routeRows(a.day));
  next.routes[a.day][a.i].status = value;
  next.travelStarted = now;
  next.travelDay = a.day;
  next.activeVisit = null;
  if (!commitState(next)) return;
  activeVisit = null;
  visitCollapsed = false;
  persistUI();
  render();
  window.scrollTo(0, 0);
}
function compactRouteRow(r, i, st, note) {
  const saved = !!s.pointCoords?.[routeKey(r)],
    matches = s.clients.filter(
      (x) => x.a.trim().toLowerCase() === r.name.trim().toLowerCase(),
    );
  const address = r.address || (matches.length === 1 ? matches[0].b : "");
  return (
    '<div class="compact-route-row" data-route-index="' +
    i +
    '"><div class="route-line"><button class="route-open" onclick="visitStart(' +
    i +
    ')"><b>' +
    esc(r.name) +
    '</b> <span class="route-state" aria-label="' +
    esc(st) +
    '" title="' +
    esc(st) +
    '">' +
    (st === "Посещено"
      ? "✓"
      : st === "Закрыто"
        ? "×"
        : st === "Без заказа"
          ? "−"
          : "○") +
    (note ? " · ✎" : "") +
    "</span><small>" +
    esc(address) +
    '</small></button><div class="route-gps"><span aria-label="' +
    (saved ? "GPS сохранён" : "Нет GPS") +
    '">' +
    (saved ? "📍" : "◇") +
    '</span><small data-distance="' +
    i +
    '">' +
    distanceLabel(distanceTo(r), saved) +
    '</small></div></div><details><summary>Действия</summary><textarea id="rtnote' +
    i +
    '" placeholder="Заметка">' +
    esc(note) +
    '</textarea><button onclick="routeNote(' +
    i +
    ",document.getElementById('rtnote" +
    i +
    '\').value)">Сохранить заметку</button><button onclick="routeStatus(' +
    i +
    ",'Не посещено')\">Сбросить статус</button>" +
    (saved
      ? '<small>✓ GPS сохранён</small><details><summary>Изменить GPS</summary><button onclick="capturePoint(' +
        i +
        ')">Обновить координаты</button></details>'
      : '<button onclick="capturePoint(' +
        i +
        ')">Запомнить GPS точки</button>') +
    "</details></div>"
  );
}
function reviewIndex() {
  return routeReview?.day === routeDate()
    ? routeRows(routeDate()).findIndex(
        (r) => routeKey(r) === routeReview.key && donePoint(r),
      )
    : -1;
}
function routeCards() {
  let rows = routeRows(routeDate()),
    fit = s.detail?.fit || [],
    shops = s.detail?.shops || [];
  return (
    rows
      .map((r, i) => ({ r, i }))
      .filter(({ r, i }) => {
        if (reviewIndex() >= 0) return i === reviewIndex();
        if (visitCurrent() && !visitCollapsed) return i === activeVisit.i;
        let st = r.status || "Не посещено";
        return (
          (routeFilter === "all" ||
            (routeFilter === "todo"
              ? st === "Не посещено"
              : st !== "Не посещено")) &&
          (r.name + " " + (r.address || ""))
            .toLowerCase()
            .includes(routeQuery.toLowerCase())
        );
      })
      .sort(routeComparator)
      .map(({ r, i }) => {
        let { t, fm } = resolveShop(r),
          st = r.status || "Не посещено",
          note = routeGetNote(r);
        if (reviewIndex() < 0 && (!visitCurrent() || visitCollapsed))
          return compactRouteRow(r, i, st, note);
        return (
          '<section class="rtcard"><div class="rttop"><span class="rtnum">' +
          (i + 1) +
          '</span><div class="rtname"><b>' +
          esc(r.name) +
          "</b>" +
          (r.address ? "<small>" + esc(r.address) + "</small>" : "") +
          (s.nearby && Number.isFinite(distanceTo(r))
            ? "<small>" + fmt(distanceTo(r)) + " км</small>"
            : "") +
          (s.pointCoords?.[routeKey(r)]
            ? '<small style="color:#66d5ac">✓ GPS сохранён</small><details><summary>Изменить GPS</summary><button onclick="capturePoint(' +
              i +
              ')">Обновить координаты</button></details>'
            : '<button onclick="capturePoint(' +
              i +
              ')">Запомнить GPS точки</button>') +
          '</div><span class="rtstatus ' +
          (st === "Посещено"
            ? "rtgreen"
            : st === "Не посещено"
              ? ""
              : "rtamber") +
          '">' +
          esc(st) +
          "</span></div>" +
          (visitCurrent() || reviewIndex() >= 0 ? visitTasks(r) : "") +
          (note
            ? '<div class="rtmemo"><small>ВАЖНО · ЗАМЕТКА</small><div>' +
              esc(note) +
              "</div></div>"
            : "") +
          '<div class="grid rtmetrics">' +
          routeFitTile("FIT Beer", fm?.beer) +
          routeFitTile("FIT NonAlco", fm?.non) +
          '</div><div class="rtflash"><small>Flash</small><div>' +
          (t
            ? t.missing.length
              ? t.missing
                  .map((n) => '<span class="missingchip">' + esc(n) + "</span>")
                  .join(" ")
              : '<span class="rtgreen">Все группы были отмечены в отчёте</span>'
            : "<small>Нет однозначных данных</small>") +
          "</div></div>" +
          (visitCurrent() || reviewIndex() >= 0
            ? fitAdvice(r, t, fm, i)
            : '<button onclick="visitStart(' + i + ')">Начать визит</button>') +
          '<details class="rtdetails"><summary>Заметка и действия' +
          (note ? " · есть заметка" : "") +
          '</summary><textarea placeholder="Постоянная заметка: что обещал клиенту" id="rtnote' +
          i +
          '">' +
          esc(note) +
          '</textarea><button onclick="routeNote(' +
          i +
          ",$('rtnote" +
          i +
          '\').value)">Сохранить заметку</button> <button onclick="routeNote(' +
          i +
          ',\'\')">Очистить</button><div class="rtactions"><button onclick="routeStatus(' +
          i +
          ",'Не посещено')\">Сбросить статус</button>" +
          "</div></details></section>"
        );
      })
      .join("") ||
    "<section><small>Нет точек по выбранному фильтру.</small></section>"
  );
}
function routeRefresh() {
  let el = $("routeCards");
  if (el) {
    el.innerHTML = routeCards();
    bindLabels();
  }
}

function routeDateLabel(d) {
  return esc(
    new Date(d + "T12:00:00").toLocaleDateString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      weekday: "short",
    }),
  );
}
function routeDateOptions(day) {
  return Array.from({ length: 39 }, (_, i) => {
    const d = monoDay(day, i - 7),
      rows = routeRows(d),
      left = rows.filter((r) => !donePoint(r)).length;
    return (
      "<button onclick=\"chooseRouteDay('" +
      d +
      '\')" style="display:flex;align-items:center;gap:8px;width:100%;text-align:left;margin:0;padding:8px;background:' +
      (d === day ? "#315e91" : "transparent") +
      ';color:inherit;border:0;border-bottom:1px solid #64748b33;border-radius:3px"><span style="display:inline-block;min-width:26px;text-align:center;border-radius:4px;background:' +
      (left ? "#b94b45" : rows.length ? "#287a65" : "transparent") +
      '">' +
      (left || (rows.length ? "✓" : "–")) +
      "</span>" +
      routeDateLabel(d) +
      "</button>"
    );
  }).join("");
}

let routeReview = null;
let visitCollapsed = Boolean(restoredUI.visitCollapsed);
function routeUI() {
  if (reviewIndex() >= 0)
    return (
      '<div class="pagehead">Завершённая точка</div><section><small id="visitClock"></small><p>Просмотр без нового визита</p><button onclick="routeReview=null;render()">← К маршруту</button></section><div id="routeCards">' +
      routeCards() +
      "</div>"
    );
  routeReview = null;
  if (visitCurrent() && !visitCollapsed)
    return (
      '<div class="pagehead">Активный визит</div><small id="geoStatus"></small><section><h2 id="visitClock"></h2><small>Цель 10–13 минут</small></section><section><button onclick="visitEnd()">← К маршруту</button></section><div id="routeCards">' +
      routeCards() +
      "</div><section><h3>Завершить визит</h3><button onclick=\"visitEnd('Посещено')\">Посещено</button> <button onclick=\"visitEnd('Без заказа')\">Без заказа</button> <button onclick=\"visitEnd('Закрыто')\">Закрыто</button></section>"
    );
  if (!visitCurrent()) activeVisit = null;
  let day = routeDate(),
    rows = routeRows(day),
    dow = new Date(day + "T12:00:00").getDay(),
    visited = rows.filter((r) => r.status === "Посещено").length,
    closed = rows.filter((r) => r.status === "Закрыто").length,
    no = rows.filter((r) => r.status === "Без заказа").length,
    done = visited + closed + no;
  return (
    '<section class="route-header"><div style="display:flex;align-items:center;gap:8px"><b style="flex:1">Маршрут · ' +
    done +
    "/" +
    rows.length +
    '</b><small id="visitClock"></small></div>' +
    (visitCurrent()
      ? '<button onclick="visitCollapsed=false;render()">Продолжить визит · ' +
        esc(routeRows(activeVisit.day)[activeVisit.i].name) +
        "</button>"
      : "") +
    '<div style="display:flex;align-items:center;gap:6px;margin-top:6px"><details style="flex:1;min-width:0;position:relative;margin:0" id="routeDateMenu"><summary style="padding:8px;white-space:nowrap">' +
    routeDateLabel(day) +
    '</summary><div style="position:absolute;z-index:50;top:100%;left:0;width:240px;max-width:80vw;max-height:55vh;overflow:auto;background:#182334;color:#e5edf9;border:1px solid #64748b;border-radius:8px;padding:4px">' +
    routeDateOptions(day) +
    '</div></details><button style="width:auto;margin:0" onclick="routeShift(-1)">‹</button><button style="width:auto;margin:0" onclick="routeShift(1)">›</button><button style="width:auto;margin:0" onclick="delete s.routeDay;save();render()">Сегодня</button></div><progress style="height:4px;margin:5px 0" max="' +
    Math.max(1, rows.length) +
    '" value="' +
    done +
    '"></progress><small>Осталось ' +
    (rows.length - done) +
    " · Посещено " +
    visited +
    " · Закрыто " +
    closed +
    " · Без заказа " +
    no +
    '</small><details><summary>Фильтры и сортировка</summary><select aria-label="Статус" onchange="routeFilter=this.value;render()">' +
    [
      ["all", "Все"],
      ["todo", "Осталось"],
      ["done", "Обработано"],
    ]
      .map(
        ([k, n]) =>
          '<option value="' +
          k +
          '" ' +
          (routeFilter === k ? "selected" : "") +
          ">" +
          n +
          "</option>",
      )
      .join("") +
    '</select><select aria-label="Сортировка" onchange="setRouteSort(this.value)"><option value="default" ' +
    (!s.nearby && s.routeSort !== "name" ? "selected" : "") +
    '>Обычный порядок</option><option value="distance" ' +
    (s.nearby ? "selected" : "") +
    '>По расстоянию</option><option value="name" ' +
    (!s.nearby && s.routeSort === "name" ? "selected" : "") +
    '>По названию А–Я</option></select><input type="search" id="routeQuery" placeholder="Найти точку" value="' +
    esc(routeQuery) +
    '" oninput="routeQuery=this.value;routeRefresh()"><small id="geoStatus"></small></details><details><summary>Настройки маршрута</summary><input type="date" value="' +
    esc(day) +
    '" onchange="if(this.value){s.routeDay=this.value;save();render()}">' +
    routePicker() +
    weekUI() +
    '</details></section><div id="routeCards">' +
    routeCards() +
    "</div>" +
    dayStatsUI(day) + routeSmartUI(day) + routeWeekAnalytics(day)
  );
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
function noteKey(r) {
  const key = canonicalShelfKey(routeKey(r));
  if (key.startsWith("shop:")) return key;
  const same = s.clients.filter(
    (x) =>
      String(x.a).trim().toLowerCase() === String(r.name).trim().toLowerCase(),
  );
  if (same.length === 1 && (!r.address || r.address === same[0].b))
    return routeKey({ name: same[0].a, address: same[0].b });
  return routeKey(r);
}
function routeGetNote(r) {
  const key = noteKey(r),
    notes = s.routeNotes || {};
  for (const candidate of [key, routeKey(r), routeNoteKey(r)])
    if (Object.hasOwn(notes, candidate)) return notes[candidate];
  const aliases = Object.keys(notes).filter((k) => {
    const [name, address = ""] = k.split("\u001f");
    return k.includes("\u001f") && noteKey({ name, address }) === key;
  });
  return aliases.length === 1 ? notes[aliases[0]] : "";
}
function routeNote(i, v) {
  let r = routeRows(routeDate())[i];
  if (!r) return;
  let k = noteKey(r);
  if (commitState({ ...s, routeNotes: { ...s.routeNotes, [k]: v.trim() } }))
    render();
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
        v = name.match(/(?:бан|бут|pet|кег)\.?\s*(\d+(?:[.,]\d+)?)/i),
        lit = v ? qty * Number(v[1].replace(",", ".")) : reported,
        cat = /flash/i.test(name)
          ? "Flash"
          : /lipton/i.test(name)
            ? "Lipton"
            : /pepsi|7up|mirinda|mountain dew/i.test(name)
              ? "CSD"
              : /пиво|карлсберг|х[оo]льстен|жатецкий|zatecky|большая кружка|дербес|кроненбург|garage|somersby/i.test(
                    name,
                  )
                ? "BEER"
                : "Прочее";
      if (![qty, money, lit, reported].every(Number.isFinite))
        throw Error("Ошибка строки " + id);
      return {
        id,
        name,
        qty,
        money,
        lit,
        cat,
        promo: /sell[\s-]*in/i.test(name),
      };
    });
  if (!rows.length) throw Error("Нет товарных строк");
  let footer = doc.querySelector('#Table5 tr[id="t1"]');
  if (!footer) throw Error("Нет итоговой строки");
  let f = [...footer.cells].map((t) => t.textContent),
    total = rows.reduce((a, r) => a + r.money, 0);
  if (
    Math.abs(total - num(f[5])) > 0.05 ||
    rows.reduce((a, r) => a + r.qty, 0) !== num(f[1])
  )
    throw Error("Итоги не совпадают");
  return { date, rows, total };
}
async function monoLoad(html) {
  try {
    let year = prompt("Год отчёта Monolit", String(new Date().getFullYear()));
    if (year === null) return;
    if (!/^\d{4}$/.test(year)) throw Error("Введите год четырьмя цифрами");
    let report = monoParse(html, year);
    s.monolit ??= {};
    const previousReport = s.monolit[report.date];
    if (previousReport && contentSame(previousReport, report)) return go(2);
    if (previousReport && !confirm("Заменить отчёт за " + report.date + "?"))
      return;
    let previous = s;
    const undo=importUndoState();
    s = {
      lastImport:undo,
      ...s,
      monolit: { ...s.monolit, [report.date]: report },
      monoIncluded: { ...s.monoIncluded, [report.date]: false },
      shipmentStatus: { ...s.shipmentStatus, [report.date]: "unknown" },
    };
    const month = report.date.slice(0, 7);
    if (month !== s.activeMonth && s.monthArchives?.[month])
      s = {
        ...s,
        monthArchives: {
          ...s.monthArchives,
          [month]: {
            ...s.monthArchives[month],
            monolit: {
              ...s.monthArchives[month].monolit,
              [report.date]: report,
            },
          },
        },
      };
    if (!save()) {
      s = previous;
      throw Error("Отчёт не сохранён");
    }
    go(2);
  } catch (e) {
    alert(e.message);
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
function forecastControls() {
  const p = s.forecastPrefs || {};
  return (
    '<section><h3>Уточнение прогноза</h3><label>Дней от заявки до отгрузки</label><input type="number" min="0" max="7" value="' +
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
function forecastPending(cat, d, period) {
  const p = s.forecastPrefs || {};
  return Object.values(s.monolit || {})
    .filter(
      (r) =>
        !s.monoIncluded?.[r.date] &&
        monoDay(r.date, p.ship ?? 1).slice(5, 7) +
          "." +
          monoDay(r.date, p.ship ?? 1).slice(0, 4) ===
          period &&
        monoDay(r.date, (p.ship ?? 1) + (p.lag ?? 1)) < d,
    )
    .flatMap((r) => r.rows)
    .filter((r) => r.cat === cat)
    .reduce((a, r) => a + r.lit, 0);
}


function kpiGoalSelect(cat,v){
 const n=Number(v);if(![90,100,120].includes(n))return;
 if(commitState({...s,monthGoals:{...s.monthGoals,[cat]:n}}))render();
}
function kpiProjectionUI(){
 const p=kpiProjection(s,new Date().toLocaleDateString("sv-SE"),routeRows);
 if(!p)return '<section><h3>Прогноз закрытия месяца</h3><p>Загрузите детализацию текущего месяца и подтвердите дату.</p><button onclick="go(2)">Отчёты Monolit и дата</button></section>';
 const pc=v=>v===null?"Недостаточно данных":fmt(v)+"%";
 return '<section><h3>Прогноз закрытия месяца</h3><small>Завтра: '+esc(p.tomorrow)+' · дней для новых заявок по маршруту: '+p.days+'</small>'+p.items.map(x=>{
 const buttons=[90,100,120].map(v=>'<button class="'+(x.goal===v?'selected':'')+'" onclick="kpiGoalSelect(\''+x.cat+'\','+v+')">'+v+'%</button>').join("");
 return '<div class="task forecast-card"><b>'+x.cat+'</b><label>Цель выполнения</label><div class="stockchips">'+buttons+'</div><div class="grid"><div><small>Сейчас</small><h3>'+pc(x.now)+'</h3></div><div><small>После вывоза завтра</small><h3>'+pc(x.next)+'</h3></div></div><p>Факт: '+fmt(x.fact)+' л · завтра: +'+fmt(x.tomorrowLit)+' л · ожидаемые заявки: '+fmt(x.pending)+' л</p><small>Прогноз на конец месяца</small><h2>'+pc(x.end)+'</h2>'+(x.end===null?'<p>Нужно минимум 3 дня статистики.</p>':'<details><summary>Сценарии закрытия</summary><p>Пессимистичный: '+pc(x.low)+' · реалистичный: '+pc(x.end)+' · оптимистичный: '+pc(x.high)+'</p></details><p>'+(x.end>=x.goal?'Запас: ':'До цели по прогнозу: ')+fmt(Math.abs(x.end-x.goal))+' п.п.</p>')+'<p>До цели: '+fmt(x.left)+' л · необходимо в день: '+(x.need===null?'нет дней по маршруту':fmt(x.need)+' л')+'</p><small>Текущий темп: '+(x.rate===null?'нет данных':fmt(x.rate)+' л/день')+' · старые неподтверждённые отчёты исключены: '+fmt(x.uncertain)+' л</small></details></div>';
 }).join("")+'<small>При полном вывозе. Сценарии: темп ±20%. Проверьте дату и отметки включения в факт в истории Monolit.</small><p><button onclick="go(2)">Импорт и история Monolit</button></p></section>';
}

function monoForecast() {
  let d = s.forecastDate,
    k = s.detail?.kpi || [],
    period = s.detail?.period;
  if (
    !d ||
    !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
    !period ||
    d.slice(5, 7) + "." + d.slice(0, 4) !== period
  )
    return [];
  return k
    .filter((x) => x.plan > 0)
    .map((x) => {
      let cat = /flash/i.test(x.name)
          ? "Flash"
          : /lipton/i.test(x.name)
            ? "Lipton"
            : /csd/i.test(x.name)
              ? "CSD"
              : "BEER",
        goal = goalFor(cat),
        add = (n) =>
          Object.values(s.monolit || {})
            .filter((r) => {
              let ship = monoDay(r.date, s.forecastPrefs?.ship ?? 1),
                expected = monoDay(ship, s.forecastPrefs?.lag ?? 0);
              return (
                !s.monoIncluded?.[r.date] &&
                ["notIncluded", "shippedNotIncluded"].includes(
                  s.shipmentStatus?.[r.date],
                ) &&
                r.date >= monoDay(d, -(s.forecastPrefs?.ship ?? 1)) &&
                expected >= d &&
                expected < monoDay(d, n) &&
                ship.slice(5, 7) + "." + ship.slice(0, 4) === period
              );
            })
            .flatMap((r) => r.rows)
            .filter((r) => r.cat === cat)
            .reduce((a, r) => a + r.lit, 0),
        a = (x.fact / x.plan) * 100,
        b = ((x.fact + add(1)) / x.plan) * 100,
        c = ((x.fact + add(2)) / x.plan) * 100,
        left = Math.max(0, (x.plan * goal) / 100 - x.fact - add(2));
      return {
        cat,
        goal,
        a,
        b,
        c,
        left,
        plan: x.plan,
        uncertain: forecastPending(cat, d, period),
      };
    });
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
function monoUI() {
  let f = [],
    d = s.forecastDate || "",
    reports = Object.values(s.monolit || {}).sort((a, b) =>
      b.date.localeCompare(a.date),
    );
  return (
    '<div class="pagehead">Продажи и прогноз</div><section><h3>Monolit · ежедневные отчёты</h3><input type="file" accept=".pdf,.txt,.xlsx,.xls,.html,.htm" onchange="if(this.files[0])importSelected(this.files[0])"><button onclick="contextualClipboard()">Из буфера WhatsApp</button><textarea id="shortcutpaste" placeholder="Вставьте Base64 или HTML" onpaste="contextualPaste(event)"></textarea><button onclick="importShortcut(true)">Обработать</button><p id="shortcutstatus"></p><label>Дата утренней детализации (подтвердите после загрузки KPI)</label><input type="date" value="' +
    esc(d) +
    '" onchange="s.forecastDate=this.value;save();render()"><small>Период KPI: ' +
    esc(s.detail?.period || "не загружен") +
    ". Условный сценарий: отгрузка +1 день, детализация +2 дня. Это допущение прогноза, а не подтверждённое правило KPI. Sell-in включён в объём Monolit.</small>" +
    (d &&
    s.detail?.period &&
    d.slice(5, 7) + "." + d.slice(0, 4) !== s.detail.period
      ? '<p role="status">Дата детализации не совпадает с периодом KPI. Выберите дату из месяца отчёта.</p>'
      : "") +
    "</section>" +
    (f.length
      ? "<section><h3>Динамика · " +
        esc(d) +
        " → " +
        monoDay(d, 2) +
        "</h3>" +
        [monoDay(d, -1), d]
          .map(
            (day) =>
              "<small>" +
              day +
              ": " +
              (s.monolit?.[day] ? "отчёт загружен" : "нет отчёта") +
              "</small><br>",
          )
          .join("") +
        f
          .map(
            (x, i) =>
              '<div class="task"><b>' +
              x.cat +
              " · цель " +
              x.goal +
              "%</b>" +
              [x.a, x.b, x.c]
                .map(
                  (v, j) =>
                    '<div style="display:flex;gap:8px;align-items:center"><div style="flex:1"><div style="height:12px;border-radius:5px;background:' +
                    ["#94a3b8", "#5293df", "#20a875"][j] +
                    ";width:" +
                    Math.min(100, Math.max(0, (v / Math.max(170, x.c)) * 100)) +
                    '%"></div></div><small>' +
                    fmt(v) +
                    "%</small></div>",
                )
                .join("") +
              "<h2>" +
              fmt(x.c) +
              "%</h2><small>Прирост " +
              fmt(x.c - x.a) +
              " п.п. · Старые неподтверждённые отчёты: " +
              fmt(x.uncertain) +
              " л (не включены) · Осталось " +
              fmt(x.left) +
              " л / " +
              Math.ceil(x.left / 10.32) +
              ' уп.</small><label>Дополнительные упаковки 24 × 0,43 л</label><input type="number" min="0" step="1" value="' +
              Math.ceil(x.left / 10.32) +
              '" oninput="document.getElementById(\'monoSim' +
              i +
              "').textContent=(" +
              x.c +
              "+Math.max(0,Number(this.value)||0)*10.32/" +
              x.plan +
              "*100).toFixed(2)+'%'\"><b id=\"monoSim" +
              i +
              '">' +
              fmt(x.c + ((Math.ceil(x.left / 10.32) * 10.32) / x.plan) * 100) +
              "%</b></div>",
          )
          .join("") +
        "<small>Прогноз при полной отгрузке; симуляция упаковок условная.</small></section>"
      : "") +
    forecastControls() +
    "<section><h3>История Monolit</h3>" +
    reports
      .map(
        (r) =>
          "<details><summary>" +
          esc(r.date) +
          " · " +
          fmt(r.total) +
          " ₸</summary>" +
          '<label><input type="checkbox" style="width:auto" ' +
          (s.monoIncluded?.[r.date] ? "checked" : "") +
          " onchange=\"setMonoIncluded('" +
          r.date +
          "',this.checked)\"> Уже учтён в факте KPI — не добавлять в прогноз</label>" +
          ["BEER", "Flash", "CSD", "Lipton", "Прочее"]
            .map(
              (cat) =>
                "<p>" +
                cat +
                ": " +
                fmt(
                  r.rows
                    .filter((x) => x.cat === cat)
                    .reduce((a, x) => a + x.lit, 0),
                ) +
                " л</p>",
            )
            .join("") +
          "<small>Sell-in: " +
          fmt(r.rows.filter((x) => x.promo).reduce((a, x) => a + x.lit, 0)) +
          " л</small><p><button onclick=\"if(confirm('Удалить отчёт?')){delete s.monolit['" +
          r.date +
          "'];save();render()}\">Удалить</button></p></details>",
      )
      .join("") +
    "</section>"
  );
}

if (!s.weekRoute) {
  s.weekRoute = {};
  save();
}

function homeRoute() {
  delete s.routeDay;
  routeFilter = "all";
  routeQuery = "";
  save();
  go(10);
}
function homeActions() {
  let day = new Date().toLocaleDateString("sv-SE"),
    rows = routeRows(day),
    todo = rows.filter((r) => !r.status || r.status === "Не посещено"),
    notes = rows.filter((r) => routeGetNote(r)),
    tasks = s.tasks.filter((t) => !t.done),
    forecast = monoForecast(),
    fresh = s.forecastDate === day,
    period = day.slice(5, 7) + "." + day.slice(0, 4),
    valid = s.detail?.period === period,
    goals = valid
      ? fresh && forecast.length
        ? forecast
        : s.kpi
            .filter((k) => k.plan > 0)
            .map((k) => {
              let goal = goalFor(k.name);
              return {
                cat: k.name,
                goal,
                left: Math.max(0, (k.plan * goal) / 100 - k.fact),
              };
            })
      : [],
    missing = valid
      ? todo
          .map((r) => ({ r, t: routeMatch(s.detail?.shops || [], r.name) }))
          .filter((x) => x.t?.missing?.length)
      : [],
    stock = s.stockReport ? stockBase() : [],
    out = stock.filter((r) => r.qty === 0),
    flash = stock.filter((r) => r.cat === "FLASH" && r.qty > 0);
  return (
    '<section class="rthero"><h3>План действий на сегодня</h3><div class="rttop"><div><strong>' +
    todo.length +
    " из " +
    rows.length +
    ' ТТ осталось</strong><br><small>Маршрут на сегодня</small></div><button onclick="homeRoute()">Маршрут</button></div><div class="task"><b>Что продать</b><p><small>' +
    (valid
      ? fresh && forecast.length
        ? "Остаток до цели с учётом двухдневного прогноза"
        : "Остаток до цели по последней детализации, без прогноза"
      : "Загрузите детализацию текущего месяца") +
    "</small></p>" +
    goals
      .filter((x) => x.left > 0)
      .sort((a, b) => b.left - a.left)
      .map(
        (x) =>
          '<div class="stocktop"><span>' +
          esc(x.cat) +
          " · " +
          x.goal +
          "%</span><strong>" +
          fmt(x.left) +
          " л" +
          (/flash|beer/i.test(x.cat)
            ? " · " +
              (categoryUnits(x.cat, x.left, 1)?.packs ?? "—") +
              " уп. выбранного SKU"
            : "") +
          "</strong></div>",
      )
      .join("") +
    (goals.length && !goals.some((x) => x.left > 0)
      ? "<small>Все выбранные цели закрыты</small>"
      : "") +
    '<small>Упаковки рассчитаны по выбранному SKU. Это остаток до цели, не обязательный дневной объём.</small><p><button onclick="go(2)">Прогноз продаж</button></p></div><div class="task"><b>Что сделать в точках</b>' +
    notes
      .map(
        (r) =>
          '<div class="rtmemo"><small>' +
          esc(r.name) +
          "</small>" +
          esc(routeGetNote(r)) +
          "</div>",
      )
      .join("") +
    (notes.length
      ? ""
      : "<p><small>Нет постоянных заметок в сегодняшнем маршруте.</small></p>") +
    missing
      .map(
        ({ r, t }) =>
          '<div class="task"><b>' +
          esc(r.name) +
          "</b><br><small>По прошлой детализации проверить Flash: " +
          esc(t.missing.join(", ")) +
          "</small></div>",
      )
      .join("") +
    (missing.length
      ? ""
      : "<p><small>Нет подтверждённых незакрытых групп Flash в оставшихся точках.</small></p>") +
    '</div><div class="task"><b>Поручения · ' +
    tasks.length +
    "</b>" +
    tasks
      .map(
        (t) =>
          '<div class="task"><span>' +
          esc(t.name) +
          "</span><br><small>" +
          esc(t.due || "Без срока") +
          (t.due && t.due < day ? " · ПРОСРОЧЕНО" : "") +
          "</small></div>",
      )
      .join("") +
    '<p><button onclick="go(1)">Задачи</button></p></div><div class="task"><b>Перед заказом</b><p><small>' +
    (s.stockReport
      ? "По последнему складу: " + out.length + " позиций без остатка."
      : "Загрузите свежие остатки.") +
    "</small></p>" +
    out
      .slice(0, 4)
      .map(
        (r) =>
          '<div><small style="color:#ff929b">' +
          esc(r.name) +
          " · 0 шт.</small></div>",
      )
      .join("") +
    '<button onclick="go(4)">Проверить склад</button></div></section>'
  );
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
function fitMissing(group, seen, known, stock) {
  return group.items.flatMap((item) => {
    const regional = group.key === "focusBeer" && /региональн/.test(item.label);
    const have = regional
        ? 0
        : new Set(seen.filter((n) => item.re.test(n)).map(skuKey)).size,
      need = Math.max(0, item.count - have);
    if (!need) return [];
    const names = known.filter(
      (n) => item.re.test(n) && !seen.some((h) => skuKey(h) === skuKey(n)),
    );
    const candidates = stock
      .filter((r) => item.re.test(r.name))
      .sort((a, b) => b.qty - a.qty);
    return [
      {
        name:
          item.count > 1
            ? item.label + " · не хватает " + need + " SKU"
            : names[0] || item.label,
        label: item.label,
        known: names.length > 0,
        stocks: candidates.slice(0, 5),
        need,
        choices:
          item.count > 1
            ? candidates.filter(
                (r) =>
                  r.qty > 0 && !seen.some((h) => skuKey(h) === skuKey(r.name)),
              )
            : [],
      },
    ];
  });
}
function fitSet(i, k, v) {
  let r = routeRows(routeDate())[i];
  if (!r) return;
  let t = routeMatch(s.detail?.shops || [], r.name, r.address);
  fitSetKey(fitKey(r, t), k, v);
}
function fitLegacyEquipment(r) {
  let matches = Object.entries(s.fitEquipment || {}).filter(
    ([key]) =>
      !key.startsWith("shop:") &&
      routeNorm(key.split("\u001f")[0]) === routeNorm(r.name),
  );
  return matches.length === 1 ? matches[0][1] : {};
}
function fitKey(r, t) {
  return t?.id ? "shop:" + t.id : routeKey(r);
}
function fitSetKey(key, k, v) {
  if (
    !commitState({
      ...s,
      fitEquipment: {
        ...s.fitEquipment,
        [key]: { ...s.fitEquipment?.[key], [k]: v },
      },
    })
  )
    return;
  render();
  document.querySelectorAll("details[data-fit-key]").forEach((el) => {
    if (el.dataset.fitKey === key) {
      el.open = true;
      if (k === "counts") {
        const d = el.querySelector("details");
        if (d) d.open = true;
      }
    }
  });
}

function equipmentModes(eq) {
  const non = eq.non || "",
    beerDoors = eq.beer || "";
  const flashHO = eq.flash || (non === "flash" ? "yes" : "");
  const type = ["pepsi1", "pepsi2", "pepsi", "lipton"].includes(non)
    ? "pepsi"
    : non === "flex"
      ? "flex"
      : ["none", "flash"].includes(non)
        ? flashHO === "yes"
          ? "flash"
          : flashHO === "none"
            ? "none"
            : ""
        : "";
  const beer = ["1d", "2d", "yes"].includes(beerDoors) ? "yes" : beerDoors;
  return { non, beerDoors, flashHO, type, beer };
}
function fitEquipmentCount(key, k, v) {
  const eq = s.fitEquipment?.[key] || {};
  const counts = { ...(eq.counts || {}) };
  if (v === "") delete counts[k];
  else counts[k] = Math.max(0, Math.min(4, Math.floor(Number(v) || 0)));
  fitSetKey(key, "counts", counts);
}
function fitCountsUI(key, eq) {
  const counts = eq.counts || {};
  return (
    "<details><summary>Количество холодильников и состояние</summary><p><small>Не проверено — неизвестно. Нет — подтверждено отсутствие. Ремонт отдельно.</small></p>" +
    [
      ["beer1", "Пиво 1Д"],
      ["beer2", "Пиво 2Д"],
      ["pepsi1", "Pepsi 1Д"],
      ["pepsi2", "Pepsi 2Д"],
      ["flex", "Flex 400"],
      ["lipton", "Lipton"],
      ["flash", "Flash"],
      ["repair", "В ремонте"],
    ]
      .map(
        ([k, n]) =>
          "<label>" +
          n +
          '</label><select onchange="fitEquipmentCount(' +
          esc(JSON.stringify(key)) +
          ",&quot;" +
          k +
          '&quot;,this.value)">' +
          [
            ["", "Не проверено"],
            ["0", "Нет"],
            ...Array.from({ length: 4 }, (_, i) => [
              String(i + 1),
              String(i + 1) + " шт.",
            ]),
          ]
            .map(
              ([v, l]) =>
                '<option value="' +
                v +
                '" ' +
                (String(counts[k] ?? "") === v ? "selected" : "") +
                ">" +
                l +
                "</option>",
            )
            .join("") +
          "</select>",
      )
      .join("") +
    "<p><small>Количество — инвентаризация. Для правил FIT подтвердите типы в списках выше.</small></p></details>"
  );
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
function fitFacing(g, label, type, beerDoors) {
  const l = label.toLowerCase();
  if (g.key === "national") {
    if (beerDoors === "none") return "OSA";
    const n =
      beerDoors === "1d"
        ? [4, 2, 3, 4, 1, 2]
        : beerDoors === "2d"
          ? [6, 3, 4, 7, 2, 3]
          : null;
    if (!n) return "";
    const i = [
      "большая",
      "крепкое",
      "экспортное",
      "классический",
      "карлсберг",
      "хольстен",
    ].findIndex((x) => l.includes(x));
    return i < 0 ? "" : n[i] + " фейс.";
  }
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
function canonicalShelfKey(key) {
  if (String(key).startsWith("shop:")) return key;
  const [name, address = ""] = String(key).split("\u001f");
  const { t, fm } = resolveShop({ name, address });
  return fitKey({ name, address }, t || fm);
}
function fitPrevious(key, day, store) {
  let best = null;
  for (const [record, checks] of Object.entries(store || {})) {
    let pair;
    try {
      pair = JSON.parse(record);
    } catch {
      continue;
    }
    if (
      Array.isArray(pair) &&
      canonicalShelfKey(pair[0]) === key &&
      validDate(pair[1]) &&
      pair[1] < day &&
      (!best || pair[1] > best.day)
    )
      best = { day: pair[1], checks };
  }
  return best;
}
function fitSnapshot(key, day, store) {
  const exact = store?.[shelfHistoryKey(key, day)];
  if (exact !== undefined) return exact;
  const legacy = Object.entries(store || {}).find(([record]) => {
    try {
      const pair = JSON.parse(record);
      return pair[1] === day && canonicalShelfKey(pair[0]) === key;
    } catch {
      return false;
    }
  });
  return legacy?.[1] ?? fitPrevious(key, day, store)?.checks ?? {};
}
function fitCheck(key, day, sku, value) {
  if (!validDate(day) || !["yes", "no", ""].includes(value)) return;
  s.fitChecks ??= {};
  const k = shelfHistoryKey(key, day);
  const next = { ...fitSnapshot(key, day, s.fitChecks) };
  if (value === "") delete next[sku];
  else next[sku] = value;
  if (!commitState({ ...s, fitChecks: { ...s.fitChecks, [k]: next } })) return;
  render();
}
function fitCheckButtons(key, day, sku) {
  return (
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0">' +
    [
      ["yes", "✓ Есть", "#166534"],
      ["no", "✕ Нет", "#991b1b"],
    ]
      .map(
        ([v, l, bg]) =>
          '<button type="button" style="background:' +
          bg +
          ';color:white;min-height:44px" onclick="fitCheck(' +
          [key, day, sku, v].map((x) => esc(JSON.stringify(x))).join(",") +
          ')">' +
          l +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function fitCheckedRow(key, day, x) {
  return (
    '<div style="display:flex;align-items:center;gap:8px;padding:8px 0"><span style="flex:1">' +
    esc(x.name) +
    '</span><button class="secondary" type="button" onclick="fitCheck(' +
    [key, day, x.sku, ""].map((v) => esc(JSON.stringify(v))).join(",") +
    ')">Отменить</button></div>'
  );
}
function fitOrderList(key, day, order) {
  const groups = {};
  for (const row of order) (groups[row.brand] ??= []).push(row);
  return Object.entries(groups)
    .sort(([a], [b]) => a.localeCompare(b, "ru"))
    .map(
      ([brand, rows]) =>
        '<div class="order-brand"><b>' +
        esc(brand) +
        "</b>" +
        rows
          .map(
            (row) =>
              '<div class="order-row"><span>' +
              esc(compactProduct(row.name)) +
              '</span><button type="button" aria-label="Вернуть в проверку" onclick="fitCheck(' +
              [key, day, row.sku, ""]
                .map((v) => esc(JSON.stringify(v)))
                .join(",") +
              ')">↶</button></div>',
          )
          .join("") +
        "</div>",
    )
    .join("");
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
function fitOrderBrand(name) {
  return (
    [
      /большая кружка/i,
      /жатецкий|zatecky/i,
      /carlsberg|карлсберг/i,
      /holsten|хольстен/i,
      /garage/i,
      /somersby/i,
      /1664|кроненбург/i,
      /pepsi/i,
      /7up/i,
      /mirinda/i,
      /lipton/i,
      /flash/i,
    ]
      .map((re, i) =>
        re.test(name)
          ? [
              "Большая Кружка",
              "Жатецкий Гусь",
              "Carlsberg",
              "Holsten",
              "Garage",
              "Somersby",
              "1664 Blanc",
              "Pepsi",
              "7UP",
              "Mirinda",
              "Lipton",
              "Flash",
            ][i]
          : null,
      )
      .find(Boolean) || "Другие"
  );
}
function fitAdvice(r, t, fm, i) {
  if (!t && fm)
    t =
      (s.detail?.shops || []).find(
        (x) => normalizeId(x.id) === normalizeId(fm.id),
      ) || null;
  const key = fitKey(r, t || fm),
    eq =
      s.fitEquipment?.[key] ||
      s.fitEquipment?.[routeKey(r)] ||
      fitLegacyEquipment(r),
    { non, beerDoors, flashHO, type, beer } = equipmentModes(eq),
    day = i === null ? new Date().toLocaleDateString("sv-SE") : routeDate(),
    valid = s.detail?.period === day.slice(5, 7) + "." + day.slice(0, 4);
  const select = (field, options, value) =>
    "<label>" +
    { non: "ХО NonAlco", beer: "Пивное ХО", flash: "Отдельное ХО Flash" }[
      field
    ] +
    '</label><select onchange="fitSetKey(' +
    esc(JSON.stringify(key)) +
    ",&quot;" +
    field +
    '&quot;,this.value)">' +
    options
      .map(
        ([v, text]) =>
          '<option value="' +
          v +
          '" ' +
          (v === value ? "selected" : "") +
          ">" +
          text +
          "</option>",
      )
      .join("") +
    "</select>";
  const equipment =
    '<details data-panel="equipment"><summary>Настроить оборудование</summary>' +
    select(
      "non",
      [
        ["", "Не определено"],
        ["pepsi1", "Pepsi 1Д"],
        ["flex", "Flex 400"],
        ["pepsi2", "Pepsi 2Д"],
        ["lipton", "Lipton"],
        ["pepsi", "Pepsi / Lipton (уточнить)"],
        ["none", "Нет Pepsi / Lipton"],
      ],
      non === "flash" ? "none" : non,
    ) +
    select(
      "beer",
      [
        ["", "Не определено"],
        ["1d", "Пиво 1Д"],
        ["2d", "Пиво 2Д"],
        ["yes", "Есть (уточнить двери)"],
        ["none", "Нет"],
      ],
      beerDoors,
    ) +
    select(
      "flash",
      [
        ["", "Не определено"],
        ["yes", "Есть"],
        ["none", "Нет"],
      ],
      flashHO,
    ) +
    fitCountsUI(key, eq) +
    "</details>";
  let header =
    '<details data-fit-key="' +
    esc(key) +
    '" open><summary>FIT · рекомендации Urban</summary><small>Матрица: ' +
    esc(matrixText(t, fm)) +
    "</small>";
  if (!t && !fm) {
    const opts = [
      ...new Map(
        [...(s.detail?.shops || []), ...(s.detail?.fit || [])]
          .filter((x) => x.id)
          .map((x) => [normalizeId(x.id), x]),
      ).values(),
    ];
    header +=
      '<p>Точка не сопоставлена. Выберите строку отчёта:</p><select aria-label="Сопоставить точку" onchange="fitLink(' +
      esc(JSON.stringify(r.name)) +
      "," +
      esc(JSON.stringify(r.address || "")) +
      ',this.value)"><option value="">Выберите ТТ</option>' +
      opts
        .map(
          (x) =>
            '<option value="' +
            esc(normalizeId(x.id)) +
            '">' +
            esc(x.name) +
            "</option>",
        )
        .join("") +
      "</select>";
  }
  if (!valid)
    return (
      header +
      "<p>Нужна детализация за месяц выбранной даты.</p>" +
      equipment +
      "</details>"
    );
  const groups = fitRules(type, beer);
  for (const g of groups)
    if (g.key === "focusBeer") {
      if (beerDoors === "1d") g.items = g.items.slice(0, 9);
      else if (beerDoors === "2d")
        g.items.push({
          label: "Somersby Strawberry-Kiwi 0,43 л",
          re: /somersby.*strawberry.*kiwi/i,
          brand: "Somersby",
          flavor: "strawberry kiwi",
          volume: 0.43,
          count: 1,
        });
    }
  const model = fitModel(key, day, groups),
    previous = fitPrevious(key, day, s.fitChecks);
  let h =
    '<section data-order-key="' +
    esc(key) +
    '"><h3>Рекомендации к заказу · ' +
    model.order.length +
    "</h3>" +
    (model.order.length
      ? fitOrderList(key, day, model.order)
      : "<small>Отметьте отсутствующие товары в проверке.</small>") +
    (model.blocked.length
      ? '<details data-panel="blocked"><summary>Отсутствуют · требуют уточнения (' +
        model.blocked.length +
        ")</summary>" +
        model.blocked
          .map((x) =>
            fitCheckedRow(key, day, { ...x, name: x.name + " · " + x.reason }),
          )
          .join("") +
        "</details>"
      : "") +
    (model.present.length
      ? '<details data-panel="present"><summary>Есть в точке (' +
        model.present.length +
        ")</summary>" +
        model.present.map((x) => fitCheckedRow(key, day, x)).join("") +
        "</details>"
      : "") +
    "</section>";
  const diotIndex = fm?.criterionHeaders?.findIndex((x) =>
    /DIOT/i.test(x || ""),
  );
  if (diotIndex >= 0)
    h +=
      "<section><h3>DIOT · по детализации</h3><p>" +
      routeFitValue(fm.criteria?.[diotIndex]) +
      "</p><small>Проверьте применимость и условия DIOT в разделе разливного пива ниже.</small></section>";
  h +=
    header +
    "<p><small>URBAN · Жезказган. SKU и баллы из детализации — история, наличие проверяется во время визита.</small></p>";
  if (previous && !s.fitChecks?.[shelfHistoryKey(key, day)])
    h +=
      "<p><small>Последние отметки с " +
      esc(previous.day) +
      " перенесены для повторной проверки.</small></p>";
  if (!t)
    h +=
      "<p><small>Точка найдена в FIT, но Sheet4 не содержит для неё матрицу и историю SKU. Оборудование задаётся вручную.</small></p>";
  for (const group of groups) {
    const score = fm?.criteria ? fitCriterion(fm, group) : null,
      rows = model.pending.filter((x) => x.group === group.key);
    h +=
      '<div class="task"><b>' +
      esc(group.label) +
      "</b><br><small>Вес критерия: " +
      group.max +
      "%" +
      (score == null
        ? ""
        : " · предыдущая оценка: " + fmt(score * 100) + " п.п.") +
      "</small>";
    if (group.key === "focusBeer")
      h +=
        "<p><small>Focus: " +
        (beerDoors === "1d"
          ? "9 SKU · отклонение −3"
          : beerDoors === "2d"
            ? "11 SKU"
            : "уточните число дверей") +
        ". Вкусы Жезказгана подтверждены.</small></p>";
    if (group.items.some((x) => x.count > 1))
      h +=
        "<p><small>Два SKU на выбор; для дополнительных вкусов Flash — два разных актуальных вкуса.</small></p>";
    h +=
      rows
        .map(
          (row) =>
            '<div class="shelf-row" data-shelf-sku="' +
            esc(row.sku) +
            '"><b>' +
            esc(row.name) +
            "</b>" +
            (row.unconfirmed
              ? "<small> · обязательность объёмов пока не подтверждена</small>"
              : "") +
            (fitFacing(group, row.name, type, beerDoors)
              ? "<small> · " +
                esc(fitFacing(group, row.name, type, beerDoors)) +
                "</small>"
              : "") +
            fitCheckButtons(key, day, row.sku) +
            "</div>",
        )
        .join("") +
      (rows.length
        ? ""
        : "<p><small>Все позиции проверены. Изменить отметки можно выше.</small></p>") +
      "</div>";
  }
  if (!type || !beer)
    h +=
      "<p><small>Выберите типы ХО: неизвестное оборудование не считается отсутствующим.</small></p>";
  if (beer === "yes")
    h +=
      "<small>Проверьте место ХО, планограмму, заполнение 80%, ценники 70% и FEFO.</small>";
  return h + diotUI(key, day, eq) + equipment + "</details>";
}


async function pricePdfLines(data){
      let lines=[];
      const pdfjs = await import(
        "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs"
      );
      pdfjs.GlobalWorkerOptions.workerSrc =
        "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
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
async function savePricePDF(lines,name){
 const rows=parsePricePDF(lines);if(!rows)throw Error("Нужен текстовый PDF в формате Прайс-лист MIX");
 if(s.priceBook&&!confirm("Заменить текущий прайс? Новых позиций: "+rows.length))return;
 if(!commitState({...s,priceBook:{name,rows,importedAt:new Date().toISOString()}}))return;
 go(11);
}
async function priceImport(file){try{await savePricePDF(await pricePdfLines(await checkedBytes(file)),file.name);}catch(e){alert(e.message);}}
function priceBookUI(){
 return '<section><h3>Прайс</h3><small>'+esc(s.priceBook?.name||"Прайс не загружен")+' · '+(s.priceBook?.rows?.length||0)+' позиций</small><details><summary>Обновить прайс PDF</summary><input type="file" accept=".pdf" onchange="if(this.files[0])priceImport(this.files[0])"></details><label>Поиск товара</label><input placeholder="Название или объём" oninput="priceBookSearch(this.value)"><div id="priceBookResults" style="max-height:300px;overflow:auto"></div></section>';
}
function priceBookSearch(q){
 const el=$("priceBookResults");if(!el)return;
 const query=q.trim().toLowerCase().replace(/,/g,".");
 el.innerHTML=(s.priceBook?.rows||[]).map((r,i)=>({r,i})).filter(({r})=>query.split(/\s+/).every(w=>(r.name+" "+(r.volume??"")).toLowerCase().replace(/,/g,".").includes(w))).slice(0,30).map(({r,i})=>'<div class="task"><b>'+esc(r.name)+' '+esc(r.volume??"")+'</b><small> · '+fmt(r.price)+' ₸'+(r.pack?' · '+r.pack+' шт./уп.':'')+'</small><button onclick="priceBookAdd('+i+')">+ Добавить</button></div>').join("")||"<small>Нет товаров</small>";
}
function priceBookAdd(i){
 const r=s.priceBook?.rows[i];if(!r)return;
 const item={name:r.name+" "+(r.volume??"")+(r.multi?" (комплект)":""),price:String(r.price),qty:"1",pack:r.multi||!r.pack?"":String(r.pack),mode:"unit",multi:r.multi,unknownPack:!r.pack||r.multi};
 if(priceCalcRows.length===1&&!priceCalcRows[0].name&&!priceCalcRows[0].price)priceCalcRows[0]=item;else priceCalcRows.push(item);
 priceCalcRefresh();
}
let fitGuideDoors="1d",fitGuideType="pepsi",fitGuideSection="beer";

async function fitPhotosImport(file){
 try{
 if(file.size>2000000)throw Error("Слишком большой файл фотографий");
 const p=JSON.parse(await file.text());
 if(p.type!=="mix-fit-photos-v1"||!p.images||Object.keys(p.images).length!==21||!Object.values(p.images).every(v=>typeof v==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)))throw Error("Некорректный комплект FIT");
 if(commitState({...s,fitGuidePhotos:p.images}))render();
 }catch(e){alert(e.message);}
}
const FIT_BUILTIN_PHOTOS = {"Большая Кружка Мягкое":"data:image/jpeg;base64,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","Жатецкий Гусь экспортное":"data:image/jpeg;base64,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","Жатецкий Гусь крепкое":"data:image/jpeg;base64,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","Жатецкий Гусь классический":"data:image/jpeg;base64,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","Carlsberg банка":"data:image/jpeg;base64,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","Holsten Light банка":"data:image/jpeg;base64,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","Carlsberg бутылка":"data:image/jpeg;base64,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","Holsten Light бутылка":"data:image/jpeg;base64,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","1664 Blanc бутылка":"data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAC+AFkDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD7LooooAKKKKAGSyxxAl3C461TuNa0i3bbPqdnGfRplH9ah1G2s7i6aSW3ilkQbMuobHfAz061japaWnlkC1gx6eWKegHQ2eraZeSGO1vreZvRHBz/AI1dry/SbGwt9dguEs7aJ1lU70jCsOfUc16hSAKKKKACiiigAooooAKKKCQASTgDrQBkahZwz3EkkjzknAAEzKBj0CkVz2raLpzqSyXJPr9smz/6FVbVdaubfX763a8EFpHLaqm/aFUF0LnceeQ2Dn8K5DxD4suv+FqfYYLqU6OlqbT92mYWuHiMquZOmcAKBnuatQYm0aaaRaW98slu95G6nIP2uR/0ZiK9ZtJBNbRSjo6A/pXyp4M8U+LL97ax1PURbXMMlmstw8askyPHM4YccBwqhvQg4r6h8PyCbRrWQMGBjGCDkUpRcXqCdy9RRRUjCiiigAooooAKbM22J2KlsDoO9OrB+IGsSaD4P1HU4V3TRRERDGfmPAP4Zz+FKTsrs0pU5VZxhHdu33j57K0zKwtLbdMQZSYgd5AwM+vQdazb+NvLZF+zqgGVXy+A3Y1xHhH4hXxitrbW4nuvMHM8MeXHuVHUfSuq1TWNOiTLTsARn/Vsf6VFOtGqrxOjG4Ctgp8lVHN6vp0dy7Q3VrYT277QyPADkA5H5HpXo3g9lOiIq4ARiuB29q+evih8WLLRbsabokIvr4j55JFKxRf1Y/TivRv2c/FN94h0a+i1FleaJklDqoUEMCMYHpt/Wkq0XPk6lzy3EQwyxMlaL2PV6KKK1OAKKKKACiiigAqhriwS2T21xCJkmUqUYZDZGMfrV+qmoyLFG00uBFEhkJz6Dn9KLX0C7WqObtdJ0fw3pDmKOK0RF/eTHk/meT6AVFeIstp9oe4uoo9u4l38vA9Tnp+NcpokM+oC+1TVNVuIbPSYnmJ3Z/fyKZC+WyPkUqo/GuE06/174n6zonhnWZ7mzsNO0+PVdSMahWv2dyIUcYwF2gMRjkmrVJJadB1K0qkuabu2dRqGm6B4rspJbuKPVbVyRFPJBtOM8lHwCR/tDiur+D2j2Xh+NtPslYIyE5bktz3PevKtN8fQwal4msZr+K6t7fVjZ6MJplQy4VfMTcescbH7xzgccmu3+AWrXOqWo1G8u4rmS5vLgK0R+QIGKqFHZcKCM+tKVOzvYarT5fZ307HstFFFSSFFFFABRRRQAVkeI0S6sZ7KaY28U48lpccjdjpn16fWtevMvjLq+LSy0yJ/muLh2kx/djOP5/yqKlT2cXI6sFhXi68aK6nSX/hvTZo7iKXzmtbiRJJ7YEeXKUAADcZI+VcjODjmsrxDoGmXN9LqUa3lneTWn2OaW0yjSQg5CHjjGTgjBGeDXL/Dy98Uanqjxrqsg022X94HUMST0AJGfeuk1vT9bkyYdcuYlz0VIf6xk06VV1I8yDHYN4Os6Umm/I47U/B/heSweztNDs7ZxatbxTGzUvEpBGQWHJBJPueTVv4bWml+Hrax0TS5o3/s1I42+YF8er47nmvPvjvp/i+y8NnULLxLqHkRHF3ErhdyHjPygdK5P9nLVWt/FT20szEXkRVmY5JYcgk/gazqYnlqKm+p2YbKJV8HPFxkrR6df6sfatFR2riW2ilU5DoGB9cipK2PJCiiigAooooAK+d/FqapeaymuXJElhcGdbV1OQMTPkH0Ne7+J77+zPDmpajkD7NayS5Jx91Sa+QP2WviFfyN4q0bW4xqOiRu15BFJyYZnc8Keyk8kevNE8K8RSaR2ZfmX9n4hVLXVmvvPonRZNK8FeD47nWb2G08wedKzH5mJ6ADqcDA4rmbn4x+EJ5zBb/2hMM43iAKD+Zrxbx/r1/reoz3+ozmSRjhVz8sa9lUdhXI6ddbbg4PevpcuyOjKlepc+XzXO67rSnHr3Ppu8vdJ8TaXcWqOJIriMo8bjBII9K+fvAnh/VLD4nTaFaBvOs5yfMPRUByGJ+mK6vRtVIsgQ5VgOoOKraz48e1EdraWkcN/dyCO7vVADyRjgDPXOOK48x4ed4zovRd+h18PcXTpRq0K8dZKyts36eh9V/D+8+3eCtJud24m2VSfUr8p/lW7Xm/7PF4bjwJNaMxJs7+aIeykh1H5NXpFeO1Z2PQWqCiiikMKKKKAPPv2jdSGlfBPxRdb9jGzMSnPdyF/rXyB+zRCy+F/Eeotn97NHED64BJ/nX0x+2lOYfgHqwB/wBZNEh/Mn+lfPnwEiEPwYaUD5pr6Qk/RVFehhPg+Zy11fUp+J58Kwz61y1lcEXBIPetTxZK3mON1c/p3M+a+zwC9w+VzB3Z3emXT+SQDWJ4kdhPDL/dkBrc0CDzIuRWZ4wgEcR46EYrea5otHn0ny1Uz6e/Zou1ZNbtQeHFtdAe7IUY/wDjgr2Wvn79l6Zm1yVM8Po6E/8AAZcD/wBCr6Br86rK02j9Bpu8UwooorIsKKKKAPFv204JJ/gPqKxqWxcwk47DJH9a8D+COP8AhS0aAgsl7MGA7cCvqj9oWCK4+DHidJgCFsy4z/eBBH6ivjz9ndTdeGfEq+a6xLPEVXsDhsn8q9HCW5PmcmIbvYoeK1PmtWNpMEjzDGBzW14mjFvcsXO4VR0e+tUmBY96+ywTXsz5TH/Eeg+GdLuGhByv51j/ABBsJreLLsOTXS+H/Fml28GGjOcdjXLfEDX7XUriJEVwrOB96t5Nq7aPJourKurrQ9y/ZbRv7flODhNGUMfQtNx/6Ca+ha8X/ZhtIoF1+RAScWiBj/d8onH5k17RX51Xd6jZ+kUlaCQUUUVkaBRRRQBwf7QX/JGvE3/Xmf5ivjH9n27ay8I+JJREHU3cKsS+0KCG56H6Aep7V9n/ALQIz8GvE/8A15H+Yr4Y+Et4bfwbr9sv+suL2FEHqSCo/Vwfwr0MErpo5MS7Iv8AiyczR+dt2hxkD2rkbaXEp55rqvHWIFaNeAq7RXEQSYbOa+pwlS0UfPYunc6yyuiF61narOt7fx2odlTeFkdeoz2Hv/KqX2mQ7IICfNk4B9B60pntrC8tlMRuMSKvLkDJPJ9z9a6sXVvSfKcmFopVIuR9u/syRxw2WtwxLtjj+yKq+gENexV5B+zTg2mvkf8APW2H/kEV6/X5/V+Nn2sPhQUUUVBQUUUUAcN8fhn4N+J/+vFv5ivhf4LWPnSXDP8Ac+1+YR/1zQ4/8edfyr7n+P8AIkfwb8Ts7BR9iYZJxySK+Jvgrvex1u7STEds+wKq53bxk89vuiu7CS5UzmxEblL4hzAzuoNcNFIM9a6LxzO7SSNjmvP5L2dHIAr2qeIUIo850Od3Oot5tjtJnkrhTTI5Fm1ezVjgLKHP4Gsa21NGg8q6hl3KcpJERkexB4IotbstqcHkRuAZBlnOWNXVxalDlRnSwbhPmZ+gv7Lcvm6Zr7dvtEA/8givZq8N/ZEdv7C16KUbZftML7T12mIYP6Gvcq+XqfEz3IfCgoooqCgooooA8f8A2xJJk+BGrrA21pJYUJ9t2f6V8y/s+2kem/C3ULqWVPOvr5sqT0CLgfzNfUn7WVpLd/A3W/K58kxSsP8AZDjP86+Tfhk6v8LmQEbkvZAwz04FduGV4nPWZznxFW3bzHVkDc9BXk9xJIJTg969F8XwSOXCrn8a4d9PvHkO2JTz/eFeg4SaOenOKepRWSY/xGr+nSiK4imJO5WBq7ZeHNXuSBDaox/66CpNR8O6xYKrXNmIxn++KuNColdpilXpt2TR9s/sj6ymqaxqawsxVdMt/M92DuAfyNfRdfKn7BEck0viW9Kny44beDPuS5/pX1XXiVlabR3U/hQUUUVkWFFFFAGd4n0a08Q+Hr/Q78E219A0MmOoDDGR7jrXwl8RPgb8Wfh5qt4fDNjda/osz70lsV3Nj/biHII7nGPevv6irhNw2E0mflNr58VC4eLUtD1excLtKS2jg7uMnkdP8RWJF9sEgX98GI/ihOc9P5jFfrlJHHIMSRq4/wBoZqudN04tuOn2hPXPkr659PWuuONkt/zMXQXQ/Kyzh8QOF+z2t7KxGR5Vq7E9emB7fzrsfC/wn+LvjO6hgsfDOqxW8hGbq9j8iFR3O58Zx6DJ9jX6URW8EOPKgijwMDagGKkq55lUasvzM44SCd3+R578BPhpb/C/wSNFW7F7ezyefeXAXaGfAGFHXaMcZ969Coorz276s61oFFFFID//2Q==","Garage Black Cherry бутылка":"data:image/jpeg;base64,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","1664 Blanc банка":"data:image/jpeg;base64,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","Holsten Premium банка":"data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAC+AFkDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD7LooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKZPNFBE0s8qRRqMsznAA9yajgvbSeNZILiOVG+6yNkH8RQBPRVee9tYFLSzKgHc1h6r498G6UCdS8R6fagdTJJjFAHSUVz+h+NvCWuLu0jxDp18P+mMwath760Rdz3Ear6scCgCxRTYpI5YxJE6yIwyGU5B/GnUAFFFFABRRRQB49+1f4stNA+Gc+ltdiHUNWdYbYBiGCghnfjnAAx+NeAeGdT8GWN2Xi8da7M6gkoGdV6dFBBABOf0r6T+JXgzS/E3iFLzWLawuTBGIrfz7PzTGp5OMtt5J9KNI+GPhWzizDptghPOU022X/ANpmsZwlJnFVo1J1OZbHzX4r8QfDt7rzrzUtav4wgV0SaQbmySWGAOMADHqfavO72++Fc2oqrW2r/ZGtTud5JWZZs9MZ54z7V9p674Zs7C2Z7K5e3PP3LS0H/tGvJfFmoaxYSMINcuAo/vWlpj/0TUuk2Cw879DxDw3d/DIX4NpcatYOCxXZcPt6kr1HoAD9a6TWNR8M3MnmWnjPWzdIgEUcczpGxCjOQB0LZ/DHSu08G6nf6/qUa3eqpdW7ng/2fZkMM+phr11/hp4Zv7PzJbKyL4zubTLU/wAoxS9lIieGqN6WN79nXX7LWfhxZWsNz5t3p4MN0GYlg2SQxz6ivSK80+Enhu10DWL/AOyLaKrxhGENoIScHIztbBxz2716XW8b21O2mmopS3CiiiqLCiiigDlvEvF/+I/pWhbn9wPpWd4o4vx9R/SqfifxPY+GrC3kvVf9+2xG6IG7Bm7ZPA/+saAMn4s69ZeG/C9xqt8WMcYwqKMtIxOAoH1P4V8x+N9QbVLY+IPEUw0/RmQNBp3JdhnhpcDJP+wOB3zXpvj7x1pnxF8I6h4fskggv5AVgeSVgiyq2fLc4DJuCkAj5TyM181eJPEerSfE8ajq2g3Ed7AotzYh2k2koAT5h+Xb3AHrSuB7F8K57a51K2ns3R7eQAxsnQjtivpzThjT/wDgNfIXwD0fUtD8V3FndXsb2bStJbw5+Zctk4HYDPT1r6/sv+Qfgf3aYC+Cf+QrefQV19cj4K/5Cl7z6V11ABRRRQAUUUUAcn4udI7vfI4RVwSScAVifEfSW8U/D+5tNLP2m4R45YPKZTllIyMk4+6T+dbPi9Uku/LkUMrYBBHBri/GNvq+oW9xp2li7tZVuEtdMiguTao7eWJJJmcAkgD5RwRntmgD5+8Vab/ZfxF1R9Du7RbOCxnsryFJws6PHbnO5Tgt+8TO5cj9a3PG/hGPTW1+WBrsafa6BFd24OoszC4YDcSu/djnoeKz7n4SfEOPxjLrGr2VuY3aX7RM12rNIJEZGYY6ths9Bk0niPU9dvta1V7/AERbZ77SItMmm3nyIwjYLqepO1Rheuc54FeZjIvnTtvp+Z9lw1XUaE1zqNm27tLT3fNdn3/E8503xzfv8RIvCdvcLpEs91HZrqqjzJIgcDgHoSdoznivpn4BeKtamsNc0HxffSS3Wlzssd1cLtLoDhgW9QcHnnDV8hah4c1lfiLHrcFmMtqUbwbz+6l+ddi7h90nAGGx16191+ARpWuaRc65JoC6dqdwzW2owyYLh4zghscN2wfTFehBWikfJ4ianVlJbNs6bwDPBc315NbypLGejIcg12Nch4Gijhv7uOJFROyqMAV19WYhRRRQAUUUUAcZ4pfOrtGM5BU/pVmbTFu7zS78yPHJYu7AAffV0KlT+h/CvHv2r9TvNPS0ksZLwSrq1kDHaSlJJVJ5QHI+8OOa5L4T+INb8QWlnod9quqxwSPqVy7i6YS7o0Plpuz0U9hxmlclM998ZZFjkD1r578eKPtDnaM+uKZZeLNa17x14Ilv9SvI4rrS5Xu4lmZYpni85RIV6c7AT714541vtafxvqVjruoajZyX16w03ULectZtF0WMKOPxznPWi47no/h3TLvVZHtLGSKO63xyQtKpKb0kVwDjsSuM19KaDoUsV0uvNNc2VxcQf6dYxy77eSTaBv5H3hjGRjI618NfDq01a58S+JYY/EepxHRYXljInb94FVsg49eDntivYNLl8Uaj8C7jWdM1jXP7cZkSBWu2YzlXLeZGM9MAoR3IouFz6i8HN/xNrlP9nP611teHfssa7J4h0JdWmEiy3qyzyI7ltjF/mAz0Gc4HavcaE7ggooopjCiiigDwL466dY6z4s+yXwlZLeaC4j8uQqRIgyvTt3xS+HPCPhS00SKwtZ7mzdJZpklS6/fKJlxJyc/Kw7dO4NM+NlyIvGd78wH7uIck46Zx7+uPxHSrmhtevCSrC0jZCskpGZJWIIx2G4BSvoO1ctSrKOxeAowr1ZxnKyWv9f8ADGR48+HnhK7t7KRJdQs2s7E2FsLa42hYirZUcHO4M2T3ya8V8T+EdCsrm3S3vL+W1tbj7RDaSz7ohKSTuAxn14zivZvEs+pwQW4vb9NqRt5kahQVKmQjB/A5PoPSvGdcuCkiz3s+wcExRsuEwzMQPYKAo9eTUPEvZQZ6cMqpy1eIgl6j/h14d0yHxBqMxa5U61E0dwfM+8rEg7fQ8mvX7fw14Y8J6HDdx3N5ax2xjEMk14xjjKuWUegXcSTnua8l8K6iW1KMW9xHGYyPuZxkBvQdN5A+g967zxj/AGLc2k2ivdPKbu0cxlmZ2UYwrY7kbCSvf8aX1ibduUyxeBw1GEn9YTdnZLX5XOz/AGbNSsrvxNfW+g2+3RkhmkWc52zStKC3lg/wZLc/TFe+18/fs13FpH4svtLjmV7i2ssSJGgCIAyjGRxn27dO1fQNddPVHkUG3C7CiiirNgooooA+av2hLxbTxtfySSPEiRQ5ZRub7pIwPwyPdcdCaPCGtQXukLHZyrCAoKg5OAemD0JUY9/lrS+K2kQa18Vbq2nWZdixupjyct5RxngjGQODU994SgsdGuHn1W/mMMMbLPMib43DhSAQBnGc9eorkdWmnLXY0p5ZUqpSj9rb77HF+NrwWmmSTJbyX8xB8uJX2gk/u1BO04BVe+PvmvAPFHipb+SYRzW6GEFphawebFjOOGcgnl8Ht6V6/wCPpZILSXywzGTzjEC3JEcTopPuTHn8a+cmtJTHOkUaxEutkfmPztuyWPpjA9ulTKW1jypOUKji+h2XgTxA0WoJckpNChzLJEpVos4AZ0J+7u28g+tet+I70adeNq1xDss/s5i82ELkSAE7w3XIwSvPJwOgr5x8Pu2m+I4DnPlTKHB6MAwyD7V9B61qtjp/hrV9Bltbj7EkTRLMMTbdwJVtvGPvEgA8e9JSuYTqXbTO2/Y4klufFuqX9xbx2YuLR/stuIlRhF5inLbR15Xk8nOa+pa+Vf2LrXSrXxDeLp+tJqLNYsQBayRsg3pnO7j04GfrX1VXTR+E7sH/AAkFFFFanUFFFFAHzl8XfFlr4b+J+rwzx3Ki7jtQbmE/NCFUkkKeD2HPrW9ovjfRXgtPL1S71G3YK2ww7S+QuSSQOTkN+deV/tXNNH8Tr3cGWKaCEK4xggLyPrnafWs7wvdwHRWubuSSNXBASAZOWDbdueB/rFGf9npXBUgnJprR7qy19Tz/AK1UpzlEd43mW/8A7TvIRI0EY/cZUjbuaMEHHT/WPxXhmr3EhaS/vJhIpVnVI1Cbd2yQKAOAM4r1jx1JqNzpr3sWqJosG3zo4o5Sipud1Occu/7sc+mOgrxHxBPqTRBL64hnVgCkkTIQcYHJX2Hf0odkYKfvE2iWT3WrxXkWbqBplebb1XJywPp35r3CK88nRNf1O3mw6LIsQbkqQpMbe+Nv8q8I8E3BtfEVlJ/D5yh1zgMueQfavadPu77Sfh9qeqWrvbzJHs8wY53bSmfUcPSi9TOTXMz0r9i5BDqaIyFZZNPlaQEdw8YBz7gjPvX1TXy5+yDcTX/ik3jkyA6XIZJP9t5UbB9TwfpxX1HXXR+E9LCK1JBRRRWp0hRRRQB8V/tSXWpQfGvVxZQtcRfZbYywtGZInG3+Jf69fSs/wvJY3mjxCS0u7CMyByhRpYTgcKGxuUfg1dJ+0RqMWn/HDVgNT1Cwlks7ct5dsk0bgLx8rEZqh4f1trfTwLXxEqqo2qH0xkCjIPRWPoK45O0meLJ2qyTehzXxIt7o6ZbLHbJc2VvbMS9s3nLK+w5Y45XngKQCPxNeI6lBbkKy7UfaFIU5BIjB/MnNeteO/s7Ge7HiG3jnkLOzRwzJyTnsteaajqFxJGYm12CU9PNEDeaR6F9m7H41Dt1HBxchvhjSjJqMZmkS3jVgTJO2wN0wAOWbuMAE163fyQ2Hhq7hg0261ZCfMRLiBkhXGcDA+Zhz0JGfTrXkXh0WsesW1zJrASWOVXVhbs5yDkdcV7jrHiwr4Yn3eKb9CYzn7PpyKSPqz0Rsgk0m7aHXfsXvqsnxBu5NVjliY6VJ5cbR+WqDzY+FQcKPYCvrivkr9jHU4tW+ImqXP2m/u5v7NbdLcFP+eidlHHQV9a11UfhPQwn8IKKKK1OkKKKKAOQ+I/hPQvEVgz6nocd/cRoRE4QFx7Z9K8kl8E6VDpUloNFk02TdkSNDLJ+WAeK+iqKVkS4Re6PjfxB8NJL9XMOoabxn5Z7Cdc/+Q68t8U/DfWrIkQeHY9SPY2dtcc/+OCv0aopcsewvZwXQ+B/h/wDCu4uFiuNT0eKxOQSktnO7j/x017db+AtPfT1tbXw3DeueMmxZV/HcBX0VRT5Uugezj2OZ8BeFdG8N6eq6bpcVpNIgEzhAGY+nHbPaumooplpWCiiigD//2Q==","Garage Hardcore Mango банка":"data:image/jpeg;base64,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","Жатецкий Гусь мягкое банка":"data:image/jpeg;base64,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","Somersby Blackberry банка":"data:image/jpeg;base64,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","Somersby Strawberry-Kiwi банка":"data:image/jpeg;base64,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","Holsten Premium бутылка":"data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAC+AFcDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD7LooooAKKKiuxK1rMsMgjlKMEcjO1scGgCWivl+4+M02m6ZcEzaneC3uHgmn353sDglTnBGc8jineG/ivfatcEWb6pIApLpJJwR/31XiVM8pU03KNkt9UQ8Rhk7Oqj6eoryv9nPxV/wAJfoms6nHf3k8MOoNbC3ujl4GUcgckgHIxn0r1SvXpT9pBSta5enR3CiiitACiiigAooooAKyPGer6VoHhXUtX1yZodOtrdmuHUEttxjAA6k5wPciteuB+PsAvPhvcaeUEgu7q3hMW4gyZlU7RgE5OPQ1M3aLZnVn7ODl2PjnWptTi+H6omlXsdk07NavIY9xjLfLuA74rX+Emo6yt8yppd8+E+7+7GePXtWxe+B9Vn1a30p/DurSIj4FtJqsu0jBwoHlYHPP4VFceFNS8P649pLpeoWsrkGOJNWljZU247Jzzzmvj6+QVK1GdN8t5NvZ21+Z83LCVZSva1/X7j0r9jTUIYdW8caJqsNzZ+JJr8X81vKF2m3I2oyFeDg5B+or6Qr5x+EGjXPh/4uaLfXWmT2kuq6ZdW7Sz3jTNKFKOByg6EDknvX0dX1WEjKFGMZWulbTY9/Bzc6SurNBRRRXQdIUUUUAFFFFABXJ+NYje+JvC9i0e6KO6mvnPYGKIhf8Ax6QH8K6ysbUoS+rSzxyKksNkyozDIQs2ckf8BoauTKPMrHhXjbx7pOmeOrzSrHVLdfEKLItpBIpx5+zciknAGeOpxXnlz4w1HWfiE039nXM6xXAtb6e6GycnAxLydoTcGHloMAYPfmv450nxD40+KlldaB4Olu0e8Rrq+L7N4jUhW2kqVZcnjJHbqKp/G6HxQLeX+wtKvdOvIbo+amNjNEFO4EZ5BwBxxWU6klNRS3PQoYWnUw86spWcenc+kvEEHk2/g7XBwdP1SPc3/TOUeW34fMD+Ar1OvCfhToFxp/wkKW+rS3WlLfvcWttcQt51qpbmBixyNjgge31r3OB/MhST+8oP5itTgtqPooooGFFFFABRRRQAV598UvHFl4D0PUvEF9ZzXMRnS1CRnByInkJ6HgBTXoNeM+P9Z0ae0u7HX9Dg1K2NzcSg3LYiBw0e1RzvYqSuMYw3vUzmoK7NKNGdaahBXbPOPh98W9Kl+IOkpDoU0C6xdpsZpwAnmyyIzvxxho2OO49Kw/iX8R21PxqBL4dlhM13FZGGa5AbEpcRuCFIZHVdwZSR83XINdR4Y1X4eJq1zcyeG7LUreOMztGlgjjIX5T8wxkl8Ajux9TXOeLdS8O3PikNB4WtdLto5F8mAxRKA0bFQVVRgbdr4x0xjvWMsVSj1PQpZJjqrsoW9bI7L4efFTRZtA0rTR4Yu7D+3pDZLdvc+ZunibywJTtGWwpw3OduM5r6H0aQS6TaSDvCv8q+eNM1C3NqI9G8CaCFjdd8ws23bgDIXG0DkOmQfXHrXt/w2vDeeELR2bc6F43OMchjV060anwnNisDWwllVtd+f5nR0UUVqcgUUUUAFFFFADZXEcbSMcBQSa+TPFfiiztrUapqduSLmGWK3EszRoNzMWZC6qFcggHHYDk19J/EzVrfRPAOt6hcXCwbLOVY2ZsZkZSFA9ySK+U/F3w/sdQ8G2J0me9v5FgT5TdM6g45wMeteHm+bUMDOnCqvi+75nFicdXws/3D1tr3t5Fv4eeKdBvtVneSKJQkRVWeMOqIvzKflJUBSDyemeorM+IHiWyi8VSTW9zHJGp3qLYgrg9Pu8AElj7815r4d8J6xpWtSyX8Nzo8MQJjuJd0fzDphgM1yXiB/E+o61KiQ3F/hztaOPIc/wB7jqT6nk1tRzChVbUbfp95yxzSrVm4Sb07s+p/DfxGN21ppmmxRS3UnyRI9xlmOMkttBX14Lg16j+zdq13f6DrNnfiBbiz1FgViKkAMAecO/cHqR9K+P8A4faTr/nRya5ANNiRgQ06mLj2r3P9jia20vx54w0n7VE/2/ZcW218iQIzbsfg4P4VOHzOnUxHsU/u2OTA42p9adOrbXRWPqKiiivYPogooooAKKKKAPnLxZcXPxR8RTahqUjW/hbRL2W3t7JMl7iWNtrSP26jAHpWb4l+Ivh3w7B5Rsb2OOMbVWOEAAD8a6Xwnps+k6j4o0OTY8MGsTSRyd2Ep38j23YrnPiD4QtNWtJRIQGxnO3Nfj2cZjCpmTpYnVKVv8jx1Gr7OVaj8d3e/ZPoeTeNvid4W8T2v2f7bd2mGziS2Yn9K4iz8TaFpl6s9tPqM7IchlhAB/M1Wv8Awokes3FvBJKwRyOYv/r1pw+Ap3hEjXunICM4kVwR+QxX1EKeAowUU9H0ucLca79o43Z6N4f+MvhTUIk07U9K1CTd8uWiVh/OoPGuiXWl2v8Awnfgq9mtF09hcFTlJE5/hPQj2rkPB/gmyk16GNtSVmVs/JGdv4k17F8VYLvR/g1qaWa20qSRrG7MSMKxxkY6mvKf1ehj6f1a6vvvYI2xUXNrSOz63PdvgP46f4jfDPTvE81sLe4lLwzov3fMQ4JHsetd3Xkf7IWjvo/wF0JHkDm6Mt1x2DOcD9K9cr9Lpu8Ez6Kk24JsKKKKs0CiiigDyi+XHjPxF73EZ/8AIa1Q1CIM2CM5rT1QeX428Qc5G+Jvp+7FYHiPVfsNvvZCwJIXa2Djj/GvwvO8K546rK+qm/zOXDtQb+Zwo8NwSa/dyR2nmlXLbRgE+3PFZOqaPq+p3zQWcENubZmdRHjJXIUjJO1jg9+44rpvCGtrqF/fQrtmFxuW2lIxlgOY3HZh69DxU2o3B0m2vIWt5VlaPYHRtrrxwR6g16CbpSTZzOhTnS02MLw/4PtNN1Vbm9nN35fzMbgjavvtHArX+OTwy/B7VGilR1zH91gR94elcz8PXvtQ8WPeaiWiRY9tvDI2fOJzlueoX+ZFR/Fi+hg+HusWruAbq4KouehWY4H5Z/Kt6CqPGwc3fb5HJh+X6pPkjZan0L+zgNvwP8Kj/py/9navQa4b4AxrF8GfCyIMD7Ah/Mkmu5r9Zpfw4+h7NH+HH0QUUUVoahRRRQB5brWF8ca6xzgiEnA/6Z1xnjWNX0Ce7Cs0rtsTIx5ce7JbHuQOfeus8QXEh+J2s2qx7IVgtzvJHzOynt6AAVy/jXUnsrL7eqqHBKsjjIZehUjuDX5BmSlDH101vJ/icUXq36nmfwVt5Jda1FbrcbRHkmPJGGAAyCK9C1e0TXbTNpqTMYYyQs6YIBx/EPpXO6TJbWOh388Nslm94wiWFSSEzywyfcv+lT6hqM2l+DrxFt5EkvV2wzn7pHQ/kN1KtOM6yT67kwSjRdzG8KaHHpfiYahqrLcrbIzxMkpbywATwBweea0Pj5omnL8ObrWYl/eNJGwyOPmbqPTqTj3rm/DbLpun2Pmxlw7m6mQnG8bgFX6H5B+NX/2lvEtxP8KVh0+2O6WdHuCwzsVSOn1J6/4124aHNi6avq9vRHDQXNh5xirf8E+kfgdG8Xwh8Lo6lW/s6M4PoRkfzrs65L4Mzef8JfCc2Mb9Itjj/tmtdbX6hTVoJHtUlaCXkFFFFWWFFFFAHk3iJdvxb1fnIOm2r7fcs4/9krnfiHos2paXIsN3FDxkGRTjPocdq2PiJrug6J8TL+TUr+K3lOl27uCrEhA8mCcDgda4jxZ8VfAE2nvBF4ltDIf4QG/wr8wzHC1p5jXkoO19NHroup5ylDmlFvqzAsdOm1i4eyhuALi0mMgQH5ZFY9QT6c/iCK6nx1od7qENrZWceLS0h2gscDJxk/kBXEeDfGfgOLUHurzxFDbyI5aKRQ2eT06cg+ldZrHxG+G91askviiGUYPyneFP1AGD+Nc0sLiXqqctfIpOlycra+88513VI5fEMFpZ/NbrKFaRQduEU4GfqT9cCovjrI0nw7ZV6BRk/UjA/HB/Ks9vEHhs+KH1C01SCSGRNlxb8qs6dsccMOxqD4varbTeEbeLT70XdvJKnnHbgqBkruB6Hkjjjk120sHUeLoTUGkt7o8zD11CM4t6vY+1PhDbra/CrwpboxZU0e1AJ7/ulrqawfhyVPw+8Olcbf7LtsY9PKWt6v0pbH0MdkFFFFMYUUUUAeG/GvwfN4h8cTXXmtB5OmxeR8u4SHe+7ABBBGRyOleO/FbXPFGmaHo6+H4GkuTBILx0tN7FgF2k/KSD14PWvb/ixpuvXXxH8zTNTtraF9IjXy7i3MoDrM53LyMHkA14P46+F/iBdRn1q48ZnzZ5zK0aROF3E54G/GPavArZ7hKGJlQnPVdLP/I5q2Li/djT1XX+v60KWg+JvGQ1XTHvrCb7CbmBtRCafuKKZJxIi4XJXYsRyO5681V8Qa14xayWRJ7tXN7AoeGz2K0ErMWyjLuRkUKpHI755rqPBPw/13WoHb/hIbMGI43NaPyc9eHA9K2r34S67HC7DxNYfKCf+PJ+nXH+s9q0efYJWblv5P8AyMPbyb+A8w0/xP8AEJLIy6ctxc3EN1cFoHtQTNADtTBKcNzuHJztr0n4p6hcReEFW01C2srmRwVM64WbaATGD0DNng+1eVNBq114pOjPq4iCN9+FCgOM++e/rW98TvDepaD4Mt5DrCXn2m5RQssZbacHDDcTyOxqKmd4X2sKfNrLbR/5HnYjETqyTjDRNXemh9t+EY2i8KaRE/3lsoQec87BWpVHw/A1roOn2zvvaK1iQt/eIQDNXq91bH0C2CiiimMKKKKAPFLnWrrxF421fWBiPSbNTp9rn7zsjHe59Pm/QV5R8S9V0m6vjDcapqMSoeVjlKgfpXc+BpjHc+K9DnP+k2OsXKuD1wzblP5GvEPivZ3KajcNhsEnFflFWnKrmtSdR2ldo+bxkpww8b7uTuex/B+58Nxaaf7N1QTM/wB4yXe58/Q1Y+Jt68elSrbX94jMp5gnxXzJ8L9Xu7HWDCJWX5sYr3c2V9q+hyspLEqcH8KvH0nRxCg/kzSMW8PKK3PGND/4R+311pNR1LUVumbhjKefxxXYfE601LVPAyahpNxJd2NifMmEr7mXH8XNeQ+ILa9g8WmAq29X9K9wWU6b8D9VlvWx58QjQHuWr06+HSr0a3NdnlrmhZS1urn018AvGLeOvhTo2vyjFy0RgucDAMkZ2sR9cZ/Gu8rw79mG4j8Mfsyxaxc8QwR3d6O2VDMQBn124r3FTkA+tfe0Zc0Ez66hLmpxv2CiiitDYKKKKAPGfiR8N/FH/CxH8ZeCGsX/ALQgWLVLK4lMQd04SVTgjOOCD6CvNfF/g74mXMjreeA2u85O+3ljcfo+f0r6worycVkmExNX2s173kc9TDQmmn1PgCf4feO7HUlv4Phxr6AtyFtnbn6AV6l4b1fxtp2lC2f4a+ISwGP+PR+f/Ha+raKzqZFhqjUne6CGGjD4WfEOs+BviDq2szX9n8MtTSZz1ljCgZ92Kirj/Ar41eLYrXTdW/s/RdISQM6zXSsyj12R7skD1NfaVFb0cpw1JppXaMv7Po83M1qfOP7Tmu6T4A+Emk/DLRZ0We6ijgKbhuW2jI3Ow7F2GPf5vSvo4dBVO80rS7ybzrvTbO4lxjfLArNj0yRVyvQjGzbOiFNxm3fTT8AoooqzU//Z","Garage Raspberry Currant бутылка":"data:image/jpeg;base64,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","Garage Hardcore Soju банка":"data:image/jpeg;base64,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","Жатецкий Гусь №0 пшеничное":"data:image/jpeg;base64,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","Жатецкий Гусь №0 светлое":"data:image/jpeg;base64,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"};
function fitGuidePhoto(n){
 const keys=n==="Жатецкий Гусь №0 пшеничное ИЛИ светлое"?["Жатецкий Гусь №0 пшеничное","Жатецкий Гусь №0 светлое"]:[n];
 return keys.map(k=>FIT_BUILTIN_PHOTOS[k]).filter(v=>typeof v==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)).map(v=>'<img loading="lazy" alt="" src="'+v+'" style="width:48px;height:92px;object-fit:contain;background:white;border-radius:6px">').join("");
}

function fitGuideUI(){
 return '<section><h3>Справочник FIT · Urban</h3><small>Ноябрь 2026 · Жезказган</small><p><small>21 подтверждённое фото SKU</small></p><select onchange="fitGuideSection=this.value;fitGuideRefresh()"><option value="beer" '+(fitGuideSection==="beer"?"selected":"")+'>Beer</option><option value="non" '+(fitGuideSection==="non"?"selected":"")+'>NonAlco</option></select><div id="fitGuideBody">'+fitGuideBody()+'</div></section>';
}
function fitGuideRefresh(){const el=$("fitGuideBody");if(el)el.innerHTML=fitGuideBody();}
function fitGuideBody(){
 const group=(name,items,note="")=>'<details open style="margin:12px 0;border:1px solid #526176;border-radius:12px;padding:10px"><summary style="font-size:18px;font-weight:750;padding:6px 0">'+esc(name)+'</summary>'+items.map(([n,v])=>'<div style="display:grid;grid-template-columns:minmax(0,1fr) 88px;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid #52617655"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">'+fitGuidePhoto(n)+'<b style="font-size:16px;line-height:1.3;flex:1;min-width:80px">'+esc(n)+'</b></div><div style="text-align:center;background:#233b58;color:#dbeaff;border-radius:10px;padding:8px 3px">'+( /^\d+\s+фейс/.test(v)?'<strong style="font-size:32px;line-height:1">'+esc(v.split(" ")[0])+'</strong><div style="font-size:11px">фейсингов</div>':'<strong style="font-size:18px">'+esc(v)+'</strong>')+'</div></div>').join("")+(note?'<p style="font-size:14px;line-height:1.4">'+esc(note)+'</p>':'')+'</details>';
 if(fitGuideSection==="beer"){
 const d=fitGuideDoors,none=d==="none",two=d==="2d";
 const names=["Большая Кружка Мягкое","Жатецкий Гусь экспортное","Жатецкий Гусь крепкое","Жатецкий Гусь классический","Carlsberg банка","Holsten Light банка"],counts=two?[6,4,3,7,2,3]:[4,3,2,4,1,2];
 const focus=["Carlsberg бутылка","Holsten Light бутылка","1664 Blanc бутылка","Garage Black Cherry бутылка","1664 Blanc банка","Holsten Premium банка","Garage Hardcore Mango банка","Жатецкий Гусь мягкое банка","Somersby Blackberry банка",...(two?["Somersby Strawberry-Kiwi банка","Holsten Premium бутылка"]:[])];
 return '<label>Пивное ХО</label><select onchange="fitGuideDoors=this.value;fitGuideRefresh()">'+[["1d","1 дверь"],["2d","2 двери"],["none","Без ХО"]].map(([v,n])=>'<option value="'+v+'" '+(v===d?"selected":"")+'>'+n+'</option>').join("")+'</select>'+group("Национальная группа · "+(none?92:30)+"%",names.map((n,i)=>[n,none?"OSA":counts[i]+" фейс."]),"Все 6 SKU, без отклонений.")+(!none?group("Focus · 20%",focus.map(n=>[n,"SKU"]),two?"11 SKU":"9 SKU, допускается отсутствие 3. Вкусы Garage и Somersby — региональная настройка.")+group("NPD · 15%",[["Garage Raspberry Currant бутылка","SKU"],["Garage Hardcore Soju банка","SKU"]],"Оба обязательны."):"")+group("AFB · "+(none?5:11)+"%",[["Жатецкий Гусь №0 пшеничное ИЛИ светлое","1 SKU"]],"Carlsberg 0.0 не обязателен в Жезказгане.")+(!none?group("Другие критерии", [["Лидирование в дверях","3%"],["Лучшее место","3%"],["Планограмма","5%"],["Наполненность ≥80%","5%"],["Ценники ≥70%","5%"],["FEFO","3%"]]):group("FEFO",[["Чистый, неповреждённый продукт","3%"]]));
 }
 const t=fitGuideType;
 return '<label>ХО NonAlco</label><select onchange="fitGuideType=this.value;fitGuideRefresh()">'+[["pepsi","Pepsi / Lipton"],["flex","Flex 400"],["flash","Flash"],["none","Без ХО"]].map(([v,n])=>'<option value="'+v+'" '+(v===t?"selected":"")+'>'+n+'</option>').join("")+'</select>'+fitRules(t,"").map(g=>group(g.label+" · "+g.max+"%",[...g.items.map(x=>[x.label.replace(/0,43 \/ 0,45 л/g,"0,43 л"),fitFacing(g,x.label,t,"")||"SKU"]),...(g.key==="csd"&&["pepsi","flex"].includes(t)?[["7UP 1 л","1 фейс."]]:[])])).join("");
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

function promoUI() {
  return '<section><h3>Калькулятор акций</h3><label>Цена за штуку</label><input id="prPrice" type="number" min="0" value="0" oninput="promoCalc()"><label>Оплачиваемые штуки</label><input id="prQty" type="number" min="0" value="24" oninput="promoCalc()"><label>Акция</label><select id="prRule" onchange="promoCalc()"><option value="4">4+1</option><option value="6">6+1</option><option value="0">Без акции</option></select><label>Объём единицы, л</label><input id="prLit" type="number" min="0" step=".01" value=".43" oninput="promoCalc()"><div id="prResult">Введите цену</div></section>';
}
function promoCalc() {
  let q = Math.max(0, Math.floor(+$("prQty").value || 0)),
    p = Math.max(0, +$("prPrice").value || 0),
    r = +$("prRule").value,
    b = r ? Math.floor(q / r) : 0,
    l = Math.max(0, +$("prLit").value || 0);
  $("prResult").textContent =
    "Оплата " +
    fmt(q * p) +
    " ₸ · бонус " +
    b +
    " шт. · всего " +
    (q + b) +
    " шт. / " +
    fmt((q + b) * l) +
    " л";
}
async function restoreMix(file) {
  try {
    if (file.size > 100 * 1024 * 1024) throw Error("Слишком большая копия");
    const parsed = JSON.parse(await file.text()),
      docs = decodeDocuments(parsed.documents);
    delete parsed.documents;
    const v = validateMix(parsed);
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
    const ui = v.uiState || {};
    tab =
      Number.isInteger(ui.tab) && ui.tab >= 0 && ui.tab <= 12
        ? ui.tab
        : activeVisit
          ? 10
          : 0;
    viewStates = ui.views || {};
    renderedScope = null;
    routeFilter = ui.routeFilter || "all";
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
              : /pepsi/.test(text)
                ? "Pepsi"
                : /mirinda/.test(text)
                  ? "Mirinda"
                  : /7up/.test(text)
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
  s = next;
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
      ? routeDate() + "|" + (visitCurrent()?.key || "")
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
async function exportDocuments() {
  const rows = await storedDocuments(),
    out = [];
  for (const row of rows) {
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
  if (!row || !(row.volume > 0) || !(days > 0)) return null;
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
    "</details>"
  );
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
  if (!["default", "name", "distance"].includes(mode)) return;
  if (!commitState({ ...s, routeSort: mode, nearby: mode === "distance" }))
    return;
  geoBlocked = false;
  render();
}
function donePoint(r) {
  return ["Посещено", "Без заказа", "Закрыто"].includes(r.status);
}
function routeComparator(a, b) {
  if (visitCurrent() && !visitCollapsed) return 0;
  if (!s.nearby && s.routeSort !== "name") return a.i - b.i;
  const status = Number(donePoint(a.r)) - Number(donePoint(b.r));
  if (status) return status;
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
  if (document.hidden || tab !== 10 || !s.nearby) {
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
  if (visitCurrent()) return alert("Сначала завершите текущий визит");
  if (commitState({ ...s, routeDay: day })) render();
}
function finishTravel(next, now) {
  if (!next.travelStarted) return;
  const start = next.travelStarted,
    day = next.travelDay || new Date(start).toLocaleDateString("sv-SE");
  next.travelHistory ??= [];
  if (!next.travelHistory.some((x) => x.startedAt === start))
    next.travelHistory.push({
      day,
      startedAt: start,
      endedAt: now,
      ms: Math.max(0, now - start),
    });
  delete next.travelStarted;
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

function routeEstimate(day,now=Date.now()){
 const rows=routeRows(day),remaining=rows.map((r,i)=>({r,i})).filter(x=>!donePoint(x.r)),today=new Date(now).toLocaleDateString("sv-SE");
 const duration=v=>Date.parse(v.endedAt)-Date.parse(v.startedAt);
 const valid=(s.visitHistory||[]).filter(v=>!v.voided&&duration(v)>0&&duration(v)<3600000);
 const avg=(a,f,def)=>a.length?a.reduce((sum,v)=>sum+f(v),0)/a.length:def;
 const visitAvg=avg(valid.slice(-50),duration,690000),travelAvg=avg((s.travelHistory||[]).filter(v=>v.ms>0&&v.ms<3600000).slice(-50),v=>v.ms,300000);
 const a=visitCurrent(),active=a?.day===day?a:null;
 let ms=remaining.reduce((sum,x)=>{const own=valid.filter(v=>v.key===routeKey(x.r)).slice(-10),estimate=avg(own,duration,visitAvg);return sum+Math.max(0,estimate-(active?.i===x.i?now-Date.parse(active.startedAt):0));},0);
 ms+=Math.max(0,remaining.length-(active?1:0))*travelAvg;
 if(!active&&s.travelDay===day&&s.travelStarted)ms-=Math.min(travelAvg,Math.max(0,now-s.travelStarted));
 const ranked=remaining.filter(x=>active?.i!==x.i).map(x=>{const tasks=s.tasks.filter(t=>!t.done&&t.shop===routeKey(x.r)),urgent=tasks.filter(t=>t.due&&t.due<=day).length,dist=distanceTo(x.r);return {...x,tasks:tasks.length,urgent,dist};}).sort((a,b)=>b.urgent-a.urgent||b.tasks-a.tasks||(Number.isFinite(a.dist)?a.dist:Infinity)-(Number.isFinite(b.dist)?b.dist:Infinity)||a.i-b.i);
 return {remaining:remaining.length,ms:Math.max(0,ms),finish:today===day&&!s.closedDays?.[day]&&remaining.length?now+Math.max(0,ms):null,next:ranked[0],sample:valid.length};
}
function routeSmartUI(day){
 const x=routeEstimate(day),n=x.next;
 return '<details><summary>Умный маршрут</summary><label><input type="checkbox" '+(s.routeSmartDisabled?'':'checked')+' onchange="if(commitState({...s,routeSmartDisabled:!this.checked}))render()"> Рекомендации</label>'+(s.routeSmartDisabled?'': '<p>Осталось: '+x.remaining+' · Оценка времени: '+Math.ceil(x.ms/60000)+' мин</p>'+(x.finish?'<p>Ориентировочное окончание: '+new Date(x.finish).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})+'</p>':'')+'<small>История: '+x.sample+' визитов. При отсутствии истории: 11,5 мин визит, 5 мин переезд. Без учёта перерывов.</small>'+(n?'<p>Следующая точка: <b>'+esc(n.r.name)+'</b> · '+(n.urgent?'Срочные задачи: '+n.urgent:n.tasks?'Задачи: '+n.tasks:Number.isFinite(n.dist)?fmt(n.dist)+' км':'Порядок маршрута')+'</p>':''))+'</details>';
}
function routeWeekAnalytics(day){
 const end=day,start=monoDay(day,-6),prevStart=monoDay(day,-13),prevEnd=monoDay(day,-7);
 const calc=(a,b)=>{const visits=(s.visitHistory||[]).filter(v=>v.day>=a&&v.day<=b&&!v.voided),travel=(s.travelHistory||[]).filter(v=>v.day>=a&&v.day<=b),ms=visits.reduce((sum,v)=>sum+Math.max(0,Date.parse(v.endedAt)-Date.parse(v.startedAt)),0);return {count:visits.length,visited:visits.filter(v=>v.status==="Посещено").length,closed:visits.filter(v=>v.status==="Закрыто").length,no:visits.filter(v=>v.status==="Без заказа").length,avg:visits.length?ms/visits.length/60000:0,travel:travel.length?travel.reduce((sum,v)=>sum+v.ms,0)/travel.length/60000:0};};
 const x=calc(start,end),p=calc(prevStart,prevEnd);
 return '<details><summary>Аналитика за 7 дней</summary><small>'+start+' — '+end+'</small><p>Визиты: '+x.count+' (предыдущие 7 дней: '+p.count+')</p><p>Посещено: '+x.visited+' · Без заказа: '+x.no+' · Закрыто: '+x.closed+'</p><p>Средний визит: '+fmt(x.avg)+' мин (было '+fmt(p.avg)+')</p><p>Средний переезд: '+fmt(x.travel)+' мин (было '+fmt(p.travel)+')</p></details>';
}

function dayStatsUI(day) {
  const x = dayStats(day),
    mins = (v) => fmt(v / 60000) + " мин";
  return (
    '<details class="day-stats"><summary>Статистика дня · ' +
    x.visits +
    " визитов</summary><p>Средний визит: " +
    mins(x.visitAvg) +
    " · Средний переезд: " +
    mins(x.travelAvg) +
    "</p><p>Всего визитов: " +
    mins(x.visitTotal) +
    " · Всего переездов: " +
    mins(x.travelTotal) +
    "</p><p>Рабочий день: " +
    mins(x.workTotal) +
    "</p><p>Сверх 13 минут на визит: " +
    mins(x.visitOver) +
    " · Сверх 5 минут на переезд: " +
    mins(x.travelOver) +
    '</p></details><button onclick="closeWorkDay()">' +
    (s.closedDays?.[day] ? "Открыть рабочий день" : "Завершить рабочий день") +
    "</button>"
  );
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
  travelReminder();
  const el = $("visitClock");
  if (!el) return;
  const x = timerState();
  el.textContent = x.active
    ? (x.visit ? "В точке: " : "Переезд: ") +
      Math.floor(x.sec / 60) +
      ":" +
      String(x.sec % 60).padStart(2, "0")
    : "Таймер не запущен";
  el.style.color = x.color;
  updateNotices();
}
function syncRouteClock() {
  if (routeClockInterval !== null) {
    clearInterval(routeClockInterval);
    routeClockInterval = null;
  }
  if (!document.hidden && (tab === 10 || tab === 0)) {
    updateRouteClock();
    routeClockInterval = setInterval(updateRouteClock, 1000);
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
    commitState({ ...s, monoIncluded: { ...s.monoIncluded, [day]: !!value } })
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
    finance: financeMigration(s, previous),
    activeMonth: current,
    monthArchives: { ...s.monthArchives, [previous]: monthSnapshot(previous) },
    kpi: structuredClone(initial.kpi),
    detail: null,
    detailPrevious: null,
    sales: [],
    forecastDate: "",
    pay: { ...s.pay, bonus: 0, ho: 0, km: 0 },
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
          "<p>Визитов: " +
          (a.visits?.length || 0) +
          " · Переездов: " +
          (a.travels?.length || 0) +
          "</p><p>Отчётов Monolit: " +
          Object.keys(a.monolit || {}).length +
          "</p><small>Зарплата: " +
          fmt(a.pay?.base || 0) +
          " ₸ оклад · " +
          fmt(a.pay?.bonus || 0) +
          " ₸ премия</small>" +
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
    lastImport:undo,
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
  if (tab === 7) render();
  const el = $("detailstatus") || $("shortcutstatus");
  if (el) el.textContent = text;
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
function forecastModel(
  today = new Date().toLocaleDateString("sv-SE"),
  horizon = null,
) {
  const month = today.slice(0, 7),
    r = s.detail;
  if (periodMonth(r?.period) !== month)
    return {
      waiting: true,
      rows: [],
      days: [],
      confidence: "Нет актуальной детализации",
    };
  const days = workDays(today, routeRows, s.closedDays),
    prefs = s.forecastPrefs || {},
    cutoff = r.dataAsOf;
  const end =
    horizon ||
    monoDay(
      month + "-01",
      new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate(),
    );
  const histories = [...(s.detailHistory || []), r]
    .filter((x) => x.period === r.period && x.dataAsOf)
    .sort((a, b) => a.dataAsOf.localeCompare(b.dataAsOf));
  const rows = r.kpi.map((k) => {
    const samples = [];
    for (let i = 1; i < histories.length; i++) {
      const a = histories[i - 1],
        b = histories[i],
        old = a.kpi.find((x) => x.name === k.name);
      const n = Math.round(
        (Date.parse(b.dataAsOf) - Date.parse(a.dataAsOf)) / 86400000,
      );
      if (old && n > 0 && b.dataAsOf > a.dataAsOf)
        samples.push(
          (b.kpi.find((x) => x.name === k.name).fact - old.fact) / n,
        );
    }
    const daily = samples.length
      ? samples.reduce((a, b) => a + b, 0) / samples.length
      : null;
    let pending = 0,
      ambiguous = 0,
      confirmedPending = 0,
      sellin = 0;
    for (const rep of Object.values(s.monolit || {})) {
      if (s.monoIncluded?.[rep.date]) continue;
      const ship = monoDay(rep.date, prefs.ship ?? 1),
        expected = monoDay(ship, prefs.lag ?? 0),
        status = s.shipmentStatus?.[rep.date] || "unknown";
      if (
        status === "cancelled" ||
        expected.slice(0, 7) !== month ||
        expected > end
      )
        continue;
      const vol = rep.rows
        .filter((x) => x.cat === k.name)
        .reduce((a, x) => a + x.lit, 0);
      // A user-confirmed not-included shipment is safe to add. Dates alone do not prove disjointness.
      if (status === "notIncluded" || status === "shippedNotIncluded") {
        pending += vol;
        if (status === "shippedNotIncluded") confirmedPending += vol;
        sellin += rep.rows
          .filter((x) => x.cat === k.name && x.promo)
          .reduce((a, x) => a + x.lit, 0);
      } else ambiguous += vol;
    }
    const remaining = days
      .filter((d) => d <= end)
      .reduce(
        (sum, d) =>
          sum +
          (d === today
            ? s.closedDays?.[today]
              ? 0
              : routeRows(today).length
                ? routeRows(today).filter((x) => !donePoint(x)).length /
                  routeRows(today).length
                : 0
            : 1),
        0,
      );
    const growth = daily === null ? 0 : daily * remaining;
    const conservative =
        k.fact + Math.min(0, pending) + Math.max(0, confirmedPending),
      likely = k.fact + pending + growth,
      optimistic = likely + Math.max(0, growth) * 0.25;
    const target = (k.plan * goalFor(k.name)) / 100,
      left = Math.max(0, target - k.fact);
    return {
      cat: k.name,
      fact: k.fact,
      plan: k.plan,
      target,
      pending,
      ambiguous,
      sellin,
      conservative,
      likely,
      optimistic,
      left,
      perDay: remaining ? left / remaining : null,
      daily,
      samples: samples.length,
      remaining,
      cutoff,
    };
  });
  return {
    waiting: false,
    rows,
    days,
    confidence: rows.every((r) => r.samples >= 3)
      ? "Оценка по истории, сценарии не являются гарантией"
      : "Ограниченная достоверность: недостаточно датированных снимков",
    today,
    end,
  };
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
    commitState({ ...s, shipmentStatus: { ...s.shipmentStatus, [day]: value } })
  )
    render();
}
function legacyForecastUI() {
  const f = forecastModel();
  return (
    "<section><details><summary>Прогноз KPI · три сценария</summary><p>" +
    esc(f.confidence) +
    "</p>" +
    f.rows
      .map(
        (r) =>
          '<div class="task"><b>' +
          esc(r.cat) +
          "</b><p>Факт " +
          fmt(r.fact) +
          " л · ожидается " +
          fmt(r.pending) +
          " л<br>Без подтверждения учёта: " +
          fmt(r.ambiguous) +
          " л (в прогноз не добавлено)</p><p>Консервативный " +
          fmt(r.conservative) +
          " л<br>Наиболее вероятный " +
          fmt(r.likely) +
          " л<br>Оптимистичный " +
          fmt(r.optimistic) +
          " л</p><small>До цели " +
          fmt(r.left) +
          " л · " +
          (r.perDay === null ? "нет рабочих дней" : fmt(r.perDay) + " л/день") +
          " · Sell-in в ожидаемых " +
          fmt(r.sellin) +
          " л</small>" +
          categoryUnitsUI(r.cat, r.left, f.days.length) +
          "</div>",
      )
      .join("") +
    '<button onclick="saveForecast()">Сохранить прогноз</button><details><summary>Ближайшие дни</summary>' +
    [1, 2, 3]
      .map((n) => {
        const day = monoDay(new Date().toLocaleDateString("sv-SE"), n);
        return (
          "<p>" +
          day +
          ": " +
          forecastModel(undefined, day)
            .rows.map((r) => esc(r.cat) + " " + fmt(r.likely) + " л")
            .join(" · ") +
          "</p>"
        );
      })
      .join("") +
    "</details><details><summary>История и ошибка прогноза</summary>" +
    forecastHistoryUI() +
    "</details><small>Неоднозначные Monolit исключены. Укажите ниже отчёты, которые точно ещё не учтены. Снижения факта сохраняются как корректировки; статистика не доказывает правило начисления.</small></details></section>"
  );
}
function saveForecast() {
  const f = forecastModel();
  if (f.waiting) return alert(f.confidence);
  if (
    commitState({
      ...s,
      forecastHistory: [
        ...(s.forecastHistory || []),
        {
          at: new Date().toISOString(),
          month: f.today.slice(0, 7),
          targetDate: f.end,
          rows: f.rows,
        },
      ],
    })
  )
    render();
}
function forecastHistoryUI() {
  return (
    (s.forecastHistory || [])
      .slice(-30)
      .reverse()
      .map((h) => {
        const r =
          s.activeMonth === h.month
            ? s.detail
            : s.monthArchives?.[h.month]?.detail;
        const complete = r?.dataAsOf && r.dataAsOf >= h.targetDate;
        return (
          "<p>" +
          esc(h.at) +
          " → " +
          esc(h.targetDate) +
          "<br>" +
          h.rows
            .map((x) => {
              const actual = r?.kpi.find((k) => k.name === x.cat)?.fact;
              return (
                esc(x.cat) +
                ": " +
                fmt(x.likely) +
                " л" +
                (complete && actual !== undefined
                  ? " · факт " +
                    fmt(actual) +
                    " · ошибка " +
                    fmt(x.likely - actual) +
                    " л" +
                    (actual
                      ? " / " +
                        fmt(
                          (Math.abs(x.likely - actual) / Math.abs(actual)) *
                            100,
                        ) +
                        "%"
                      : "")
                  : " · результат ещё не подтверждён")
              );
            })
            .join("<br>") +
          "</p>"
        );
      })
      .join("") || "Нет сохранённых прогнозов"
  );
}
function financeMigration(state, previous) {
  const all = { ...(state.finance || {}) };
  for (const [month, a] of Object.entries(state.monthArchives || {}))
    if (!all[month])
      all[month] = {
        ...a.pay,
        status: "Ожидается выплата",
        extra: 0,
        deductions: 0,
      };
  if (previous && !all[previous])
    all[previous] = {
      ...state.pay,
      status: "Ожидается выплата",
      extra: 0,
      deductions: 0,
    };
  return all;
}
function financeRecord(month) {
  return (
    s.finance?.[month] || {
      ...(month === s.activeMonth
        ? s.pay
        : s.monthArchives?.[month]?.pay || initial.pay),
      extra: 0,
      deductions: 0,
      status: month < localMonth() ? "Ожидается выплата" : "Начисляется",
    }
  );
}
function financeTotal(p) {
  return (
    (+p.base || 0) +
    (+p.bonus || 0) +
    (+p.ho || 0) +
    (((+p.km || 0) * (+p.norm || 0)) / 100) * (+p.price || 0) +
    (+p.amort || 0) +
    (+p.extra || 0) -
    (+p.deductions || 0)
  );
}
function previousMonth(month = localMonth()) {
  return monoDay(month + "-01", -1).slice(0, 7);
}
function financeUI() {
  const month = s.financeView || localMonth(),
    p = financeRecord(month),
    forecast = financeTotal(p);
  return (
    '<section><h3>Финансы по месяцам</h3><label>Месяц начисления</label><input type="month" id="financeMonth" value="' +
    esc(month) +
    '" onchange="if(this.value){s.financeView=this.value;save();render()}"><label>Статус</label><select id="financeStatus">' +
    ["Начисляется", "Ожидается выплата", "Выплачена"]
      .map(
        (x) =>
          "<option " +
          (p.status === x ? "selected" : "") +
          ">" +
          x +
          "</option>",
      )
      .join("") +
    "</select>" +
    Object.entries({
      base: "Оклад, ₸",
      bonus: "Премии, ₸",
      ho: "ХО, ₸",
      km: "Пробег, км",
      norm: "Норма топлива, л/100 км",
      price: "Топливо, ₸/л",
      amort: "Амортизация, ₸",
      extra: "Дополнительные начисления, ₸",
      deductions: "Удержания, ₸",
    })
      .map(
        ([k, l]) =>
          "<label>" +
          l +
          '</label><input type="number" min="0" id="finance_' +
          k +
          '" value="' +
          (p[k] || 0) +
          '">',
      )
      .join("") +
    '<label>Фактически получено, ₸</label><input type="number" min="0" id="financeActual" value="' +
    (p.actual ?? "") +
    '"><label>Дата выплаты</label><input type="date" id="financePaid" value="' +
    esc(p.paidAt || "") +
    '"><button onclick="saveFinance()">Сохранить начисления и выплату</button><h3>' +
    fmt(forecast) +
    " ₸</h3><p>" +
    (p.actual != null
      ? "Отклонение от расчёта: " + fmt(p.actual - forecast) + " ₸"
      : "Фактическая выплата пока не внесена") +
    "</p><small>Выплата за предыдущий месяц — после 15-го следующего месяца; точный день не задан. Шкала KPI не подтверждена, автоматическое начисление отключено.</small><details><summary>Влияние KPI на премии</summary>" +
    bonusRulesUI(month) +
    "</details><details><summary>История выплат</summary>" +
    [
      ...new Set([
        ...Object.keys(s.finance || {}),
        ...Object.keys(s.monthArchives || {}),
        localMonth(),
      ]),
    ]
      .sort()
      .reverse()
      .map((m) => {
        const p = financeRecord(m);
        return (
          "<p>" +
          esc(m) +
          " · " +
          esc(p.status) +
          " · " +
          fmt(financeTotal(p)) +
          " ₸" +
          (p.actual != null ? " · получено " + fmt(p.actual) + " ₸" : "") +
          "</p>"
        );
      })
      .join("") +
    "</details></section>"
  );
}
function saveFinance() {
  const month = $("financeMonth").value;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;
  const p = {};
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
  ]) {
    p[k] = Number($("finance_" + k).value);
    if (!Number.isFinite(p[k]) || p[k] < 0) return alert("Некорректная сумма");
  }
  p.status = $("financeStatus").value;
  p.paidAt = $("financePaid").value;
  p.actual =
    $("financeActual").value === "" ? null : Number($("financeActual").value);
  if (p.actual !== null && (!Number.isFinite(p.actual) || p.actual < 0))
    return alert("Некорректная выплата");
  if (p.status === "Выплачена" && (p.actual === null || !validDate(p.paidAt)))
    return alert("Укажите полученную сумму и дату выплаты");
  p.updatedAt = new Date().toISOString();
  const next = { ...s, finance: { ...s.finance, [month]: p } };
  if (month === s.activeMonth)
    next.pay = Object.fromEntries(
      Object.keys(initial.pay).map((k) => [k, p[k] || 0]),
    );
  if (commitState(next)) render();
}
function bonusRulesUI(month) {
  return s.kpi
    .map((k) => {
      const rule = s.bonusRules?.[k.name] || {},
        r = (
          month === s.activeMonth ? s.detail : s.monthArchives?.[month]?.detail
        )?.kpi.find((x) => x.name === k.name),
        amount =
          rule.confirmed && r?.plan
            ? ((rule.base || 0) *
                Math.min(
                  rule.cap ?? 100,
                  Math.max(0, (r.fact / r.plan) * 100),
                )) /
              100
            : null;
      return (
        "<p><b>" +
        esc(k.name) +
        '</b></p><label>База за 100%, ₸</label><input type="number" min="0" value="' +
        (rule.base || 0) +
        '" data-cat="' +
        esc(k.name) +
        '" onchange="setBonusRule(this.dataset.cat,\'base\',this.value)"><label>Предел пропорционального начисления, %</label><input type="number" min="0" max="300" value="' +
        (rule.cap ?? 100) +
        '" data-cat="' +
        esc(k.name) +
        '" onchange="setBonusRule(this.dataset.cat,\'cap\',this.value)"><label><input type="checkbox" ' +
        (rule.confirmed ? "checked" : "") +
        ' data-cat="' +
        esc(k.name) +
        '" onchange="setBonusRule(this.dataset.cat,\'confirmed\',this.checked)"> Подтверждаю пропорциональную формулу для этой категории</label><small>' +
        (amount === null
          ? "Параметры не подтверждены или нет факта"
          : fmt(amount) +
            " ₸ — справочно; внесите в премии вручную, чтобы избежать двойного учёта") +
        "</small>"
      );
    })
    .join("");
}
function setBonusRule(cat, key, v) {
  if (
    !s.kpi.some((k) => k.name === cat) ||
    !["base", "cap", "confirmed"].includes(key)
  )
    return;
  const value = key === "confirmed" ? !!v : Number(v);
  if (
    typeof value === "number" &&
    (!Number.isFinite(value) || value < 0 || (key === "cap" && value > 300))
  )
    return;
  if (
    commitState({
      ...s,
      bonusRules: {
        ...s.bonusRules,
        [cat]: { ...s.bonusRules?.[cat], [key]: value },
      },
    })
  )
    render();
}
function financeHome() {
  const prev = previousMonth(),
    p = financeRecord(prev),
    now = financeRecord(localMonth());
  return (
    "<section><details><summary>Зарплата · ожидается " +
    (p.status === "Выплачена" ? "выплачена" : fmt(financeTotal(p)) + " ₸") +
    "</summary><p>За " +
    prev +
    ": " +
    esc(p.status) +
    " · " +
    fmt(financeTotal(p)) +
    " ₸</p><p>Текущий месяц: " +
    fmt(financeTotal(now)) +
    ' ₸ · прогноз по введённым параметрам</p><button onclick="go(5)">Открыть финансы</button></details></section>'
  );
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
    if (seen.has(identity)) continue;
    seen.add(identity);
    const values = (r.shopSales || []).filter((x) => x.id === id);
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
function routeInsight(day = routeDate()) {
  const rows = routeRows(day),
    stats = dayStats(day),
    history = (s.visitHistory || []).filter((x) => !x.voided),
    active = visitCurrent();
  const visitAverage =
    stats.visitAvg ||
    history.reduce(
      (a, v) =>
        a + Math.max(0, Date.parse(v.endedAt) - Date.parse(v.startedAt)),
      0,
    ) / Math.max(1, history.length) ||
    11.5 * 60000;
  const travelAverage =
    stats.travelAvg ||
    (s.travelHistory || []).reduce((a, v) => a + v.ms, 0) /
      Math.max(1, (s.travelHistory || []).length) ||
    5 * 60000;
  const todo = rows.map((r, i) => ({ r, i })).filter((x) => !donePoint(x.r)),
    now = Date.now();
  const duration = (r) => {
    const vv = history.filter((v) => v.key === routeKey(r));
    return vv.length
      ? vv.reduce(
          (a, v) => a + Date.parse(v.endedAt) - Date.parse(v.startedAt),
          0,
        ) / vv.length
      : visitAverage;
  };
  let remaining = todo.reduce((a, { r }) => a + duration(r) + travelAverage, 0);
  if (active?.day === day)
    remaining = Math.max(
      0,
      remaining -
        Math.min(duration(rows[active.i]), now - Date.parse(active.startedAt)) -
        travelAverage,
    );
  const recommendations = todo
    .map(({ r, i }) => {
      const tasks = s.tasks.filter((t) => !t.done && t.shop === routeKey(r)),
        urgent = tasks.filter(
          (t) => t.priority === "Срочный" || (t.due && t.due <= day),
        ).length,
        missing = resolveShop(r).t?.missing?.length || 0,
        distance = distanceTo(r);
      return {
        r,
        i,
        urgent,
        missing,
        tasks: tasks.length,
        distance,
        score:
          urgent * 100 +
          tasks.length * 10 +
          missing * 5 -
          (Number.isFinite(distance) ? Math.min(30, distance) : 0),
      };
    })
    .sort((a, b) => b.score - a.score || a.i - b.i);
  return {
    remaining,
    visitAverage,
    travelAverage,
    estimatedEnd: new Date(now + remaining),
    next: recommendations[0],
    assumed: !history.length,
  };
}
function routeInsightUI() {
  const x = routeInsight(),
    n = x.next;
  return (
    "<section><details><summary>Окончание дня ≈ " +
    x.estimatedEnd.toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    }) +
    "</summary><p>Средний визит " +
    fmt(x.visitAverage / 60000) +
    " мин (цель 10–13) · переезд " +
    fmt(x.travelAverage / 60000) +
    " мин" +
    (x.assumed ? " · стартовое допущение, истории ещё нет" : "") +
    '</p><label><input type="checkbox" ' +
    (s.routeRecommendations !== false ? "checked" : "") +
    ' onchange="s.routeRecommendations=this.checked;save();render()"> Показывать рекомендацию следующей точки</label>' +
    (s.routeRecommendations !== false && n
      ? "<p>" +
        esc(n.r.name) +
        ": срочных задач " +
        n.urgent +
        ", всего задач " +
        n.tasks +
        ", недостающих групп SKU " +
        n.missing +
        (Number.isFinite(n.distance)
          ? ", " + fmt(n.distance) + " км по прямой"
          : "") +
        ". Исходный порядок сохранён.</p>"
      : "") +
    "</details></section>"
  );
}
function clientCard(r) {
  const key = routeKey(r),
    { t, fm } = resolveShop(r),
    c = s.clients.find((c) => routeKey({ name: c.a, address: c.b }) === key),
    coords = s.pointCoords?.[key],
    visits = (s.visitHistory || []).filter((v) => v.key === key && !v.voided),
    profile = s.clientProfiles?.[key] || {},
    avg = visits.length
      ? visits.reduce(
          (a, v) => a + Date.parse(v.endedAt) - Date.parse(v.startedAt),
          0,
        ) /
        visits.length /
        60000
      : null;
  const query = encodeURIComponent(r.name + " " + (r.address || "")),
    gps = validCoords(coords) ? coords.join(",") : null;
  return (
    '<details class="client-card"><summary>Карточка торговой точки</summary><h3>' +
    esc(r.name) +
    "</h3><p>" +
    esc(r.address || "Адрес не указан") +
    "</p><p>KPI ID: " +
    esc(t?.id || fm?.id || c?.kpiId || "не сопоставлен") +
    "<br>Monolit ID: " +
    esc(c?.monolitId || "не подтверждён") +
    '</p><small>Идентификаторы источников не объединяются автоматически.</small><label>ID Monolit (вручную после проверки)</label><input id="cardMonoId" value="' +
    esc(c?.monolitId || "") +
    '"><label>ID KPI (вручную после проверки)</label><input id="cardKpiId" value="' +
    esc(c?.kpiId || "") +
    '"><button data-key="' +
    esc(key) +
    '" onclick="saveClientIds(this.dataset.key)">Сохранить подтверждённые ID</button><p>GPS: ' +
    esc(gps || "нет координат") +
    '</p><p><a target="_blank" rel="noopener" href="https://yandex.ru/maps/?text=' +
    query +
    '">Яндекс Карты</a> · <a target="_blank" rel="noopener" href="https://2gis.kz/search/' +
    query +
    '">2ГИС</a> · <a target="_blank" rel="noopener" href="https://maps.apple.com/?' +
    (gps ? "ll=" + gps + "&q=" + query : "q=" + query) +
    '">Apple Maps</a></p><p>Средний визит: ' +
    (avg === null ? "нет истории" : fmt(avg) + " мин") +
    "</p><details><summary>История визитов · " +
    visits.length +
    "</summary>" +
    visits
      .slice()
      .reverse()
      .map(
        (v) =>
          "<p>" +
          esc(v.day) +
          " · " +
          esc(v.status) +
          " · " +
          fmt((Date.parse(v.endedAt) - Date.parse(v.startedAt)) / 60000) +
          ' мин <button data-id="' +
          esc(v.id) +
          '" onclick="editVisit(this.dataset.id)">Исправить время</button><button data-id="' +
          esc(v.id) +
          '" onclick="reopenVisit(this.dataset.id)">Отменить ошибочное завершение</button><button data-id="' +
          esc(v.id) +
          '" onclick="confirmVisitOrder(this.dataset.id)">' +
          (v.orderConfirmed
            ? "Заказ подтверждён"
            : "Подтвердить результативность") +
          "</button></p>",
      )
      .join("") +
    "</details><p>Продажи по категориям и SKU: " +
    (t?.sku?.length
      ? "есть присутствие SKU в KPI; количественная история ниже доступна только в сравнении исходных ячеек"
      : "нет количественной истории по этой точке") +
    "</p>" +
    clientQuantitiesUI(t?.id || fm?.id || c?.kpiId) +
    visitTasks(r) +
    '<label>Обещания клиенту</label><textarea id="cardPromise">' +
    esc(profile.promise || "") +
    '</textarea><button data-key="' +
    esc(key) +
    '" onclick="saveClientPromise(this.dataset.key)">Сохранить обещание</button><details><summary>Фотографии полок</summary><label>Добавить фото (сжатие до 1600 px)</label><input type="file" accept="image/*" multiple data-key="' +
    esc(key) +
    '" onchange="saveShelfPhotos(this.dataset.key,this.files)"><button data-key="' +
    esc(key) +
    '" onclick="showShelfPhotos(this.dataset.key)">Показать фотографии и объём</button><div id="shelfPhotos"></div><small>Хранятся локально; включаются во внешнюю JSON-копию с документами.</small></details></details>'
  );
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
        type: "shelf:" + key,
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
    const rows = (await storedDocuments()).filter(
      (x) => x.type === "shelf:" + key,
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
    work = Object.entries(s.workDays || {})
      .filter(([d]) => d >= from && d <= to)
      .reduce(
        (a, [d, w]) =>
          a +
          Math.max(
            0,
            Math.min(
              w.endedAt || Date.now(),
              new Date(monoDay(d, 1) + "T00:00:00").getTime(),
            ) - w.startedAt,
          ),
        0,
      );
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
    workMinutes: work / 60000,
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
    "\nРабота: " +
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
          (r.fit?.length
            ? fmt(
                (r.fit.reduce((a, x) => a + (x.beer || 0), 0) / r.fit.length) *
                  100,
              ) + "%"
            : "нет данных") +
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
async function shareBackup() {
  try {
    const text = JSON.stringify({
        ...s,
        backupVersion: 3,
        appVersion: APP_VERSION,
        documents: await exportDocuments(),
      }),
      file = new File(
        [text],
        "mix-backup-" + new Date().toLocaleDateString("sv-SE") + ".json",
        { type: "application/json" },
      );
    if (file.size > 100 * 1024 * 1024)
      throw Error("Размер копии больше 100 МБ");
    if (navigator.canShare?.({ files: [file] }))
      await navigator.share({ files: [file], title: "Резервная копия MIX" });
    else await backup();
  } catch (e) {
    if (e.name !== "AbortError") alert("Копия не отправлена: " + e.message);
  }
}
async function storageUsage() {
  const el = $("storageUsage");
  if (!el) return;
  try {
    const estimate = await navigator.storage?.estimate?.();
    el.textContent = estimate
      ? "Занято " +
        fmt(estimate.usage / 1024 / 1024) +
        " МБ из ориентировочной квоты " +
        fmt(estimate.quota / 1024 / 1024) +
        " МБ."
      : "Оценка хранилища недоступна";
  } catch {
    el.textContent = "Не удалось оценить хранилище";
  }
}
function dataToolsUI() {
  return (
    '<section><details><summary>Надёжность и внешняя копия</summary><button onclick="shareBackup()">Сохранить / поделиться полной копией</button><button onclick="createCheckpoint(true).then(showCheckpoints).catch(e=>alert(e.message))">Создать контрольный снимок</button><button onclick="showCheckpoints()">Локальные снимки</button><div id="checkpointList"></div><p>До 7 снимков за 7 дней, автоматически при записи с интервалом не чаще часа. Они включают фотографии и документы. При очистке Safari могут исчезнуть вместе с данными; регулярно сохраняйте внешнюю JSON-копию.</p><p role="status">' +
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
    day: false,
    month: false,
    salary: false,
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
  if (p.detail && periodMonth(s.detail?.period) !== today.slice(0, 7))
    items.push("Ожидается детализация за " + today.slice(0, 7));
  if (p.stock && s.stockReport?.importedAt?.slice(0, 10) !== today)
    items.push("Обновите складские остатки");
  if (
    p.day &&
    s.workDays?.[today] &&
    !s.closedDays?.[today] &&
    new Date(now).getHours() >= 18
  )
    items.push("Рабочий день не завершён");
  if (p.month && +today.slice(8) >= 25)
    items.push("Приближается окончание месяца");
  if (
    p.salary &&
    +today.slice(8) > 15 &&
    financeRecord(previousMonth(today.slice(0, 7))).status !== "Выплачена"
  )
    items.push("Ожидается выплата за предыдущий месяц");
  return items;
}
function updateNotices() {
  const el = $("noticeList");
  if (el)
    el.innerHTML =
      notices()
        .map((x) => "<p>" + esc(x) + "</p>")
        .join("") || "<small>Нет активных напоминаний</small>";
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
      day: "Завершение дня",
      month: "Конец месяца",
      salary: "Ожидание зарплаты",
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
    '<label>Лимит переезда, мин</label><input type="number" min="1" max="180" value="' +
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
    if ($("shortcutAutoStatus"))
      $("shortcutAutoStatus").textContent =
        "Передано обработчику отчёта. Результат отображается в разделе импорта.";
  } catch (e) {
    if (el)
      el.textContent =
        "Автоматическая вставка недоступна. Нажмите и удерживайте поле ручной вставки → «Вставить», либо выберите файл.";
  }
}
var pwaRegisterStarted = false;
async function initModern() {
  if (typeof location !== "undefined" && location.hash === "#mix-import") {
    go(0);
    $("view").insertAdjacentHTML("afterbegin", shortcutPanel());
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
  if (visitCurrent() || s.travelStarted)
    return alert("Завершите визит или рабочий день перед обновлением");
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
function homeCenter() {
  const today = new Date().toLocaleDateString("sv-SE"),
    r = routeRows(today),
    done = r.filter(donePoint).length,
    model = forecastModel();
  return (
    '<section id="dailyCenter"><div class="stocktop"><b>' +
    (model.waiting
      ? "Ожидается отчёт " + today.slice(0, 7)
      : "KPI · " + esc(s.detail.dataAsOf || s.detail.importedAt.slice(0, 10))) +
    '</b><button onclick="go(7)">Загрузить</button></div><small>Склад: ' +
    esc(s.stockReport?.importedAt?.slice(0, 10) || "не загружен") +
    "</small><p>Маршрут " +
    done +
    " / " +
    r.length +
    ' ТТ</p><small id="visitClock"></small><div id="noticeList" role="status"></div><p>Приоритет: ' +
    model.rows
      .filter((x) => x.left > 0)
      .sort((a, b) => (b.perDay || 0) - (a.perDay || 0))
      .map((x) => esc(x.cat))
      .join(" · ") +
    '</p><button onclick="homeRoute()">Открыть маршрут</button></section>'
  );
}
function modernUI() {
  while (shelfObjectURLs.length) URL.revokeObjectURL(shelfObjectURLs.pop());
  const view = $("view");
  if (tab === 9)
    view.insertAdjacentHTML(
      "beforeend",
      flashDistUI() + analyticsUI() + dataToolsUI() + iosSettingsUI(),
    );
  if (tab === 10) {
    view.insertAdjacentHTML("beforeend", routeInsightUI());
    const rows = routeRows(routeDate()),
      i =
        reviewIndex() >= 0
          ? reviewIndex()
          : visitCurrent() && !visitCollapsed
            ? activeVisit.i
            : -1;
    if (rows[i]) {
      const card = view.querySelector(".rtcard");
      if (card) card.insertAdjacentHTML("beforeend", clientCard(rows[i]));
    }
  }
  if (tab === 3 && clientEditIndex !== null && s.clients[clientEditIndex]) {
    const c = s.clients[clientEditIndex];
    view.insertAdjacentHTML(
      "beforeend",
      clientCard({ name: c.a, address: c.b }),
    );
  }
  if (tab === 2) {
    const history = Array.from(
      view.querySelectorAll('input[type="checkbox"]'),
    ).filter((x) => x.getAttribute("onchange")?.includes("setMonoIncluded"));
    for (const input of history) {
      const match = input
        .getAttribute("onchange")
        .match(/setMonoIncluded\('([^']+)'/);
      if (match) {
        const day = match[1],
          label = document.createElement("div");
        label.innerHTML =
          "<label>Статус ожидаемой отгрузки " +
          day +
          '</label><select data-day="' +
          day +
          '" onchange="setShipmentStatus(this.dataset.day,this.value)">' +
          [
            ["unknown", "Учёт неизвестен — исключить из прогноза"],
            ["notIncluded", "Подтверждаю: ещё не учтена"],
            ["shippedNotIncluded", "Отгружена и точно ещё не учтена"],
            ["cancelled", "Отменена"],
          ]
            .map(
              ([v, l]) =>
                '<option value="' +
                v +
                '" ' +
                (s.shipmentStatus?.[day] === v ? "selected" : "") +
                ">" +
                l +
                "</option>",
            )
            .join("") +
          "</select>";
        input.closest("label")?.insertAdjacentElement("afterend", label);
      }
    }
  }
  updateNotices();
}
function validateModernState(v, fail) {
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
            Number.isFinite(r[k]),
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
function importUndoState(){const keys=['detail','detailPrevious','detailHistory','kpi','monthArchives','reportMonths','kpiSnapshots','monolit','monoIncluded','shipmentStatus','forecastDate'];return Object.fromEntries(keys.map(k=>[k,structuredClone(s[k]??null)]));}
function undoImport(){if(!s.lastImport)return alert('Нет импорта для отмены');if(!confirm('Отменить последний импорт? Визиты, заметки и задачи сохранятся.'))return;const next={...s};for(const[k,v]of Object.entries(s.lastImport))if(v===null)delete next[k];else next[k]=v;delete next.lastImport;if(commitState(next))render();}
function kpiProjection(state,today,route){
 const month=today.slice(0,7),d=state.detail?.dataAsOf||state.forecastDate;
 if(periodMonth(state.detail?.period)!==month||!validDate(d)||d>today)return null;
 const ship=state.forecastPrefs?.ship??1,lag=state.forecastPrefs?.lag??1,tomorrow=monoDay(today,1),reps=Object.values(state.monolit||{}),past=[],future=[];
 for(let day=month+'-01';day.startsWith(month);day=monoDay(day,1)){if(day<=d&&(route(day).length||state.closedDays?.[day]))past.push(day);if(day>=today&&route(day).length&&!state.closedDays?.[day]&&!state.monolit?.[day]&&monoDay(day,ship).startsWith(month))future.push(day);}
 const snapshotDays=Object.keys(state.kpiSnapshots?.[month]||{}).sort();
 return {tomorrow,days:future.length,items:state.detail.kpi.filter(k=>k.plan>0).map(k=>{
 const cat=k.name,vol=r=>r.rows.filter(x=>x.cat===cat).reduce((a,x)=>a+x.lit,0),reports=reps.filter(r=>!state.monoIncluded?.[r.date]&&state.shipmentStatus?.[r.date]!=='cancelled'&&monoDay(r.date,ship).startsWith(month));
 const eligible=reports.filter(r=>['notIncluded','shippedNotIncluded'].includes(state.shipmentStatus?.[r.date])||monoDay(r.date,ship+lag)>d),sum=rr=>rr.reduce((a,r)=>a+vol(r),0),pending=sum(eligible),next=sum(eligible.filter(r=>monoDay(r.date,ship)<=tomorrow)),goal=state.monthGoals?.[cat]??(cat==='Flash'?100:120),fact=k.fact,plan=k.plan,pct=v=>100*v/plan;
 const recent=reps.filter(r=>r.date<today&&r.date.startsWith(month)&&r.date>=monoDay(today,-14)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10),rate=past.length>=3?fact/past.length:recent.length>=3?sum(recent)/recent.length:null;
 const fraction=route(today).length?route(today).filter(r=>!donePoint(r)).length/route(today).length:0,days=future.reduce((a,x)=>a+(x===today?fraction:1),0),left=Math.max(0,plan*goal/100-fact-pending),end=rate===null?null:pct(fact+pending+rate*days);
 return {cat,goal,fact,plan,pending,todayLit:state.monolit?.[today]?vol(state.monolit[today]):0,tomorrowLit:sum(eligible.filter(r=>monoDay(r.date,ship)===tomorrow)),now:pct(fact),next:pct(fact+next),left,rate,end,low:rate===null?null:pct(fact+pending*.8+rate*.8*days),high:rate===null?null:pct(fact+pending+rate*1.2*days),need:days?left/days:null,uncertain:sum(reports.filter(r=>!eligible.includes(r))),days};
 })};
}
function bindHomeAccordion(){
 const folds=Array.from(document.querySelectorAll('#view .home-fold'));let active=folds.find(x=>x.open)||null;folds.forEach(x=>{if(x!==active)x.open=false;});
 folds.forEach(el=>{const summary=el.querySelector('summary');summary.addEventListener('click',e=>{e.preventDefault();const opening=!el.open;for(const other of folds){other.getAnimations?.().forEach(a=>a.cancel());other.style.height='';other.style.overflow='';if(other!==el)other.open=false;}el.open=opening;active=opening?el:null;});});
}
function chartUI(){const months=[...new Set([localMonth(),...Object.keys(s.kpiSnapshots||{})])].sort().reverse(),month=s.chartMonth||localMonth(),cat=s.chartCat||'BEER',days=Object.keys(s.kpiSnapshots?.[month]||{}).sort(),points=days.map(day=>({day,k:s.kpiSnapshots[month][day].find(k=>k.name===cat)})).filter(x=>x.k),plan=points.at(-1)?.k.plan||0,goal=goalFor(cat),projection=month===localMonth()?kpiProjection(s,new Date().toLocaleDateString('sv-SE'),routeRows):null,p=projection?.items.find(x=>x.cat===cat),lastDay=new Date(+month.slice(0,4),+month.slice(5,7),0).getDate(),max=Math.max(1,plan*goal/100,...points.map(x=>x.k.fact),p?.end?plan*p.end/100:0)*1.1,x=day=>20+(+day.slice(8)-1)/(lastDay-1)*300,y=v=>175-v/max*145;
 const line=points.map((v,i)=>(i?'L':'M')+x(v.day)+','+y(v.k.fact)).join(' '),observed=points.map((v,i)=>'<circle tabindex="0" role="button" aria-label="'+esc(v.day+' '+fmt(v.k.fact)+' л')+'" cx="'+x(v.day)+'" cy="'+y(v.k.fact)+'" r="5" data-day="'+v.day+'" data-lit="'+v.k.fact+'" onclick="showChartPoint(this.dataset.day,+this.dataset.lit,'+plan+')" onkeydown="if(event.key===\'Enter\')this.click()"><title>'+esc(v.day)+' · '+fmt(v.k.fact)+' л</title></circle>').join('');
 return '<section id="kpiCharts"><h3>Динамика KPI</h3><label>Месяц</label><select onchange="s.chartMonth=this.value;save();render()">'+months.map(m=>'<option '+(m===month?'selected':'')+'>'+m+'</option>').join('')+'</select><div class="stockchips">'+['BEER','Flash','CSD','Lipton'].map(c=>'<button class="'+(cat===c?'selected':'')+'" onclick="s.chartCat=\''+c+'\';save();render()">'+c+'</button>').join('')+'</div>'+(points.length?'<svg viewBox="0 0 340 200" role="img" aria-label="Факт и прогноз '+cat+'" style="width:100%;overflow:visible"><path d="M20,175 L320,'+y(plan*goal/100)+'" fill="none" stroke="#f4c36b" stroke-dasharray="3 3"/><path d="'+line+'" fill="none" stroke="#66d5ac" stroke-width="3"/>'+(p&&points.length&&p.end!==null?'<path d="M'+x(points.at(-1).day)+','+y(points.at(-1).k.fact)+' L320,'+y(plan*p.end/100)+'" stroke="#a8c7ff" stroke-dasharray="7 4" fill="none"/>':'')+(p&&points.length?'<path d="M'+x(points.at(-1).day)+','+y(points.at(-1).k.fact)+' L'+x(projection.tomorrow)+','+y(plan*p.next/100)+'" stroke="#c2a8ff" stroke-dasharray="2 3" fill="none"/>':'')+observed+'</svg><small>Зелёная — факт; жёлтая — целевой темп; фиолетовая — после ожидаемого вывоза; пунктир — прогноз месяца.</small><p id="chartPoint" role="status">Нажмите точку: дата, литры и процент</p><details><summary>Ежедневные изменения и заявки</summary>'+points.map((v,i)=>'<p>'+v.day+' · изменение KPI '+(i?fmt(v.k.fact-points[i-1].k.fact)+' л за интервал с '+points[i-1].day:'нет предыдущего снимка')+' · заявки '+fmt((s.monolit?.[v.day]?.rows||[]).filter(r=>r.cat===cat).reduce((a,r)=>a+r.lit,0))+' л</p>').join('')+'</details>':'<p>Нет снимков за этот месяц. История не восстанавливается вымышленными значениями.</p>')+'</section>';
}
function dailySalesChart(month,cat,points){const dates=[...new Set([...points.map(x=>x.day),...Object.keys(s.monolit||{}).filter(d=>d.startsWith(month))])].sort(),data=dates.map(d=>{const i=points.findIndex(p=>p.day===d);return {d,actual:i>0?points[i].k.fact-points[i-1].k.fact:null,orders:(s.monolit?.[d]?.rows||[]).filter(r=>r.cat===cat).reduce((a,r)=>a+r.lit,0)};}),max=Math.max(1,...data.flatMap(d=>[Math.abs(d.actual||0),Math.abs(d.orders)])),step=300/Math.max(1,data.length);return '<h3>Литры: изменения KPI и заявки</h3><svg viewBox="0 0 340 180" role="img" aria-label="Изменения KPI и заявки" style="width:100%"><path d="M15 115H325" stroke="#64748b"/>'+data.map((r,i)=>[r.actual,r.orders].map((v,j)=>v===null?'':'<rect x="'+(20+i*step+j*step/2)+'" y="'+(v>=0?115-v/max*90:115)+'" width="'+Math.max(1,step/2-2)+'" height="'+Math.max(1,Math.abs(v)/max*90)+'" fill="'+(j?'#a8c7ff':'#66d5ac')+'"><title>'+r.d+' · '+(j?'заявки':'изменение с предыдущего снимка')+' '+fmt(v)+' л</title></rect>').join('')).join('')+'</svg><small>Зелёный — изменение между доступными снимками, синий — заявки Monolit. Пропуски факта не заменяются нулями.</small>';}
function showChartPoint(day,lit,plan){$('chartPoint').textContent=day+' · '+fmt(lit)+' л · '+(plan?fmt(lit/plan*100)+'%':'нет плана');}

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
      if (rolloverMonth()) render();
      scheduleMonthCheck();
    },
    Math.max(1000, next - now + 1000),
  );
}
document.addEventListener("visibilitychange", () => scheduleMonthCheck());
scheduleMonthCheck();
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopRouteGeo();
    syncRouteClock();
  } else {
    rolloverMonth();
    syncRouteGeo();
    syncRouteClock();
  }
});
window.addEventListener("pagehide", () => {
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
rolloverMonth();
routeMigrateNotes();
render();
initModern();
