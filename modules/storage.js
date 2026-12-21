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

async function backupFile(compact=false) {
  await writeTail;
  rememberView(); persistUI();
  const state={...s};
  if(compact) delete state.fitGuidePhotos;
  const documents=await exportDocuments(compact);
  const payload={...state,backupVersion:3,appVersion:APP_VERSION,uiState:readUI(),documents,
    backupMode:compact?'compact':'full'};
  await verifyBackupUndo(state,documents);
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

async function restoreMix(file,localPrevious=false) {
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
    if (localPrevious && parsed.lastImport?.document) {
      const type='import-undo:'+parsed.lastImport.document;
      const row=(await storedDocuments()).find(r=>r.type===type);
      if (!row || await sha256(await row.file.arrayBuffer())!==parsed.lastImport.document)
        throw Error('Не найден корректный снимок отмены');
    } else await verifyBackupUndo(parsed,parsed.documents||[]);
    const docs = decodeDocuments(parsed.documents);
    delete parsed.documents;
    const v = validateMix(parsed), backupUI = v.uiState || {};
    Object.assign(v,routeIdentities(v));
    await ensureReportPayloads(v, docs);
    if (
      !confirm(
        "Восстановить данные и документы из копии? Текущее состояние будет сохранено перед восстановлением. Существующие документы останутся на устройстве.",
      )
    )
      return;
    await writeTail;
    if (storageProblem) throw Error("Хранилище недоступно");
    await restoreDocuments(docs.filter(row=>!row.type.startsWith('shelf:')));
    const restored = cleanLegacy(v);
    delete restored.uiState;
    delete restored.appVersion;
    delete restored.backupVersion;
    if (!await enqueueState(JSON.stringify(restored),true)) return;
    projectionCache=healthCache=chartCache=null;
    storageProblem = "";


    const ui = backupUI;
    tab = Number.isInteger(ui.tab) && ui.tab >= 0 && ui.tab < tabs.length && ![5, 10].includes(ui.tab)
      ? ui.tab
      : 0;
    viewStates = ui.views || {};
    renderedScope = null;


    try {
      sessionStorage.removeItem("mix-ui");
      sessionStorage.removeItem("mix-scroll");
    } catch {}
    rolloverMonth();

    render();
    alert("Резервная копия восстановлена.");
  } catch (e) {
    alert("Копия не восстановлена: " + e.message);
  }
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
    if(row.type.startsWith('shelf:')) continue;
    if(row.type.startsWith('import-undo:') && row.type!=='import-undo:'+s.lastImport?.document) continue;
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

async function restoreDocuments(rows) {
  if (!rows.length) return;
  const current = await storedDocuments(),
    add = [];
  for (const row of rows) {
    let same = false;
    for (const old of [...current, ...add]) {
      if (old.type !== row.type || old.name !== row.name || old.file.size !== row.file.size) continue;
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
  await writeTail;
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
        const seen = new Set([snapshot.hash]);
        for (const x of old) {
          if (seen.has(x.hash) || x.at < at - 7 * 86400000 || seen.size >= 7) st.delete(x.at);
          else seen.add(x.hash);
        }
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

async function verifyBackupUndo(state,documents) {
  const hash=state.lastImport?.document;
  if(!hash)return;
  const doc=documents.find(d=>d.type==='import-undo:'+hash);
  if(!doc || typeof doc.base64!=='string')throw Error('В копии отсутствует снимок отмены импорта');
  const bytes=Uint8Array.from(atob(doc.base64),c=>c.charCodeAt(0));
  if(await sha256(bytes)!==hash)throw Error('Повреждён снимок отмены импорта');
}

async function restorePrevious() {
  let raw = unpackState(await readState("previous"));
  if (!raw) return alert("Нет предыдущего состояния");
  return restoreMix({ text: async () => raw },true);
}

async function sha256(value) {
  const bytes =
    typeof value === "string" ? new TextEncoder().encode(value) : value;
  if (!globalThis.crypto?.subtle)
    throw Error("SHA-256 недоступен: откройте сайт по HTTPS");
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
