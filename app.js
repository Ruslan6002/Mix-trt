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
  restoredUI.tab <= 10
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
      : paths[i]) +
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
function render() {
  rolloverMonth();
  rememberView();
  $("nav").innerHTML = [0, 7, 10, 3, 4, 9]
    .map(
      (i) =>
        '<button class="' +
        (tab === i || (i === 9 && ![0, 7, 10, 3, 4].includes(tab))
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
    h =
      '<div class="pagehead">Рабочий день</div><div class="meta"><small>' +
      esc(
        new Date().toLocaleDateString("ru-RU", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
      ) +
      "</small><small>Локальные данные</small></div>" +
      homeActions() +
      closeMonthUI() +
      monthArchiveUI() +
      '<div class="grid kpis">' +
      s.kpi
        .map((k) => {
          let p = k.plan ? (k.fact / k.plan) * 100 : 0,
            goal = goalFor(k.name);
          return (
            '<section class="kpi" style="--tone:' +
            (k.plan
              ? p >= 100
                ? "#66d5ac"
                : p >= 90
                  ? "#f4c36b"
                  : "#ff929b"
              : "#a8c7ff") +
            '"><small>' +
            esc(k.name) +
            "</small><h2>" +
            (k.plan ? fmt(p) + "%" : "—") +
            '</h2><progress max="' +
            goal +
            '" value="' +
            Math.min(goal, p) +
            '"></progress><small>До ' +
            goal +
            "%: " +
            (k.plan
              ? fmt(Math.max(0, (k.plan * goal) / 100 - k.fact)) + " л"
              : "—") +
            "</small></section>"
          );
        })
        .join("") +
      "</div>" +
      monoSummary() +
      '<section><h3>Импорт отчёта</h3><input type="file" accept=".pdf,.txt,.xlsx,.xls,.html,.htm" onchange="if(this.files[0])importSelected(this.files[0])"><button onclick="contextualClipboard()">Вставить отчёт из буфера</button><details><summary>Если вставка не работает</summary><textarea id="shortcutpaste" placeholder="Вставьте код из команды"></textarea><button onclick="importShortcut(true)">Обработать</button></details><p id="shortcutstatus" role="status"></p></section>' +
      stockAlert() +
      '<section><h3>Быстрые действия</h3><div class="menu">' +
      shortcut(7, "Загрузить KPI") +
      shortcut(4, "Остатки") +
      shortcut(8, "ChatGPT") +
      shortcut(1, "Задачи · " + s.tasks.filter((t) => !t.done).length) +
      "</div></section><section><details><summary>Ручное обновление KPI</summary>" +
      s.kpi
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
      '<button onclick="updateKpi()">Сохранить</button></details></section><button onclick="backup()">Экспорт данных</button>';
  } else if (tab === 2) {
    h = forecastUI() + monoUI();
  } else if (tab === 9) {
    h =
      '<div class="pagehead">Все инструменты</div><section><div class="menu">' +
      [1, 2, 3, 4, 5, 6, 7, 8].map((i) => shortcut(i)).join("") +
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
    h = detailUI();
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
  bindLabels();
  restoreView();
  updateRouteClock();
  syncRouteGeo();
  syncRouteClock();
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
    p = s.detailPrefs || { goal: 100, days: 2 };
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
            [90, 100, 110, 120]
              .map(
                (v) =>
                  "<option " +
                  (v === p.goal ? "selected" : "") +
                  ">" +
                  v +
                  "</option>",
              )
              .join("") +
            '</select></div><div><label>Рабочих дней осталось</label><input id="ddays" type="number" min="1" value="' +
            p.days +
            '" onchange="detailResults()"></div></div></section><div id="dresults">' +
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
        fmt(left / days) +
        " л</strong></div></div>" +
        (k.name.toLowerCase().includes("flash")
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
    days = Math.max(1, +$("ddays").value || 1);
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
    if (beerCol < 0 || nonCol < 0) throw Error("Нет итоговых критериев FIT");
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
    if (!report.shops.length || !report.fit.length)
      throw Error("Нет данных торговых точек");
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
    report.sourceHash = await sha256(sourceBytes);
    report.sheetData = normalizedWorkbook(w, x);
    report.dataHash = await sha256(JSON.stringify(report.sheetData));
    report.dataAsOf = workbookAsOf(w, x, period);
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
    dayStatsUI(day)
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
    s = {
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
    (p.lag ?? 0) +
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
        monoDay(r.date, (p.ship ?? 1) + (p.lag ?? 0)) < d,
    )
    .flatMap((r) => r.rows)
    .filter((r) => r.cat === cat)
    .reduce((a, r) => a + r.lit, 0);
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
  let f = monoForecast(),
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
      Number.isInteger(ui.tab) && ui.tab >= 0 && ui.tab <= 10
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
function updateRouteClock() {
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
    next.forecastDate = "";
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
function forecastUI() {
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
  if (tab === 0) {
    view.insertAdjacentHTML("afterbegin", homeCenter());
    view.insertAdjacentHTML("beforeend", financeHome() + forecastUI());
    for (const el of Array.from(view.children)) {
      if (
        el.tagName === "SECTION" &&
        el.id !== "dailyCenter" &&
        !el.querySelector("details") &&
        !el.querySelector('input[type="file"]')
      ) {
        const title = el.querySelector("h3")?.textContent;
        if (title) {
          const d = document.createElement("details"),
            summary = document.createElement("summary");
          summary.textContent = title;
          d.append(summary);
          while (el.firstChild) d.append(el.firstChild);
          el.append(d);
        }
      }
    }
  }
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
