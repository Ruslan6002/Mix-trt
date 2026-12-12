function reportFitDay(report) {
  const month=periodMonth(report?.period);
  return month && validDate(report?.dataAsOf) && report.dataAsOf.startsWith(month+"-") ? report.dataAsOf : null;
}

function fitReportPair(month = s.activeMonth) {
  const current = month===s.activeMonth ? s.detail : s.monthArchives?.[month]?.detail;
  if (!current || periodMonth(current.period)!==month) return {current:null,previous:null};
  const candidate = month===s.activeMonth ? s.detailPrevious : null;
  const previous = candidate && periodMonth(candidate.period)===month ? candidate :
    (s.detailHistory||[]).findLast(r=>periodMonth(r.period)===month && (!r.dataHash || r.dataHash!==current.dataHash));
  return {current,previous:previous||null};
}

function reportFitId(row) {
  const name=row.name??row.a??"", address=row.address??row.b??"";
  const permanent=linkedOutlet(row);
  const explicit=(permanent && s.fitLinks?.['local:'+permanent.localId]) || s.fitLinks?.[routeNorm(name,true)+"|"+routeNorm(address,true)] || row.kpiId || row.shopId || row.id;
  if(explicit) return normalizeId(explicit);
  const linked=linkedOutlet(row); if(linked?.kpiId || linked?.id)return normalizeId(linked.kpiId||linked.id);
  const clients=(s.clients||[]).filter(c=>c.a===name && c.b===address);
  return clients.length===1 ? normalizeId(clients[0].kpiId) : "";
}

function reportFitIndex(report) {
  if(!Array.isArray(report?.fit)) return new Map();
  if(reportFitIndexes.has(report.fit))return reportFitIndexes.get(report.fit);
  const index=new Map();
  for(const row of report.fit) {
    const id=normalizeId(row.id);
    if(id)index.set(id,index.has(id) ? null : row);
  }
  reportFitIndexes.set(report.fit,index);
  return index;
}

function fitMetric(previous,current,field) {
  const percent=value=>Number.isFinite(value) ? Math.round(value*1000000)/10000 : null;
  const before=percent(previous?.[field]), after=percent(current?.[field]);
  const delta=before!==null && after!==null ? Math.round((after-before)*10000)/10000 : null;
  const status=after===null?"missing":before===null?"new":delta>0?"up":delta<0?"down":"same";
  return {current:after,previous:before,delta,status};
}

function getReportFit(row, month=s.activeMonth) {
  const {current,previous}=fitReportPair(month), id=reportFitId(row);
  const before=reportFitIndex(previous).get(id), after=reportFitIndex(current).get(id);
  const comparable=!before?.criterionHeaders || !after?.criterionHeaders || contentSame(before.criterionHeaders,after.criterionHeaders);
  return {id,comparable,currentDate:reportFitDay(current),previousDate:reportFitDay(previous),beer:fitMetric(comparable?before:null,after,"beer"),non:fitMetric(comparable?before:null,after,"non")};
}

function fitLinkControlUI(row,index) {
  if(!s.detail?.fit?.length)return "";
  const id=reportFitId(row), valid=[...reportFitIndex(s.detail)].filter(([_,r])=>r);
  if(!valid.length)return "";
  const name=routeNorm(row.name), address=addressKey(row.address);
  const candidates=valid.filter(([_,r])=>routeNorm(r.name.split("(")[0])===name && address && address===addressKey(shopAddress(r)));
  const options=[...candidates,...valid.filter(x=>!candidates.includes(x))];
  return '<details class="fit-link"><summary>'+(id?'Сопоставление с KPI':'Сопоставить с детализацией')+'</summary><label>Точка в отчёте<select><option value="">Выберите точку</option>'+
    options.map(([k,r])=>'<option value="'+esc(k)+'" '+(id===k?'selected':'')+'>'+esc(r.name)+' · '+esc(k)+'</option>').join('')+
    '</select></label><button onclick="confirmReportFitLink('+Number(index)+',this.previousElementSibling.querySelector(\'select\').value)">Подтвердить</button></details>';
}

function confirmReportFitLink(index,id) {
  const row=routeRows(routeDate())[index];
  if(!row || !reportFitIndex(s.detail).get(id))return;
  const key=routeNorm(row.name,true)+"|"+routeNorm(row.address,true);
  if(commitState({...s,fitLinks:{...s.fitLinks,[key]:id,[routeKey(row)]:id}}))render();
}

function fitSummary(current,previous) {
  const now=reportFitIndex(current), before=reportFitIndex(previous), result={};
  for(const field of ["beer","non"]) {
    let total=0,count=0;
    const counts={up:0,down:0,same:0,new:0,missing:0};
    for(const id of new Set([...now.keys(),...before.keys()])) {
      const m=fitMetric(before.get(id),now.get(id),field);
      counts[m.status]++;
      if(m.current!==null){total+=m.current;count++;}
    }
    result[field]={...counts,count,mean:count?total/count:null};
  }
  return result;
}

function fitChangeSummaryUI(month=s.activeMonth) {
  const {current,previous}=fitReportPair(month);
  if(!current)return "<p>Нет данных FIT за месяц.</p>";
  const result=fitSummary(current,previous);
  return '<p><small>'+(previous?esc(reportFitDay(previous)||"Дата неизвестна")+" → ":"")+esc(reportFitDay(current)||"Дата неизвестна")+'</small></p>'+
    ["beer","non"].map(k=>{const d=result[k];return '<p><b>FIT '+(k==="beer"?"Beer":"NonAlco")+'</b><br>'+
      (previous?'<span class="fit-up">↑ '+d.up+'</span> · <span class="fit-down">↓ '+d.down+'</span> · без изменений '+d.same+' · новые '+d.new:'Нет истории · со значением '+d.count)+' · нет данных '+d.missing+'</p>';}).join("");
}

function fitHistoryUI(month=s.chartMonth||s.activeMonth) {
  const daily=new Map(), pair=fitReportPair(month);
  for(const r of [...(s.detailHistory||[]),pair.previous,pair.current]) {
    if(periodMonth(r?.period)===month && reportFitDay(r))daily.set(reportFitDay(r),r);
  }
  const samples=[...daily].sort(([a],[b])=>a.localeCompare(b)).map(([day,r],i,all)=>({day,...fitSummary(r,i?all[i-1][1]:null)}));
  if(!samples.some(p=>p.beer.count||p.non.count))return '<section><h3>Динамика FIT</h3><p>Нет данных FIT за выбранный месяц.</p></section>';
  const x=d=>22+(Number(d.slice(-2))-1)*294/(new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()-1);
  const y=v=>134-v*1.08,colors={beer:"#248d74",non:"#587fd6"};
  return '<section><h3>Динамика FIT</h3><small>Среднее по точкам с указанным значением. Состав точек может меняться.</small><svg viewBox="0 0 340 160" role="group" aria-label="Среднее FIT по дням" style="width:100%"><path d="M20 24V134H320 M20 80H320" fill="none" stroke="currentColor" opacity=".18"/>'+
    ["beer","non"].map(k=>{let last=null;return samples.map(p=>{const m=p[k];if(!m.count){last=null;return "";}
      const cx=x(p.day),cy=y(m.mean),line=last?'<path d="M'+last[0]+' '+last[1]+' L'+cx+' '+cy+'" stroke="'+colors[k]+'" fill="none" stroke-width="2"/>':"";
      last=[cx,cy];const label=p.day+' · FIT '+(k==="beer"?"Beer":"NonAlco")+' '+fmt(m.mean)+'% · '+m.count+' ТТ';
      return line+'<g role="button" tabindex="0" aria-label="'+label+'" onclick="this.ownerSVGElement.nextElementSibling.textContent=this.getAttribute(\'aria-label\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.ownerSVGElement.nextElementSibling.textContent=this.getAttribute(\'aria-label\')}"><title>'+label+'</title><circle cx="'+cx+'" cy="'+cy+'" r="8" fill="transparent"/><circle cx="'+cx+'" cy="'+cy+'" r="3.5" fill="'+colors[k]+'"/></g>';
    }).join("");}).join("")+'</svg><output aria-live="polite">Beer — зелёный · NonAlco — синий</output><details><summary>Значения по датам</summary>'+
    samples.map(p=>'<p>'+esc(p.day)+' · '+["beer","non"].map(k=>(k==="beer"?"Beer ":"NonAlco ")+(p[k].count?fmt(p[k].mean)+'% ('+p[k].count+' ТТ)':'Нет данных')).join(' · ')+'</p>').join("")+'</details></section>';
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

function fitKey(r, t) {
  return t?.id ? "shop:" + t.id : routeKey(r);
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

function canonicalShelfKey(key) {
  if (String(key).startsWith("shop:")) return key;
  const outlet=outletForKey(key);
  const [name, address = ""] = outlet?[outlet.a,outlet.b]:String(key).split("\u001f");
  const { t, fm } = resolveShop({ name, address });
  return fitKey({ name, address }, t || fm);
}

async function fitPhotosImport(file){
 try{
 if(file.size>2000000)throw Error("Слишком большой файл фотографий");
 const p=JSON.parse(await file.text());
 if(p.type!=="mix-fit-photos-v1"||!p.images||Object.keys(p.images).length!==21||!Object.values(p.images).every(v=>typeof v==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)))throw Error("Некорректный комплект FIT");
 if(commitState({...s,fitGuidePhotos:p.images}))render();
 }catch(e){alert(e.message);}
}

function fitGuidePhoto(n){
 const keys=n==="Жатецкий Гусь №0 пшеничное ИЛИ светлое"?["Жатецкий Гусь №0 пшеничное","Жатецкий Гусь №0 светлое"]:[n];
 return keys.map(k=>/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s.fitGuidePhotos?.[k])?s.fitGuidePhotos[k]:FIT_BUILTIN_PHOTOS[k]).filter(Boolean).map(v=>'<img loading="lazy" alt="" src="'+v+'" style="width:48px;height:92px;object-fit:contain;background:white;border-radius:6px">').join("");
}

function reportFitMetricUI(label,metric) {
  const value=v=>v===null?"Нет данных":fmt(v)+"%";
  const difference=metric.current===null?"Нет данных":metric.previous===null?"Нет истории":
    metric.delta===0?"Без изменений":(metric.delta>0?"↑ +":"↓ −")+fmt(Math.abs(metric.delta))+" п.п.";
  return '<div class="rtfit"><small>'+esc(label)+'</small><strong>'+value(metric.current)+'</strong><small class="fit-'+metric.status+'">'+difference+'</small>'+
    (metric.previous!==null?'<small>Было '+value(metric.previous)+'</small>':'')+'</div>';
}

function regionalFitDirectory() {
  const groups=[
    ["Национальный ассортимент",["Большая Кружка Мягкое","Жатецкий Гусь экспортное","Жатецкий Гусь крепкое","Жатецкий Гусь классический","Carlsberg банка","Holsten Light банка"],"Urban · все 6 SKU"],
    ["Focus",["Carlsberg бутылка","Holsten Light бутылка","1664 Blanc бутылка","Garage Black Cherry бутылка","1664 Blanc банка","Holsten Premium банка","Garage Hardcore Mango банка","Жатецкий Гусь мягкое банка","Somersby Blackberry банка"],"Основной пул Focus"],
    ["Focus",["Somersby Strawberry-Kiwi банка","Holsten Premium бутылка"],"Расширенный вариант Focus"],
    ["NPD",["Garage Raspberry Currant бутылка","Garage Hardcore Soju банка"],"Оба SKU"],
    ["AFB",["Жатецкий Гусь №0 пшеничное ИЛИ светлое"],"Один из вариантов"],
    ["DIOT",["Большая Кружка Мягкое","Алма-Ата Жигулёвское","Beerkhan №4 Мягкое","Дербес Прага"],"Разливной ассортимент · один SKU из регионального пула"]
  ];
  const beverageGroups={csd:"CSD",lipton:"Lipton",flash:"Flash",focusNon:"Focus + NPD",taste:"Taste"};
  for (const rule of fitRules("pepsi","")) {
    const labels=rule.items.filter(item=>!item.unconfirmed).map(item=>item.label.replace(/0,43 \/ 0,45 л/g,"0,43 л"));
    if(rule.key==="csd")labels.push("7UP 1 л");
    groups.push([beverageGroups[rule.key]||rule.label,labels,"По соответствующей матрице NonAlco"]);
  }
  return groups.flatMap(([group,items,requirement])=>items.map(sku=>({matrix:"Urban · ноябрь 2026",group,sku,requirement})));
}

function referenceMatrixHead(row) {
  const labels = row.map(v=>String(v??"").trim().toLowerCase());
  const col = (...aliases)=>labels.findIndex(x=>aliases.includes(x));
  return {matrix:col("матрица","matrix"),group:col("группа","group"),sku:col("sku"),requirement:col("условие","requirement")};
}

async function importReferenceMatrix(rows, filename) {
  if (!Array.isArray(rows) || !rows.length || rows.length>10001) throw Error("Ожидается таблица матрицы до 10 000 строк");
  const cols = referenceMatrixHead(rows[0]);
  if ([cols.matrix,cols.group,cols.sku].some(i=>i<0)) throw Error("Нужны заголовки Матрица, Группа и SKU");
  const entries=[], seen=new Set();
  for (const row of rows.slice(1)) {
    if(!row.some(v=>v!=null&&String(v).trim()))continue;
    const item=Object.fromEntries(Object.entries(cols).map(([k,i])=>[k,String(row[i]??"").trim()]));
    if (!item.matrix || !item.group || !item.sku || Object.values(item).some(v=>v.length>500)) throw Error("Пустые или слишком длинные значения в матрице");
    const key=JSON.stringify(item);
    if (!seen.has(key)){seen.add(key);entries.push(item);}
  }
  if(!entries.length) throw Error("В матрице нет SKU");
  const groups=new Set(entries.map(r=>r.matrix));
  const previous=s.referenceMatrix?.entries||[];
  const retained=previous.filter(r=>!groups.has(r.matrix));
  const compare=a=>a.map(r=>[r.matrix,r.group,r.sku,r.requirement].join("\u001f")).sort();
  if(contentSame(compare(previous.filter(r=>groups.has(r.matrix))),compare(entries))) return "Повторная матрица FIT · без изменений";
  if (previous.length!==retained.length && !confirm("Заменить загруженные требования по совпадающим матрицам?")) return "Замена матрицы отменена";
  if(retained.length+entries.length>20000) throw Error("В справочнике больше 20 000 строк");
  const lastImport=await stashImportUndo(importUndoState(["referenceMatrix","salesImportLog"]));
  const next={...s,lastImport,referenceMatrix:{name:String(filename).slice(0,255),at:new Date().toISOString(),entries:[...retained,...entries]},
    salesImportLog:appendImportLog("Матрица FIT","",entries.length)};
  if(!commitState(next)) throw Error("Матрица FIT не сохранена");
  return "Матрица FIT · "+entries.length+" строк · "+groups.size+" матриц";
}

function urbanFacing(g,label,type){
 const l=label.toLowerCase();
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

function urbanGuideUI(){
 return '<section><h3>Справочник FIT · Urban</h3><small>Ноябрь 2026 · Жезказган</small><p><small>21 подтверждённое фото SKU</small></p><select aria-label="Раздел FIT" onchange="fitGuideSection=this.value;refreshUrbanGuide()"><option value="beer" '+(fitGuideSection==="beer"?"selected":"")+'>Beer</option><option value="non" '+(fitGuideSection==="non"?"selected":"")+'>NonAlco</option></select><div id="urbanGuideBody">'+urbanGuideBody()+'</div></section>';
}

function refreshUrbanGuide(){const el=$("urbanGuideBody");if(el)el.innerHTML=urbanGuideBody();}

function urbanGuideBody(){
 const group=(name,items,note="")=>'<details open style="margin:12px 0;border:1px solid #526176;border-radius:12px;padding:10px"><summary style="font-size:18px;font-weight:750;padding:6px 0">'+esc(name)+'</summary>'+items.map(([n,v])=>'<div style="display:grid;grid-template-columns:minmax(0,1fr) 88px;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid #52617655"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">'+fitGuidePhoto(n)+'<b style="font-size:16px;line-height:1.3;flex:1;min-width:80px">'+esc(n)+'</b></div><div style="text-align:center;background:#233b58;color:#dbeaff;border-radius:10px;padding:8px 3px">'+( /^\d+\s+фейс/.test(v)?'<strong style="font-size:32px;line-height:1">'+esc(v.split(" ")[0])+'</strong><div style="font-size:11px">фейсингов</div>':'<strong style="font-size:18px">'+esc(v)+'</strong>')+'</div></div>').join("")+(note?'<p style="font-size:14px;line-height:1.4">'+esc(note)+'</p>':'')+'</details>';
 if(fitGuideSection==="beer"){
 const d=beerMatrix,none=d==="none",two=d==="2d";
 const names=["Большая Кружка Мягкое","Жатецкий Гусь экспортное","Жатецкий Гусь крепкое","Жатецкий Гусь классический","Carlsberg банка","Holsten Light банка"],counts=two?[6,4,3,7,2,3]:[4,3,2,4,1,2];
 const focus=["Carlsberg бутылка","Holsten Light бутылка","1664 Blanc бутылка","Garage Black Cherry бутылка","1664 Blanc банка","Holsten Premium банка","Garage Hardcore Mango банка","Жатецкий Гусь мягкое банка","Somersby Blackberry банка",...(two?["Somersby Strawberry-Kiwi банка","Holsten Premium бутылка"]:[])];
 return '<label>Вариант матрицы Beer</label><select aria-label="Матрица Beer" onchange="beerMatrix=this.value;refreshUrbanGuide()">'+[["1d","1 дверь"],["2d","2 двери"],["none","Без ХО"]].map(([v,n])=>'<option value="'+v+'" '+(v===d?"selected":"")+'>'+n+'</option>').join("")+'</select>'+group("Национальная группа · "+(none?92:30)+"%",names.map((n,i)=>[n,none?"OSA":counts[i]+" фейс."]),"Все 6 SKU, без отклонений.")+(!none?group("Focus · 20%",focus.map(n=>[n,"SKU"]),two?"11 SKU":"9 SKU, допускается отсутствие 3. Вкусы Garage и Somersby — региональная настройка.")+group("NPD · 15%",[["Garage Raspberry Currant бутылка","SKU"],["Garage Hardcore Soju банка","SKU"]],"Оба обязательны."):"")+group("AFB · "+(none?5:11)+"%",[["Жатецкий Гусь №0 пшеничное ИЛИ светлое","1 SKU"]],"Carlsberg 0.0 не обязателен в Жезказгане.")+(!none?group("Другие критерии", [["Лидирование в дверях","3%"],["Лучшее место","3%"],["Планограмма","5%"],["Наполненность ≥80%","5%"],["Ценники ≥70%","5%"],["FEFO","3%"]]):group("FEFO",[["Чистый, неповреждённый продукт","3%"]]));
 }
 const t=fitGuideType;
 return '<label>Вариант матрицы NonAlco</label><select aria-label="Матрица NonAlco" onchange="fitGuideType=this.value;refreshUrbanGuide()">'+[["pepsi","Pepsi / Lipton"],["flex","Flex 400"],["flash","Flash"],["none","Без ХО"]].map(([v,n])=>'<option value="'+v+'" '+(v===t?"selected":"")+'>'+n+'</option>').join("")+'</select>'+fitRules(t,"").map(g=>group(g.label+" · "+g.max+"%",[...g.items.filter(x=>!x.unconfirmed && !/flash.*(?:night movie|peach pineapple)/i.test(x.label)).map(x=>[x.label.replace(/0,43 \/ 0,45 л/g,"0,43 л"),urbanFacing(g,x.label,t)||"SKU"]),...(g.key==="csd"&&["pepsi","flex"].includes(t)?[["7UP 1 л","1 фейс."]]:[])])).join("");
}

function salesFitGuideUI() {
  const groups=[...new Set([...regionalFitDirectory(),...(s.referenceMatrix?.entries||[])].map(x=>x.group))];
  return urbanGuideUI()+'<section><details><summary>Поиск SKU и загруженные матрицы</summary><details><summary>Фотографии справочника</summary><input type="file" accept=".json" onchange="if(this.files[0])fitPhotosImport(this.files[0])"></details><label>Поиск SKU<input type="search" placeholder="Название или матрица" value="'+esc(salesFitQuery)+'" oninput="salesFitQuery=this.value;fitGuideRefresh()"></label>'+
    '<label>Группа<select onchange="salesFitGroup=this.value;fitGuideRefresh()"><option value="">Все группы</option>'+
    groups.map(g=>'<option value="'+esc(g)+'" '+(g===salesFitGroup?'selected':'')+'>'+esc(g)+'</option>').join('')+
    '</select></label><div id="fitGuideBody">'+fitGuideBody()+'</div></details></section>';
}

function fitGuideUI(){return salesFitGuideUI();}

function fitGuideRefresh(){const el=$("fitGuideBody");if(el)el.innerHTML=fitGuideBody();}

function fitGuideBody(){
  const imported=s.referenceMatrix?.entries||[], query=salesFitQuery.trim().toLowerCase();
  const rows=[...imported,...regionalFitDirectory()].filter(row=>(!salesFitGroup||row.group===salesFitGroup) &&
    [row.sku,row.matrix,row.group].some(v=>v.toLowerCase().includes(query)) && !/flash.*(?:night movie|peach pineapple|0[.,]45)/i.test(row.sku));
  const byMatrix=new Map();
  for(const row of rows){const key=row.matrix+" · "+row.group;if(!byMatrix.has(key))byMatrix.set(key,[]);byMatrix.get(key).push(row);}
  return [...byMatrix.entries()].map(([name,items])=>'<details '+(query||salesFitGroup?'open':'')+'><summary>'+esc(name)+' · '+items.length+'</summary>'+
    items.map(i=>'<div class="fit-guide-sku">'+fitGuidePhoto(i.sku)+'<div><b>'+esc(i.sku)+'</b><small>'+esc(i.requirement)+'</small></div></div>').join('')+'</details>').join("") || "<p>Нет данных по запросу</p>";
}

function matrixText(t, fm) {
  return (
    t?.matrix ||
    (fm
      ? "нет строки матрицы в Sheet4 для найденной ТТ"
      : "точка не сопоставлена")
  );
}

function shelfHistoryKey(key, day) {
  return JSON.stringify([key, day]);
}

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
