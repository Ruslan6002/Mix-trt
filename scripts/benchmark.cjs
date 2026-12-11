// Run against either checkout with MIX_BENCH_ROOT. Use identical fixtures and engine.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(process.env.MIX_BENCH_ROOT||path.join(__dirname,'..'));
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader('content-type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');
  res.end(fs.readFileSync(file));
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
    const runs=[];
    for(let i=0;i<7;i++){
      const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await ctx.newPage();
      await p.goto('http://127.0.0.1:'+server.address().port);
      const metrics=await p.evaluate(()=>{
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
        return {cold,home,route,search,card};
      });
      runs.push(metrics);await ctx.close();
    }
    console.log(JSON.stringify(Object.fromEntries(Object.keys(runs[0]).map(k=>[k,+runs.map(r=>r[k]).sort((a,b)=>a-b)[3].toFixed(2)]))));
  }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
