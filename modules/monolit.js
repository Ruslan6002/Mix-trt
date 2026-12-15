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
  const halfUnit = text => 0.5 * 10 ** -(text.trim().split(/[.,]/)[1]?.length || 0);
  let rowTolerance = 0;
  let num = (t) => Number(t.trim().replace(/\s/g, "").replace(",", ".")),
    rows = [...doc.querySelectorAll('#Table5 tr[id="t0"]')].map((tr) => {
      let [id, name, q, , dal, , sum] = [...tr.cells].map((t) =>
        t.textContent.trim(),
      );
      if (dal) rowTolerance += halfUnit(dal);
      let qty = num(q),
        money = num(sum),
        reported = num(dal) * 10,
        v = name.match(/(?:бан|бут|pet|пэт|кег[аи]?|keg)\.?\s*(\d+(?:[.,]\d+)?)/i),
        lit = v ? qty * Number(v[1].replace(",", ".")) : reported,
        cat = /(?:^|\s)(?:тара|пустая кега|залог)(?:\s|$)/i.test(name) ? "Прочее" : /flash/i.test(name)
          ? "Flash"
          : /lipton/i.test(name)
            ? "Lipton"
            : /pepsi|пепси|7\s*[- ]?(?:up|ап)|mirinda|миринда|mountain dew/i.test(name)
              ? "CSD"
              : /пиво|пивной напиток|grimbergen|beerkhan|аббатское|пенная кружка|лещ светлое|гост-3473|легенда №10|алма-ата жигулевское|holsten|carlsberg|kronenbourg|карлсберг|х[оo]льстен|жатецкий|zatecky|большая кружка|дербес|кроненбург|garage|somersby/i.test(
                    name,
                  )
                ? "BEER"
                : "Прочее";
      if (/(?:^|\s)(?:тара|пустая кега|залог)(?:\s|$)/i.test(name))lit=0;
      if (![qty, money, lit, reported].every(Number.isFinite))
        throw Error("Ошибка строки " + id);
      return {
        id,
        name,
        qty,
        money,
        lit,
        cat,
        reported, volumeSource:v?"package":"dal",
        volumeWarning:!!v && cat!=="Прочее" && Math.abs(lit-reported)>5*Math.pow(10,-(dal.split(/[.,]/)[1]?.length||0))+1e-8,
        promo: /sell[\s-]*in/i.test(name),
      };
    });
  if (!rows.length) throw Error("Нет товарных строк");
  let footer = doc.querySelector('#Table5 tr[id="t1"]');
  if (!footer) throw Error("Нет итоговой строки");
  let f = [...footer.cells].map((t) => t.textContent),
    total = rows.reduce((a, r) => a + r.money, 0);
  if (
    !Number.isFinite(num(f[5])) || Math.abs(total - num(f[5])) > 0.05 ||
    rows.reduce((a, r) => a + r.qty, 0) !== num(f[1])
  )
    throw Error("Итоги не совпадают");
  if(f[3]?.trim()){
    const sumDal=rows.reduce((sum,r)=>sum+r.reported/10,0);
    const tolerance = rowTolerance + halfUnit(f[3]);
    if(!Number.isFinite(num(f[3])) || Math.abs(sumDal-num(f[3]))>tolerance+1e-7)
      throw Error('Не совпадает контрольный итог в декалитрах');
  }
  return { date, rows, total };
}

async function monoLoad(html) {
  try {
    const doc=new DOMParser().parseFromString(safeReportHTML(html),'text/html');
    const header=doc.querySelector('#Table2')?.textContent||'';
    const found=header.match(/за\s+(\d{2})\.(\d{2})(?:\.(\d{4}))?\b/i);
    if(!found) throw Error('Не найден день отчёта Monolit');
    const today=new Date().toLocaleDateString('sv-SE');
    let year=found[3];
    if(!year) {
      const recent=[today.slice(0,4),String(Number(today.slice(0,4))-1)].find(y=>{
        const d=y+'-'+found[2]+'-'+found[1];
        return validDate(d)&&d<=today&&d>=monoDay(today,-7);
      });
      year=recent||prompt('В отчёте '+found[1]+'.'+found[2]+' нет года. Укажите год Monolit',today.slice(0,4));
      if(year===null) return salesImportFeedback('Импорт Monolit отменён');
    }
    const report=monoParse(html,year),day=report.date,month=day.slice(0,7);
    const previous=allMonthlyOrders(s)[day];
    const fingerprint=await sha256(JSON.stringify([day,report.rows,report.total]));
    const sameRows=(a,b)=>a.length===b.length && a.every((r,i)=>['id','name','qty','money','lit','cat','promo'].every(k=>r[k]===b[i][k]));
    if(previous && (previous.receipts?.includes(fingerprint)||sameRows(previous.rows,report.rows))) return salesImportFeedback('Monolit · '+day+' · повторный отчёт, строки уже учтены');
    const receivedAt=new Date().toISOString();
    if(previous && !confirm('Это накопительный отчёт за '+day+'? ОК — заменить итог дня. Отмена — уточнить отдельную партию.')) {
      if(!confirm('Прибавить файл как отдельную партию? Отмена сохранит прежний отчёт.')) return salesImportFeedback('Импорт отменён');
      report.rows=previous.rows.concat(report.rows);
      report.total+=previous.total;
    }
    report.stage=previous?.stage==='final'?'final':'interim';
    if(previous?.accounted)report.accounted={...previous.accounted};
    report.receipts=[...(previous?.receipts||[]),fingerprint];
    const categories=['BEER','Flash','CSD','Lipton','Прочее'];
    const volumes=Object.fromEntries(categories.map(k=>[k,salesVolume(report,k)]));
    const delta=Object.fromEntries(categories.map(k=>[k,volumes[k]-salesVolume(previous,k)]));
    report.versions=[...(previous?.versions||[]),{at:receivedAt,stage:report.stage,rows:report.rows.length,total:report.total,volumes,delta}];
    report.review=!!previous && (previous.review || previous.accounted || s.monoIncluded?.[day] || ['notIncluded','shippedNotIncluded','cancelled'].includes(s.shipmentStatus?.[day])) && categories.some(k=>Math.abs(delta[k])>(s.reconciliationTolerance??1));
    const keys=['monolit','monoIncluded','shipmentStatus','salesImportLog'];
    const dispatchMonth=shipmentDay(s.workCalendar,day,s.forecastPrefs?.ship??1).slice(0,7),archive=s.monthArchives?.[dispatchMonth];
    if(archive) keys.push('monthArchives');
    const lastImport=await stashImportUndo(importUndoState(keys));
    const next={...s,lastImport,monolit:{...s.monolit,[day]:report},
      monoIncluded:{...s.monoIncluded},shipmentStatus:{...s.shipmentStatus},
      salesImportLog:appendImportLog('Monolit',day,report.rows.length,'Monolit HTML',delta,report.rows.filter(r=>r.volumeWarning).length)};
    if(archive) next.monthArchives={...s.monthArchives,[dispatchMonth]:{...archive,monolit:{...archive.monolit,[day]:report}}};
    if(!commitState(next)) throw Error('Отчёт не сохранён');
    render();
    return salesImportFeedback('Monolit · '+day+' · '+month+' · строк '+report.rows.length+' · сохранён · ошибок 0 · расхождений объёма '+report.rows.filter(r=>r.volumeWarning).length);
  } catch(e) {
    const msg='Ошибка Monolit: '+e.message;
    if(!$('salesImportStatus')&&!$('detailstatus')&&!$('shortcutstatus')) alert(msg);
    return salesImportFeedback(msg);
  }
}

function reconciliationUI(r) {
  if(!r)return '<p>Нет сопоставимой пары снимков и ожидаемых заявок для сверки.</p>';
  return '<p>Сверка '+esc(r.from)+' → '+esc(r.to)+' · ожидалось '+forecastLit(r.expected)+
    ' · прирост KPI '+forecastLit(r.actual)+' · разница '+signedChange(r.difference,'л')+'<br>'+
    (r.within?'В пределах допуска. Совпадение агрегатов не подтверждает отдельную отгрузку.':'Проверьте сроки вывоза, возвраты и статус учёта.')+'</p>';
}

function monoForecast(){
  const p=currentProjection(new Date().toLocaleDateString('sv-SE'));
  return (p?.items||[]).map(x=>({cat:x.cat,goal:x.goal,a:x.now,b:x.next,c:x.next,left:x.left,plan:x.plan,uncertain:x.uncertain}));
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

function savePartialShipment(button) {
  const day=button.dataset.day,cat=kpiCategory(button.dataset.cat),report=s.monolit?.[day];
  if(!report||!cat)return;
  const evidence=button.previousElementSibling.querySelector('input').value.trim();
  const value=button.previousElementSibling.previousElementSibling.querySelector('input').value;
  const lit=Number(value),accounted={...report.accounted};
  if(!value) delete accounted[cat];
  else if(!evidence || !Number.isFinite(lit)||lit<0||lit>salesVolume(report,cat))return alert('Проверьте литры и укажите подтверждающий документ');
  else accounted[cat]={lit,evidence,at:new Date().toISOString()};
  const updated={...report,accounted},month=day.slice(0,7),archive=s.monthArchives?.[month];
  const next={...s,monolit:{...s.monolit,[day]:updated}};
  if(archive?.monolit?.[day])next.monthArchives={...s.monthArchives,[month]:{...archive,monolit:{...archive.monolit,[day]:updated}}};
  if(commitState(next))render();
}

function setMonoStage(day,final) {
  const report=s.monolit?.[day];
  if(!report || !validDate(day)) return;
  const stage=final?'final':'interim';
  if(report.stage===stage)return;
  const updated={...report,stage,versions:[...(report.versions||[]),{at:new Date().toISOString(),stage,rows:report.rows.length,total:report.total}]};
  const next={...s,monolit:{...s.monolit,[day]:updated}};
  const month=day.slice(0,7),archive=s.monthArchives?.[month];
  if(archive?.monolit?.[day]) next.monthArchives={...s.monthArchives,[month]:{...archive,monolit:{...archive.monolit,[day]:updated}}};
  if(commitState(next))render();
}

function monoUI() {
  const reports=Object.values(s.monolit||{}).sort((a,b)=>b.date.localeCompare(a.date));
  return '<section><h3>Отчёты Monolit</h3><small>Литры с учётом Sell-in. Учёт в детализации можно уточнить для отдельного отчёта.</small>'+
    (reports.length ? reports.map(r => {
      const day=r.date,status=s.shipmentStatus?.[day]||'unknown';
      return '<details><summary>'+day+' · '+fmt(r.total)+' ₸</summary>'+
        '<label><input type="checkbox" '+(r.stage==='final'?'checked':'')+' onchange="setMonoStage(\''+day+'\',this.checked)"> Итоговый отчёт дня</label>' +
        partialShipmentUI(r)+(r.review?'<p>Объём изменился. Проверьте статус учёта отгрузки.</p>':'')+
        (r.versions||[]).map(v=>'<small>'+esc(v.at)+' · '+(v.stage==='final'?'итоговый':'промежуточный')+' · строк '+fmt(v.rows)+' · '+fmt(v.total)+' ₸</small>').join('')+
        ['BEER','Flash','CSD','Lipton','Прочее'].map(cat=>'<p>'+cat+' · '+forecastLit(salesVolume(r,cat))+'</p>').join('')+
        '<p>В том числе Sell-in · '+forecastLit(r.rows.reduce((n,x)=>n+(x.promo?x.lit:0),0))+'</p>'+
        '<label><input type="checkbox" style="width:auto" '+(s.monoIncluded?.[day]?'checked':'')+' onchange="setMonoIncluded(\''+day+'\',this.checked)"> Уже учтён в факте KPI</label>'+
        '<label>Учёт заявки<select onchange="setShipmentStatus(\''+day+'\',this.value)">'+
        [['unknown','По датам отчётов'],['notIncluded','Точно ещё не учтена'],['shippedNotIncluded','Отгружена и ещё не учтена'],['cancelled','Заявка отменена']].map(([v,label])=>'<option value="'+v+'" '+(status===v?'selected':'')+'>'+label+'</option>').join('')+
        '</select></label></details>';
    }).join('') : '<p>Пока нет загруженных отчётов.</p>')+'</section>';
}

function partialShipmentUI(report) {
  return '<details><summary>Подтверждённая часть в KPI</summary><small>Введите учтённые литры только при наличии документа с привязкой к заявке.</small>' +
    ['BEER','Flash','CSD','Lipton'].filter(c=>salesVolume(report,c)>0).map(c=>{
      const partial=report.accounted?.[c];
      return '<label>'+c+' · из '+forecastLit(salesVolume(report,c))+'<input type="number" min="0" step="0.01" data-lit value="'+(partial?.lit??'')+'"></label><label>Документ<input data-evidence value="'+esc(partial?.evidence||'')+'"></label><button data-day="'+report.date+'" data-cat="'+c+'" onclick="savePartialShipment(this)">Сохранить '+c+'</button>';
    }).join('')+'</details>';
}

function setMonoIncluded(day, value) {
  if (
    validDate(day) &&
    commitState({ ...s,...reviewedReports(day), monoIncluded: { ...s.monoIncluded, [day]: !!value } })
  )
    render();
}
