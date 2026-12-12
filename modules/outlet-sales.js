const salesByReport=new WeakMap();
function indexedShopSales(report) {
  const source=report?.shopSales;
  if(!Array.isArray(source))return new Map();
  if(salesByReport.has(source))return salesByReport.get(source);
  const index=new Map();
  for(const row of source){
    const id=normalizeId(row.id);
    if(!id)continue;
    if(!index.has(id))index.set(id,[]);
    index.get(id).push(row);
  }
  salesByReport.set(source,index);
  return index;
}
function measuredSales(rows) {
  const totals={},returns={},observed=new Set(),units=new Map();
  let unknown=0;
  for(const row of rows){
    const name=String(row.sku||''),value=row.value;
    if(!Number.isFinite(value))continue;
    const cat=kpiCategory(row.category)||(/flash/i.test(name)?'Flash':/lipton|липтон/i.test(name)?'Lipton':
      /pepsi|пепси|csd|mirinda|миринда|7\s*up/i.test(name)?'CSD':/beer|пиво|пивной/i.test(name)?'BEER':null);
    const unit=String(row.unit||'').toLowerCase().trim();
    const volume=/^(?:л|литр(?:ов|а|ы)?|l)$/.test(unit)?value:
      /^(?:дал|dal)$/.test(unit)?10*value:
      /^(?:шт\.?|штук[аи]?|pcs)$/.test(unit)&&productInfo(name).volume?value*productInfo(name).volume:null;
    if(cat && volume!==null){
      totals[cat]=(totals[cat]||0)+volume;
      if(volume<0)returns[cat]=(returns[cat]||0)-volume;
    }
    else unknown++;
    if(cat && value>0)observed.add(cat);
    const key=name+'\u001f'+unit;
    units.set(key,(units.get(key)||0)+value);
  }
  return {totals,returns,unknown,observed:[...observed],units};
}
function datedOutletSales(state,id) {
  const dates=new Map();
  for(const r of [...Object.values(state.monthArchives||{}).map(a=>a.detail),...(state.detailHistory||[]),state.detailPrevious,state.detail]){
    if(!r || !validDate(r.dataAsOf) || !r.dataAsOf.startsWith(periodMonth(r.period)+'-'))continue;
    const rows=indexedShopSales(r).get(normalizeId(id));
    if(rows)dates.set(r.dataAsOf,measuredSales(rows));
    else dates.delete(r.dataAsOf);
  }
  return [...dates].sort(([a],[b])=>a.localeCompare(b));
}
function outletPriority(history,fit,projection) {
  if(!history.length)return {rank:-1,label:'Недостаточно данных',reasons:['Нет датированных продаж по ID точки']};
  const last=history.at(-1)[1],prior=history.at(-2),reasons=[];
  if(!prior || !history.at(-1)[0].startsWith(prior[0].slice(0,7)))return {rank:-1,label:'Недостаточно данных',reasons:['Нужны два сопоставимых снимка продаж']};
  const grew=[...last.units].some(([sku,n])=>prior[1].units.has(sku)&&n>prior[1].units.get(sku));
  if(grew)reasons.push('Выросли продажи сопоставимого SKU');
  if([fit.beer,fit.non].some(x=>x.delta<0))reasons.push('Снизился официальный FIT');
  const behind=projection?.items.filter(x=>x.variance<0 && last.observed.includes(x.cat)).map(x=>x.cat)||[];
  if(behind.length)reasons.push('Есть продажи по отстающей категории '+behind.join(', '));
  const rank=Math.min(2,reasons.length);
  return {rank,label:['Низкий','Средний','Высокий'][rank],reasons:reasons.length?reasons:['По сопоставимым снимкам нет признаков роста или ухудшения FIT']};
}

function priorityForOutlet(row, fit, history) {
  const today = new Date().toLocaleDateString('sv-SE');
  const result = outletPriority(history, fit, currentProjection(today));
  const key = routeKey(row);
  const recent = history.at(-1)?.[1];
  if (result.rank >= 0) {
    const skus = new Set([...recent.units.keys()].map(k => skuKey(k.split('\u001f')[0])));
    const available = effectiveStock().some(r => r.qty > 0 && skus.has(skuKey(r.name)));
    if (available) result.reasons.push('На складе есть SKU из истории этой точки');
    if (s.tasks.some(t => !t.done && t.shop === key)) result.reasons.push('Есть открытая задача');
    const completed = (s.visitHistory || []).some(v => !v.voided && v.key === key && v.day === today);
    if (completed) result.reasons.push('Сегодня уже был визит');
    result.rank = Math.min(2, Math.max(0, result.rank + Number(available) +
      Number(s.tasks.some(t => !t.done && t.shop === key)) - Number(completed)));
    result.label = ['Низкий','Средний','Высокий'][result.rank];
  }
  const client=linkedOutlet(row);
  result.overdue=client ? (s.debtReport?.items||[]).filter(r=>s.debtOutletLinks?.[debtInvoiceKey(r)]===client.localId)
    .reduce((sum,r)=>sum+r.overdue,0) : null;
  return result;
}
