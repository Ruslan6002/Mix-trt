// All images and order lines live in memory until confirmation or page reload.
let photoPriceRows;
let photoOrder={rows:[],hashes:new Set(),last:[],receipts:[],busy:false,message:''};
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
  const runs=imageRuns(Array.from({length:h},(_,y)=>green(axis,y)),Math.ceil(h*.009));
  const band=runs.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
  if(!band||band[1]-band[0]<h*.025)throw Error('Не найдена зелёная колонка строк заказа');
  function edges(y){
    let left=axis;
    for(let x=axis;x<w && x<axis+w*.12;x++)if(green(x,y))left=x;
    let right=w-1;
    while(right>left && p[4*(y*w+right)+1]<75)right--;
    return [left+2,right];
  }
  const [top,bottom]=band,height=bottom-top+1;
  const limits=[.08,.92].map(f=>{
    const points=Array.from({length:9},(_,i)=>edges(Math.min(bottom,Math.max(top,Math.round(top+height*f)+i-4))));
    return [0,1].map(k=>points.map(v=>v[k]).sort((a,b)=>a-b)[4]);
  });
  const bounds=t=>limits[0].map((n,i)=>n+(limits[1][i]-n)*(t-.08)/.84);
  const width=Math.round(limits[0][1]-limits[0][0]);
  if(width<w*.15)throw Error('Границы экрана не распознаны');
  const table=photoCanvas(width,height),ctx=table.getContext('2d');
  for(let y=0;y<height;y++){
    const [l,r]=bounds(y/height);ctx.drawImage(src,l,top+y,r-l,1,0,y,width,1);
  }
  // The lower edge of the blue tab bar provides a second axis on tilted screens.
  // Resample the quadrilateral when that edge is measurably inclined.
  const [tl,tr]=bounds(0);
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
      const [l,r]=bounds(y/height);
      for(let x=0;x<width;x++){
        const sx=Math.max(0,Math.min(w-1,Math.round(l+x*(r-l)/width)));
        const sy=Math.max(0,Math.min(h-1,Math.round(top+y+tilt*(sx-axis))));
        const i=4*(sy*w+sx),j=4*(y*width+x);
        for(let c=0;c<4;c++)corrected.data[j+c]=p[i+c];
      }
    }
    ctx.putImageData(corrected,0,0);
  }
  const pixels=ctx.getImageData(0,0,width,height).data;
  const ink=Array.from({length:height},(_,y)=>{
    let dark=0;
    for(let x=Math.floor(width*.81);x<width*.89;x++){
      const i=4*(width*y+x), bg=pixels[4*(width*y+Math.floor(width*.78))+1];
      if(pixels[i+1]<bg-33)dark++;
    }
    return dark>=Math.max(2,width*.004);
  });
  const marks=imageRuns(ink,2).filter(([a,b])=>b-a>=width*.009);
  if(!marks.length)throw Error('Не найдены количества справа');
  const lead=marks[0][0];
  const starts=marks.map(([a])=>Math.max(0,a-lead));
  return {table,rows:starts.map((y,i)=>photoSlice(table,0,y,width,(starts[i+1]??height)-y)),
    footer:photoSlice(src,Math.max(0,limits[1][0]+width*.77),bottom+1,Math.min(width*.30,w-limits[1][0]-width*.77),Math.max(1,h-bottom-1))};
}
function contrastImage(src) {
  const out=photoSlice(src,0,0,src.width,src.height,2);
  const ctx=out.getContext('2d'),img=ctx.getImageData(0,0,out.width,out.height),p=img.data;
  const hist=new Uint32Array(256);
  for(let i=1;i<p.length;i+=4)hist[p[i]]++;
  const percentile=q=>{let n=0;for(let i=0;i<256;i++){n+=hist[i];if(n>=q*out.width*out.height)return i;}return 255};
  const low=percentile(.025),high=percentile(.72);
  for(let i=0;i<p.length;i+=4)p[i]=p[i+1]=p[i+2]=(p[i+1]-low)*255/Math.max(1,high-low);
  ctx.putImageData(img,0,0);return out;
}
async function orderWorker(){
  if(!window.Tesseract)await new Promise((ok,fail)=>{const js=document.createElement('script');js.src='./vendor/ocr/tesseract.min.js';js.onload=ok;js.onerror=()=>fail(Error('OCR недоступен'));document.head.appendChild(js)});
  const base=new URL('./vendor/ocr/',location.href).href;
  return Tesseract.createWorker('rus+eng',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false});
}
function orderMatch(name,prices){
  const norm=v=>priceSearchText(v).toLowerCase()
    .replace(/6ah|6aн|6ан/gi,'бан').replace(/(\d)[nлl]\b/gi,'$1')
    .replace(/[^a-zа-яё0-9.]+/gi,' ').trim();
  const source=productInfo(norm(name));
  const volume=priceSearchText(name).match(/(?:^|[^0-9])([0-9]+\.[0-9]+)(?![0-9])/);
  const ranked=prices.map((p,index)=>({index,score:fuzzySimilarity(norm(name),norm(p.name+' '+(p.volume??'')))})).filter(r=>{
    const p=prices[r.index],info=productInfo(p.name);
    return (!volume || p.volume===Number(volume[1])) &&
      (!source.container || !info.container || source.container===info.container) && !p.multi;
  }).sort((a,b)=>b.score-a.score);
  const top=ranked[0];return top && top.score>.40?{index:top.index,review:top.score<.86||top.score-(ranked[1]?.score||0)<.10}:{index:-1,review:true};
}
async function recognizeOrderPhoto(file,worker) {
  if(file.size>15*1024*1024)throw Error('Фото больше 15 МБ');
  const img=new Image(),url=URL.createObjectURL(file);
  try{img.src=url;await img.decode();
    if(img.width*img.height>60000000)throw Error('Слишком большое разрешение фото');
    const scale=Math.min(1,1800/Math.max(img.width,img.height)),src=photoCanvas(img.width*scale,img.height*scale);
    src.getContext('2d').drawImage(img,0,0,src.width,src.height);
    const {rows,footer}=orderImageGeometry(src),result=[];
    for(const row of rows){
      const w=row.width,h=row.height;
      await worker.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:''});
      const name=(await worker.recognize(contrastImage(photoSlice(row,0,0,w*.81,h)))).data.text.replace(/(?:^|\s)(?:шт|ш[ит]|w[tr]|wr)[.,:]?\s*$/i,'').trim().replace(/\s+/g,' ');
      await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789'});
      const number=contrastImage(photoSlice(row,w*.81,0,w*.09,h*.72));
      let raw=(await worker.recognize(number)).data.text.trim();
      if(!/^\d+$/.test(raw)){await worker.setParameters({tessedit_pageseg_mode:'8'});raw=(await worker.recognize(number)).data.text.trim()}
      const qty=/^\d+$/.test(raw)?Number(raw):null;
      result.push({name,qty,...orderMatch(name,s.priceBook?.rows||[]),image:row.toDataURL('image/jpeg',.8)});
    }
    await worker.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:''});
    const ctx=footer.getContext('2d'),imgData=ctx.getImageData(0,0,footer.width,footer.height),pixels=imgData.data;
    // Isolate footer text from the black bezel and the bottom navigation bar.
    for(let y=0;y<footer.height;y++){
      const offset=y*footer.width*4,bg=pixels[offset+1];
      for(let x=0;x<footer.width;x++){const i=offset+4*x,g=pixels[i+1];
        pixels[i]=pixels[i+1]=pixels[i+2]=bg>95 && g>47 && g<bg-20?0:255;
      }
    }
    ctx.putImageData(imgData,0,0);
    const receipt=(await worker.recognize(photoSlice(footer,0,0,footer.width,footer.height,3))).data.text;

    const numbers=receipt.replace(/(\d)[ \t]+(?=\d)/g,'$1').match(/\d+[.,]\d{2}\b/g)||[];
    return {rows:result,cost:numbers.length && (numbers.length>=2 || Number(numbers[0].replace(',','.'))>999)?Number(numbers[0].replace(',','.')):null,dal:numbers.length>=2?Number(numbers.at(-1).replace(',','.')):null};
  }finally{URL.revokeObjectURL(url)}
}
function orderOverlap(previous,rows){
  const same=(a,b)=>a.name && a.name===b.name && a.qty!=null && a.qty===b.qty;
  for(let n=Math.min(previous.length,rows.length);n>0;n--)if(rows.slice(0,n).every((r,i)=>same(previous[previous.length-n+i],r)))return n;
  return 0;
}
async function readOrderPhotos(input){
  if(photoOrder.busy)return;
  if(!s.priceBook?.rows?.length)photoOrder.message='Прайс не загружен: после распознавания загрузите прайс и выберите товары.';
  const files=Array.from(input.files);input.value='';
  photoOrder.busy=true;let worker;
  try{
    for(const file of files){
      const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer()),key=Array.from(new Uint8Array(hash)).join('.');
      if(photoOrder.hashes.has(key))continue;
      photoOrder.message='Распознавание '+file.name;refreshPhotoOrder();
      worker??=await orderWorker();
      const receipt=await recognizeOrderPhoto(file,worker),rows=receipt.rows;
      const overlap=orderOverlap(photoOrder.last,rows);
      if(overlap && confirm('Начало снимка совпадает с концом предыдущего ('+overlap+' строк). Это продолжение того же заказа?')){
        photoOrder.rows.push(...rows.slice(overlap));photoOrder.receipts.pop();
      }else photoOrder.rows.push(...rows);
      photoOrder.last=rows;photoOrder.receipts.push({cost:receipt.cost,dal:receipt.dal});
      photoOrder.hashes.add(key);
    }
    photoOrder.message='Проверьте позиции и контрольные итоги. Пустые итоги Monolit можно ввести вручную.';
  }catch(e){photoOrder.message=e.message}
  finally{if(worker)await worker.terminate();photoOrder.busy=false;refreshPhotoOrder()}
}
function photoTotals(){
  const prices=s.priceBook?.rows||[];
  let cost=0,litres=0,complete=photoOrder.rows.length>0;
  for(const r of photoOrder.rows){
    const p=prices[r.index];
    if(!p||r.review||!Number.isSafeInteger(r.qty)||r.qty<=0||!Number.isFinite(p.price)||!(p.volume>0)){complete=false;continue}
    cost+=Math.round(p.price*r.qty*100)/100;litres+=p.volume*r.qty;
  }
  const reference=k=>photoOrder.receipts.length && photoOrder.receipts.every(r=>Number.isFinite(r[k]))?photoOrder.receipts.reduce((n,r)=>n+r[k],0):null;
  return {cost,litres,complete,dal:reference('dal'),refCost:reference('cost')};
}
function photoOrderUI(){
  const prices=s.priceBook?.rows||[];
  if(photoPriceRows && photoPriceRows!==s.priceBook?.rows){
    for(const row of photoOrder.rows){Object.assign(row,orderMatch(row.name,prices));row.review=true;}
  }
  photoPriceRows=s.priceBook?.rows;
  const snap=photoOrder,t=photoTotals();
  return '<section id="photoOrder"><h3>Заказ Monolit по фото</h3><label>Камера<input type="file" accept="image/*" capture="environment" onchange="readOrderPhotos(this)"></label><label>Выбрать снимки<input type="file" accept="image/*" multiple onchange="readOrderPhotos(this)"></label><p role="status">'+esc(snap.message)+'</p>'+
    (!prices.length?'<p>Загрузите актуальный прайс для расчёта.</p>':'')+snap.rows.map((r,i)=>'<article><b>'+esc(r.name||'Название не распознано')+'</b><p>'+(r.review?'Проверьте совпадение':'По прайсу')+'</p><select aria-label="Товар" onchange="setPhotoItem('+i+',this.value)"><option value="-1">Выберите товар</option>'+prices.map((p,j)=>'<option value="'+j+'" '+(j===r.index?'selected':'')+'>'+esc(p.name+' '+(p.volume??'')+' л')+'</option>').join('')+'</select>'+
    (r.review && r.index>=0?'<button onclick="setPhotoItem('+i+','+r.index+')">Подтвердить товар</button>':'')+
    '<label>Количество<input type="number" min="1" step="1" value="'+(r.qty??'')+'" onchange="photoOrder.rows['+i+'].qty=Number(this.value);refreshPhotoOrder()"></label><p>'+ (prices[r.index]?fmt(prices[r.index].price)+' ₸ × '+(r.qty??'—')+' = '+fmt(prices[r.index].price*(r.qty||0))+' ₸':'Цена неизвестна')+'</p><details><summary>Фрагмент фото</summary><img style="width:100%" src="'+r.image+'"></details><button onclick="photoOrder.rows.splice('+i+',1);refreshPhotoOrder()">Удалить строку</button></article>').join('')+
    '<button onclick="photoOrder.rows.push({name:\'Добавленная позиция\',qty:null,index:-1,review:true,image:\'\'});refreshPhotoOrder()" '+(snap.busy?'disabled':'')+'>+ Добавить пропущенную позицию</button>'+snap.receipts.map((r,i)=>['cost','dal'].map(k=>'<label>Снимок '+(i+1)+' · итог Monolit, '+(k==='cost'?'₸':'дал')+'<input type="number" step=".01" value="'+(r[k]??'')+'" onchange="photoOrder.receipts['+i+'].'+k+'=this.value===\'\'?null:Number(this.value);refreshPhotoOrder()"></label>').join('')).join('')+
    (snap.rows.length||snap.hashes.size?'<footer class="order-total"><strong>'+(t.complete?'Итого':'Проверенные строки')+' '+fmt(t.cost)+' ₸ · '+forecastLit(t.litres)+'</strong>'+
    (t.complete&&t.dal!=null?' · '+(Math.abs(t.litres/10-t.dal)<=(snap.rows.length+snap.receipts.length)*.005+1e-8?'Литраж совпадает':'Разница '+fmt(t.litres-10*t.dal)+' л'):'')+
    (t.complete&&t.refCost!=null?' · Разница стоимости '+fmt(t.cost-t.refCost)+' ₸':'')+
    '<button onclick="copyPhotoOrder()" '+(!t.complete?'disabled':'')+'>Копировать</button><button onclick="finishPhotoOrder()" '+(snap.busy?'disabled':'')+'>Завершить и удалить фото</button></footer>':'')+'</section>';
}
function setPhotoItem(i,value){photoOrder.rows[i].index=Number(value);photoOrder.rows[i].review=Number(value)<0;refreshPhotoOrder()}
function refreshPhotoOrder(){const el=$('photoOrder');if(el)el.outerHTML=photoOrderUI()}
async function copyPhotoOrder(){const t=photoTotals();if(!t.complete)return;const prices=s.priceBook.rows;await navigator.clipboard.writeText(photoOrder.rows.map(r=>prices[r.index].name+' × '+r.qty+' · '+fmt(prices[r.index].price*r.qty)+' ₸').concat('Итого '+fmt(t.cost)+' ₸ · '+forecastLit(t.litres)).join('\n'))}
function finishPhotoOrder(){if(!photoOrder.busy&&confirm('Завершить расчёт и удалить фотографии?')){photoOrder={rows:[],last:[],hashes:new Set(),receipts:[],message:'Расчёт очищен',busy:false};refreshPhotoOrder()}}
