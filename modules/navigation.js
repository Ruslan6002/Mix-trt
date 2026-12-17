
function go(i) {
  if(!Number.isInteger(i)||i<0||i>=tabs.length||i===5)i=9;
  rememberView();
  tab = i;
  render();
}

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
  if(tab!==11)closeOrderCamera();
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
    h = '<div class="pagehead">Прайс и калькулятор</div><button onclick="go(9)">← Инструменты</button>'+priceBookUI()+photoOrderUI()+priceCalcUI();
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

function bindHomeAccordion(){
 const folds=Array.from(document.querySelectorAll('#view .home-fold'));let active=folds.find(x=>x.open)||null;folds.forEach(x=>{if(x!==active)x.open=false;});
 folds.forEach(el=>{const summary=el.querySelector('summary');summary.addEventListener('click',e=>{e.preventDefault();const opening=!el.open;for(const other of folds){other.getAnimations?.().forEach(a=>a.cancel());other.style.height='';other.style.overflow='';if(other!==el)other.open=false;}el.open=opening;active=opening?el:null;});});
}
