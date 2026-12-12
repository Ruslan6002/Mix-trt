// Run against either checkout with MIX_BENCH_ROOT. Use identical fixtures and engine.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(process.env.MIX_BENCH_ROOT||path.join(__dirname,'..'));
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader('content-type',/\.m?js$/.test(file)?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');
  res.end(fs.readFileSync(file));
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
    const runs=[];
    const fixture=Buffer.from(await require('../tests/harness.cjs').workbook().arrayBuffer()).toString('base64');
    for(let i=0;i<7;i++){
      const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await ctx.newPage();
      await p.goto('http://127.0.0.1:'+server.address().port);
      p.on("dialog",d=>d.accept());
      const metrics=await p.evaluate(async fixture=>{
        const cold=performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd;
        const today=new Date().toLocaleDateString('sv-SE');
        s.clients=Array.from({length:120},(_,i)=>({a:'Магазин '+i,b:'Адрес '+i,id:String(i+1)}));
        s.routes={[today]:s.clients.slice(0,35).map(c=>({name:c.a,address:c.b,id:c.id}))};
        s.detail={period:today.slice(5,7)+'.'+today.slice(0,4),dataAsOf:today,kpi:['BEER','Flash','CSD','Lipton'].map(name=>({name,fact:120,plan:1000})),shops:[],fit:[],visits:{}};
        save();
        const measure=(n,fn)=>{const t=performance.now();for(let i=0;i<n;i++)fn();return (performance.now()-t)/n;};
        go(0); const home=measure(10,render);
        go(10); const route=measure(10,render);
        const search=measure(10,()=>{routeQuery='Магазин 1';routeRefresh();routeQuery='';routeRefresh()})/2;
        const card=measure(20,()=>pointCardUI(s.routes[today][0],0));
        const chart=measure(20,chartUI);
        const write=measure(10,()=>{s.travelLimit=s.travelLimit===25?26:25;save();});
        const file=new File([Uint8Array.from(atob(fixture),ch=>ch.charCodeAt(0))],'synthetic.xlsx');
        const t=performance.now();await importDocument(file);const excel=performance.now()-t;
        if(!s.reportMonths?.['2026-11'])throw Error('Benchmark Excel fixture did not import');
        return {cold,home,route,search,card,chart,write,excel};
      },fixture);
      runs.push(metrics);await ctx.close();
    }
    console.log(JSON.stringify(Object.fromEntries(Object.keys(runs[0]).map(k=>[k,+runs.map(r=>r[k]).sort((a,b)=>a-b)[3].toFixed(2)]))));
  }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
