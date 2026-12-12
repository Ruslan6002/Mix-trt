const APP_VERSION = "0.14.0-stable";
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

var projectionCache=null;

let detailTab = "plan",
  detailQuery = "",
  detailGroup = "Все",
  detailOnly = true;

let pendingFileImport = Promise.resolve();

let stockQuery = "";

let stockCompareIndex = null;

let clientEditIndex =
  Number.isInteger(restoredUI.client) &&
  s.clients[restoredUI.client]?.a === restoredUI.clientName
    ? restoredUI.client
    : null;

var indexedClients, indexedRoutes, currentOutletIndex;

let routeFilter = ["all","up","down","same","missing","note"].includes(restoredUI.routeFilter) ? restoredUI.routeFilter : "all",
  routeQuery =
    typeof restoredUI.routeQuery === "string" ? restoredUI.routeQuery : "";

// Navigation state is separate from the time record. Reading another date or a
// completed point must never stop a trip or change the active visit.
let routePoint = null, visitConflict = null;
let activeVisit = Object.hasOwn(s, "activeVisit") ? s.activeVisit : restoredUI.visit || null;
let visitCollapsed = true, routeReview = null;

// Kept as a callable entry point for older sessions/bookmarks.

const routeFilterLabels = {all:"Все точки", up:"FIT улучшился", down:"FIT снизился", same:"FIT без изменений", note:"Есть заметка", missing:"Нет данных FIT",significant:"Существенное ухудшение FIT"};

let pendingInlineNote = null, inlineNoteTimer = null;

let fdWorkerPromise,
  fdCandidates = [];

if (!s.weekRoute) {
  s.weekRoute = {};
  save();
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

const reportFitIndexes = new WeakMap();

let salesFitGroup="", salesFitQuery="";
let beerMatrix="1d",fitGuideType="pepsi",fitGuideSection="beer";

let priceCalcRows=[{name:"",price:"",qty:"1",pack:"1",mode:"unit"}],priceCalcCons=false;

// Shared identities for the importers, shelf checks and order list.

// View state is session-only; business data and an active visit are in mix-v1.
let renderedScope = null,
  viewStates =
    restoredUI.views && typeof restoredUI.views === "object"
      ? restoredUI.views
      : {};

// FIT DIOT: November 2026 cascade, pages 3 and 8, Zhezkazgan.
// Applicability and sale must be confirmed by the user, never inferred from a name.

const exclusionReasons = [
  "Не производится",
  "Дубликат",
  "Старый артикул",
  "Не мой ассортимент",
  "Ошибка распознавания",
  "Другое",
];
let excludingStock = null;

let routeLocation = null,
  geoWatch = null,
  geoGeneration = 0,
  geoBlocked = false,
  lastGeoRefresh = 0,
  routeClockInterval = null;

let dismissedTravelReminder = null, dismissedVisitReminder = null;

// v0.13: all report identity is derived from workbook cells, never attachment names.

const shelfObjectURLs = [];

// Checkpoints are local recovery only. They deliberately use a separate database from originals.
var checkpointQueued = false,
  lastCheckpoint = 0,
  checkpointIssue = "";

var pwaRegisterStarted = false;

let monthTimer = null;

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
if(!storageProblem){const migrated=routeIdentities(s);if(migrated!==s && commitState(migrated) && s.activeVisit)activeVisit=s.activeVisit;}
rolloverMonth();
refreshForecastDay();
routeMigrateNotes();
render();
initModern();
