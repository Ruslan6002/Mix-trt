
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

function shelfOutletKeys(key) {
  const [name,address]=String(key).split('\u001f');
  const c=outletForKey(key);
  return c?.localId?['local:'+c.localId,...(c.addressAliases||[]).filter(a=>outletForKey(a)?.localId===c.localId)]:[key];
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
