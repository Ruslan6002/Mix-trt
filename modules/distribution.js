
function fdNorm(t) {
  return String(t || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^а-яa-z0-9]+/g, " ")
    .trim();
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
