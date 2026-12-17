// All images and order lines live in memory until confirmation or page reload.
let photoPriceRows;
let photoOrder={detected:0,blank:0,errors:[],rows:[],hashes:new Set(),last:[],receipts:[],busy:false,message:''};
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
  const columns=new Uint32Array(w);
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x++)if(green(x,y))columns[x]++;
  const axis=columns.indexOf(Math.max(...columns));
  const radius=Math.ceil(w*.075),stripeRows=Array.from({length:h},(_,y)=>{
    const runs=imageRuns(Array.from({length:Math.min(w,axis+radius)-Math.max(0,axis-radius)},(_,i)=>green(Math.max(0,axis-radius)+i,y)),2)
      .filter(([a,b])=>b-a>=Math.max(5,w*.007));
    const run=runs.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
    return run?.map(x=>x+Math.max(0,axis-radius));
  });
  const runs=imageRuns(stripeRows.map(Boolean),Math.ceil(h*.009));
  const band=runs.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
  if(!band||band[1]-band[0]<h*.025)throw Error('Не найдена зелёная колонка строк заказа');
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
  // Separators are horizontal colour transitions across the green stock strip.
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
  const low=percentile(mode ? .10 : .025),high=percentile(mode ? .92 : .72);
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
    .replace(/6ah|6aн|6ан/gi,'бан').replace(/6yt|6ут/gi,'бут').replace(/nueo|nubo|nuво/gi,' ').replace(/(\d)[nлl](?![a-zа-яё])/gi,'$1')
    .replace(/\b(?:im|uz|le|kz|v3)\b|пиво|черный чай|чёрный чай|шт\.?/gi,' ')
    .replace(/[^a-zа-яё0-9.]+/gi,' ').trim().replace(/\s+/g,' ');
}
function orderIdentity(name,volume){
  const text=orderName(name),info=productInfo(text);
  const explicit=text.match(/(?:^|[^0-9])(\d+\.\d+)(?![0-9])/);
  let flavor=info.flavor;
  if(info.brand==='Flash' && !/ultra|bubble|mojito|exotic|pomegranate|morning|night|peach|mango|raspberry|lemon/.test(text))flavor='classic';
  if(/new year/.test(text))flavor='new year';
  const words=text.replace(/\d+(?:\.\d+)?|\b(?:pet|can|bottle)\b|бан\.?|бут\.?/gi,' ').replace(/\s+/g,' ').trim();
  return {brand:info.brand,flavor,volume:volume??(explicit?Number(explicit[1]):info.volume),container:info.container,words};
}
function orderMatch(name,prices){
  const source=orderIdentity(name);
  const ranked=prices.flatMap((p,index)=>{
    const target=orderIdentity(p.name,p.volume);
    if(p.multi || source.volume!=null&&target.volume!==source.volume ||
      source.container&&target.container&&source.container!==target.container ||
      source.brand&&target.brand&&source.brand!==target.brand ||
      source.brand&&target.brand&&source.flavor!==target.flavor)return [];
    const score=fuzzySimilarity(source.words,target.words);
    const identity=source.brand&&source.brand===target.brand&&source.flavor===target.flavor&&
      source.volume!=null&&source.volume===target.volume&&source.container&&source.container===target.container;
    return [{index,score:Math.max(score,identity ? .91 : 0),identity}];
  }).sort((a,b)=>b.score-a.score);
  const best=ranked[0];
  if(!best||best.score<.43)return {index:-1,review:true,matchScore:0};
  const margin=best.score-(ranked[1]?.score||0);
  return {index:best.index,review:!(best.identity&&margin>=.07 || source.brand&&best.score>=.89&&margin>=.10&&source.volume!=null&&source.container),matchScore:best.score};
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
  const clean=text=>text.replace(/(?:^|\n)\s*\d{3,}[^\n]*$/gm,'').replace(/(?:^|\s)(?:шт|ш[ит]|w[tr]|wr)[.,:]?(?=\s|$)/gi,' ').trim().replace(/\s+/g,' ');
  const recognizeName=async(crop,psm,scale,mode)=>{
    const data=await read(crop,psm,'',scale,mode),name=clean(data.text);
    return {name,confidence:data.confidence||0,match:orderMatch(name,prices)};
  };
  const initial=await recognizeName(nameCrop,6,2,0),identity=orderIdentity(initial.name),attempts=[initial];
  const variableVolume=prices.some((p,i)=>i!==initial.match.index&&p.volume!==identity.volume&&
    orderIdentity(p.name,p.volume).brand===identity.brand&&orderIdentity(p.name,p.volume).flavor===identity.flavor);
  if(force||initial.confidence<75||initial.match.review||variableVolume){
    for(const [crop,psm,scale,mode] of [[photoSlice(nameCrop,0,0,nameCrop.width,nameCrop.height*.62),7,3,0],[nameCrop,6,3,1],[nameCrop,11,3,0],[nameCrop,6,1,0]]){
      attempts.push(await recognizeName(crop,psm,scale,mode));
      if(!force&&attempts.filter(a=>a.match.index===initial.match.index&&!a.match.review&&a.confidence>=75).length>=2)break;
    }
  }
  const votesByProduct=new Map();
  for(const a of attempts)if(a.match.index>=0){const group=votesByProduct.get(a.match.index)||[];group.push(a);votesByProduct.set(a.match.index,group)}
  const choices=[...votesByProduct.values()].map(group=>({group,weight:group.reduce((n,a)=>n+a.confidence*a.match.matchScore,0)})).sort((a,b)=>b.weight-a.weight);
  const winner=choices[0],bestName=(winner?.group||attempts).slice().sort((a,b)=>b.confidence-a.confidence)[0];
  const name=bestName.name,match={...bestName.match};
  if(choices[1]&&choices[1].weight>=winner.weight*.65)match.review=true;
  if(variableVolume&&winner&&winner.group.filter(a=>a.confidence>=65).length<2)match.review=true;
  const probe=photoSlice(row,Math.max(0,anchor-w*.026),Math.max(2,h*.06),w*.038,h*.78);
  const pixels=probe.getContext('2d').getImageData(0,0,probe.width,probe.height).data;
  const greens=Array.from({length:pixels.length/4},(_,i)=>pixels[4*i+1]).sort((a,b)=>a-b);
  const background=greens[Math.floor(greens.length*.8)],dark=greens.filter(v=>v<background-35).length;
  // A missing connected component is not proof that a quantity is empty.
  const blank=!rightGlyph&&dark<Math.max(7,greens.length*.012)&&background<247;
  const numbers=[];
  if(!blank){
    for(const [crop,psm,scale,mode] of [[qtyCrop,7,2,0],[qtyCrop,8,3,1],[broadQty,13,3,0],[broadQty,7,2,0]]){
      const r=await read(crop,psm,'0123456789',scale,mode),raw=r.text.trim().replace(/\s/g,'');
      if(/^\d{1,6}$/.test(raw)&&Number(raw)>0)numbers.push({qty:Number(raw),confidence:r.confidence||0});
      if(!force&&numbers.length>=2&&numbers[0].qty===numbers[1].qty&&Math.min(numbers[0].confidence,numbers[1].confidence)>=70)break;
    }
  }
  const votes=new Map();
  for(const n of numbers){const v=votes.get(n.qty)||{qty:n.qty,count:0,confidence:0};v.count++;v.confidence=Math.max(v.confidence,n.confidence);votes.set(n.qty,v)}
  const ranked=[...votes.values()].sort((a,b)=>b.count-a.count||b.confidence-a.confidence),best=ranked[0];
  const qty=best?.qty??null,qtyReview=!blank&&(!best||best.count<2||best.confidence<65||ranked[1]?.count===best.count);
  return {name,qty,...match,review:match.review||qtyReview||bestName.confidence<60,qtyReview,blank,image:row.toDataURL('image/jpeg',.8)};
}
async function recognizeOrderPhoto(file,worker) {
  if(file.size>15*1024*1024)throw Error('Фото больше 15 МБ');
  const img=new Image(),url=URL.createObjectURL(file);
  try{img.src=url;await img.decode();
    if(img.width*img.height>60000000)throw Error('Слишком большое разрешение фото');
    const scale=Math.min(1,1800/Math.max(img.width,img.height)),src=photoCanvas(img.width*scale,img.height*scale);
    src.getContext('2d').drawImage(img,0,0,src.width,src.height);
    const {rows,footer,qtyLeft,qtyRight}=orderImageGeometry(src),result=[];
    const prices=s.priceBook?.rows||[];
    for(const row of rows)result.push(await readOrderRow(row,worker,qtyLeft,qtyRight,prices));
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
    const volume=()=>result.reduce((n,r)=>n+(prices[r.index]?.volume||0)*(r.qty||0),0);
    if(dal!=null&&Math.abs(volume()/10-dal)>(result.length+1)*.005){
      for(let i=0;i<result.length;i++)if(!result[i].blank&&(result[i].review||!result.some(r=>r.review&&!r.blank))){
        const retry=await readOrderRow(rows[i],worker,qtyLeft,qtyRight,prices,true);
        const old=result[i],delta=r=>(prices[r.index]?.volume||0)*(r.qty||0);
        const improved=Math.abs(volume()-delta(old)+delta(retry)-dal*10)<Math.abs(volume()-dal*10);
        if(!retry.blank&&old.review&&(old.qty==null&&retry.qty!=null||retry.matchScore>old.matchScore&&!retry.review||improved&&!retry.review))result[i]=retry;
        else if(!old.review&&(retry.index!==old.index||retry.qty!==old.qty))old.review=true;
      }
    }
    return {rows:result.filter(r=>!r.blank),detected:rows.length,blank:result.filter(r=>r.blank).length,cost:ref.cost,dal};
  }finally{URL.revokeObjectURL(url)}
}
function orderOverlap(previous,rows){
  const same=(a,b)=>{
    if(!a.name||!b.name)return false;
    if(a.index>=0&&a.index===b.index&&!a.review&&!b.review)return true;
    const x=orderIdentity(a.name),y=orderIdentity(b.name);
    return x.brand&&x.brand===y.brand&&x.flavor===y.flavor&&x.volume!=null&&x.volume===y.volume&&x.container===y.container ||
      fuzzySimilarity(orderName(a.name),orderName(b.name))>=.88;
  };
  for(let n=Math.min(previous.length,rows.length);n>0;n--){
    const pair=rows.slice(0,n).map((r,i)=>[previous[previous.length-n+i],r]);
    if(pair.some(([a,b])=>a.qty==null||a.qty!==b.qty))continue;
    const matches=pair.filter(([a,b])=>same(a,b)).length;
    if(matches===n||n>=6&&matches>=n-1&&pair.every(([a,b])=>same(a,b)||a.review||b.review))return n;
  }
  return 0;
}
async function readOrderPhotos(files){
  if(photoOrder.busy)return;
  if(!s.priceBook?.rows?.length)photoOrder.message='Прайс не загружен: после распознавания загрузите прайс и выберите товары.';
  photoOrder.busy=true;let worker;
  try{
    for(const file of files){
      const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer()),key=Array.from(new Uint8Array(hash)).join('.');
      if(photoOrder.hashes.has(key))continue;
      photoOrder.message='Распознавание '+file.name;refreshPhotoOrder();
      worker??=await orderWorker();
      let receipt;
      try{receipt=await recognizeOrderPhoto(file,worker)}
      catch(e){photoOrder.errors.push({name:file.name,message:e.message});continue}
      photoOrder.errors=photoOrder.errors.filter(e=>e.name!==file.name);
      const rows=receipt.rows;
      photoOrder.detected+=receipt.detected;
      photoOrder.blank+=receipt.blank;
      const overlap=orderOverlap(photoOrder.last,rows),lastReceipt=photoOrder.receipts.at(-1);
      const sameOrder=overlap>=2&&receipt.cost!=null&&receipt.dal!=null&&lastReceipt?.cost===receipt.cost&&lastReceipt.dal!=null&&Math.abs(lastReceipt.dal-receipt.dal)<=.05;
      if(overlap && (sameOrder || confirm('Начало снимка совпадает с концом предыдущего ('+overlap+' строк). Это продолжение того же заказа?'))){
        for(let i=0;i<overlap;i++){
          const old=photoOrder.last[photoOrder.last.length-overlap+i],fresh=rows[i];
          if(old.review&&!fresh.review){const index=photoOrder.rows.indexOf(old);if(index>=0)photoOrder.rows[index]=fresh;}
        }
        photoOrder.rows.push(...rows.slice(overlap));photoOrder.receipts.pop();
      }else photoOrder.rows.push(...rows);
      photoOrder.last=rows;photoOrder.receipts.push({cost:receipt.cost,dal:receipt.dal});
      photoOrder.hashes.add(key);
    }
    photoOrder.message='Распознавание завершено. Проверьте выделенные позиции.';
  }catch(e){photoOrder.message=e.message}
  finally{if(worker)await worker.terminate();photoOrder.busy=false;refreshPhotoOrder()}
}
function photoTotals(){
  const prices=s.priceBook?.rows||[];
  let cost=0,confirmed=0,litres=0,unknown=0,review=0,recognized=0;
  for(const r of photoOrder.rows){
    const p=prices[r.index],valid=p&&Number.isSafeInteger(r.qty)&&r.qty>0&&Number.isFinite(p.price)&&p.volume>0;
    if(!valid)unknown++;else{
      recognized++;const sum=Math.round(p.price*r.qty*100)/100;
      cost+=sum;litres+=p.volume*r.qty;if(!r.review)confirmed+=sum;
    }
    if(r.review||!valid)review++;
  }
  const reference=k=>photoOrder.receipts.length && photoOrder.receipts.every(r=>Number.isFinite(r[k]))?photoOrder.receipts.reduce((n,r)=>n+r[k],0):null;
  const dal=reference('dal'),refCost=reference('cost');
  const discrepancy=dal!=null&&Math.abs(litres/10-dal)>(photoOrder.rows.length+photoOrder.receipts.length)*.005+1e-8;
  return {cost,confirmed,litres,complete:photoOrder.rows.length>0&&!review&&!discrepancy&&!photoOrder.busy&&!photoOrder.errors?.length,dal,refCost,unknown,review,recognized,discrepancy};
}
function photoOrderUI(){
  const prices=s.priceBook?.rows||[];
  if(photoPriceRows&&photoPriceRows!==s.priceBook?.rows)for(const row of photoOrder.rows){Object.assign(row,orderMatch(row.name,prices));row.review=true}
  photoPriceRows=s.priceBook?.rows;
  const snap=photoOrder,t=photoTotals(),locked=snap.busy?'disabled':'';
  return '<section id="photoOrder"><h3>Заказ Monolit по фото</h3><div class="order-camera-actions"><button type="button" onclick="openOrderCamera()" '+locked+'>Камера</button><label class="order-gallery">Из галереи<input aria-label="Из галереи" type="file" accept="image/*" multiple onchange="queueOrderPhotos(this)" '+locked+'></label></div>'+
    orderShotThumbnails()+(orderShots.length?'<button type="button" onclick="recognizeQueuedOrderPhotos()">Распознать все ('+orderShots.length+')</button>':'')+'<p role="status">'+esc(snap.message)+'</p>'+
    (snap.errors?.length?'<p style="color:#e8b14a">Не обработано снимков: '+snap.errors.length+'. '+snap.errors.map(e=>esc(e.name+' · '+e.message)).join('<br>')+'</p>':'')+
    (!prices.length?'<p>Загрузите актуальный прайс для расчёта.</p>':'')+
    (snap.detected?'<small>Обнаружено строк: '+snap.detected+' · Без заказа: '+snap.blank+' · Распознано позиций: '+t.recognized+' из '+snap.rows.length+' · Проверить: '+t.review+'</small>':'')+
    snap.rows.map((r,i)=>{
      const p=prices[r.index],valid=p&&Number.isSafeInteger(r.qty)&&r.qty>0&&Number.isFinite(p.price)&&p.volume>0,review=r.review||!valid;
      const options=()=>'<input type="search" placeholder="Поиск товара" aria-label="Поиск товара" oninput="filterPhotoProducts(this,'+i+')"><select aria-label="Товар" id="photoProduct'+i+'"><option value="-1">Выберите товар</option>'+prices.map((p,j)=>'<option value="'+j+'" '+(j===r.index?'selected':'')+'>'+esc(p.name+' '+(p.volume??'')+' л')+'</option>').join('')+'</select>';
      return '<article style="padding:.65rem 0;'+(review?'border-left:3px solid #e8b14a;padding-left:.55rem':'')+'"><b>'+esc(p?.name||r.name||'Название не распознано')+'</b><div style="display:flex;justify-content:space-between;gap:.5rem"><span>'+ (valid?fmt(r.qty)+' × '+fmt(p.price)+' ₸':(r.qty==null?'Количество не распознано':'Цена не определена'))+'</span><strong>'+(valid?fmt(Math.round(p.price*r.qty*100)/100)+' ₸':'—')+'</strong></div>'+
        (review?'<small style="color:#e8b14a">Требуется проверка · '+esc(r.name||'')+'</small>'+(r.image?'<img style="width:100%;border-radius:6px" alt="Фрагмент строки" src="'+r.image+'">':''):'')+
        '<details '+(r.edit?'open':'')+'><summary>'+(review?'Проверить или исправить':'Изменить')+'</summary>'+
        (r.edit?options()+'<label>Количество<input id="photoQty'+i+'" type="number" min="1" step="1" value="'+(r.qty??'')+'"></label><button onclick="confirmPhotoRow('+i+')">Сохранить</button>':
          '<button onclick="editPhotoRow('+i+')" '+locked+'>Выбрать товар и количество</button>'+
          (review&&valid?'<button onclick="setPhotoItem('+i+','+r.index+')" '+locked+'>Подтвердить позицию</button>':''))+
        (r.image&&!review?'<img style="width:100%" alt="Фрагмент строки" src="'+r.image+'">':'')+
        '<button onclick="removePhotoRow('+i+')" '+locked+'>Удалить строку</button></details></article>';
    }).join('')+
    '<button onclick="photoOrder.rows.push({name:\'Добавленная позиция\',qty:null,index:-1,review:true,edit:true,image:\'\'});refreshPhotoOrder()" '+locked+'>+ Добавить позицию</button>'+
    (snap.rows.length||snap.hashes.size||snap.errors?.length||orderShots.length?'<footer class="order-total"><small>По действующему прайсу, без акций</small><p><strong>'+(t.complete?'Итого':'Предварительно')+' '+fmt(t.cost)+' ₸</strong><br>Подтверждено '+fmt(t.confirmed)+' ₸ · '+forecastLit(t.litres)+'</p>'+
    (t.unknown?'<p style="color:#e8b14a">'+t.unknown+' поз. без цены или количества не включены в предварительную сумму.</p>':'')+
    (t.review?'<p>Всего требуется проверить: '+t.review+'</p>':'')+
    (t.discrepancy?'<p style="color:#e8b14a">Литраж отличается от итога Monolit на '+fmt(t.litres-10*t.dal)+' л. Возможно, снята часть заказа. Проверьте состав.</p>':t.dal!=null?' · Литраж совпадает':'<small>Контрольный литраж не распознан. Ввод необязателен.</small>')+
    (t.refCost!=null?' · Разница с Monolit '+fmt(t.cost-t.refCost)+' ₸':'')+
    '<button onclick="copyPhotoOrder()" '+(!t.complete?'disabled':'')+'>Копировать итог</button><button onclick="finishPhotoOrder()" '+locked+'>Завершить и удалить фото</button></footer>':'')+'</section>';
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
function setPhotoItem(i,value){const r=photoOrder.rows[i];r.index=Number(value);r.review=r.index<0||!Number.isSafeInteger(r.qty)||r.qty<=0;r.edit=false;refreshPhotoOrder()}
function refreshPhotoOrder(){const el=$('photoOrder');if(el)el.outerHTML=photoOrderUI()}
async function copyPhotoOrder(){const t=photoTotals();if(!t.complete)return;const prices=s.priceBook.rows;await navigator.clipboard.writeText(photoOrder.rows.map(r=>prices[r.index].name+' × '+r.qty+' · '+fmt(prices[r.index].price*r.qty)+' ₸').concat('Итого '+fmt(t.cost)+' ₸ · '+forecastLit(t.litres)).join('\n'))}
function finishPhotoOrder(){if(!photoOrder.busy&&confirm('Завершить расчёт и удалить фотографии?')){closeOrderCamera();clearOrderShots();photoOrder={detected:0,blank:0,errors:[],rows:[],last:[],hashes:new Set(),receipts:[],message:'Расчёт очищен',busy:false};refreshPhotoOrder()}}
