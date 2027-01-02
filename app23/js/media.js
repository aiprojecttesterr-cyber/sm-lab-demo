
const previewMode=window.frameElement?.smPreview||null,previewStack=[];
const previewSource=previewMode?'':'<!doctype html>'+document.documentElement.outerHTML;
if(!previewMode&&(!location.hash||location.search||location.pathname?.endsWith('/index.html'))){
 const path=(location.pathname||'/').replace(/index[.]html$/,'');
 history.replaceState(history.state,'',path+(location.hash||'#dashboard'));
}
(function(global){
"use strict";
const PATTERNS="212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112".split(" ").map(p=>p.split("").map(Number));
function encode(value){const str=String(value);if(!/^[ -~]+$/.test(str))throw Error("Code 128 B ASCII required");const vals=[104,...Array.from(str,c=>c.charCodeAt(0)-32)];let sum=vals[0];for(let i=1;i<vals.length;i++)sum+=i*vals[i];vals.push(sum%103,106);return vals.flatMap(v=>PATTERNS[v]);}
function toSVG(value){const runs=encode(value);const width=runs.reduce((a,b)=>a+b,0)+20;let x=10,rects="";for(let i=0;i<runs.length;i++){const w=runs[i];if(i%2===0)rects+='<rect x="'+x+'" y="0" width="'+w+'" height="44"/>';x+=w;}return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Barcode" viewBox="0 0 '+width+' 44" preserveAspectRatio="none" shape-rendering="crispEdges"><rect width="'+width+'" height="44" fill="white"/>'+rects+'</svg>';}
function fit(runs,pos,pattern){if(pos+pattern.length>runs.length)return Infinity;let total=0,unit=pattern.reduce((a,b)=>a+b,0);for(let j=0;j<pattern.length;j++)total+=runs[pos+j];const m=total/unit;if(m<.7)return Infinity;let err=0;for(let j=0;j<pattern.length;j++){const d=Math.abs(runs[pos+j]/m-pattern[j]);if(d>1.35)return Infinity;err+=d;}return err/unit;}
function best(runs,pos,lo,hi){let val=-1,error=Infinity;for(let c=lo;c<=hi;c++){let e=fit(runs,pos,PATTERNS[c]);if(e<error){error=e;val=c;}}return error<=.20?val:-1;}
function decoded(vals){if(vals.length<3)return null;const checksum=vals[vals.length-1];let sum=vals[0];for(let j=1;j<vals.length-1;j++)sum+=j*vals[j];if(sum%103!==checksum)return null;let set=vals[0]===103?"A":vals[0]===104?"B":"C",s="",shift=false;for(let j=1;j<vals.length-1;j++){const n=vals[j];if(set==="C"){if(n<=99)s+=String(n).padStart(2,"0");else if(n===100)set="B";else if(n===101)set="A";else if(n!==102)return null;continue;}if(n===99){set="C";continue;}if(n===100&&set==="A"){set="B";continue;}if(n===101&&set==="B"){set="A";continue;}if(n===98){shift=true;continue;}if(n>=96){if(n===102)continue;return null;}const mode=shift?(set==="A"?"B":"A"):set;shift=false;const char=mode==="A"&&n>=64?n-64:n+32;if(char<32||char>126)return null;s+=String.fromCharCode(char);}return s||null;}
function decodeRuns(runs,dark){for(let start=0;start+18<runs.length;start++){if((start%2===0)!==dark)continue;const code=best(runs,start,103,105);if(code<0)continue;let vals=[code],p=start+6;for(let k=0;k<80&&p+6<=runs.length;k++){if(vals.length>=3&&fit(runs,p,PATTERNS[106])<=.18){const t=decoded(vals);if(t)return t;}const n=best(runs,p,0,102);if(n<0)break;vals.push(n);p+=6;}}return null;}
function fromLine(line){let lo=255,hi=0;for(const v of line){if(v<lo)lo=v;if(v>hi)hi=v;}if(hi-lo<65)return null;const cutoff=(hi+lo)/2;let state=line[0]<cutoff,firstDark=state,num=1,runs=[];for(let k=1;k<line.length;k++){const d=line[k]<cutoff;if(d===state){num++;}else{runs.push(num);num=1;state=d;}}runs.push(num);if(runs.length<19)return null;return decodeRuns(runs,firstDark);}
function decodeFrame(image){const w=image.width,h=image.height,d=image.data;for(const frac of [.5,.4,.6,.3,.7,.2,.8]){const y=Math.min(h-1,Math.floor(h*frac));const a=new Uint8Array(w);for(let x=0;x<w;x++){const i=(y*w+x)*4;a[x]=Math.round((d[i]*77+d[i+1]*150+d[i+2]*29)/256);}const r=fromLine(a)||fromLine(a.reverse());if(r)return r;}return null;}
global.Code128={encode,decodeRuns,decodeFrame,toSVG};if(typeof module!=="undefined")module.exports=global.Code128;
})(typeof window==="undefined"?globalThis:window);

'use strict';
const IMAGE_BUCKET='sm-lab-job-images';
let imageNames=new Set(),imagesByDrawing=new Map(),imageFamilies=new Map(),imageWatcher,imageEpoch=0;
const imageUrls=new Map(),imageRequests=new Map();
const imageOrder=new Intl.Collator('en',{numeric:true});
const drawingKey=value=>String(value??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const drawingBase=code=>/^([A-Z]+\d+)(?:[A-Z]{1,2}\d*)?$/.exec(code)?.[1]||code;

async function loadJobImages(){
  const epoch=imageEpoch;
  try{
    const files=[];
    for(;;){
      const batch=await req('/storage/v1/object/list/'+IMAGE_BUCKET,{
        limit:1000,offset:files.length,prefix:'',sortBy:{column:'name',order:'asc'}
      },true);
      if(epoch!==imageEpoch||!Array.isArray(batch))return;
      files.push(...batch);
      if(batch.length<1000)break;
    }
    imageNames=new Set();
    imagesByDrawing=new Map();
    imageFamilies=new Map();
    for(const row of files){
      const name=row.name;
      if(typeof name!=='string'||!/^[A-Za-z0-9][A-Za-z0-9 ._()\-]*\.png$/i.test(name))continue;
      const stem=name.slice(0,-4);
      const plain=stem.replace(/(?:\s*-\s*copy|\s*\((?:A[0-6]|\d+)\))$/i,'');
      const code=drawingKey(plain);
      if(!code)continue;
      imageNames.add(name);
      const score=name===code+'.png'?2:plain===stem?1:0;
      const previous=imagesByDrawing.get(code);
      if(!previous||score>previous.score||(score===previous.score&&name<previous.name)){
        imagesByDrawing.set(code,{code,name,score});
      }
    }
    for(const entry of imagesByDrawing.values()){
      const base=drawingBase(entry.code),previous=imageFamilies.get(base);
      if(!previous||imageOrder.compare(entry.code,previous.code)>0)imageFamilies.set(base,entry);
    }
  }catch{}
}
function imageNameFor(row){
  if(previewMode)return previewMode.imageName(row);
  const exact=drawingKey(row.drawing||row.material);
  if(!exact)return '';
  if(imagesByDrawing.has(exact))return imagesByDrawing.get(exact).name;
  return row.drawing?(imageFamilies.get(drawingBase(exact))?.name||''):'';
}
function jobThumb(row,large=false){
  const name=imageNameFor(row);
  const title=name?'รูปอ้างอิง '+name.slice(0,-4):'';
  return '<span class="job-thumb'+(large?' large':'')+'">'+(name?
    '<img data-job-image="'+esc(name)+'" alt="'+esc(title)+'" title="'+esc(title)+'" decoding="async" hidden>':'')+'</span>';
}
async function showThumb(img){
  if(previewMode)return previewMode.thumb(img);
  const name=img.dataset.jobImage,epoch=imageEpoch;
  if(!session?.access_token||!name||!imageNames.has(name))return;
  let url=imageUrls.get(name);
  if(!url){
    if(!imageRequests.has(name)){
      const request=fetch(API+'/storage/v1/object/authenticated/'+IMAGE_BUCKET+'/'+encodeURIComponent(name),{
        headers:{apikey:KEY,Authorization:'Bearer '+session.access_token},cache:'no-store'
      }).then(async res=>{
        if(!res.ok||epoch!==imageEpoch)return null;
        const blob=await res.blob();
        if(epoch!==imageEpoch||blob.type!=='image/png')return null;
        const loaded=URL.createObjectURL(blob);imageUrls.set(name,loaded);return loaded;
      }).catch(()=>null).finally(()=>{if(epoch===imageEpoch)imageRequests.delete(name);});
      imageRequests.set(name,request);
    }
    url=await imageRequests.get(name);
  }
  if(img.isConnected&&epoch===imageEpoch){
    const placeholder=img.parentElement?.querySelector('.pl-image-loading');
    const holder=img.parentElement;
    const retry=()=>{
      if(!holder?.matches?.('.job-thumb')||!img.isConnected||holder.querySelector('.thumbRetry'))return;
      img.hidden=true;
      const b=img.ownerDocument.createElement('button');
      b.type='button';b.className='thumbRetry';b.textContent='โหลดรูปอีกครั้ง';
      b.onclick=ev=>{ev.stopPropagation();b.remove();showThumb(img)};
      holder.appendChild(b);
    };
    if(url){
      if(holder?.matches?.('.job-thumb'))img.onerror=()=>{if(imageUrls.get(name)===url)imageUrls.delete(name);retry()};
      img.src=url;img.hidden=false;if(placeholder)placeholder.hidden=true;
    }
    else if(holder?.matches?.('.job-thumb'))retry();
    else if(placeholder)placeholder.textContent='โหลดรูปไม่ได้';
  }
}
function watchJobThumbs(scope,reset=false){
  if(reset&&imageWatcher){imageWatcher.disconnect();imageWatcher=undefined;}
  const imgs=scope.querySelectorAll('[data-job-image]');
  if(!imgs.length)return;
  if(!('IntersectionObserver' in window)){imgs.forEach(showThumb);return;}
  imageWatcher??=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      imageWatcher.unobserve(entry.target);
      showThumb(entry.target.querySelector('img'));
    }
  },{rootMargin:'120px'});
  imgs.forEach((img,i)=>{
    if(i<4&&img.parentElement?.matches?.('.job-thumb'))showThumb(img);
    else imageWatcher.observe(img.parentElement);
  });
}
function clearJobImages(){
  imageEpoch++;
  imageWatcher?.disconnect();imageWatcher=undefined;
  imageNames.clear();imagesByDrawing.clear();imageFamilies.clear();imageRequests.clear();
  for(const url of imageUrls.values())URL.revokeObjectURL(url);
  imageUrls.clear();
}

'use strict';
