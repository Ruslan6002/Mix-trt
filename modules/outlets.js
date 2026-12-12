// A permanent UUID identifies the client. The first address key is retained for
// existing photo documents, tasks and visit records, including old backups.
function outletAddressKey(name,address) { return name+'\u001f'+(address||''); }
function migrateOutletRows(clients) {
  const counts=new Map();
  for(const c of clients) {
    const key=outletAddressKey(c.a,c.b);
    counts.set(key,(counts.get(key)||0)+1);
  }
  let changed=false;
  const rows=clients.map(c=>{
    const alias=outletAddressKey(c.a,c.b);
    if(c.localId && c.storageKey && c.addressAliases?.includes(alias))return c;
    const localId=c.localId || crypto.randomUUID();
    changed=true;
    return {...c,localId,storageKey:c.storageKey || (counts.get(alias)===1?alias:'local:'+localId),
      addressAliases:[...new Set([...(c.addressAliases||[]),alias])]};
  });
  return changed?rows:clients;
}
function outletIndex(clients) {
  const external=new Map(),alias=new Map(),local=new Map();
  function add(map,key,row) {
    if(!key)return;
    if(!map.has(key))map.set(key,row);
    else if(map.get(key)!==row)map.set(key,null);
  }
  for(const c of clients) {
    add(local,c.localId,c);add(external,String(c.kpiId||c.id||''),c);
    for(const a of c.addressAliases||[])add(alias,a,c);
    add(alias,outletAddressKey(c.a,c.b),c);
  }
  return {external,alias,local};
}

function routeIdentities(state) {
  let clients=state.clients||[];
  if(state.routeOutlets && clients.some(c=>!c.localId)){
    const standalone=outletIndex(Object.values(state.routeOutlets));
    const available=outletIndex(clients),used=new Set(clients.map(c=>c.localId));
    clients=clients.map(c=>{
      if(c.localId)return c;
      const alias=outletAddressKey(c.a,c.b),id=String(c.kpiId||c.id||'');
      const match=id && standalone.external.has(id) ? (available.external.get(id)===c && standalone.external.get(id)) : (c.b && available.alias.get(alias)===c && standalone.alias.get(alias));
      if(!match||used.has(match.localId)||(match.id&&id&&match.id!==id))return c;
      used.add(match.localId);
      return {...c,localId:match.localId,storageKey:match.storageKey,addressAliases:match.addressAliases};
    });
  }
  clients=migrateOutletRows(clients);
  const official=outletIndex(clients);
  const register={...state.routeOutlets};
  let changed=clients!==state.clients;
  function collect(item) {
    const r=typeof item==='string'?{name:item}:item;
    if(!r?.name)return;
    const alias=outletAddressKey(r.name,r.address),id=String(r.kpiId||r.id||'');
    const key=id?'external:'+id:alias;
    if(official.local.has(r.localId)||official.external.has(id)||(!id && official.alias.has(alias))||register[key])return;
    const same=official.alias.get(alias);
    if(same && !(id && (same.kpiId||same.id) && String(same.kpiId||same.id)!==id))return;
    register[key]={localId:crypto.randomUUID(),storageKey:alias,a:r.name,b:r.address||'',id,addressAliases:[alias]};
    changed=true;
  }
  for(const group of [state.routes,state.weekRoute])for(const rows of Object.values(group||{}))for(const r of rows)collect(r);
  // Legacy point keys can survive removal from the current weekly route.
  for(const key of [...Object.keys(state.pointCoords||{}),...Object.keys(state.clientProfiles||{}),...(state.visitHistory||[]).map(v=>v.key)]){
    if(typeof key==='string' && key.includes('\u001f')){const [name,address]=key.split('\u001f');collect({name,address});}
  }
  const next=changed?{...state,clients,routeOutlets:register}:state;
  return linkOutletRecords(next);
}

function linkOutletRecords(state) {
  const clients=state.clients||[];
  const unique = new Map();
  for(const row of [...clients,...Object.values(state.routeOutlets||{})]){
    for(const key of [row.storageKey,...row.addressAliases||[],'local:'+row.localId]){
      if(!key)continue;
      unique.set(key,!unique.has(key)||unique.get(key)===row.localId?row.localId:null);
    }
  }
  const changes={};
  function link(row,field) {
    const id=row.outletId || unique.get(row[field]);
    if(!id || (row.outletId===id && row[field]==='local:'+id))return row;
    return {...row,outletId:id,[field]:'local:'+id};
  }
  for(const [field,key] of [['visitHistory','key'],['tasks','shop']]){
    const rows=state[field];
    if(rows?.some(row=>link(row,key)!==row))changes[field]=rows.map(row=>link(row,key));
  }
  if(state.activeVisit){
    const active=link(state.activeVisit,'key');
    if(active!==state.activeVisit)changes.activeVisit=active;
  }
  for(const field of ['pointCoords','clientProfiles','routeNotes','routeNoteIds']){
    const old=state[field]||{};
    for(const [key,value] of Object.entries(old)){
      const id=unique.get(key);
      if(!id || key==='local:'+id || Object.hasOwn(old,'local:'+id))continue;
      const map=changes[field]||={...old};
      // Keep original entries for rollback and old photo/backup references.
      if(!Object.hasOwn(map,'local:'+id))map['local:'+id]=value;
    }
  }
  return Object.keys(changes).length?{...state,...changes}:state;
}

function outletForKey(key) {
  const value=String(key);
  if(value.startsWith('local:'))return linkedOutlet({localId:value.slice(6)});
  const [name,address]=value.split('\u001f');
  return linkedOutlet({name,address});
}
function outletLabel(key) {
  return outletForKey(key)?.a || String(key).split('\u001f')[0];
}

function normalizeId(value) {
  return value == null ? "" : String(value).trim().replace(/\.0$/, "");
}

function addressKey(value) {
  return String(value || "")
    .split(" · ")[0]
    .normalize("NFKC")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/(?:^|[^\p{L}\p{N}])(?:улица|ул\.?|дом|д\.?)(?=\s|\d|$)/gu, " ")
    .replace(/[^\p{L}\p{N}/]/gu, "");
}

function sameAddress(a, b) {
  const x = addressKey(a),
    y = addressKey(b);
  return Boolean(x && y && (x === y || x.endsWith(y) || y.endsWith(x)));
}

function shopAddress(row) {
  return row.address || String(row.name || "").match(/\(([^)]*)\)/)?.[1] || "";
}

function resolveShop(r) {
  const shops = s.detail?.shops || [],
    fit = s.detail?.fit || [];
  let t = routeMatch(shops, r.name, r.address, r.id || r.shopId),
    fm =
      (t?.id
        ? fit.find((x) => normalizeId(x.id) === normalizeId(t.id))
        : null) || routeMatch(fit, r.name, r.address, r.id || r.shopId);
  if (!t && fm)
    t = shops.find((x) => normalizeId(x.id) === normalizeId(fm.id)) || null;
  return { t, fm };
}
