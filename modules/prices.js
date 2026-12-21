
async function pricePdfLines(data){
      let lines=[];
      const pdfjs = await import(
        "../vendor/pdf/pdf.min.mjs"
      );
      pdfjs.GlobalWorkerOptions.workerSrc =
        "./vendor/pdf/pdf.worker.min.mjs";
      const pdf = await pdfjs.getDocument({
        data: new Uint8Array(data),
        isEvalSupported: false,
      }).promise;
      try {
        if (pdf.numPages > 100) throw Error("Слишком много страниц");
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i),
            tc = await page.getTextContent(),
            groups = [];
          for (const item of tc.items) {
            if (!item.str?.trim()) continue;
            let g = groups.find((g) => Math.abs(g.y - item.transform[5]) < 2);
            if (!g) {
              g = { y: item.transform[5], items: [] };
              groups.push(g);
            }
            g.items.push(item);
          }
          for (const g of groups.sort((a, b) => b.y - a.y))
            lines.push(
              g.items
                .sort((a, b) => a.transform[4] - b.transform[4])
                .map((x) => x.str)
                .join(" "),
            );
        }
      } finally {
        await pdf.destroy();
      }

 return lines;
}

function parsePricePDF(lines){
 const header=lines.some(l=>/прайс-лист\s+mix/i.test(l))&&lines.some(l=>/цена,\s*KZT/i.test(l)&&/шт\.\/уп\./i.test(l));
 if(!header)return null;
 const rows=[];
 for(const l of lines){
 const m=l.trim().match(/^(.+?)\s+(\d+(?:[.,]\d+)?|—)\s+(\d+|—)\s+(\d+[.,]\d{2})$/u);
 if(!m)continue;
 const price=Number(m[4].replace(",",".")),pack=m[3]==="—"?null:Number(m[3]),volume=m[2]==="—"?null:Number(m[2].replace(",","."));
 if(!Number.isFinite(price)||price<0||pack!==null&&pack<1)throw Error("Некорректная строка прайса");
 rows.push({name:m[1],volume,pack,price,multi:/мультипак/i.test(m[1])});
 }
 if(!rows.length)throw Error("Не найдены цены в прайсе");
 return rows;
}

function parsePriceTable(table) {
  const header=(table[0] || []).map(v=>String(v).trim().toLowerCase());
  const [name,volume,pack,price,unit,category]=["наименование","объём, л","шт. в упаковке","цена, kzt","ед.","категория"].map(k=>header.indexOf(k));
  if ([name,volume,pack,price].includes(-1)) return null;
  const number=v=>v==null || v==="" || v==="—" ? null : Number(String(v).replace(/\s/g,"").replace(",","."));
  return table.slice(1).filter(r=>r.some(v=>String(v??"").trim())).map(r=>{
    const item={name:String(r[name]||"").trim(),volume:number(r[volume]),pack:number(r[pack]),price:number(r[price]),unit:String(r[unit]||""),group:String(r[category]||""),multi:/мультипак/i.test(r[name])};
    if (!item.name || !Number.isFinite(item.price) || item.price<0 || item.volume!==null && !(Number.isFinite(item.volume)&&item.volume>0) || item.pack!==null && !(Number.isInteger(item.pack)&&item.pack>0)) throw Error("Некорректная строка прайса Excel");
    return item;
  });
}

function listedPrices() {
  const rows=s.priceBook?.rows || [];
  const extra=[["Pepsi",2.5],["Mirinda",2],["7UP",2]].filter(([brand,volume])=>!rows.some(r=>productInfo(r.name).brand===brand && r.volume===volume && !r.multi && !/zero|без сахара/i.test(r.name)));
  return [...rows,...extra.map(([name,volume])=>({name,volume,price:null,pack:null}))];
}

async function savePricePDF(lines,name) {
  const rows = parsePricePDF(lines);
  if (!rows) throw Error("Нужен текстовый PDF в формате Прайс-лист MIX");
  return savePriceRows(rows,name);
}

async function savePriceRows(rows,name) {
  if (!rows.length) throw Error("Пустой прайс");
  if (contentSame(s.priceBook?.rows,rows)) return salesImportFeedback("Прайс уже загружен · " + rows.length + " позиций");
  if (s.priceBook && !confirm("Заменить текущий прайс? Новых позиций: " + rows.length)) return salesImportFeedback("Замена прайса отменена");
  const lastImport = await stashImportUndo(importUndoState(["priceBook","salesImportLog"]));
  if (!await commitImport({...s,lastImport,priceBook:{name,rows,importedAt:new Date().toISOString()},
      salesImportLog:appendImportLog("Прайс","",rows.length,name)})) throw Error("Прайс не сохранён");
  await updatePhotoOrderPrices(rows);
  render();
  return salesImportFeedback("Прайс · " + rows.length + " позиций");
}

function priceImport(file) { return importSelected(file); }

function priceBookUI() {
  return '<section><small>' + esc(s.priceBook?.name || "Прайс не загружен") +
    ' · ' + listedPrices().length + ' позиций</small><details><summary>Обновить прайс Excel или PDF</summary><input id="priceBookFile" type="file" accept=".xlsx,.xls,.pdf" onchange="if(this.files[0])priceImport(this.files[0])"></details><p id="priceImportStatus" role="status"></p>' +
    '<div class="list-filters"><input aria-label="Поиск товара" type="search" id="priceQuery" placeholder="Название или объём" oninput="priceBookSearch(this.value)"><select aria-label="Категория" id="priceCategory" onchange="priceBookSearch(document.getElementById(&quot;priceQuery&quot;).value)"><option>Все</option><option>FLASH</option><option>BEER</option><option>CSD</option><option>LIPTON</option><option>Прочее</option></select></div><div id="priceBookResults"></div></section>';
}

function priceSearchText(value) {
  return value.toLowerCase().replace(/,/g,".").replace(/(\d+)\.0+(?!\d)/g,"$1")
    .replace(/пепси/g,"pepsi").replace(/миринда/g,"mirinda").replace(/7[ -]?(?:ап|up)/g,"7up");
}

function priceGroup(row) {
  if (/^пиво/i.test(row.group)) return "BEER";
  if (/концентраты|стаканчики/i.test(row.group)) return "Прочее";
  return productInfo(row.name).cat;
}

function priceBookSearch(q,limit = 30) {
  const el = $("priceBookResults");
  if (!el) return;
  const tokens = priceSearchText(q.trim()).split(/\s+/);
  const category = $("priceCategory")?.value || "Все";
  const rows = listedPrices().map((r,i) => ({r,i})).filter(({r}) => {
    const text = priceSearchText(r.name + " " + (r.volume ?? "") + " л " + (r.unit || ""));
    const info = productInfo(r.name);
    return !info.discontinued && (category === "Все" || category === priceGroup(r)) && tokens.every(token => text.includes(token));
  });
  el.innerHTML = rows.slice(0,limit).map(({r,i}) => '<div class="task price-row"><b>' + esc(r.name) + ' ' + esc(r.volume ?? "") +
    '</b><small>' + (r.price==null?'Цена не указана':fmt(r.price)+' ₸') +
    '</small><button aria-label="Добавить товар" onclick="priceBookAdd(' + i + ')">+</button></div>').join("") || "<small>Нет товаров</small>";
  if (rows.length > limit) el.insertAdjacentHTML('beforeend','<button onclick="priceBookSearch(document.getElementById(&quot;priceQuery&quot;).value,' + (limit + 30) + ')">Ещё товары</button>');
}

function priceBookAdd(i){
 const r=listedPrices()[i];if(!r)return;
 const item={name:r.name+" "+(r.volume??"")+(r.multi?" (комплект)":""),price:r.price==null?"":String(r.price),qty:"1",pack:r.multi||!r.pack?"":String(r.pack),mode:"unit",multi:r.multi,unknownPack:!r.pack||r.multi};
 if(priceCalcRows.length===1&&!priceCalcRows[0].name&&!priceCalcRows[0].price)priceCalcRows[0]=item;else priceCalcRows.push(item);
 priceCalcRefresh();
 const calculator=$('manualPriceCalc');
 if(calculator)calculator.open=true;
}

function priceCalcUI(){
 return '<section id="priceCalc"><h3>Корзина · '+priceCalcRows.length+' поз.</h3><label>Тип оплаты</label><select onchange="priceCalcCons=this.value===\'cons\';priceCalcTotals()"><option value="normal" '+(!priceCalcCons?'selected':'')+'>Обычная цена</option><option value="cons" '+(priceCalcCons?'selected':'')+'>Консигнация (+5 ₸/шт.)</option></select>'+priceCalcRows.map((r,i)=>'<div class="task" style="padding:10px 0"><div style="display:flex;align-items:center;gap:8px"><input aria-label="Товар" placeholder="Название товара" value="'+esc(r.name)+'" oninput="priceCalcRows['+i+'].name=this.value"><button aria-label="Удалить товар" style="width:auto;flex-shrink:0" onclick="priceCalcRows.splice('+i+',1);priceCalcRefresh()">×</button></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label>Цена, ₸</label><input type="number" min="0" step=".01" value="'+esc(r.price)+'" oninput="priceCalcSet('+i+',\'price\',this.value)"></div><div><label>Единица</label><select onchange="priceCalcSet('+i+',\'mode\',this.value);priceCalcRefresh()"><option value="unit" '+(r.mode==="unit"?'selected':'')+'>Шт.</option><option value="pack" '+(r.mode==="pack"?'selected':'')+'>Уп.</option></select></div></div>'+(r.mode==="pack"?'<label>Штук в упаковке</label><input type="number" min="1" step="1" value="'+esc(r.pack)+'" oninput="priceCalcSet('+i+',\'pack\',this.value)">':'')+'<label>Количество</label><div style="display:grid;grid-template-columns:44px 1fr 44px;gap:8px;align-items:center"><button onclick="priceStep('+i+',-1)">−</button><input aria-label="Количество" type="number" min="0" step="1" value="'+esc(r.qty)+'" oninput="priceCalcSet('+i+',\'qty\',this.value)"><button onclick="priceStep('+i+',1)">+</button></div><p style="font-size:20px;font-weight:700;text-align:right" id="priceLine'+i+'"></p></div>').join("")+'<button onclick="priceCalcRows.push({name:\'\',price:\'\',qty:\'1\',pack:\'1\',mode:\'unit\'});priceCalcRefresh()">+ Ввести вручную</button> <button onclick="if(confirm(\'Очистить корзину?\')){priceCalcRows=[];priceCalcRefresh()}">Очистить</button><div id="priceCalcTotal" style="position:sticky;bottom:0;background:var(--card,#19212c);padding:12px;border-radius:12px;z-index:2"></div></section>';
}

function priceStep(i,n){priceCalcRows[i].qty=String(Math.max(0,Math.floor(Number(priceCalcRows[i].qty)||0)+n));priceCalcRefresh();}

function priceCalcSet(i,k,v){priceCalcRows[i][k]=v;priceCalcTotals();}

function priceCalcRefresh(){const el=$("priceCalc");if(el){el.outerHTML=priceCalcUI();priceCalcTotals();}}

function priceCalcTotals(){
 let total=0,units=0,invalid=false;
 priceCalcRows.forEach((r,i)=>{const p=Number(r.price),q=Number(r.qty),pack=r.mode==="pack"?Number(r.pack):1,ok=r.price!==""&&r.qty!==""&&Number.isFinite(p)&&p>=0&&Number.isInteger(q)&&q>=0&&Number.isInteger(pack)&&pack>0,n=ok?q*pack:0,sum=ok?Math.round((p+(priceCalcCons?5*(r.multi?4:1):0))*n*100)/100:0;invalid ||= !ok;total+=sum;units+=n*(r.multi?4:1);const el=$("priceLine"+i);if(el)el.textContent=ok?n+" шт. · "+fmt(sum)+" ₸":"Введите корректную цену и количество";});
 const el=$("priceCalcTotal");if(el)el.innerHTML="<p>Единиц: "+units+" · Надбавка: "+fmt(priceCalcCons?units*5:0)+" ₸</p><h2>Итого: "+fmt(total)+" ₸</h2>"+(invalid?"<small>Незаполненные позиции не включены.</small>":"");
}
