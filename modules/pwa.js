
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
