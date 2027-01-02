// P32. Dispatch reads published revisions only, including while the planner edits.
let dispatchIntro=false,dispatchDay='',dispatchWeek=false,dispatchSort='plan',dispatchTicket=0,dispatchFilter='all',dispatchRange='';
function nextShippingDay(day=today(),closed=published?.data?.shipOff){
 const off=new Set(Array.isArray(closed)?closed:[]);
 let next=planAddDays(day,1);
 while(planAt(next).getUTCDay()===0||off.has(next))next=planAddDays(next,1);
 return next;
}
function dispatchWork(){
 const meta=session?.user?.app_metadata||{};
 const area=String(meta.sm_lab_area||meta.department||'').toLowerCase();
 const id=previewMode?.allowed[0]||(meta.sm_lab_role==='planning'?'planning':meta.sm_lab_role==='engineer'?'engineering':Object.hasOwn(scanPairs,area)?area:'production');
 return '<button data-nav="'+esc(id)+'">'+esc(({planning:'จัดแผน',engineering:'วิศวกร',production:'หางาน',qc:'QC',spot:'Spot'})[id]||uiLabel(id))+'</button>';
}
function beginDispatch(floorSynced){
 dispatchDay=nextShippingDay();dispatchSort='plan';dispatchFilter='all';dispatchIntro=true;
 document.body.classList.add('intro32');
 navigate('factory3d',{floorSynced});
 const next=document.createElement('button');
 next.id='goDispatch';next.textContent='ถัดไป  ›';
 next.onclick=()=>{route='';navigate('dispatch')};
 $('workspace').append(next);
}
function endIntro(){
 dispatchIntro=false;document.body.classList.remove('intro32');$('goDispatch')?.remove?.();
}
// Replay the existing machine reservations forward, preserving sequence, staff
// allocations and planned concurrency. Only completed stages are removed by buildWeek.
function dispatchForecast(plans,board,now=Date.now()){
 if(!plans)return;
 const {shift,units}=smCapacity.dispatchLimits(board.pcOT);
 const days=[new Date(now+7*3600000).toISOString().slice(0,10)];
 const minutes=(now+7*3600000)%86400000/60000;
 const spent=minutes-480-Math.min(60,Math.max(0,minutes-720))-Math.min(15,Math.max(0,minutes-900));
 const cursor=planAt(days[0]).getUTCDay()?Math.max(0,Math.min(shift,spent)):shift;
 const dayIndex=new Map([[days[0],0]]);
 const extend=()=>{const d=nextShippingDay(days.at(-1),[]);dayIndex.set(d,days.length);days.push(d)};
 const at=(d,t)=>{
  if(d<days[0])return -1;
  while(days.at(-1)<d)extend();
  return dayIndex.get(d)*shift+t;
 };
 const slots=units.map(n=>Array(n).fill(cursor));
 const list=[];
 for(const p of plans.values()){
  if(!p.first||p.reason)continue;
  for(const x of p.parts)list.push({x,p});
 }
 list.sort((a,b)=>a.x.date.localeCompare(b.x.date)||a.x.start-b.x.start);
 const tails=new Map();
 for(const {p,x} of list){
  const free=slots[x.i].sort((a,b)=>a-b);
  const batch=tails.get(p);
  const parallel=batch&&batch.date===x.date&&Math.abs(batch.end-x.end)<1e-6&&(batch.from1||x.from1);
  const before=parallel?batch.before:batch?.finish??cursor;
  const start=Math.max(before,free[x.people-1],at(x.date,x.start));
  const finish=start+x.end-x.start;
  free.fill(finish,0,x.people);
  tails.set(p,{...x,before,finish:parallel?Math.max(batch.finish,finish):finish});
 }
 for(const [p,t] of tails){
  const limit=board.pcCut==='noon'?240:board.pcCut==='17'?465:shift;
  const target=at(board.pcCut==='prev'?planAddDays(p.ship,planAt(p.ship).getUTCDay()===1?-2:-1):p.ship,limit);
  if(!Number.isFinite(t.finish)||t.finish<=0||t.finish>shift*3650)continue;
  const i=Math.max(0,Math.ceil((t.finish-1e-6)/shift)-1);
  while(days.length<=i)extend();
  const finish=days[i]+' '+smCapacity.wall(t.finish-i*shift,true);
  const deadline=board.pcCut==='prev'?planAddDays(p.ship,planAt(p.ship).getUTCDay()===1?-2:-1):p.ship;
  const delay=Math.max(0,Math.round((planAt(days[i])-planAt(deadline))/86400000));
  p.estimate={finish,delay:delay?'+'+delay+' วัน':t.finish>target+1e-6?'+'+Math.ceil((t.finish-target)/60)+' ชม.':''};
 }
}
function dispatchTone(r,day,plan){
 const code=status(r)[0],id=r.order_no;
 const repair=['fail','hold','repair','recheck'].includes(floor.quality(id));
 const stock=Number(r.remaining)>0&&floor.balance(id)>=Number(r.remaining);
 const ready=!floor.hasProblem()&&!repair&&!r.conflict&&!floor.movement(r)?.partial&&(code==='PKF'||stock);
 const fill=r.conflict?'wait':ready?'ready':repair||['GRF','QCS','QCF','PKS'].includes(code)?'near':['POS','PMIXS','PMIXF'].includes(code)?'wait':'work';
 const first=plan?.first, start=first?first.date+'T'+smCapacity.wall(first.start):'';
 const gap=start?(Date.now()-Date.parse(start+':00+07:00'))/3600000:0;
 const lateDays=Math.round((planAt(today())-planAt(day))/86400000);
 const forecast=floor.hasProblem()||ready||repair||r.conflict?null:plan?.estimate;
 const risk=day<today()?'over':ready?'ok':repair||r.conflict||!start||!forecast?'unknown':forecast?.delay?'late':gap>=-2?'tight':'ok';
 const hint=risk==='over'?'เลย SMT '+lateDays+' วัน':risk==='late'?'คาดว่าเกินเวลาผลิต '+forecast.delay:risk==='tight'?'ใกล้เวลาเริ่ม':risk==='ok'?'ตามแผน':'ยังประเมินเวลาไม่ได้';
 return {fill,risk,hint,start,ready,source:ready?(code==='PKF'?'แพ็กแล้ว':'มีสต๊อกครบ'):'',finish:forecast?.finish,delay:risk==='over'?'+'+lateDays+' วัน':forecast?.delay||''};
}
async function deliveryRows(a,b){
 if(previewMode)return previewMode.dispatchRows(a,b);
 await smCapacity.warmRoute();
 const order=[...(published?.order.values()||[])].filter(x=>planValidDate(x.day));
 const board={jobs:planLiveJobs(jobs(),order),pcCut:published?.data?.pcCut||'prev',pcOT:!!published?.data?.pcOT};
 const plans=order.length?smCapacity.shopPlan(board,a)?.plans:null;
 dispatchForecast(plans,board);
 const lookup=new Map(jobs().map(r=>[r.order_no,r]));
 return order.filter(j=>j.day>=a&&j.day<=b).flatMap(j=>{
  const r=lookup.get(j.id);if(!r||r.has_invoice)return [];
  const tone=dispatchTone(r,j.day,plans?.get(j.id));
  return [{...tone,order_no:j.id,name:r.name,po:r.po,drawing:r.drawing,material:r.material,qty:r.remaining,date:j.day,smt:j.day,
   state:tone.ready?'พร้อมส่ง':floor.locationText(r),track:smCapacity.trackText(r)}];
 });
}
async function dispatchHistory(id){
 const host=$('dispatchHistory');if(!host)return;
 host.textContent='กำลังอ่านประวัติ…';
 try{
  const result=await rpc('sm_lab_dispatch_v1',{p_data:{id}});
  const logs=result.history||result;
  host.innerHTML=(result.event?'<p>'+esc([result.event.who||'ไม่ระบุผู้บันทึก',floor.titles[result.event.area]||result.event.area,floor.labels[result.event.action]||result.event.action,clock(result.event.at)].join(' · '))+'</p>':'')+
   '<details><summary>ประวัติ SMT ('+logs.length+')</summary>'+logs.map(x=>'<p>'+esc(x.before||'—')+' → '+esc(x.after||'คืนคิว')+'<br><small>'+esc(clock(x.at))+'</small></p>').join('')+'</details>';
 }catch{host.textContent='อ่านประวัติ SMT ไม่สำเร็จ'}
}
function dispatchDetail(r){
 $('detailTitle').textContent=r.order_no;
 const facts=[['ชื่องาน',r.name],['PO',r.po],['แบบ',r.drawing],['จำนวน',r.qty],['SMT',r.smt],['สถานะ',r.state],['พร้อมจาก',r.source],['IV',r.iv],['วันที่บิล',r.iv&&r.date],['สแกนล่าสุด',r.track],['เริ่มตามแผน',r.start?.replace('T',' ')],['คาดว่าผลิตเสร็จ',r.finish],['เวลา',r.hint]];
 $('detailBody').innerHTML='<div class="dpDetail"><div class="pl-detail-image">'+planImage(r,true)+'</div>'+facts.filter(x=>x[1]!=null&&x[1]!=='').map(([k,v])=>'<div><b>'+k+'</b> '+esc(v)+'</div>').join('')+'<div id="dispatchHistory"></div>'+(!r.iv?pmixShortcut(r.order_no):'')+'</div>';
 watchJobThumbs($('detailBody'));$('detail').showModal();dispatchHistory(r.order_no);
 $('detail').addEventListener('close',()=>{if(view==='dispatch'&&!previewMode)void checkWorkUpdates()},{once:true});
}
function dispatchCard(r,i){
 return '<button type="button" data-dp="'+i+'" class="dpCard '+r.fill+' '+r.risk+'" aria-label="'+esc([r.order_no,r.name,r.state,r.hint].join(' '))+'"><strong>'+esc(r.name||r.material||r.order_no)+'</strong>'+planImage(r)+'<span class="dpQty">'+esc(r.qty??'—')+'</span>'+(r.delay?'<span class="dpLag">'+esc(r.delay)+'</span>':'')+'<span class="dpId">'+esc(r.order_no)+'</span><span class="dpState">'+esc(r.iv||r.state)+'</span></button>';
}
function dispatchTotal(rows){
 const valid=rows.every(r=>r.qty!=null&&String(r.qty).trim()!==''&&Number.isFinite(+r.qty)&&+r.qty>=0);
 return num(rows.length)+' ใบ · '+(valid?num(rows.reduce((sum,r)=>sum+Number(r.qty),0))+' ชิ้น':'จำนวนไม่ครบ');
}
function dispatchTotals(rows){
 return [false,true].map(done=>{
  const group=rows.filter(r=>!!r.iv===done);
  return group.length?'<span>'+(done?'ส่งจริง':'แผนส่ง')+' '+dispatchTotal(group)+'</span>':'';
 }).join('');
}
function dispatchSheets(rows){
 const groups=new Map();
 for(const [i,r] of rows.entries()){
  const key=r.date+(r.iv?'B':'A');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(i);
 }
 return [...groups.keys()].sort().map(k=>{
  const list=groups.get(k),r=rows[list[0]],label=r.iv?'ส่งจริง':'แผนส่ง',pages=Math.ceil(list.length/20);
  return Array.from({length:pages},(_,n)=>'<section class="dpSheet"><header><b>'+label+' · '+esc(deliveryLabel(r.date))+'</b><span>'+dispatchTotal(list.slice(n*20,n*20+20).map(i=>rows[i]))+' · '+(n+1)+'/'+pages+'</span></header><div class="dpGrid">'+list.slice(n*20,n*20+20).map(i=>dispatchCard(rows[i],i)).join('')+'</div><div class="dpVersion">'+(!r.iv&&published?.revision?'แผนฉบับ '+num(published.revision)+' · '+esc(clock(published.saved)):'')+'</div><span class="dpMark">'+label+'</span></section>').join('');
 }).join('');
}
function clearDispatchPrint(){
 const root=$('dispatchPrint');if(root){root.hidden=true;root.replaceChildren()}
 document.body.classList.remove('dpPrinting');
}
let dpPrintRun=0;
async function dispatchPrint(button){
 const run=++dpPrintRun,gen=sessionGeneration,revision=published?.revision,stamp=published?.stamp;
 const active=()=>run===dpPrintRun&&gen===sessionGeneration&&session&&button.isConnected&&current?.isConnected&&view==='dispatch';

 const root=$('dispatchPrint'),current=$('dpSheets').firstElementChild;button.disabled=true;
 try{
  root.innerHTML=$('dpSheets').innerHTML;
  await loadPMIXPrintImages(root);
  if(!active())return;
  const check=await rpc('sm_lab_plan_v1',{p_data:{since:revision}});
  if(!active())return;
  if(check?.revision!==revision||JSON.stringify(check.stamp)!==stamp||sfReadFailed||planOffline||floor.hasProblem()){
   showToast(previewMode?'ข้อมูลเปลี่ยน · เปิดมุมมองใหม่':'ข้อมูลเปลี่ยน · ตรวจแผนล่าสุดก่อนพิมพ์',true);
   if(!previewMode)await loadSnapshot();
   return;
  }
  root.hidden=false;document.body.classList.add('dpPrinting');
  window.addEventListener('afterprint',clearDispatchPrint,{once:true});
  window.print();
 }catch{if(active())showToast('ตรวจข้อมูลก่อนพิมพ์ไม่สำเร็จ · ลองอีกครั้ง',true)}
 finally{
  if(run===dpPrintRun&&root.hidden)clearDispatchPrint();
  if(button.isConnected)button.disabled=false;
 }
}
async function renderDispatch(){
 const ticket=++dispatchTicket,host=$('content');
 const oldRange=dispatchRange,oldY=host.querySelector?.('#dpSheets')?window.scrollY:0;
 if(!dispatchDay)dispatchDay=nextShippingDay();
 const a=dispatchWeek?planMonday(dispatchDay):dispatchDay,b=dispatchWeek?planAddDays(a,6):a;
 const tool=(id,icon,label)=>'<button id="'+id+'" aria-label="'+label+'" title="'+label+'">'+glyph(icon)+'</button>';
 host.innerHTML='<div class="dpWrap"><div class="dpTools"><div><button id="dpDay" aria-pressed="'+!dispatchWeek+'">วัน</button><button id="dpWeek" aria-pressed="'+dispatchWeek+'">สัปดาห์</button><select id="dpSort" aria-label="เรียงตาม">'+options([['plan','ตามกระดาน'],['po','เลข PO'],['name','ชื่องาน'],['qty','จำนวนมาก']],dispatchSort)+'</select>'+tool('dpPrint','printer','พิมพ์ A4')+'</div><div>'+tool('dpPrev','previous','ก่อนหน้า')+'<input aria-label="วันส่ง" type="date" id="dpDate" value="'+dispatchDay+'">'+tool('dpNext','arrow','ถัดไป')+dispatchWork()+'</div></div><div id="dpFilters"></div><div id="dpStatus" role="status">กำลังอ่านแผน…</div><div id="dpCount"></div><div id="dpSheets"></div></div>';
 const step=dispatchWeek?7:1;
 $('dpSort').disabled=true;
 $('dpPrev').onclick=()=>{dispatchDay=planAddDays(dispatchDay,-step);renderDispatch()};
 $('dpNext').onclick=()=>{dispatchDay=planAddDays(dispatchDay,step);renderDispatch()};
 $('dpDate').onchange=e=>{if(planValidDate(e.target.value)){dispatchDay=e.target.value;renderDispatch()}};
 $('dpDay').onclick=()=>{dispatchWeek=false;renderDispatch()};
 $('dpWeek').onclick=()=>{dispatchWeek=true;renderDispatch()};
 $('dpPrint').disabled=true;
 const [plan,actual]=await Promise.allSettled([deliveryRows(a,b),rpc('sm_lab_dispatch_v1',{p_data:{start:a,end:b}})]);
 if(view!=='dispatch'||ticket!==dispatchTicket||!session)return;
 const archiveOK=Array.isArray(actual.value?.actual)&&actual.value.actual.every(r=>r&&r.iv&&r.order_no&&planValidDate(r.date)&&r.date>=a&&r.date<=b);
 const done=(archiveOK?actual.value.actual:[]).map(r=>({...r,state:'ส่งจริง · 100%',fill:'ready',risk:'ok'}));
 const closed=new Set(done.map(r=>r.order_no));
 const rows=[...(plan.value||[]).filter(r=>!closed.has(r.order_no)),...done];
 const warning=[floor.hasProblem()?'อ่านสถานะหน้างานไม่ครบ':'',planOffline||!published||plan.status==='rejected'||sfReadFailed?'ตรวจแผนล่าสุดไม่ได้':'',!archiveOK?'อ่าน IV ไม่สำเร็จ':'',actual.value?.undated?'IV ไม่มีวันที่ '+actual.value.undated+' ใบ':''].filter(Boolean).join(' · ');
 $('dpStatus').textContent=[deliveryLabel(a,b),published?.saved?'แผนฉบับ '+num(published.revision)+' · '+clock(published.saved):'',warning].filter(Boolean).join(' · ');
 const range=a+'|'+b;
 if(dispatchRange!==range){dispatchRange=range;dispatchFilter='all'}
 let mode=dispatchFilter;
 const bar=$('dpFilters');
 if(mode!=='all'||(done.length&&rows.length>done.length)){
  bar.innerHTML=['ทั้งหมด','แผนส่ง','ส่งจริง'].map((s,i)=>'<button data-kind="'+['all','plan','actual'][i]+'" aria-pressed="'+(['all','plan','actual'][i]===mode)+'">'+s+'</button>').join('');
  bar.onclick=e=>{
   if(!e.target.dataset.kind)return;
   mode=dispatchFilter=e.target.dataset.kind;
   for(const el of bar.children)el.setAttribute('aria-pressed',String(el.dataset.kind===mode));
   paint();
  };
 }
 const paint=()=>{
  const sorted=rows.filter(r=>mode==='all'||(mode==='actual')===!!r.iv);
  if(dispatchSort!=='plan')sorted.sort((x,y)=>dispatchSort==='qty'?Number(y.qty)-Number(x.qty):String(x[dispatchSort]||'').localeCompare(String(y[dispatchSort]||''),'th',{numeric:true}));
  const box=$('dpSheets');
  $('dpCount').innerHTML=dispatchTotals(sorted);
  box.innerHTML=dispatchSheets(sorted)||'<p class="dpEmpty">'+(warning?'ข้อมูลไม่ครบ':!dispatchWeek&&(planAt(a).getUTCDay()===0||published?.data?.shipOff?.includes(a))?'วันหยุดส่ง':'ไม่มีรายการส่ง')+'</p>';
  box.onclick=e=>{const card=e.target.closest('[data-dp]');if(card)dispatchDetail(sorted[Number(card.dataset.dp)])};
  watchJobThumbs(box,true);
  $('dpPrint').disabled=!sorted.length||!published||floor.hasProblem()||planOffline||sfReadFailed||plan.status==='rejected'||!archiveOK;
 };
 $('dpSort').disabled=false;
 $('dpSort').onchange=e=>{dispatchSort=e.target.value;paint()};
 $('dpPrint').onclick=e=>dispatchPrint(e.currentTarget);paint();
 if(oldY&&oldRange===range)window.scrollTo(0,oldY);
}
