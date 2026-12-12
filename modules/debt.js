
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
  for (const [shop,items] of groups) html+='<details open><summary>'+esc(shop)+'</summary>'+items.map(r=>'<p><b>№ '+esc(r.number)+'</b> от '+esc(r.date)+'<br>'+fmt(r.planned+r.overdue)+' ₸'+(r.overdue?' · Просрочено '+fmt(r.overdue)+' ₸'+(r.days?' · '+esc(r.days)+' дн.':''):'')+' <span id="debtOutlet'+report.items.indexOf(r)+'"><button onclick="chooseDebtOutlet('+report.items.indexOf(r)+')">Привязка ТТ</button></span></p>').join("")+'</details>';
  return html+'</section>';
}

function debtInvoiceKey(r) {
  return JSON.stringify([r.agent,r.shop,r.date,r.number]);
}

function chooseDebtOutlet(index) {
  const row=s.debtReport?.items?.[index];
  if(!row)return;
  const el=$('debtOutlet'+index);
  el.innerHTML='<select aria-label="Торговая точка"><option value="">Без привязки</option>'+
    s.clients.map(c=>'<option value="'+esc(c.localId)+'" '+(s.debtOutletLinks?.[debtInvoiceKey(row)]===c.localId?'selected':'')+'>'+esc(c.a+' · '+c.b)+'</option>').join('')+
    '</select><button onclick="saveDebtOutlet('+index+',this.previousElementSibling.value)">Сохранить привязку</button>';
}

function saveDebtOutlet(index,id) {
  const row=s.debtReport?.items?.[index];
  if(!row || (id && !s.clients.some(c=>c.localId===id)))return;
  const links={...s.debtOutletLinks};
  if(id)links[debtInvoiceKey(row)]=id;else delete links[debtInvoiceKey(row)];
  if(commitState({...s,debtOutletLinks:links}))render();
}

function selectDebtAgent(value) {
  const agents=[...new Set(s.debtReport.items.map(row=>row.agent))].sort((a,b)=>a.localeCompare(b,"ru"));
  if (commitState({...s,debtAgent:value===""?null:agents[Number(value)]})) render();
}
