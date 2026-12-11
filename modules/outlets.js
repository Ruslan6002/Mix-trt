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
