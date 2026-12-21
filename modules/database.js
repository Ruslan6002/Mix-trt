// Keep the JSON backup format independent of the on-disk representation.
let stateDB, writeTail = Promise.resolve(true), generation = 0, stateBytes = 0;
let localSizes = [];
function measureLocal() {
  return Object.keys(localStorage).map(key => [key, 2*(key.length + localStorage.getItem(key).length)]);
}

function cleanLegacy(state) {
  const next = routeIdentities(state);
  for (const key of ['routes','weekRoute','routeDay','routeNotes','routeNoteIds','pointCoords',
    'clientProfiles','visitHistory','travelHistory','activeVisit','activeTravel','travelStarted','travelDay','visitLimit','morningPlans'])
    delete next[key];
  for (const archive of Object.values(next.monthArchives || {})) {
    delete archive.visits;
    delete archive.travels;
  }
  return next;
}

function packState(raw) {
  const data = JSON.parse(raw);
  // detailPrevious usually repeats a complete history entry. Only fold exact matches.
  let previous = -1;
  if (data.detailPrevious && Array.isArray(data.detailHistory)) {
    const key = JSON.stringify(data.detailPrevious);
    previous = data.detailHistory.findIndex(x => JSON.stringify(x) === key);
    if (previous >= 0) data.detailPrevious = null;
  }
  const orders=[];
  for (const [month,archive] of Object.entries(data.monthArchives||{})) {
    for (const [day,report] of Object.entries(archive.monolit||{})) {
      if (data.monolit?.[day] && JSON.stringify(report)===JSON.stringify(data.monolit[day])) {
        orders.push([month,day]);
        archive.monolit[day]=null;
      }
    }
  }
  return JSON.stringify({data,previous,orders});
}
function unpackState(value) {
  if (value == null) return null;
  const {data,previous,orders=[]} = JSON.parse(value);
  for (const [month,day] of orders) data.monthArchives[month].monolit[day]=data.monolit[day];
  if (previous >= 0) data.detailPrevious = data.detailHistory[previous];
  return JSON.stringify(data);
}

function readState(key) {
  return new Promise((resolve,reject)=>{
    const request = stateDB.transaction('state').objectStore('state').get(key);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function writeState(raw, restore=false, legacyPrevious=null) {
  const expected = persistedRaw, packed = packState(raw);
  if (unpackState(packed) !== raw) throw Error('Ошибка упаковки данных');
  await new Promise((resolve,reject)=>{
    const tx = stateDB.transaction('state','readwrite'), store = tx.objectStore('state');
    let failure;
    tx.onabort = () => reject(failure || tx.error || Error('Запись прервана'));
    tx.oncomplete = () => resolve();
    const current = store.get('current');
    current.onsuccess = () => {
      try {
        if (unpackState(current.result) !== expected) throw Error('Данные изменились в другой вкладке. Обновите страницу.');
        if (restore && expected && expected !== raw) store.put(current.result,'previous');
        if (legacyPrevious) store.put(packState(legacyPrevious),'previous');
        store.put(packed,'current');
        const check = store.get('current');
        check.onsuccess = () => {
          if (check.result !== packed) {
            failure = Error('Ошибка проверки записи');
            tx.abort();
          }
        };
      } catch(e) { failure=e; try { tx.abort(); } catch {} }
    };
  });
  persistedRaw = raw;
  stateBytes = new Blob([packed]).size;
}

async function openState() {
  stateDB = await new Promise((resolve,reject)=>{
    const req = indexedDB.open('mix-assistant-state',1);
    req.onupgradeneeded = () => req.result.createObjectStore('state');
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error('Закройте другие вкладки MIX'));
    req.onsuccess = () => resolve(req.result);
  });
  stateDB.onversionchange = () => stateDB.close();
  const packed = await readState('current');
  persistedRaw = unpackState(packed);
  try { localSizes = measureLocal(); } catch {}
  if (persistedRaw) {
    stateBytes = new Blob([packed]).size;
    return validateMix(JSON.parse(persistedRaw));
  }
  const old = localStorage.getItem('mix-v1'), before = localStorage.getItem('mix-before-restore');
  const data = old === null ? structuredClone(initial) : validateMix(JSON.parse(old));
  const raw = JSON.stringify(cleanLegacy(data));
  let previous;
  try { if (before) previous=JSON.stringify(JSON.parse(before)); }
  catch { /* Keep an unreadable legacy restore point untouched. */ }
  await writeState(raw,false,previous);
  if (unpackState(await readState('current')) !== raw ||
      (previous && unpackState(await readState('previous')) !== previous))
    throw Error('Ошибка проверки миграции');
  if (old !== null && localStorage.getItem('mix-v1') === old) localStorage.removeItem('mix-v1');
  if (previous && localStorage.getItem('mix-before-restore') === before) localStorage.removeItem('mix-before-restore');
  return JSON.parse(raw);
}

function enqueueState(raw,restore=false) {
  const ticket = generation;
  writeTail = writeTail.then(async()=>{
    if (ticket !== generation) return false;
    try {
      if (raw !== persistedRaw) await writeState(raw,restore);
      if (restore) s=JSON.parse(raw);
    } catch(e) {
      generation++;
      s = persistedRaw ? JSON.parse(persistedRaw) : structuredClone(initial);
      projectionCache=healthCache=chartCache=null;
      alert('Не удалось сохранить данные ('+e.name+'): '+e.message);
      render();
      return false;
    }
    queueCheckpoint();
    return true;
  });
  return writeTail;
}
async function commitImport(next) {
  return commitState(next) && await writeTail;
}

function storageSummary() {
  const sizes = rows => rows.map(([key,n])=>esc(key)+' '+fmt(n)+' Б').join(' · ') || 'пусто';
  let now;
  try { now=sizes(measureLocal()); } catch { now='недоступно'; }
  return '<section><details><summary>IndexedDB · данные MIX '+fmt(stateBytes/1048576)+' МБ</summary>'+
    '<small style="overflow-wrap:anywhere">localStorage (оценка UTF-16) · '+now+
    (localSizes.some(([key])=>key==='mix-v1')?'<br>До миграции · '+sizes(localSizes):'')+
    '</small><button onclick="storageUsage()">Документы и квота</button><p id="storageUsage"></p></details></section>';
}

// Checkpoints contain their own documents. Keep both live undo references,
// plus recent staging files which another tab may still be committing.
async function cleanOldDocuments() {
  const keep = new Set();
  for (const key of ['current','previous']) {
    const value = unpackState(await readState(key));
    if (value) keep.add('import-undo:'+JSON.parse(value)?.lastImport?.document);
  }
  const db = await docDB();
  try {
    await new Promise((ok,no)=>{
      const tx=db.transaction('files','readwrite'), request=tx.objectStore('files').openCursor();
      request.onsuccess=()=>{
        const cursor=request.result;
        if (!cursor) return;
        const {type,date}=cursor.value;
        if (type?.startsWith('shelf:') ||
            (type?.startsWith('import-undo:') && !keep.has(type) && Date.parse(date)<Date.now()-86400000))
          cursor.delete();
        cursor.continue();
      };
      tx.oncomplete=ok;
      tx.onabort=()=>no(tx.error);
    });
  } finally { db.close(); }
}
