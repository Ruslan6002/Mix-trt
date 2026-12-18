// All images and order lines live in memory until confirmation or page reload.
let photoPriceRows;
let photoOrder=newPhotoOrder();
function newPhotoOrder(){
  return {detected:0,blank:0,errors:[],rows:[],hashes:new Set(),receipts:[],
    duplicates:0,duplicatePhotos:0,busy:false,pending:[],message:''};
}
// The capture queue belongs to this order and is never written to storage.
const orderShots=[];
let orderCamera=null;

function renderOrderShots() {
  const cam=orderCamera;
  if(!cam)return;
  cam.dialog.querySelector('.order-shots').innerHTML=orderShotThumbnails(true);
  cam.dialog.querySelector('.order-run').textContent='Распознать все ('+orderShots.length+')';
  cam.dialog.querySelector('.order-run').disabled=!orderShots.length;
}

function orderShotThumbnails(inCamera=false) {
  if(!orderShots.length)return '';
  return '<div class="order-shot-strip">'+orderShots.map((shot,i)=>
    '<div class="order-shot"><button type="button" aria-label="Переснять снимок '+(i+1)+'" onclick="openOrderCamera('+i+')"><img alt="Снимок '+(i+1)+'" src="'+shot.url+'"></button>'+
    '<button type="button" class="order-shot-delete" aria-label="Удалить снимок '+(i+1)+'" onclick="removeOrderShot('+i+')">×</button></div>'
  ).join('')+'</div>'+(inCamera?'<small>Снимков: '+orderShots.length+'</small>':'');
}

function addOrderShot(file,index=null) {
  const shot={file,url:URL.createObjectURL(file)};
  if(index!=null&&orderShots[index]){
    URL.revokeObjectURL(orderShots[index].url);
    orderShots[index]=shot;
  }else orderShots.push(shot);
}

function removeOrderShot(index) {
  const [shot]=orderShots.splice(index,1);
  if(shot)URL.revokeObjectURL(shot.url);
  if(orderCamera)orderCamera.retake=null;
  renderOrderShots();
  refreshPhotoOrder();
}

function clearOrderShots() {
  for(const shot of orderShots)URL.revokeObjectURL(shot.url);
  orderShots.length=0;
}

function queueOrderPhotos(input) {
  if(photoOrder.busy)return;
  for(const file of input.files)addOrderShot(file);
  input.value='';
  refreshPhotoOrder();
}

function closeOrderCamera() {
  const cam=orderCamera;
  if(!cam)return;
  orderCamera=null;
  cam.stream?.getTracks().forEach(track=>track.stop());
  cam.video.srcObject=null;
  cam.dialog.close();
  cam.dialog.remove();
}

async function openOrderCamera(retake=null) {
  if(photoOrder.busy)return;
  if(orderCamera){
    orderCamera.retake=retake;
    orderCamera.dialog.querySelector('.order-camera-status').textContent='Переснятие снимка '+(retake+1);
    return;
  }
  if(!navigator.mediaDevices?.getUserMedia){
    photoOrder.message='Встроенная камера недоступна. Выберите снимки из галереи.';
    refreshPhotoOrder();
    return;
  }
  const dialog=document.createElement('dialog');
  dialog.className='order-camera';
  dialog.innerHTML='<video autoplay playsinline muted aria-label="Вид с камеры"></video><p class="order-camera-status" role="status">Подключение камеры…</p><div class="order-shots"></div>'+
    '<div class="order-camera-actions"><button type="button" onclick="closeOrderCamera()">Закрыть</button><button type="button" class="order-shutter" onclick="captureOrderShot()" disabled>Снять</button><button type="button" class="order-run" onclick="recognizeQueuedOrderPhotos()" disabled>Распознать все (0)</button></div>';
  const video=dialog.querySelector('video'),cam={dialog,video,retake,stream:null,capturing:false};
  orderCamera=cam;
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeOrderCamera()});
  document.body.append(dialog);
  dialog.showModal();
  renderOrderShots();
  try{
    const stream=await navigator.mediaDevices.getUserMedia({
      audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}
    });
    if(orderCamera!==cam){stream.getTracks().forEach(track=>track.stop());return}
    cam.stream=stream;
    video.srcObject=stream;
    await video.play();
    if(orderCamera!==cam)return;
    dialog.querySelector('.order-shutter').disabled=false;
    dialog.querySelector('.order-camera-status').textContent=retake==null?'':'Переснятие снимка '+(retake+1);
  }catch{
    if(orderCamera!==cam)return;
    closeOrderCamera();
    photoOrder.message='Камера недоступна. Проверьте разрешение или выберите снимки из галереи.';
    refreshPhotoOrder();
  }
}

function captureOrderShot() {
  const cam=orderCamera;
  if(!cam||cam.capturing||!cam.video.videoWidth)return;
  cam.capturing=true;
  const {video}=cam,ratio=Math.min(1,1800/Math.max(video.videoWidth,video.videoHeight));
  const canvas=photoCanvas(video.videoWidth*ratio,video.videoHeight*ratio);
  canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
  canvas.toBlob(blob=>{
    if(orderCamera!==cam)return;
    cam.capturing=false;
    if(!blob){cam.dialog.querySelector('.order-camera-status').textContent='Снимок не сохранён. Попробуйте ещё раз.';return}
    addOrderShot(new File([blob],'Monolit-'+Date.now()+'.jpg',{type:'image/jpeg'}),cam.retake);
    cam.retake=null;
    cam.dialog.querySelector('.order-camera-status').textContent='';
    renderOrderShots();
    refreshPhotoOrder();
  },'image/jpeg',.9);
}

function recognizeQueuedOrderPhotos() {
  if(photoOrder.busy||!orderShots.length)return;
  closeOrderCamera();
  const files=orderShots.map(shot=>shot.file);
  clearOrderShots();
  return readOrderPhotos(files);
}
if(typeof window.addEventListener==='function')window.addEventListener('pagehide',closeOrderCamera);
if(typeof document.addEventListener==='function')document.addEventListener('visibilitychange',()=>{
  if(document.hidden)closeOrderCamera();
});
function photoCanvas(width,height) {
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(width));canvas.height=Math.max(1,Math.round(height));return canvas;
}
function photoSlice(src,x,y,w,h,scale=1) {
  const out=photoCanvas(w*scale,h*scale);
  out.getContext('2d').drawImage(src,x,y,w,h,0,0,out.width,out.height);
  return out;
}
function imageRuns(flags,gap=0) {
  const runs=[];
  for(let i=0;i<flags.length;i++)if(flags[i]){
    const last=runs.at(-1);
    if(last && i-last[1]<=gap+1)last[1]=i;
    else runs.push([i,i]);
  }
  return runs;
}
function orderImageGeometry(src) {
  const w=src.width,h=src.height,p=src.getContext('2d').getImageData(0,0,w,h).data;
  const green=(x,y)=>{const i=4*(y*w+x);return p[i+1]>p[i]+30 && p[i+1]>p[i+2]+23};
  const red=(x,y)=>{
    const i=4*(y*w+x),r=p[i],g=p[i+1],b=p[i+2];
    return r>110&&r-g>48&&r>1.5*g&&r-b>51;
  };
  const greenColumns=new Uint32Array(w),redColumns=new Uint32Array(w);
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x++){
    if(green(x,y))greenColumns[x]++;
    else if(red(x,y))redColumns[x]++;
  }
  const greenHeight=Math.max(...greenColumns),redHeight=Math.max(...redColumns);
  const stockColumns=greenHeight>=h*.01&&greenHeight>=redHeight*.1?greenColumns:redColumns;
  const axis=stockColumns.indexOf(Math.max(...stockColumns));
  const radius=Math.ceil(w*.075),stripeRows=Array.from({length:h},(_,y)=>{
    const left=Math.max(0,axis-radius),right=Math.min(w,axis+radius);
    const runs=imageRuns(Array.from({length:right-left},(_,i)=>green(left+i,y)||red(left+i,y)),2)
      .filter(([a,b])=>b-a>=Math.max(5,w*.007));
    const distance=([a,b])=>Math.max(0,a+left-axis,axis-b-left);
    const run=runs.sort((a,b)=>distance(a)-distance(b)||(b[1]-b[0])-(a[1]-a[0]))[0];
    return run?.map(x=>x+left);
  });
  const runs=imageRuns(stripeRows.map(Boolean),Math.ceil(h*.009));
  const band=runs.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
  if(!band||band[1]-band[0]<h*.025)throw Error('Не найдена цветовая колонка строк заказа');
  const [top,bottom]=band,height=bottom-top+1;
  const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
  function edges(y){
    if(stripeRows[y])return stripeRows[y];
    for(let d=1;d<=8;d++)if(stripeRows[y-d]||stripeRows[y+d])return stripeRows[y-d]||stripeRows[y+d];
    return [axis-5,axis+5];
  }
  function screenEdge(y,left){
    // Find the first dark bezel after the light order panel, not the edge of the photograph.
    const minRun=Math.max(5,Math.round(w*.008));
    let dark=0;
    for(let x=left+Math.round(w*.23);x<w;x++){
      const i=4*(y*w+x);
      if(Math.max(p[i],p[i+1],p[i+2])<105){if(++dark>=minRun)return x-dark+1}
      else dark=0;
    }
    return w-1;
  }
  const limits=[.08,.92].map(f=>{
    const points=Array.from({length:17},(_,i)=>{
      const y=Math.min(bottom,Math.max(top,Math.round(top+height*f)+i-8)),[l,r]=edges(y);
      return [l,r+2,screenEdge(y,r)];
    });
    return [0,1,2].map(k=>median(points.map(v=>v[k])));
  });
  const bounds=t=>limits[0].map((n,i)=>n+(limits[1][i]-n)*(t-.08)/.84);
  const width=Math.round(limits[0][2]-limits[0][1]);
  if(width<w*.15)throw Error('Границы экрана не распознаны');
  const table=photoCanvas(width,height),ctx=table.getContext('2d');
  for(let y=0;y<height;y++){
    const [,l,r]=bounds(y/height);ctx.drawImage(src,l,top+y,r-l,1,0,y,width,1);
  }
  // The lower edge of the blue tab bar provides a second axis on tilted screens.
  // Resample the quadrilateral when that edge is measurably inclined.
  const [,tl,tr]=bounds(0);
  function tabEdge(fraction){
    const x=Math.round(tl+(tr-tl)*fraction),range=Math.round(width*.10);
    if(x<0||x>=w)return null;
    for(let y=Math.max(5,top-range);y<Math.min(h-5,top+range);y++){
      const a=4*((y-4)*w+x),b=4*((y+4)*w+x);
      if(p[a+2]-p[a]>60 && p[a]<115 && p[b]>140 && p[b+1]>150 && p[b]-p[a]>55)return y;
    }
    return null;
  }
  const samples=[.12,.26,.4,.54,.68,.82].map(x=>[x,tabEdge(x)]).filter(([,y])=>y!==null);
  const slopes=[];
  for(const [x,y] of samples)for(const [xx,yy] of samples)if(xx-x>.25)slopes.push((yy-y)/((xx-x)*width));
  slopes.sort((a,b)=>a-b);
  const tilt=slopes.length>=3?slopes[Math.floor(slopes.length/2)]:0;
  if(Math.abs(tilt)>.018 && Math.abs(tilt)<.22){
    const corrected=ctx.createImageData(width,height);
    for(let y=0;y<height;y++){
      const [,l,r]=bounds(y/height);
      for(let x=0;x<width;x++){
        const sx=Math.max(0,Math.min(w-1,Math.round(l+x*(r-l)/width)));
        const sy=Math.max(0,Math.min(h-1,Math.round(top+y+tilt*(sx-axis))));
        const i=4*(sy*w+sx),j=4*(y*width+x);
        for(let c=0;c<4;c++)corrected.data[j+c]=p[i+c];
      }
    }
    ctx.putImageData(corrected,0,0);
  }
  // Separators are horizontal colour transitions across the stock strip.
  // They remain visible even when the order quantity is blank or illegible.
  const stripe=[];
  for(let y=0;y<height;y++){
    const [l,r]=bounds(y/height),sum=[0,0,0];let n=0;
    for(let x=Math.max(0,Math.ceil(l+2));x<Math.min(w,r-3);x++){
      const i=4*((top+y)*w+x);
      for(let c=0;c<3;c++)sum[c]+=p[i+c];n++;
    }
    stripe.push(sum.map(v=>v/Math.max(1,n)));
  }
  const gradient=stripe.map((v,y)=>y>0&&y<height-1?v.reduce((n,_,c)=>n+Math.abs(stripe[y+1][c]-stripe[y-1][c]),0):0);
  const peaks=[];
  for(let y=4;y<height-4;y++)if(gradient[y]>=gradient[y-1]&&gradient[y]>gradient[y+1])peaks.push(y);
  const strongest=Math.max(0,...peaks.map(y=>gradient[y]));
  const threshold=Math.max(65,strongest*.60);
  const selected=[];
  for(const y of peaks.sort((a,b)=>gradient[b]-gradient[a])){
    if(gradient[y]<threshold)break;
    if(y>width*.045 && height-y>width*.045 && selected.every(k=>Math.abs(y-k)>width*.065))selected.push(y);
  }
  const starts=[0,...selected.sort((a,b)=>a-b),height];
  const rows=starts.slice(0,-1).map((y,i)=>photoSlice(table,0,y,width,starts[i+1]-y));
  // Locate the dropdown arrows by their common horizontal position. Then find the
  // separate quantity column from the dark glyphs just to their left.
  const glyphs=rows.map(row=>orderDigitGlyphs(row,Math.floor(width*.62),width-4));
  const candidates=glyphs.flatMap((list,i)=>list.map(g=>({...g,row:i})));
  const clusters=candidates.map(g=>({x:g.right,count:new Set(candidates.filter(k=>Math.abs(k.right-g.right)<=width*.014).map(k=>k.row)).size}));
  const minimum=Math.max(1,Math.ceil(rows.length*.20));
  const cluster=clusters.filter(g=>g.count>=minimum).sort((a,b)=>b.x-a.x)[0];
  const right=cluster?.x??Math.round(width*.9);
  const aligned=candidates.filter(g=>g.right<=right+width*.017&&g.right>=right-width*.07);
  const qtyRight=Math.min(width-3,Math.ceil(right+width*.013));
  const qtyLeft=Math.max(Math.floor(width*.56),Math.floor(Math.min(right-width*.055,...aligned.map(g=>g.left))-width*.009));
  // Deskewing the top of the screen does not perfectly align the bottom
  // rows under perspective. Recover the lead-in when digits touch a cut.
  for(let i=1;i<rows.length;i++){
    if(glyphs[i].some(g=>g.left>=qtyLeft&&g.right<qtyRight&&g.top<=Math.max(4,width*.010))){
      const lead=Math.min(starts[i],Math.ceil(width*.022));
      rows[i]=photoSlice(table,0,starts[i]-lead,width,rows[i].height+lead);
    }
  }
  for(let i=0;i<rows.length-1;i++){
    const y=starts[i+1]-3,span=Math.floor(qtyLeft*.8);
    const pixels=ctx.getImageData(0,y,span,3).data;
    let ink=0;
    for(let j=1;j<pixels.length;j+=4)if(pixels[j]<130)ink++;
    if(ink>span*.035){
      const extra=Math.min(height-starts[i+1],Math.ceil(width*.028));
      const lead=rows[i].height-(starts[i+1]-starts[i]);
      rows[i]=photoSlice(table,0,starts[i]-lead,width,rows[i].height+extra);
    }
  }
  const footerX=Math.max(0,limits[1][1]+width*.75);
  return {table,rows,qtyLeft,qtyRight,footer:photoSlice(src,footerX,bottom+1,Math.min(w-footerX,limits[1][2]-footerX+18),Math.max(1,h-bottom-1))};
}
function orderDigitGlyphs(canvas,start=0,end=canvas.width){
  const w=canvas.width,h=canvas.height,p=canvas.getContext('2d').getImageData(0,0,w,h).data;
  const mask=new Uint8Array(w*h),result=[];
  for(let y=3;y<h-3;y++)for(let x=Math.max(2,start);x<Math.min(end,w-2);x++){
    const i=4*(w*y+x),r=p[i],g=p[i+1],b=p[i+2];
    if(g<150&&Math.max(r,g,b)-Math.min(r,g,b)<90)mask[y*w+x]=1;
  }
  for(let y=3;y<h-3;y++)for(let x=start;x<end;x++){
    const seed=y*w+x;if(!mask[seed])continue;
    const stack=[seed];mask[seed]=0;let left=x,right=x,top=y,bottom=y,n=0;
    while(stack.length){const v=stack.pop(),xx=v%w,yy=Math.floor(v/w);n++;
      left=Math.min(left,xx);right=Math.max(right,xx);top=Math.min(top,yy);bottom=Math.max(bottom,yy);
      for(const k of [v-1,v+1,v-w,v+w])if(mask[k]){mask[k]=0;stack.push(k)}
    }
    const gw=right-left+1,gh=bottom-top+1;
    if(gh>=Math.max(6,w*.014)&&gh<=Math.max(25,w*.060)&&gw<=gh*.95&&n>=gh*1.2&&gw>=2)result.push({left,right,top,bottom});
  }
  return result;
}
function contrastImage(src,scale=2,mode=0) {
  const out=photoSlice(src,0,0,src.width,src.height,scale);
  const ctx=out.getContext('2d'),img=ctx.getImageData(0,0,out.width,out.height),p=img.data;
  const hist=new Uint32Array(256);
  for(let i=1;i<p.length;i+=4)hist[p[i]]++;
  const percentile=q=>{let n=0;for(let i=0;i<256;i++){n+=hist[i];if(n>=q*out.width*out.height)return i;}return 255};
  const low=percentile(mode ? .008 : .025),high=percentile(mode ? .91 : .72);
  for(let i=0;i<p.length;i+=4)p[i]=p[i+1]=p[i+2]=(p[i+1]-low)*255/Math.max(1,high-low);
  ctx.putImageData(img,0,0);return out;
}
async function orderWorker(){
  if(!window.Tesseract)await new Promise((ok,fail)=>{const js=document.createElement('script');js.src='./vendor/ocr/tesseract.min.js';js.onload=ok;js.onerror=()=>fail(Error('OCR недоступен'));document.head.appendChild(js)});
  const base=new URL('./vendor/ocr/',location.href).href;
  return Tesseract.createWorker('rus+eng',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false});
}
function orderName(name){
  return String(name).normalize('NFKC').toLowerCase().replace(/,/g,'.')
    .replace(/[б6][aа][hн]/gi,'бан').replace(/[б6][yу][tт]/gi,'бут').replace(/nueo|nubo|nuво/gi,' ').replace(/(\d)[nлl](?![a-zа-яё])/gi,'$1')
    .replace(/жатецкий\s+г\s+усь/gi,'жатецкий гусь')
    .replace(/\b(?:im|uz|le|kz|v3)\b|\b(?:ut|lt|wr|tw)\b\.?|пиво|черный чай|чёрный чай|шт\.?/gi,' ')
    .replace(/[^a-zа-яё0-9.]+/gi,' ').trim().replace(/\s+/g,' ');
}
function orderIdentity(name,volume,unit=''){
  // Catalogue names often omit the packaging, which is stored in «Ед.».
  const text=orderName(name),info=productInfo(text);
  const container=/\bglass\b|стекл/u.test(text+' '+orderName(unit))?'glass':info.container||productInfo(unit).container;
  const brand=info.brand||(/жигул[её]вск/.test(text)?'Жигулевское':/дербес/.test(text)?'Дербес':'');
  const variant=info.brand==='Жатецкий Гусь'
    ?String(name).normalize('NFKC').toLowerCase().match(/(?:жатецкий\s+г\s*усь|zatecky\s+gus)\s*\(?\s*[vв]?(3|7|9)(?![\d.,])/iu)?.[1]||''
    :'';

  const explicit=text.match(/(?:^|[^0-9])(\d+\.\d+)(?![0-9])/);
  let flavor=info.flavor;
  if(info.brand==='Flash' && !/ultra|bubble|mojito|exotic|pomegranate|morning|night|peach|mango|raspberry|lemon/.test(text))flavor='classic';
  if(/new year/.test(text))flavor='new year';
  const words=text
    .replace(/жатецкий гусь/g,'zatecky gus').replace(/хольстен/g,'holsten').replace(/пепси/g,'pepsi')
    .replace(/\bpepsi\s+cola\b/g,'pepsi').replace(/\bpepsi\s+кола(?=\s|$)/g,'pepsi')
    .replace(/карлсберг/g,'carlsberg').replace(/импорт|import/g,'import').replace(/\sуз\b/gu,' ')
    .replace(/экспортн\p{L}*/gu,'export').replace(/мягк\p{L}*|muzyaku/gu,'soft')
    .replace(/\b\d+(?:\.\d+)?\b|\b(?:pet|can|bottle|glass)\b|стекло|пэт|бан\.?|бут\.?/gi,' ')
    .replace(/[.\s]+/g,' ').trim();
  if(info.brand==='Жатецкий Гусь'&&/muzyaku/.test(text))flavor='мягкое';
  const traits=['foil','football','qr'].filter(word=>new RegExp('\\b'+word+'\\b','i').test(text));
  return {traits,brand,flavor,volume:volume??(explicit?Number(explicit[1]):info.volume),container,words,variant};
}
function orderSellIn(name){return /sell[\s-]*in/i.test(name)}
const orderAliasStorage='mix.monolit.price-aliases.v1';
let orderAliases;
function orderAliasKey(name){
  const observed=orderIdentity(name);
  if(!observed.brand||!observed.container||!(observed.volume>0))return null;
  return JSON.stringify([orderName(name),observed.variant,observed.traits,orderSellIn(name)]);
}
function orderAliasMap(){
  if(orderAliases)return orderAliases;
  try{orderAliases=new Map(JSON.parse(localStorage.getItem(orderAliasStorage)||'[]'))}
  catch{orderAliases=new Map()}
  return orderAliases;
}
function rememberOrderAlias(row,index,prices){
  const key=orderAliasKey(row.name),p=prices[index];
  if(!row.image||!key||!p||p.multi||orderSellIn(p.name)&&!row.sellIn)return;
  const observed=orderIdentity(row.name),target=orderIdentity(p.name,p.volume,p.unit);
  if(observed.brand!==target.brand||observed.volume!==target.volume||observed.container!==target.container||
    observed.variant&&target.variant!==observed.variant||observed.traits.some(trait=>!target.traits.includes(trait)))return;
  const aliases=orderAliasMap();
  aliases.delete(key);
  aliases.set(key,orderSkuKey({index,sellIn:row.sellIn},prices));
  if(aliases.size>256)aliases.delete(aliases.keys().next().value);
  try{localStorage.setItem(orderAliasStorage,JSON.stringify([...aliases]))}catch{}
}
function orderMatch(name,prices){
  const sellIn=orderSellIn(name),source=orderIdentity(name.replace(/sell[\s-]*in/gi,''));
  const learned=orderAliasMap().get(orderAliasKey(name));
  if(learned){
    const matches=prices.flatMap((p,index)=>orderSkuKey({index,sellIn},prices)===learned?[index]:[]);
    if(matches.length===1)return {index:matches[0],review:false,skuReview:false,matchScore:1,sellIn};
  }
  const ranked=prices.flatMap((p,index)=>{
    const promo=orderSellIn(p.name),target=orderIdentity(p.name.replace(/sell[\s-]*in/gi,''),p.volume,p.unit);
    if(p.multi || promo&&!sellIn || source.variant&&target.variant&&source.variant!==target.variant || source.volume!=null&&target.volume!==source.volume ||
      source.container&&target.container&&source.container!==target.container ||
      source.brand&&target.brand&&source.brand!==target.brand ||
      source.brand&&target.brand&&source.flavor!==target.flavor)return [];
    const score=fuzzySimilarity(source.words,target.words);
    const variantMatch=Boolean(source.variant&&source.variant===target.variant);
    if(source.traits.some(trait=>!target.traits.includes(trait)))return [];
    const extraTraits=target.traits.filter(trait=>!source.traits.includes(trait)).length;
    const identity=source.brand&&source.brand===target.brand&&source.flavor===target.flavor&&
      source.volume!=null&&source.volume===target.volume&&source.container&&source.container===target.container;
    return [{index,score:Math.max(score,identity&&(source.flavor||score>=.72) ? .91 : 0)+(promo ? .11 : 0)+(variantMatch ? .16 : 0)-extraTraits*.17,identity:identity&&(Boolean(source.flavor)||score>=.72)}];
  }).sort((a,b)=>b.score-a.score);
  const best=ranked[0];
  if(!best||best.score<.43)return {index:-1,review:true,skuReview:true,matchScore:0,sellIn};
  const margin=best.score-(ranked[1]?.score||0);
  const review=!(best.identity&&margin>=.07 || source.brand&&best.score>=.89&&margin>=.10&&source.volume!=null&&source.container);
  return {index:best.index,review,skuReview:review,matchScore:best.score,sellIn};
}
function orderNameLineCrops(canvas){
  const w=canvas.width,h=canvas.height;
  const p=canvas.getContext('2d').getImageData(0,0,w,h).data;
  const lines=imageRuns(Array.from({length:h},(_,y)=>{
    let ink=0;
    for(let x=0;x<w;x++){
      const i=4*(y*w+x);
      if(p[i+1]<139&&Math.max(p[i],p[i+1],p[i+2])-Math.min(p[i],p[i+1],p[i+2])<85)ink++;
    }
    return ink>=Math.max(3,w*.012);
  }),2);
  return lines.filter(([a,b])=>b-a>=3&&b-a<h*.62).slice(0,4).map(([a,b])=>{
    const top=Math.max(0,a-3),end=Math.min(h,b+4);
    const strip=photoSlice(canvas,0,top,w,end-top);
    const padded=photoCanvas(w+12,strip.height+10),ctx=padded.getContext('2d');
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,padded.width,padded.height);
    ctx.drawImage(contrastImage(strip,1,0),6,5);
    return padded;
  });
}

async function readOrderRow(row,worker,qtyLeft,qtyRight,prices,force=false){
  const h=row.height,w=row.width;

  const anchor=qtyRight-w*.013;
  const glyphs=orderDigitGlyphs(row,Math.max(0,Math.floor(qtyLeft)),Math.min(w,Math.ceil(qtyRight)));
  const rightGlyph=glyphs.some(g=>Math.abs(g.right-anchor)<=w*.035);
  const near=glyphs.filter(g=>g.right>=anchor-w*.065);
  const pad=Math.max(3,Math.round(w*.009));
  const top=near.length?Math.max(0,Math.min(...near.map(g=>g.top))-pad):0;
  const bottom=near.length?Math.min(h,Math.max(...near.map(g=>g.bottom))+pad):h;
  const cropLeft=Math.max(qtyLeft,Math.floor(Math.min(anchor-w*.045,...near.map(g=>g.left-pad))));
  const qtyCrop=photoSlice(row,cropLeft,top,qtyRight-cropLeft,bottom-top);
  const broadQty=photoSlice(row,qtyLeft,top,qtyRight-qtyLeft,bottom-top);
  const nameCrop=photoSlice(row,0,0,rightGlyph?cropLeft:qtyRight,h);
  const read=async(crop,psm,whitelist,scale,mode)=>{
    await worker.setParameters({tessedit_pageseg_mode:String(psm),tessedit_char_whitelist:whitelist});
    return (await worker.recognize(contrastImage(crop,scale,mode))).data;
  };
  const retryVolume=async crop=>{
    // Tesseract can misread the last digit when a litre suffix touches it.
    const image=contrastImage(crop,3,0);
    await worker.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:''});
    const data=(await worker.recognize(image,{}, {text:true,blocks:true})).data;
    const lines=(data.blocks||[]).flatMap(block=>block.paragraphs.flatMap(paragraph=>paragraph.lines));
    const found=lines.flatMap(line=>line.words.flatMap(word=>{
      const part=word.text.match(/(\d+[.,]\d{1,2})(?!\d)/);
      const symbols=part&&word.symbols?.slice(part.index,part.index+part[1].length);
      return symbols&&symbols.length===part[1].length?[{word,part,symbols}]:[];
    }));
    if(found.length!==1)return null;
    const {word,part,symbols}=found[0],first=symbols[0].bbox,last=symbols.at(-1).bbox;
    const x=Math.max(0,first.x0-1),y=Math.max(0,Math.min(...symbols.map(symbol=>symbol.bbox.y0))-3);
    const right=Math.min(image.width,last.x1+1),bottom=Math.min(image.height,Math.max(...symbols.map(symbol=>symbol.bbox.y1))+3);
    const patch=photoSlice(image,x,y,right-x,bottom-y),padded=photoCanvas(patch.width+24,patch.height+24),ctx=padded.getContext('2d');
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,padded.width,padded.height);
    ctx.drawImage(patch,12,12);
    const digit=(await read(padded,7,'0123456789.,',2,0));
    const volume=digit.text.trim().replace(',','.');
    const candidates=[];
    const withVolume=(value,confidence)=>{
      const name=clean(lines.map(line=>line.words.map(item=>item===word?item.text.replace(part[1],value):item.text).join(' ')).join(' '));
      candidates.push({name,confidence,match:orderMatch(name,prices),isolatedVolume:true});
    };
    if(/^\d+\.\d{1,2}$/.test(volume)&&digit.confidence>=70)withVolume(volume,digit.confidence);
    const chars=part[1].split(''),scores=[];
    // Re-read the fractional glyphs without punctuation, suffix or packaging.
    const decimal=chars.findIndex(char=>char==='.'||char===',');
    for(let i=decimal+1;i<chars.length;i++){
      const box=symbols[i].bbox;
      const patch=photoSlice(image,box.x0,box.y0,box.x1-box.x0,box.y1-box.y0);
      const padded=photoCanvas(patch.width+24,patch.height+24),ctx=padded.getContext('2d');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,padded.width,padded.height);
      ctx.drawImage(patch,12,12);
      const data=await read(padded,10,'0123456789',2,1),value=data.text.trim();
      if(/^\d$/.test(value)&&data.confidence>=75){chars[i]=value;scores.push(data.confidence)}
    }
    if(scores.length&&chars.join('')!==part[1])withVolume(chars.join(''),Math.min(...scores));
    return candidates.sort((a,b)=>Number(a.match.review)-Number(b.match.review)||b.confidence-a.confidence)[0];

  };
  const clean=text=>{
    const lines=text.split('\n').map(line=>line.trim()).filter(Boolean);
    const first=lines[0]||'';
    // The small coloured icon below a single-line product can OCR as one letter.
    // Leave the main product line and all longer continuation lines intact.
    const complete=orderIdentity(first);
    const title=lines.filter((line,i)=>!/^\d{3,}\b/.test(line)&&
      !(i>0&&complete.brand&&complete.container&&complete.volume&&/^\p{L}(?:[.,|])?$/u.test(line))).join(' ');
    return title.replace(/(?:^|\s)(?:шт|ш[ит]|w[tr]|wr)[.,:]?(?=\s|$)/gi,' ').trim().replace(/\s+/g,' ');
  };
  const recognizeName=async(crop,psm,scale,mode)=>{
    const data=await read(crop,psm,'',scale,mode),name=clean(data.text);
    return {name,confidence:data.confidence||0,match:orderMatch(name,prices)};
  };
  const initial=await recognizeName(nameCrop,6,2,0),identity=orderIdentity(initial.name),attempts=[initial];
  const volumes=new Set(prices.filter(p=>{
    const target=orderIdentity(p.name,p.volume,p.unit);
    return !p.multi&&target.volume>0&&target.brand===identity.brand&&target.flavor===identity.flavor&&
      (!identity.container||identity.container===target.container)&&identity.traits.every(trait=>target.traits.includes(trait));
  }).map(p=>p.volume));
  const variableVolume=volumes.size>1;
  if(force||initial.confidence<75||initial.match.review||variableVolume){
    for(const [crop,psm,scale,mode] of [[photoSlice(nameCrop,0,0,nameCrop.width,nameCrop.height*.62),7,3,0],[nameCrop,6,3,1],[nameCrop,11,3,0],[nameCrop,6,1,0]]){
      attempts.push(await recognizeName(crop,psm,scale,mode));
      if(!force&&attempts.filter(a=>a.match.index===initial.match.index&&!a.match.review&&a.confidence>=75).length>=2)break;
    }
  }
  if(force||attempts.every(a=>a.match.review||a.confidence<70)){
    const names=[];
    for(const crop of orderNameLineCrops(nameCrop)){
      await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:''});
      const data=(await worker.recognize(photoSlice(crop,0,0,crop.width,crop.height,3))).data;
      if(clean(data.text))names.push(data);
    }
    if(names.length){
      const name=clean(names.map(n=>n.text).join(' '));
      const confidence=names.reduce((sum,n)=>sum+n.confidence,0)/names.length;
      attempts.push({name,confidence,match:orderMatch(name,prices)});
    }
  }
  if(!attempts.some(a=>!a.match.review&&a.confidence>=75)){
    const numeric=await retryVolume(nameCrop);
    if(numeric)attempts.push(numeric);
  }
  const votesByProduct=new Map();
  const evidence=attempts.filter(a=>a.confidence>=75).map(a=>orderIdentity(a.name));
  for(const a of attempts){
    if(a.match.index<0)continue;
    const observed=orderIdentity(a.name);
    // An omitted marker in a noisy pass cannot override the same explicit
    // marker read independently twice for the same product family.
    if(evidence.some(candidate=>candidate.brand&&candidate.brand===observed.brand&&
      candidate.flavor===observed.flavor&&candidate.traits.some(trait=>!observed.traits.includes(trait)&&
        evidence.filter(item=>item.brand===candidate.brand&&item.flavor===candidate.flavor&&item.traits.includes(trait)).length>=2)))continue;
    const group=votesByProduct.get(a.match.index)||[];
    group.push(a);
    votesByProduct.set(a.match.index,group);
  }
  const choices=[...votesByProduct.values()].map(group=>({group,weight:group.reduce((n,a)=>n+a.confidence*a.match.matchScore*(a.match.review?.4:1),0)})).sort((a,b)=>b.weight-a.weight);
  const winner=choices[0];
  // A short single-line pass can be more legible while omitting the volume on the second line.
  const bestName=(winner?.group||attempts).slice().sort((a,b)=>
    Number(a.match.review)-Number(b.match.review)||b.confidence-a.confidence
  )[0];
  const name=bestName.name,match={...bestName.match};
  if(winner?.group.some(attempt=>attempt.match.sellIn))match.sellIn=true;
  if(choices[1]&&choices[1].weight>=winner.weight*.65)match.review=true;
  if(variableVolume&&winner&&winner.group.filter(a=>a.confidence>=65).length<2&&
    !winner.group.some(a=>a.isolatedVolume&&a.confidence>=75&&!a.match.review))match.review=true;
  const probe=photoSlice(row,Math.max(0,anchor-w*.026),Math.max(2,h*.06),w*.038,h*.78);
  const pixels=probe.getContext('2d').getImageData(0,0,probe.width,probe.height).data;
  const greens=Array.from({length:pixels.length/4},(_,i)=>pixels[4*i+1]).sort((a,b)=>a-b);
  const background=greens[Math.floor(greens.length*.8)],dark=greens.filter(v=>v<background-35).length;
  // A missing connected component is not proof that a quantity is empty.
  const blank=!rightGlyph&&dark<Math.max(7,greens.length*.012)&&background<247;
  const numbers=[];
  if(!blank){
    // Give thin or clipped digits more margin when the first crops disagree.
    const wider=photoSlice(row,qtyLeft,Math.max(0,top-pad),qtyRight-qtyLeft,Math.min(h,bottom+pad)-Math.max(0,top-pad));
    const padded=photoCanvas(wider.width+2*pad,wider.height+2*pad),padding=padded.getContext('2d');
    padding.fillStyle='#fff';
    padding.fillRect(0,0,padded.width,padded.height);
    padding.drawImage(wider,pad,pad);
    for(const [crop,psm,scale,mode] of [[qtyCrop,7,2,0],[qtyCrop,8,3,1],[broadQty,13,3,0],[broadQty,7,2,0],[padded,7,3,0]]){
      const r=await read(crop,psm,'0123456789',scale,mode),raw=r.text.trim().replace(/\s/g,'');
      if(/^\d{1,6}$/.test(raw)&&Number(raw)>0)numbers.push({qty:Number(raw),confidence:r.confidence||0});
      if(!force&&numbers.length>=2&&numbers[0].qty===numbers[1].qty&&Math.min(numbers[0].confidence,numbers[1].confidence)>=70)break;
    }
  }
  const alignedDigits=near.filter(g=>near.every(k=>
    Math.abs((g.top+g.bottom)-(k.top+k.bottom))<w*.022
  )).sort((a,b)=>a.left-b.left);
  const separateDigits=alignedDigits.length>0&&alignedDigits.length<=4&&alignedDigits.every((g,i)=>
    !i||g.left>alignedDigits[i-1].right&&g.left-alignedDigits[i-1].right<w*.025);
  if(!blank&&separateDigits&&(force||numbers.length<2||!numbers.some(r=>String(r.qty).length===alignedDigits.length)||
    numbers.some(r=>String(r.qty).length!==alignedDigits.length))){
    const pieces=[];
    for(const digit of alignedDigits){
      const x=Math.max(0,digit.left-1),y=Math.max(0,digit.top-3);
      const patch=photoSlice(row,x,y,digit.right-x+2,Math.min(h,digit.bottom+4)-y);
      const padded=photoCanvas(patch.width+2*pad,patch.height+2*pad),ctx=padded.getContext('2d');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,padded.width,padded.height);
      ctx.drawImage(contrastImage(patch,1,1),pad,pad);
      await worker.setParameters({tessedit_pageseg_mode:'10',tessedit_char_whitelist:'0123456789'});
      const data=(await worker.recognize(photoSlice(padded,0,0,padded.width,padded.height,4))).data;
      const value=data.text.trim();
      if(!/^\d$/.test(value)||data.confidence<65)break;
      pieces.push({value,confidence:data.confidence});
    }
    if(pieces.length===alignedDigits.length){
      const qty=Number(pieces.map(piece=>piece.value).join(''));
      const confidence=Math.min(...pieces.map(piece=>piece.confidence));
      if(qty>0)numbers.push({qty,confidence});
    }
  }
  const votes=new Map();
  for(const n of numbers){const v=votes.get(n.qty)||{qty:n.qty,count:0,confidence:0};v.count++;v.confidence=Math.max(v.confidence,n.confidence);votes.set(n.qty,v)}
  const ranked=[...votes.values()].sort((a,b)=>b.count-a.count||b.confidence-a.confidence),best=ranked[0];
  const qty=best?.qty??null,qtyReview=!blank&&(!best||best.count<2||best.confidence<65||ranked[1]?.count===best.count||separateDigits&&String(qty).length!==alignedDigits.length);
  return {name,qty,...match,skuEvidence:attempts.filter(a=>a.name).map(a=>({name:a.name,index:a.match.index,confidence:a.confidence})),qtyEvidence:ranked,review:match.review||qtyReview||bestName.confidence<60,skuReview:match.review||bestName.confidence<60,qtyReview,blank,crop:{left:qtyLeft,right:qtyRight},image:row.toDataURL('image/jpeg',.8)};
}
function orderVolumeFragment(row){
  if(row.index>=0)return false;
  const text=orderName(row.name);
  return /^(?:(?:бут|бан|pet|пэт)\.?\s*)?[.\s]*\d+\.\d+\s*(?:л|l)?[.\s]*$/i.test(text);
}

async function recognizeOrderPhoto(file,worker,cancelled=()=>false,prices=s.priceBook?.rows||[]) {
  if(file.size>15*1024*1024)throw Error('Фото больше 15 МБ');
  const img=new Image(),url=URL.createObjectURL(file);
  try{img.src=url;await img.decode();
    if(img.width*img.height>60000000)throw Error('Слишком большое разрешение фото');
    const scale=Math.min(1,1800/Math.max(img.width,img.height)),src=photoCanvas(img.width*scale,img.height*scale);
    src.getContext('2d').drawImage(img,0,0,src.width,src.height);
    const {rows,footer,qtyLeft,qtyRight}=orderImageGeometry(src),result=[];
    let previousCanvas=null,fragments=0;
    for(const canvas of rows){
      if(cancelled())throw Error('Распознавание отменено');
      const row=await readOrderRow(canvas,worker,qtyLeft,qtyRight,prices);
      if(orderVolumeFragment(row)){
        const previous=result.at(-1);
        if(previous&&previousCanvas&&!orderIdentity(previous.name).volume){
          const combined=photoCanvas(canvas.width,previousCanvas.height+canvas.height),context=combined.getContext('2d');
          context.drawImage(previousCanvas,0,0);
          context.drawImage(canvas,0,previousCanvas.height);
          const restored=await readOrderRow(combined,worker,qtyLeft,qtyRight,prices);
          if(restored.index>=0&&restored.qty!=null&&(previous.qty==null||previous.qty===restored.qty)){
            result[result.length-1]=restored;
            previousCanvas=combined;
            fragments++;
            continue;
          }
        }
        // At the top of a scrolled view the first card can start above the frame.
        if(!previous&&row.qty==null){fragments++;continue}
      }
      result.push(row);
      previousCanvas=canvas;
    }
    await worker.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:''});
    const footerOriginal=photoSlice(footer,0,0,footer.width,footer.height);
    const ctx=footer.getContext('2d'),imgData=ctx.getImageData(0,0,footer.width,footer.height),pixels=imgData.data;
    // Isolate footer text from the black bezel and the bottom navigation bar.
    for(let y=0;y<footer.height;y++){
      const offset=y*footer.width*4,bg=pixels[offset+1];
      for(let x=0;x<footer.width;x++){const i=offset+4*x,g=pixels[i+1];
        pixels[i]=pixels[i+1]=pixels[i+2]=bg>95 && g>47 && g<bg-20?0:255;
      }
    }
    ctx.putImageData(imgData,0,0);
    const parseTotals=receipt=>{
      const values=receipt.replace(/(\d)[ \t]+(?=\d)/g,'$1').split(/\n/).flatMap(line=>(line.match(/\d+[.,]\d{2}\b/g)||[]).map(v=>({n:Number(v.replace(',','.')),dal:/\bd[l1i]|дал/i.test(line)})));
      const money=values.filter(v=>!v.dal&&v.n>=100).sort((a,b)=>b.n-a.n)[0];
      const dal=values.find(v=>v.dal&&v.n<(money?.n??Infinity))?.n??(money&&values.find(v=>v.n>=0&&v.n<money.n)?.n)??null;
      return {cost:money?.n??null,dal};
    };
    const ref=parseTotals((await worker.recognize(photoSlice(footer,0,0,footer.width,footer.height,3))).data.text);
    if(ref.cost==null||ref.dal==null){
      const other=parseTotals((await worker.recognize(contrastImage(footerOriginal,2,1))).data.text);
      ref.cost??=other.cost;ref.dal??=other.dal;
    }
    const dal=ref.dal;
    return {rows:result.filter(r=>!r.blank),detected:rows.length-fragments,blank:result.filter(r=>r.blank).length,cost:ref.cost,dal};
  }finally{URL.revokeObjectURL(url)}
}
function orderSkuKey(row,prices,allowTentative=false) {
  const price=prices[row.index];
  if(!price||row.skuReview&&!allowTentative)return null;
  const identity=orderIdentity(price.name,price.volume,price.unit);
  return JSON.stringify([price.sku??price.id??price.name.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' '),identity.flavor,identity.volume,
    identity.container,identity.variant,identity.traits,price.pack,price.multi,Boolean(row.sellIn||orderSellIn(price.name))]);
}

function orderReference(receipts,key,tolerance=0) {
  const values=receipts.map(r=>r[key]).filter(Number.isFinite);
  if(!values.length)return {value:null,conflict:false};
  if(Math.max(...values)-Math.min(...values)>tolerance+1e-8)return {value:null,conflict:true};
  const counts=new Map();
  for(const value of values)counts.set(value,(counts.get(value)||0)+1);
  const value=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)||a-b)[0];
  return {value,conflict:false};
}

async function rereadOrderFragment(row,worker,prices) {
  if(!row.image||!row.crop)return row;
  const source=new Image();
  source.src=row.image;
  await source.decode();
  const canvas=photoCanvas(source.width,source.height);
  canvas.getContext('2d').drawImage(source,0,0);
  return readOrderRow(canvas,worker,row.crop.left,row.crop.right,prices,true);
}

async function mergeOrderRow(order,incoming,prices,reread) {
  const key=orderSkuKey(incoming,prices);
  const index=key==null?-1:order.rows.findIndex(row=>orderSkuKey(row,prices)===key);
  if(index<0){order.rows.push(incoming);return}
  const previous=order.rows[index];
  order.duplicates++;
  if(!previous.conflict&&previous.qty===incoming.qty){
    if(previous.review&&!incoming.review)order.rows[index]=incoming;
    return;
  }

  const observations=[...(previous.conflict||[previous]),incoming];
  // Recheck the photographed fragments. A confirmed manual quantity remains
  // a candidate alongside the newly read value if the two still differ.
  const rechecked=[];
  for(const row of observations){
    const read=await reread(row);
    rechecked.push(orderSkuKey(read,prices)===key&&!read.qtyReview&&read.qty!=null?read:row);
  }
  const qty=rechecked[0].qty;
  if(qty!=null&&rechecked.every(row=>row.qty===qty&&!row.review)){
    order.rows[index]=rechecked[0];
    return;
  }
  const candidates=new Map();
  for(const row of [...observations,...rechecked]){
    if(!candidates.has(row.qty)||!row.review)candidates.set(row.qty,row);
  }
  order.rows[index]={...previous,qty:null,review:true,conflict:[...candidates.values()]};
}

function tentativeOrderDuplicates(rows,prices) {
  const resolved=new Map();
  for(const row of rows){
    const key=orderSkuKey(row,prices);
    if(key!=null&&!row.review)resolved.set(key,row);
  }
  return rows.filter(row=>{
    if(!row.skuReview||row.qty==null)return false;
    const other=resolved.get(orderSkuKey(row,prices,true));
    if(other?.qty!==row.qty)return false;
    const observed=orderIdentity(row.name),target=orderIdentity(prices[row.index].name,prices[row.index].volume,prices[row.index].unit);
    const containerMatches=observed.container
      ?observed.container===target.container
      :!prices.some(price=>{
        const variant=orderIdentity(price.name,price.volume,price.unit);
        return variant.brand===target.brand&&variant.flavor===target.flavor&&
          variant.volume===target.volume&&variant.container!==target.container;
      });
    return observed.volume===target.volume&&containerMatches&&
      (!observed.brand||observed.brand===target.brand)&&(!observed.flavor||observed.flavor===target.flavor);
  });
}

function reconcileOrderDuplicates(order,prices) {
  // Accept tentative duplicates as a group only when their exclusion
  // reconciles the order with the repeated Monolit control total.
  const possible=new Set(tentativeOrderDuplicates(order.rows,prices));
  if(!possible.size)return;
  const money=orderReference(order.receipts,'cost');
  const volume=orderReference(order.receipts,'dal',.05);
  if(volume.value==null||money.value==null||order.receipts.filter(r=>r.cost===money.value).length<2)return;
  const retained=order.rows.filter(row=>!possible.has(row));
  if(retained.some(row=>row.review||!Number.isFinite(row.qty)||!(prices[row.index]?.volume>0)))return;
  const litres=retained.reduce((n,row)=>n+row.qty*prices[row.index].volume,0);
  const tolerance=(retained.length+1)*.005+1e-8;
  const duplicated=[...possible].reduce((n,row)=>n+row.qty*prices[row.index].volume,0);
  if(Math.abs(litres/10-volume.value)>tolerance ||
    Math.abs((litres+duplicated)/10-volume.value)<=tolerance)return;
  order.rows=retained;
  order.duplicates+=possible.size;
}

function orderOverlapRows(first,second,prices){
  if(!Number.isFinite(first.cost)||first.cost!==second.cost||
    !Number.isFinite(first.dal)||Math.abs(first.dal-second.dal)>.01)return [];
  const a=first.rows.map(row=>orderSkuKey(row,prices)),b=second.rows.map(row=>orderSkuKey(row,prices));
  const offsets=new Map();
  a.forEach((key,i)=>{
    if(key==null||a.indexOf(key)!==a.lastIndexOf(key))return;
    const j=b.indexOf(key);
    if(j>=0&&j===b.lastIndexOf(key))offsets.set(i-j,(offsets.get(i-j)||0)+1);
  });
  const ranked=[...offsets].sort((x,y)=>y[1]-x[1]);
  if(!ranked.length||ranked[0][1]<3||ranked[1]?.[1]===ranked[0][1])return [];
  const offset=ranked[0][0],pairs=[];
  for(let j=0;j<b.length;j++){
    const i=j+offset;
    if(i<0||i>=a.length)continue;
    if(a[i]&&b[j]&&a[i]!==b[j])return [];
    if(Boolean(a[i])!==Boolean(b[j]))pairs.push(a[i]?[first.rows[i],second.rows[j]]:[second.rows[j],first.rows[i]]);
  }
  return pairs;
}
function reconcileOrderFrames(frames,prices){
  for(let i=0;i<frames.length;i++)for(let j=i+1;j<frames.length;j++){
    for(const [known,unresolved] of orderOverlapRows(frames[i],frames[j],prices)){
      if(known.sellIn!==unresolved.sellIn||unresolved.index>=0&&unresolved.index!==known.index)continue;
      const target=orderIdentity(known.name),observed=orderIdentity(unresolved.name);
      // Matching item labels with a single misread volume digit can borrow
      // the independently read SKU from the aligned, verified overlap.
      const a=String(target.volume),b=String(observed.volume);
      if(!target.brand||target.brand!==observed.brand||target.flavor!==observed.flavor||
        target.container!==observed.container||target.variant!==observed.variant||
        target.traits.join()!==observed.traits.join()||target.words!==observed.words||
        a.length!==b.length||[...a].filter((c,k)=>c!==b[k]).length>1)continue;
      unresolved.index=known.index;
      unresolved.skuReview=false;
      unresolved.review=unresolved.qtyReview;
    }
  }
}

async function readOrderPhotos(files){
  if(photoOrder.busy)return;
  const order=photoOrder,priceBook=s.priceBook,prices=priceBook?.rows||[],frames=[];
  const started=performance.now();
  const cancelled=()=>photoOrder!==order||s.priceBook?.rows!==priceBook?.rows;
  order.busy=true;
  order.pending=files.slice();
  let worker;
  const reread=async row=>{
    if(photoOrder!==order)return row;
    try{return await rereadOrderFragment(row,worker,prices)}catch{return row}
  };
  try{
    const total=order.pending.length;
    for(let i=0;order.pending.length;i++){
      const file=order.pending.shift();
      if(cancelled())break;
      const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const key=Array.from(new Uint8Array(hash)).join('.');
      if(order.hashes.has(key)){order.duplicatePhotos++;continue}
      order.message='Распознавание '+(i+1)+' из '+total;
      refreshPhotoOrder();
      worker??=await orderWorker();
      if(photoOrder!==order)break;
      let receipt;
      try{receipt=await recognizeOrderPhoto(file,worker,cancelled,prices)}
      catch(e){
        if(photoOrder===order)order.errors.push({name:file.name,message:e.message});
        continue;
      }
      if(cancelled())break;
      order.errors=order.errors.filter(e=>e.name!==file.name);
      const cost=orderReference(order.receipts,'cost').value;
      const volume=orderReference(order.receipts,'dal',.05).value;
      if(cost!=null&&receipt.cost!=null&&cost!==receipt.cost&&volume!=null&&receipt.dal!=null&&Math.abs(volume-receipt.dal)>.05){
        order.errors.push({name:file.name,message:'На снимке другой заказ. Откройте «Новый заказ» для его расчёта.'});
        continue;
      }
      order.detected+=receipt.detected;
      order.blank+=receipt.blank;
      frames.push(receipt);
      order.receipts.push({cost:receipt.cost,dal:receipt.dal});
      order.hashes.add(key);
    }
    if(!cancelled()&&worker){
      reconcileOrderFrames(frames,prices);
      for(const frame of frames)for(const row of frame.rows){
        if(cancelled())break;
        await mergeOrderRow(order,row,prices,reread);
      }
      reconcileOrderDuplicates(order,prices);
      const totals=photoTotals();
      if(totals.dal!=null&&totals.discrepancy){
        const pending=order.rows.filter(row=>row.review&&!row.conflict);
        const targets=pending.length?pending:order.rows.filter(row=>!row.conflict);
        for(const row of targets){
          if(photoOrder!==order)break;
          const retry=await reread(row);
          if(row.review&&!retry.review&&orderSkuKey(row,prices,true)===orderSkuKey(retry,prices)){
            Object.assign(row,retry);
          }else if(!row.review&&!retry.review&&(retry.index!==row.index||retry.qty!==row.qty)){
            row.review=true;
          }
        }
      }
      if(photoOrder===order)reconcileOrderDuplicates(order,prices);
    }
    order.message=cancelled()?'Прайс изменился. Добавьте снимки заново.':order.rows.some(row=>row.review)?'Проверьте выделенные позиции.':'';
  }catch(e){order.message=e.message}
  finally{
    try{if(worker)await worker.terminate()}finally{
      order.lastBatchMs=Math.round(performance.now()-started);
      frames.length=0;
      order.pending.length=0;
      order.busy=false;
      if(photoOrder===order)refreshPhotoOrder();
    }
  }
}
function orderCalculationRows(rows,prices){
  const known=new Map(),excluded=new Set(),conflicts=new Set();
  for(const row of rows){
    const key=orderSkuKey(row,prices);
    if(key==null)continue;
    const previous=known.get(key);
    if(!previous){known.set(key,row);continue}
    if(previous.qty!==row.qty||previous.conflict||row.conflict){
      conflicts.add(key);
      continue;
    }
    if(previous.review&&!row.review){excluded.add(previous);known.set(key,row)}
    else excluded.add(row);
  }
  return rows.filter(row=>!excluded.has(row)).map(row=>
    conflicts.has(orderSkuKey(row,prices))?{...row,qty:null,review:true}:row);
}

function orderUnitPrice(row,product){
  return product&&(row.sellIn||orderSellIn(product.name)?1:product.price);
}
function photoTotals(){
  const prices=s.priceBook?.rows||[];
  const rows=orderCalculationRows(photoOrder.rows,prices);
  const tentative=new Set(tentativeOrderDuplicates(rows,prices));
  let cost=0,confirmed=0,litres=0,unknown=0,review=0,recognized=0;
  for(const r of rows){
    const p=prices[r.index],unitPrice=orderUnitPrice(r,p),valid=p&&Number.isSafeInteger(r.qty)&&r.qty>0&&Number.isFinite(unitPrice)&&p.volume>0;
    if(!valid)unknown++;else if(!tentative.has(r)){
      recognized++;const sum=Math.round(unitPrice*r.qty*100)/100;
      cost+=sum;litres+=p.volume*r.qty;if(!r.review)confirmed+=sum;
    }
    if(r.review||!valid)review++;
  }
  const volumeReference=orderReference(photoOrder.receipts,'dal',.05),priceReference=orderReference(photoOrder.receipts,'cost');
  const dal=volumeReference.value,refCost=priceReference.value;
  const discrepancy=volumeReference.conflict||priceReference.conflict||dal!=null&&Math.abs(litres/10-dal)>(photoOrder.rows.length+1)*.005+1e-8;
  return {cost,confirmed,litres,complete:photoOrder.rows.length>0&&!review&&!discrepancy&&!photoOrder.busy&&!orderShots.length&&!photoOrder.errors?.length,dal,refCost,unknown,review,recognized,discrepancy,tentative:tentative.size};
}
function openOrderPriceImport(){
  const input=$('priceBookFile');
  if(!input)return;
  const panel=input.closest('details');
  if(panel)panel.open=true;
  input.click();
}

async function updatePhotoOrderPrices(prices) {
  const order=photoOrder,rows=order.rows;
  order.rows=[];
  for(const row of rows){
    const sellIn=row.sellIn,match=orderMatch(row.name,prices);
    Object.assign(row,match);
    row.sellIn||=sellIn;
    row.review=match.review||row.qtyReview!==false||row.qty==null||Boolean(row.conflict);
    await mergeOrderRow(order,row,prices,async existing=>existing);
  }
  photoPriceRows=prices;
}

async function copyOrderDiagnostics(){
  const prices=s.priceBook?.rows||[],totals=photoTotals();
  const data={
    positions:totals.recognized,review:totals.review,missing:totals.unknown,
    detected:photoOrder.detected,duplicates:photoOrder.duplicates,repeatPhotos:photoOrder.duplicatePhotos,
    timeMs:photoOrder.lastBatchMs,discrepancy:totals.discrepancy,dal:totals.dal,litres:totals.litres,
    rows:photoOrder.rows.map(row=>({
      // Diagnostics omit raw text, images, file names and the order amount.
      product:prices[row.index]?.name,volume:prices[row.index]?.volume,qty:row.qty,sellIn:row.sellIn,
      match:row.matchScore,skuReview:row.skuReview,qtyReview:row.qtyReview,
      reasons:[!prices[row.index]?'no-price-match':row.skuReview?'ambiguous-sku':null,
        row.conflict?'quantity-conflict':row.qtyReview?'uncertain-quantity':null].filter(Boolean),
      nameConfidence:row.skuEvidence?.map(attempt=>attempt.confidence),quantityEvidence:row.qtyEvidence,
      conflictingQty:row.conflict?.map(candidate=>candidate.qty)
    }))
  };
  await navigator.clipboard.writeText(JSON.stringify(data,null,2));
}

function photoOrderUI(){
  const prices=s.priceBook?.rows||[];
  if(photoPriceRows&&photoPriceRows!==s.priceBook?.rows)for(const row of photoOrder.rows){
    const sellIn=row.sellIn;
    Object.assign(row,orderMatch(row.name,prices));
    row.sellIn||=sellIn;
    row.review=true;
    row.skuReview=true;
  }
  photoPriceRows=s.priceBook?.rows;
  const snap=photoOrder,t=photoTotals(),locked=snap.busy?'disabled':'';
  return '<section id="photoOrder"><h3>Заказ Monolit по фото</h3><div class="order-camera-actions"><button type="button" onclick="openOrderCamera()" '+locked+'>Камера</button><label class="order-gallery">Из галереи<input aria-label="Из галереи" type="file" accept="image/*" multiple onchange="queueOrderPhotos(this)" '+locked+'></label></div>'+
    orderShotThumbnails()+(orderShots.length?'<button type="button" onclick="recognizeQueuedOrderPhotos()">Распознать все ('+orderShots.length+')</button>':'')+'<p role="status">'+esc(snap.message)+'</p>'+
    (snap.errors?.length?'<p style="color:#e8b14a">Не обработано снимков: '+snap.errors.length+'. '+snap.errors.map(e=>esc(e.name+' · '+e.message)).join('<br>')+'</p>':'')+
    (!prices.length?'<button type="button" onclick="openOrderPriceImport()" '+locked+'>Загрузить прайс для расчёта</button>':'<small>Прайс: '+esc(s.priceBook.name||'Загружен')+' · '+prices.length+' поз.</small>')+
    (snap.detected?'<details><summary>Распознавание</summary><small>Обнаружено строк: '+snap.detected+' · Без заказа: '+snap.blank+' · Распознано позиций: '+t.recognized+' из '+snap.rows.length+' · Проверить: '+t.review+'</small></details>':'')+
    snap.rows.map((r,i)=>{
      const p=prices[r.index],unitPrice=orderUnitPrice(r,p),valid=p&&Number.isSafeInteger(r.qty)&&r.qty>0&&Number.isFinite(unitPrice)&&p.volume>0,review=r.review||!valid;
      const options=()=>'<input type="search" placeholder="Поиск товара" aria-label="Поиск товара" oninput="filterPhotoProducts(this,'+i+')"><select aria-label="Товар" id="photoProduct'+i+'"><option value="-1">Выберите товар</option>'+prices.map((p,j)=>'<option value="'+j+'" '+(j===r.index?'selected':'')+'>'+esc(p.name+' '+(p.volume??'')+' л')+'</option>').join('')+'</select>';
      return '<article style="padding:.65rem 0;'+(review?'border-left:3px solid #e8b14a;padding-left:.55rem':'')+'"><b>'+esc(p?p.name+(p.volume?' · '+fmt(p.volume)+' л':''):r.name||'Название не распознано')+(r.sellIn&&!orderSellIn(p?.name||r.name)?' · Sell-In':'')+'</b><div style="display:flex;justify-content:space-between;gap:.5rem"><span>'+ (valid?fmt(r.qty)+' × '+fmt(unitPrice)+' ₸':(r.conflict?'Количество различается':r.qty==null?'Количество не распознано':!prices.length?'Количество '+fmt(r.qty)+' · загрузите прайс':!p?'Количество '+fmt(r.qty)+' · позиция не найдена в прайсе':'В прайсе нет цены или объёма'))+'</span><strong>'+(valid?fmt(Math.round(unitPrice*r.qty*100)/100)+' ₸':'—')+'</strong></div>'+
        (r.conflict?'<small>Количество на снимках: '+r.conflict.map(x=>x.qty??'—').join(' / ')+'</small>':'')+
        (review?'<small style="color:#e8b14a">Требуется проверка · '+esc(r.name||'')+'</small>'+(r.conflict||[r]).filter(x=>x.image).map(x=>'<img style="width:100%;border-radius:6px" alt="Фрагмент строки" src="'+x.image+'">').join(''):'')+
        '<details '+(r.edit?'open':'')+'><summary>'+(review?'Проверить или исправить':'Изменить')+'</summary>'+
        (r.edit?options()+'<label>Количество<input id="photoQty'+i+'" type="number" min="1" step="1" value="'+(r.qty??'')+'"></label><button onclick="confirmPhotoRow('+i+')">Сохранить</button>':
          '<button onclick="editPhotoRow('+i+')" '+locked+'>Выбрать товар и количество</button>'+
          (review&&valid?'<button onclick="setPhotoItem('+i+','+r.index+')" '+locked+'>Подтвердить позицию</button>':''))+
        (r.image&&!review?'<img style="width:100%" alt="Фрагмент строки" src="'+r.image+'">':'')+
        '<button onclick="removePhotoRow('+i+')" '+locked+'>Удалить строку</button></details></article>';
    }).join('')+
    '<button onclick="photoOrder.rows.push({name:\'Добавленная позиция\',qty:null,index:-1,review:true,edit:true,image:\'\'});refreshPhotoOrder()" '+locked+'>+ Добавить позицию</button>'+
    (snap.rows.length||snap.hashes.size||snap.errors?.length||orderShots.length||snap.busy?'<footer class="order-total"><p><strong>'+(t.complete?'Итого':'Предварительно')+' '+fmt(t.cost)+' ₸</strong> · '+forecastLit(t.litres)+'</p>'+
    (t.unknown?'<p style="color:#e8b14a">'+t.unknown+' поз. без цены или количества не включены в предварительную сумму.</p>':'')+
    (t.review?'<p>Всего требуется проверить: '+t.review+'</p>':'')+
    (t.tentative?'<p>Возможные дубли ('+t.tentative+') ожидают проверки и исключены из суммы.</p>':'')+
    (t.discrepancy&&(t.dal==null||t.refCost==null&&orderReference(snap.receipts,'cost').conflict)?'<p>Контрольные итоги на снимках различаются. Проверьте, что это один заказ.</p>':t.discrepancy?'<p style="color:#e8b14a">Литраж отличается от итога Monolit на '+fmt(t.litres-10*t.dal)+' л. Возможно, снята часть заказа. Проверьте состав.</p>':t.dal!=null?' · Литраж совпадает':'<small>Контрольный литраж не распознан. Ввод необязателен.</small>')+
    (t.refCost!=null?' · Разница с Monolit '+fmt(t.cost-t.refCost)+' ₸':'')+
    '<details><summary>Подробности расчёта</summary><p>Обычные позиции по прайсу · Sell-In по 1 ₸/шт. · подтверждено '+fmt(t.confirmed)+' ₸</p><small>Дубли позиций: '+snap.duplicates+' · Повторные снимки: '+snap.duplicatePhotos+'</small><div><button onclick="copyOrderDiagnostics()">Копировать диагностику</button></div></details>'+
    '<button onclick="copyPhotoOrder()" '+(!t.complete?'disabled':'')+'>Копировать итог</button><button onclick="finishPhotoOrder()">Новый заказ</button></footer>':'')+'</section>';
}
function editPhotoRow(i){photoOrder.rows[i].edit=true;refreshPhotoOrder()}
function filterPhotoProducts(input,i){
  const select=$('photoProduct'+i),query=orderName(input.value),prices=s.priceBook?.rows||[];
  const value=select.value;
  select.innerHTML='<option value="-1">Выберите товар</option>'+prices.map((p,j)=>({p,j})).filter(({p})=>orderName(p.name).includes(query)).map(({p,j})=>'<option value="'+j+'" '+(String(j)===value?'selected':'')+'>'+esc(p.name+' '+(p.volume??'')+' л')+'</option>').join('');

}
function confirmPhotoRow(i){
  const qty=Number($('photoQty'+i).value),index=Number($('photoProduct'+i).value);
  if(!Number.isSafeInteger(qty)||qty<1||index<0)return alert('Выберите товар и положительное количество.');
  photoOrder.rows[i].qty=qty;setPhotoItem(i,index);
}
function removePhotoRow(i){if(confirm('Удалить позицию из расчёта?')){photoOrder.rows.splice(i,1);refreshPhotoOrder()}}
function setPhotoItem(i,value){
  const row=photoOrder.rows[i],prices=s.priceBook?.rows||[];
  const corrected=Number(value);
  if(row.skuReview||corrected!==row.index)rememberOrderAlias(row,corrected,prices);
  row.index=corrected;
  row.skuReview=row.index<0;
  row.review=row.skuReview||!Number.isSafeInteger(row.qty)||row.qty<=0;
  row.edit=false;
  if(!row.review)delete row.conflict;
  const key=orderSkuKey(row,prices);
  const other=key==null?-1:photoOrder.rows.findIndex((item,index)=>i!==index&&orderSkuKey(item,prices)===key);
  if(other>=0){
    const duplicate=photoOrder.rows[other];
    if(duplicate.qty!==row.qty||duplicate.conflict){
      row.conflict=[...(duplicate.conflict||[duplicate]),{...row}];
      row.qty=null;
      row.review=true;
    }
    photoOrder.rows.splice(other,1);
    photoOrder.duplicates++;
  }
  refreshPhotoOrder();
}
function refreshPhotoOrder(){const el=$('photoOrder');if(el)el.outerHTML=photoOrderUI()}
async function copyPhotoOrder(){
  const order=photoOrder,t=photoTotals();
  if(!t.complete)return;
  const prices=s.priceBook.rows;
  const lines=orderCalculationRows(order.rows,prices).map(row=>{
    const product=prices[row.index],unitPrice=orderUnitPrice(row,product);
    const name=product.name+(row.sellIn&&!orderSellIn(product.name)?' · Sell-In':'');
    return name+' · '+fmt(product.volume)+' л · '+row.qty+' × '+fmt(unitPrice)+' ₸ · '+fmt(Math.round(unitPrice*row.qty*100)/100)+' ₸';
  });
  await navigator.clipboard.writeText(lines.concat('Итого '+fmt(t.cost)+' ₸ · '+forecastLit(t.litres)).join('\n'));
  for(const row of order.rows)row.image='';
  if(photoOrder===order)refreshPhotoOrder();
}
function finishPhotoOrder(){
  if(!confirm('Начать новый заказ? Снимки и расчёт текущего заказа будут очищены.'))return;
  closeOrderCamera();
  clearOrderShots();
  photoOrder.pending.length=0;
  photoOrder=newPhotoOrder();
  refreshPhotoOrder();
}
