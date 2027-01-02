const floor=(()=>{
const titles={dashboard:'ภาพรวมโรงงาน',orders:'ใบสั่งผลิต',capacity:'กำลังการผลิต',engineering:'ตรวจเอกสารการผลิต',stock:'รับ–เบิกชิ้นงาน',purchasing:'ติดตามการจัดซื้อ',cutting:'ตัด',bending:'พับ',spot:'เชื่อมนอต · Spot Nut',welding:'เชื่อม',grinding:'เจียร',qc:'ตรวจคุณภาพ',rework:'งานแก้และตรวจซ้ำ',packing:'แพ็กสินค้า',delivery:'เตรียมส่งมอบ',assistant:'งานที่ต้องติดตาม',tasks:'งานปรับปรุง',vision:'Vision · นับรู / เทียบภาพ',simulation:'จำลองแผนผลิต',master:'รหัสกระบวนการ',data:'ตรวจข้อมูลและส่งออก',integration:'สถานะการเชื่อมต่อ',settings:'บัญชีและการแสดงผล'};
const areaIds=['cutting','bending','spot','welding','grinding','packing'];
const stages={engineering:['POS','PMIXS'],cutting:['PMIXF','CUS'],bending:['CUF','BNS'],spot:['BNF'],welding:['BNF','WES'],grinding:['WEF','GRS'],qc:['GRF','QCS'],packing:['QCF','PKS'],delivery:['PKF']};
const labels={ack:'รับทราบ',start:'เริ่มงาน',pause:'พักงาน',finish:'จบขั้นตอน',pass:'ผ่าน QC',fail:'ไม่ผ่าน · NG',hold:'รอตัดสิน',repair:'ส่งแก้แล้ว',recheck:'รอตรวจซ้ำ',receive:'รับเข้า',issue:'เบิกออก',request:'ขอซื้อ',ordered:'สั่งซื้อแล้ว',received:'รับของแล้ว',review:'กำลังตรวจแบบ',approved:'ตรวจแบบผ่าน',revise:'ขอแก้แบบ',prepare:'เตรียมส่ง',ready:'พร้อมส่ง',delay:'เลื่อนส่ง',todo:'เปิดปัญหา',doing:'กำลังแก้ไข',done:'ปิดปัญหา',match:'ภาพตรงกัน',different:'พบจุดต่าง',unsure:'ต้องตรวจเพิ่ม'};
const flows={engineering:['review','approved','revise'],stock:['receive','issue'],purchasing:['request','ordered','received'],delivery:['prepare','ready','delay'],tasks:['todo','doing','done'],vision:['match','different','unsure']};
areaIds.forEach(a=>flows[a]=['start','finish']);
const checklists={cutting:['ตรวจแบบและวัสดุ','ตรวจขนาด รู และแนวตัด'],bending:['ตรวจด้านพับ','ตรวจระยะและมุมพับ'],spot:['ตรวจขนาดนอตกับแบบ','ตรวจตำแหน่งและจำนวนนอต'],welding:['ตรวจชิ้นส่วนและตำแหน่ง','ตรวจแนวเชื่อม'],grinding:['ตรวจคมและครีบ','ตรวจผิวงานและรอยเจียร'],qc:['ขนาดและทิศทางตรงแบบ','รู เกลียว และนอตครบตามแบบ','ชิ้นส่วนและแนวเชื่อมถูกต้อง','ผิวงานไม่มีตำหนิที่เกินเกณฑ์'],packing:['ป้ายและรหัสตรงใบงาน','จำนวนและบรรจุภัณฑ์ครบ'],delivery:['ตรวจจำนวนและเอกสารส่งมอบ']};
const requiredNotes=['fail','hold','repair','pause','request','revise','todo','delay','different','unsure'];
const needsQty=['pass','fail','receive','issue','finish'];
const e=esc,btnH=(caption,key,arg='',primary=false)=>'<button type="button" class="btn '+(primary?'':'secondary')+'" data-fh="'+key+'" data-arg="'+e(arg)+'">'+e(caption)+'</button>';
const chip=(s,c='')=>'<span class="chip '+c+'">'+e(s)+'</span>',fmt=v=>v?e(due(v)):'—';
const mood=k=>['fail','different','delay','revise'].includes(k)?'risk':['hold','pause','repair','recheck','unsure','todo'].includes(k)?'warn':['pass','finish','ready','done','match','approved','received'].includes(k)?'ok':'';
const sub=s=>'<small>'+e(s)+'</small>',box=(h,b)=>'<section class="box"><h2 class="paneltitle">'+e(h)+'</h2>'+b+'</section>';
const item=(r)=>'<div class="part">'+(imageNameFor(r)?jobThumb(r):'<span class="job-thumb"></span>')+'<div><button type="button" data-open="'+e(r.order_no)+'">'+e(r.order_no)+'</button><span class="name" title="'+e(r.name)+'">'+e(r.name||r.material||'—')+'</span>'+sub('PO '+(r.po||'—')+' · '+(r.drawing||'ไม่มีเลขแบบ'))+'</div></div>';
let events=[],byJob=new Map(),cursor=0,epoch=0,pending=null,ready=false,problem=false,synced='',scope='',query='',mode='',page=0,limit=12,sortBy='due',picked='',preview='',savingEvent=false,visible=[],items=[],currentForm=null;
const log=j=>byJob.get(j)||[], last=(j,a)=>log(j).find(x=>x.area===a), state=(j,a)=>last(j,a)?.action||'', quality=j=>state(j,'qc'), blocked=j=>['hold','fail','repair','recheck'].includes(quality(j)), balance=j=>log(j).reduce((b,x)=>b+(x.area==='stock'?(x.action==='receive'?x.qty:-x.qty):0),0);
const current=()=>!!titles[view]&&!!snapshot&&!!session;
function cutEvent(id){return previewMode?.cutInfo?.get(id)||last(id,'cutting')}
function close(){if(preview)URL.revokeObjectURL(preview);preview='';currentForm=null;const d=$('floorDialog');if(d){d.close();d.replaceChildren()}}
function reset(){epoch++;close();events=[];cursor=0;byJob.clear();pending=null;ready=problem=savingEvent=false;synced=scope=query=picked=mode='';items=[];visible=[];limit=12;sortBy='due'}
function sync(){
 if(pending)return pending;
 const id=epoch;
 pending=(async()=>{
 try{
  let rows,rowsChanged=false;
  do{
   rows=await rpc('sm_lab_floor',{p_data:{after:cursor}});
   if(epoch!==id)return false;
   if(!Array.isArray(rows))throw Error('BAD_RESPONSE');
   for(const r of rows){if(r.seq<=cursor)continue;rowsChanged=true;cursor=r.seq;events.push(r);if(!byJob.has(r.job))byJob.set(r.job,[]);byJob.get(r.job).unshift(r)}
  }while(rows.length===500);
  if(planBoard&&rowsChanged)planBoard.source=null;
  ready=true;problem=false;synced=new Date().toLocaleTimeString('th-TH',{timeZone:'Asia/Bangkok'});return true;
 }catch{if(epoch===id)problem=true;return false}
 finally{if(epoch===id)pending=null}
 })();return pending;
}
async function render(floorSynced=false){
 if(!current())return;
 if(!previewMode&&(published?.order.size||['welding','spot'].includes(view)))smCapacity.warmRoute();
 if(scope!==view){scope=view;page=0;query='';mode=view==='rework'?'blocked':['assistant','tasks'].includes(view)?'attention':stages[view]?.length?'queue':'all'}
 const pageId=view;
 if(!ready||!$('content').querySelector('.fh')||$('content').dataset.fhView!==view)$('content').innerHTML='<div class="fh"><div class="box" role="status">กำลังโหลดบันทึกหน้างาน…</div></div>';
 $('content').dataset.fhView=view;
 if(floorSynced!==true)await sync();
 if(current()&&view===pageId)paint();
}
function prefKey(){return 'smFloorView:'+session?.user?.id}
function prefs(){
 if(!session?.user?.id)return;
 try{const p=JSON.parse(localStorage.getItem(prefKey())||localStorage.getItem('smFloorView')||'{}');if([8,12,24,48].includes(p.limit))limit=p.limit;if(['due','qty','latest'].includes(p.sort))sortBy=p.sort}catch{}}
function tile(title,value,desc,action,arg,active=false){const tag=action?'button':'div';return '<'+tag+' class="tile '+(active?'selected':'')+'" '+(action?'type="button" data-fh="'+action+'" data-arg="'+e(arg)+'"':'')+'>'+(action?glyph('arrow'):'')+'<b>'+e(title)+'</b><strong>'+e(value)+'</strong>'+sub(desc)+'</'+tag+'>'}
const cardGrid=body=>'<div class="grid">'+body+'</div>';
const units=arr=>arr.reduce((sum,i)=>sum+Number(i.row.remaining||0),0);
// Business actions remain separate from the source scan and from quality decisions.
const lanes={engineering:[20,25],cutting:[30,35],bending:[40,45],spot:[null,null],welding:[50,55],grinding:[60,65],qc:[70,75],packing:[80,85],delivery:[null,null]};
function isSpot(r){
 const m=r&&movement(r);
 if(m?.partial)return m.area==='spot';
 if(m?.area==='spot')return m.action!=='finish';
 return !!(r&&status(r)[0]==='BNF'&&(previewMode?r.previewSpot:smCapacity.needsSpot(r)));
}
const stepArea=a=>a==='qc'?'qc_step':a;
const complete=k=>k==='finish'||k==='pass';
function movement(r){
 const x=log(r.order_no).find(v=>['start','finish','pass','pause'].includes(v.action)&&(lanes[v.area]||v.area==='qc_step'));
 if(!x||r.conflict||!Number.isFinite(Date.parse(x.recorded_at))||(r.last_scan&&!(Date.parse(x.recorded_at)>Date.parse(r.last_scan))))return null;
 const a=x.area==='qc_step'?'qc':x.area;
 const partial=complete(x.action)&&Number(x.qty)!==Number(r.remaining);
 let process=partial?null:lanes[a][Number(complete(x.action))];
 // Spot and Delivery have no Workflag code. Keep the last confirmed coded step.
 if(!process){
  for(const v of log(r.order_no)){
   if(v===x||!['start','finish','pass','pause'].includes(v.action))continue;
   if(r.last_scan&&!(Date.parse(v.recorded_at)>Date.parse(r.last_scan)))break;
   if(complete(v.action)&&Number(v.qty)!==Number(r.remaining))continue;
   process=lanes[v.area==='qc_step'?'qc':v.area]?.[Number(complete(v.action))];
   if(process)break;
  }
 }
 return {area:a,action:x.action,partial,process,event:x};
}
function phase(r,a){
 const m=movement(r),pair=lanes[a];
 if(m?.area===a)return m.partial?'partial':complete(m.action)?'finish':m.action;
 const raw=scanStatus(r)[0];
 if(!m&&pair[0]&&raw===PROCESS[pair[0]][0])return 'start';
 if(pair[1]&&status(r)[0]===PROCESS[pair[1]][0])return 'finish';
 if(pair[1]&&SM_MONTH_RANK[status(r)[0]]>=SM_MONTH_RANK[PROCESS[pair[1]][0]])return 'finish';
 const ack=last(r.order_no,stepArea(a));
 const since=m?.event.recorded_at||r.last_scan;
 return ack?.action==='ack'&&(!since||Date.parse(ack.recorded_at)>=Date.parse(since))?'ack':'wait';
}
function buttons(r,a){
 if(!r||!lanes[a]||!(Number(r.remaining)>0)||text(r.source_status).toUpperCase()==='DONE')return '';
 const p=phase(r,a),done=p==='finish',active=p==='start';
 const button=(k,l,off)=>'<button type="button" data-handoff="'+k+'" data-lane="'+a+'" data-order="'+e(r.order_no)+'"'+(previewMode||off||problem?' disabled':'')+'>'+l+'</button>';
 return '<div class="fhSteps" data-phase="'+p+'">'+button('ack',p==='ack'||active||done?'✓ รับทราบ':'รับทราบ',!['wait'].includes(p))+button('start',active?'กำลังทำ':'เริ่มงาน',active||done)+button('finish',done?'✓ เสร็จ':'เสร็จ',done)+(p==='partial'?'<small>จบบางส่วน · ตรวจจำนวน</small>':'')+'</div>';
}
function repaint(){
 if(current())paint();else if(view==='pmix')renderPMIX();else if(view==='flow'&&!sfDoc)renderShop();
}
async function handoff(b){
 const {lane:a,order:j,handoff:k}=b.dataset,r=jobFor(j);
 if(!lanes[a]||previewMode||savingEvent||problem||!session||!r||b.disabled||!(Number(r.remaining)>0))return;
 if(view!==a&&!(view==='pmix'&&a==='engineering')&&view!=='flow')return;
 const phaseNow=phase(r,a);
 if(phaseNow==='finish'||(k==='ack'&&phaseNow!=='wait')||(k==='start'&&phaseNow==='start'))return;
 if(a==='packing'&&k==='start'&&quality(j)!=='pass'){showToast('ต้องมีผลผ่าน QC ใน SM LAB ก่อน',true);return}
 if(k==='finish'){job(j,false,a,true);return}
 if(!['ack','start'].includes(k))return;
 const id=epoch,rev=log(j)[0]?.seq||0;
 if(b.isConnected===false)return;
 const caption=b.textContent;
 savingEvent=true;b.disabled=true;
 b.textContent='บันทึก…';
 b.setAttribute?.('aria-busy','true');
 try{
  const result=await rpc('sm_lab_floor',{p_data:{token:crypto.randomUUID(),job:j,area:stepArea(a),action:k,qty:0,note:'',revision:rev}});
  if(id!==epoch)return;
  if(!result?.seq||result.job!==j)throw Error('BAD_RESPONSE');
  const ok=await sync();if(id!==epoch)return;
  repaint();showToast(ok?'✓ '+labels[k]+'แล้ว · '+j:'บันทึกแล้ว กรุณาซิงก์อีกครั้ง',!ok);
 }catch(err){
  if(id!==epoch)return;
  const recovered=await sync();if(id!==epoch)return;
  if(recovered&&phase(r,a)===k){repaint();showToast('✓ '+labels[k]+'แล้ว · '+j);return}
  repaint();showToast(err.message==='STALE_JOB'?'มีข้อมูลใหม่ ตรวจสถานะอีกครั้ง':uiError(err),true);
 }finally{
  if(id===epoch){
   savingEvent=false;b.disabled=false;b.textContent=caption;
   b.removeAttribute?.('aria-busy');
  }
 }
}

function matches(i,m){
 const r=i.row,j=r.order_no,a=state(j,view==='rework'?'qc':view);
 switch(m){
 case 'queue':{
  const move=movement(r);
  if(blocked(j)&&view==='packing')return false;
  if(blocked(j)&&view==='qc')return true;
  if(view==='spot')return isSpot(r);
  if(view==='welding'&&isSpot(r))return false;
  if(move){
   if(move.partial)return move.area===view;
   if(move.area==='delivery')return view==='delivery'&&move.action!=='finish';
   if(move.area==='spot')return view===(move.action==='finish'?'welding':'spot');
   if(move.area==='qc'&&move.action==='pass')return view==='packing'&&!blocked(j);
   if(move.area===view)return !complete(move.action);
   return (stages[view]||[]).includes(status(r)[0])&&!(view==='packing'&&blocked(j));
  }
  if(r.last_scan&&lanes[view]&&PROCESS[r.last_process]&&!r.conflict&&!(view==='qc'&&blocked(j))){
   return (stages[view]||[]).includes(i.process)&&!(view==='packing'&&blocked(j));
  }
  if(view==='cutting'||view==='bending'){
   const decision=cutDecision(r,cutEvent(j));
   if(decision){
    if(view==='cutting')return decision.action==='review'||['PMIXF','CUS'].includes(decision.code);
    if(decision.action==='review')return false;
    if(decision.action!=='scan')return decision.action==='finish'&&a!=='finish';
   }
   if(view==='cutting'&&cutEvent(j)&&!decision)return (stages.cutting.includes(i.process)||i.conflict);
  }
  if(a==='finish'||(view==='qc'&&quality(j)==='pass')||(view==='delivery'&&a==='ready'))return false;
  if(view==='packing'&&blocked(j))return false;
  if(view==='packing'&&quality(j)==='pass'&&i.process!=='PKF')return true;
  return (stages[view]||[]).includes(i.process)||['start','pause','prepare','delay'].includes(a)||(view==='qc'&&quality(j)==='recheck');
 }
 case 'blocked':return blocked(j);
 case 'attention':return view==='tasks'?['todo','doing'].includes(state(j,'tasks')):i.overdue||i.stalled||i.conflict||blocked(j)||['todo','doing'].includes(state(j,'tasks'));
 case 'late':return i.overdue;
 case 'soon':return r.due&&r.due>=today()&&r.due<=deadline(3);
 case 'idle':return i.stalled;
 case 'missing':return i.conflict||!r.drawing||!r.due||!r.name||i.process==='ไม่ทราบ';
 case 'logged':return !!log(j).length;
 case 'stocked':return balance(j)>0;
 case 'all':return true;
 default:return m.startsWith('code:')?i.process===m.slice(5):a===m;
 }}
function badgeQC(j){const k=quality(j);return k?chip(labels[k],mood(k)):''}
const stationNames={engineering:'PMIX',cutting:'ตัด',bending:'พับ',spot:'Spot',welding:'เชื่อม',grinding:'เจียร',qc:'QC',packing:'แพ็ก',delivery:'จัดส่ง'};
function locationText(r){
 if(!r)return 'ไม่พบใบงานล่าสุด';
 if(r.has_invoice===true)return 'มี Invoice แล้ว';
 const id=r.order_no,m=movement(r),code=status(r)[0];
 const sharedState=previewMode?.tracking?.find(x=>x.id===id);if(sharedState)return sharedState.state;
 if(r.conflict)return 'ข้อมูลสแกนขัดกัน';
 if(blocked(id))return 'ติด QC · '+labels[quality(id)];
 if(m?.partial)return stationNames[m.area]+' · จบบางส่วน '+num(m.event.qty)+'/'+num(r.remaining);
 if(m?.area==='delivery'&&complete(m.action))return 'ส่งแล้ว · รอ Invoice';
 if(r.source_status==='DONE'||Number(r.remaining)<=0)return 'ไม่มียอดค้าง · ตรวจ Invoice';
 if(['WST','WVD'].includes(code))return status(r)[1];
 const a=m?.area==='delivery'?'delivery':m?.area==='spot'?(complete(m.action)?'welding':'spot'):code==='BNF'?(isSpot(r)?'spot':'welding'):Object.keys(stages).find(k=>stages[k].includes(code));
 if(!a)return 'ตรวจสถานะ';
 const p=phase(r,a);
 const prefix=['doing','todo'].includes(state(id,'tasks'))?'มีปัญหา · ':'';
 const name=stationNames[a],step=['PMIX','Spot','QC'].includes(name)?' '+name:name;
 return prefix+(p==='ack'?name+' รับทราบแล้ว':p==='start'?'กำลัง'+step:p==='pause'?name+' · รอตรวจ':'รอ'+step);
}
function planSummary(){
 if(previewMode)return previewMode.tracking||[];
 if(!published)return [];
 const lookup=new Map(jobs().map(r=>[r.order_no,r]));
 return [...published.order.values()].filter(x=>x.day).sort((a,b)=>rankJobs(a.id,b.id)).map(x=>{
  const r=lookup.get(x.id);
  return {id:x.id,day:x.day,name:r?.name||'',state:locationText(r)};
 });
}
function tracker(){
 if(!lanes[view])return '';
 const warning=planOffline?'<p role="alert">ตรวจแผนล่าสุดไม่ได้ · ใช้ข้อมูลเดิม</p>':'';
 const data=planSummary();
 if(!data.length)return warning;
 const selected=data.filter(x=>!query||norm(x.id+' '+x.name).includes(norm(query)));
 return warning+'<details class="planTracker" id="planTracker" '+($('planTracker')?.open?'open':'')+'><summary>งานตามแผน · '+num(selected.length)+' ใบ</summary><div>'+selected.map(x=>'<div><span>'+esc(planLabel(x.day))+'</span><span><b>'+e(x.id)+'</b><small>'+e(x.name)+'</small></span><strong>'+e(x.state)+'</strong></div>').join('')+'</div></details>';
}
function row(i){
 const r=i.row,j=r.order_no,a=view==='rework'?'qc':view,s=last(j,a),qc=quality(j),act=flows[a]||a==='qc';
 const reasons=[i.conflict?'สแกนขัดกัน':'',i.overdue?'เลยกำหนด':'',i.stalled?(r.last_scan?'ไม่ขยับเกิน 2 วัน':'ไม่มีสแกน'):'',!r.drawing?'ไม่มีเลขแบบ':'',!r.due?'ไม่มีวันส่ง':'',!r.name?'ไม่มีชื่องาน':'',i.process==='ไม่ทราบ'?'ตรวจขั้นตอน':'',state(j,'tasks')==='todo'?'ปัญหาเปิดอยู่':''].filter(Boolean);
 const stale=(lanes[a]&&s&&Date.parse(r.last_scan)>Date.parse(s.recorded_at))||(a==='cutting'&&!!s&&['scan','review',undefined].includes(cutDecision(r,s)?.action))||(a==='delivery'&&s?.action==='ready'||a==='packing'&&s?.action==='finish')&&blocked(j);
 const cut=['cutting','bending'].includes(a)&&(!movement(r)||movement(r).area==='cutting')?cutDecision(r,cutEvent(j)):null;
 const info=(onBoard(j)?chip('ตามแผน · '+locationText(r),'ok')+' ':'')+chip(cut?.label||i.process,i.conflict||cut?.action==='review'?'risk':'')+' '+(a==='stock'?chip('คงคลัง '+num(balance(j))+' ชิ้น','ok'):'')+' '+badgeQC(j)+(s&&!stale&&a!=='qc'?' '+chip(labels[s.action],mood(s.action)):'')+sub('ค้าง '+num(r.remaining)+' ชิ้น')+((view==='assistant'||view==='data')?sub(reasons.join(' · ')):'');
 return '<article class="job '+smJobSignalClass(i)+'">'+item(r)+'<div>'+info+pmixShortcut(j)+(view==='tasks'&&s?.note?'<p style="overflow-wrap:anywhere">'+e(s.note)+(s.qty?' · '+num(s.qty)+' ชิ้น':'')+'</p>':'')+'</div><div><b style="color:'+(i.overdue?'#a72d36':'inherit')+'">Sodick '+fmt(r.due)+'</b>'+sub('SMT '+(smWorkSmt(r)?due(smWorkSmt(r)):'—'))+(s&&!stale?sub(labels[s.action]+' · '+clock(s.recorded_at)):'')+'</div>'+(view==='vision'?'<div class="holeButtons">'+holeButton(j):'')+btnH(act?(view==='vision'?'เทียบภาพ':view==='rework'?'ติดตามแก้':view==='qc'?'ตรวจงาน':areaIds.includes(view)?'รายละเอียดงาน':'เปิดบันทึก'):'ดูประวัติ','job',j,false)+(view==='vision'?'</div>':'')+buttons(r,view)+'</article>';
}
function filters(){
 let modes=[['all','ทั้งหมด'],['late','เลยกำหนด'],['soon','ส่งใน 3 วัน'],['idle','ไม่มีสแกน / ไม่ขยับ'],['blocked','ติด QC / งานแก้'],['logged','มีประวัติหน้างาน'],['missing','ข้อมูลไม่ครบ']];
 if(stages[view]?.length)modes.unshift(['queue','คิวแนะนำ']);
 if(view==='assistant'||view==='tasks')modes.unshift(['attention',view==='tasks'?'ปัญหาที่เปิดอยู่':'ต้องติดตาม']);
 if(view==='stock')modes.unshift(['stocked','มียอดคงคลัง']);
 for(const k of flows[view]||(['qc','rework'].includes(view)?['pass','fail','hold','repair','recheck']:[]))modes.push([k,labels[k]]);
 if(view==='orders')for(const k of [...new Set(items.map(i=>i.process))])modes.push(['code:'+k,k]);
 if(mode.startsWith('code:')&&!modes.some(o=>o[0]===mode))modes.push([mode,mode.slice(5)]);
 if(!modes.some(o=>o[0]===mode))mode='all';
 const compact=lanes[view]&&matchMedia('(max-width:760px)').matches;
 const controls='<div class="filters box"><label>ค้นหาใบงาน<input id="fhSearch" type="search" placeholder="เลขงาน, PO, ชื่อ, Drawing" value="'+e(query)+'"></label><label>แสดง<select id="fhMode">'+options(modes,mode)+'</select></label><label>เรียงตาม<select id="fhSort">'+options([['due','กำหนดส่ง'],['qty','จำนวนค้าง'],['latest','สแกนล่าสุด']],sortBy)+'</select></label>'+btnH('ล้างตัวกรอง','clear')+'</div>';
 return (compact?'<details class="queueSearch" '+(query||mode!=='queue'||$('queueSearch')?.open?'open':'')+' id="queueSearch"><summary>ค้นหา / ตัวกรอง</summary>'+controls+'</details>':controls)+'<section class="sheet" id="fhList"></section>';
}
function list(){
 const host=$('fhList');if(!host)return;
 visible=items.filter(i=>matches(i,mode)&&searchMatch(i.row,query)).sort((x,y)=>(mode==='queue'?rankJobs(x.row.order_no,y.row.order_no):0)||(sortBy==='qty'?y.row.remaining-x.row.remaining:sortBy==='latest'?text(y.row.last_scan).localeCompare(text(x.row.last_scan)):(x.row.due||'9999').localeCompare(y.row.due||'9999')));
 const pages=Math.max(1,Math.ceil(visible.length/limit));page=Math.min(pages-1,Math.max(0,page));
 const trackScroll=$('planTracker')?.querySelector('div')?.scrollTop||0;
 host.innerHTML=tracker()+deliveryInfo(visible.map(i=>i.row),'วันส่งในรายการ')+'<div class="bar pad"><b>'+num(visible.length)+' ใบงาน · ค้าง '+num(units(visible))+' ชิ้น</b>'+(visible.length?btnH('ส่งออก CSV','csv'):'')+'</div>'+(visible.length?visible.slice(page*limit,page*limit+limit).map(row).join(''):'<p class="empty">ไม่พบใบงานตามตัวกรองนี้</p>'+(mode!=='all'||query?'<div class="pad">'+btnH('ดูใบงานทั้งหมด','clear')+'</div>':''))+'<div class="bar pad">'+(page?btnH('ก่อนหน้า','prev'):'<span></span>')+'หน้า '+(page+1)+' / '+pages+(page+1<pages?btnH('ถัดไป','next'):'<span></span>')+'</div>';
 const panel=$('planTracker')?.querySelector('div');if(panel)panel.scrollTop=trackScroll;
 watchJobThumbs(host,true);
}
function entry(x,showJob=false){return '<div class="entry"><div class="bar"><b>'+(showJob?e(x.job)+' · ':'')+e(x.area==='qc_step'?'QC':titles[x.area])+'</b>'+sub(clock(x.recorded_at))+'</div>'+chip(labels[x.action],mood(x.action))+(x.qty?' '+num(x.qty)+' ชิ้น':'')+(x.note?'<p>'+e(x.note)+'</p>':'')+'</div>'}
const empty='<p class="empty">ยังไม่มีรายการ</p>';
function dashboard(){
 const groups=DEPTS.slice(1).map(d=>[d,items.filter(i=>status(i.row)[2]===d)]).filter(x=>x[1].length).sort((a,b)=>b[1].length-a[1].length);
 return cardGrid([['งานค้าง','all','ใบงาน'],['เลยกำหนด','late','ใบงาน'],['ส่งภายใน 3 วัน','soon','รวมวันนี้'],['ติด QC','blocked','รอแก้ / ตรวจซ้ำ']].map(([h,m,d])=>tile(h,num(items.filter(i=>matches(i,m)).length),d,'orders',m)).join(''))+
 '<div class="split">'+box('งานค้างตามแผนก · ขั้นตอนล่าสุด',groups.map(([d,arr])=>'<button type="button" class="entry deptLink" data-dept="'+e(d)+'"><span class="dept-head"><b>'+e(d)+'</b><span class="dept-count">'+num(arr.length)+' ใบงาน · '+num(units(arr))+' ชิ้น ›</span></span><span class="dept-meter"><i style="width:'+100*arr.length/groups[0][1].length+'%"></i></span></button>').join('')||empty)+box('บันทึกหน้างานล่าสุด',events.slice(-6).reverse().map(x=>entry(x,true)).join('')||empty)+'</div><div class="line">'+btnH('ปัญหาที่เปิดอยู่ · '+num(items.filter(i=>['todo','doing'].includes(state(i.row.order_no,'tasks'))).length),'go','tasks')+btnH('งานที่ต้องติดตาม','go','assistant')+btnH('งานแก้','go','rework')+btnH('เตรียมส่ง','go','delivery')+'</div>';
}
function calculator(){
 const sim=view==='simulation';
 const input=(key,label,v,min=1,max=1000000,step=1)=>'<label>'+label+'<input type="number" name="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" required value="'+v+'"></label>';
 return box(sim?'เปรียบเทียบแผนปกติกับเปิด OT':'ประเมินกำลังผลิตต่อวัน','<form id="fhCalc"><div class="grid"><label>แผนกตามสถานะล่าสุด<select name="dept">'+options(DEPTS.map(d=>[d,d]),'ทั้งหมด')+'</select></label>'+input('people','คนหรือเครื่องที่ทำพร้อมกัน',1,1,10000)+input('hours','ชั่วโมงผลิตสุทธิต่อวัน',8,.25,24,.25)+input('mins','นาทีต่อชิ้นต่อคนหรือเครื่อง',10,.01,100000,.01)+(sim?input('ot','OT ต่อวัน (ชั่วโมง)',2,0,24,.25)+input('days','วันทำงานที่เหลือ',5,1,3650):'')+'</div><p class="sub" style="margin:12px 0">ใช้จำนวนชิ้นค้างของแผนกที่เลือกและสมมติว่าทุกชิ้นใช้เวลาเท่ากัน ปรับค่าตัวอย่างก่อนใช้งาน</p><button class="btn">คำนวณใหม่</button></form>')+'<div id="fhResult" aria-live="polite"></div>';
}
function calc(){
 const f=$('fhCalc');if(!f)return;
 const d=Object.fromEntries(new FormData(f)),work=items.filter(i=>d.dept==='ทั้งหมด'||status(i.row)[2]===d.dept),total=units(work);
 const ot=Number(d.ot||0),h=Number(d.hours),days=Number(d.days||1);
 if(!f.checkValidity()||h+ot>24){$('fhResult').textContent='ตรวจค่าที่กรอก ชั่วโมงรวม OT ต้องไม่เกิน 24 ชั่วโมง';return}
 const result=(l,hours)=>{const rate=Math.floor(d.people*hours*60/d.mins);return box(l,cardGrid(tile('กำลังผลิต / วัน',num(rate),'ชิ้น')+tile('จำนวนวันที่ต้องใช้',rate?num(Math.ceil(total/rate)):'—','วันทำงาน')+tile('คาดว่าค้างอีก',num(Math.max(0,total-rate*days)),'ชิ้น หลัง '+days+' วัน')))};
 $('fhResult').innerHTML=deliveryInfo(work.map(i=>i.row))+'<p class="pad"><b>'+e(d.dept)+' · '+num(work.length)+' ใบงาน · '+num(total)+' ชิ้น</b></p>'+result('เวลาปกติ',h)+(d.ot?'<br>'+result('รวม OT',h+ot):'');
}
function special(){
 if(view==='dashboard')return '<div class="fast">'+[['scan','สแกนงาน'],['production','ค้นหาใบงาน'],['qc','ตรวจคุณภาพ'],['planning','วางแผน']].map(([id,label],i)=>'<button class="btn '+(i?'secondary':'')+'" type="button" data-nav="'+id+'">'+glyph(id)+label+'</button>').join('')+'</div>'+dashboard();
 if(view==='simulation')return calculator();
 if(view==='settings')return box('บัญชีที่เข้าสู่ระบบ','<b>'+e(session.user?.email||'บัญชีทดลอง SM LAB')+'</b>'+sub('สิทธิ์ทดลองใช้ SM LAB · เปลี่ยนบัญชีด้วยปุ่มออกจากระบบ'))+box('การแสดงผลในเครื่องนี้','<form id="fhPrefs" class="filters"><label>จำนวนงานต่อหน้า<select name="limit">'+options([8,12,24,48].map(x=>[String(x),x+' ใบงาน']),String(limit))+'</select></label><label>เรียงเริ่มต้น<select name="sort">'+options([['due','กำหนดส่ง'],['qty','จำนวนค้าง'],['latest','สแกนล่าสุด']],sortBy)+'</select></label><button class="btn">บันทึก</button></form>');
 if(view==='integration')return cardGrid(tile('POonline',num(jobs().length),'ใบงานจาก Supabase','go','orders')+tile('Workflag และสแกนทดลอง',num(jobs().filter(x=>x.last_scan).length),'ใบงานที่มีเวลาสแกน','go','production')+tile('รูปที่จับคู่ได้',num(jobs().filter(imageNameFor).length),'ใบงานที่มีรูปอ้างอิง','go','vision')+tile('บันทึกหน้างาน',num(events.length),'รายการใน SM LAB','go','data'))+box('การนำเข้าล่าสุด',e(clock(snapshot.source?.completed_at))+sub('โหลดข้อมูลล่าสุดจะอ่านจาก Supabase เท่านั้น ไม่ได้สั่งดึงไฟล์ใหม่จากไดรฟ์ Y')+'<br>'+btnH('โหลดข้อมูลล่าสุด','refresh','',true));
 if(view==='master')return cardGrid(Object.entries(PROCESS).map(([id,[code,name,dept]])=>tile(code+' · '+name,num(items.filter(i=>i.process===code).length),'รหัส '+id+' · '+dept+' · ใบงานค้าง','orders','code:'+code)).join(''));
 return '';
}
const hints={stock:'ยอดรับ–เบิกนับเป็นชิ้นต่อใบงาน เริ่มจากศูนย์ใน SM LAB แยกจากยอดค้างผลิต',purchasing:'ติดตามคำขอซื้อสำหรับใบงานนี้ ระบุวัสดุและหน่วยในหมายเหตุ ไม่มีการส่งคำสั่งซื้อออกไป',delivery:'ติดตามความพร้อมส่งเท่านั้น วัน Sodick และ SMT อ่านจากข้อมูลเดิม',tasks:'เปิดปัญหา ระบุผู้รับผิดชอบและติดตามการแก้ไขต่อใบงาน',vision:'นับรูกลมจากภาพบนเครื่องได้โดยไม่บันทึกยอด หรือเลือกเทียบภาพเพื่อบันทึกผลตามเดิม',qc:'บันทึกผลระดับใบงานใน SM LAB ถ้า NG ให้ส่งแก้และขอตรวจซ้ำก่อนกดผ่าน',rework:'ติดตามงานที่ไม่ผ่านหรือรอตัดสินจากผล QC ใน SM LAB',spot:'ค้นหาใบงานที่ต้องเชื่อมนอต ขั้นตอนนี้ยังไม่มีรหัสเฉพาะใน Workflag',assistant:'เรียงงานที่เลยกำหนด ไม่เคลื่อนไหว สแกนขัดกัน ติด QC หรือมีปัญหาเปิดอยู่',data:'ตรวจรายการผิดปกติและส่งออกเฉพาะข้อมูลที่เลือก',engineering:'บันทึกผลการตรวจเอกสาร ระบุเลขที่แบบและรุ่นแก้ไขในหมายเหตุ',orders:'ใบงานค้างอ้างอิงจากข้อมูลนำเข้าล่าสุด'};
function paint(){
 if(!current())return;
 items=smMonitorItems(jobs());
 const host=$('content');
 const top='<div class="bar"><div class="line">'+chip(problem?'เชื่อมต่อไม่ได้ · งดบันทึก':'บันทึกหน้างาน · '+synced,problem?'risk':'ok')+sub('SM LAB · แยกจาก Workflag')+'</div>'+btnH('ซิงก์บันทึก','sync')+'</div>';
 if(!ready){host.innerHTML=(view==='dashboard'?'<div id="smDashboardFactory"></div>':'')+'<div class="fh">'+top+'<p>โหลดบันทึกหน้างานไม่ได้ กรุณาลองซิงก์อีกครั้ง</p></div>';if(view==='dashboard')sfFactory($('smDashboardFactory'));return}
 let html=special();
 if(['master','integration'].includes(view))html=deliveryInfo(view==='master'?items.map(i=>i.row):jobs())+html;
 if(!html){
  let summary='';
  if(view==='tasks')summary=cardGrid(tile('ปัญหาที่เปิดอยู่',num(items.filter(i=>matches(i,'attention')).length),'ใบงาน · กดเพื่อกรอง','mode','attention',mode==='attention')+tile('กำลังแก้ไข',num(items.filter(i=>matches(i,'doing')).length),'ใบงาน','mode','doing',mode==='doing'));
  if(view==='data')summary=cardGrid(tile('ข้อมูลไม่ครบ / ขัดกัน',num(items.filter(i=>matches(i,'missing')).length),'ใบงาน','mode','missing')+tile('ยังไม่มีเวลาสแกน',num(items.filter(i=>!i.row.last_scan).length),'จากใบงานค้าง')+tile('ประวัติหน้างาน',num(events.length),'ดาวน์โหลด CSV','history'));
  if(['qc','rework'].includes(view))summary=cardGrid([['pass','ผ่าน QC'],['fail','ไม่ผ่าน'],['repair','ส่งแก้'],['recheck','รอตรวจซ้ำ'],['hold','รอตัดสิน']].map(([k,h])=>tile(h,num(items.filter(i=>quality(i.row.order_no)===k).length),'ใบงาน','mode',k,k===mode)).join(''));
  if(view==='stock')summary=cardGrid(tile('ชิ้นงานคงคลัง',num(items.reduce((v,i)=>v+balance(i.row.order_no),0)),'ชิ้น · เฉพาะใบงานค้าง','mode','stocked')+tile('ประวัติรับ–เบิก',num(events.filter(x=>x.area==='stock').length),'ดาวน์โหลด CSV','history'));
  html=summary+'<details class="help"><summary>วิธีใช้หน้านี้</summary><div class="sub">'+e(hints[view]||'บันทึกความคืบหน้าใน SM LAB แยกจากขั้นตอนสแกนเดิม')+(stages[view]?.length?' · คิวแนะนำอิงขั้นตอนล่าสุดและบันทึกหน้างาน เลือก “ทั้งหมด” เพื่อค้นหาใบงานอื่น':'')+'</div></details>'+filters();
 }
 const wasOpen=$('planTracker')?.open&&host.dataset.fhView===view;
 host.innerHTML=(view==='dashboard'?'<div id="smDashboardFactory"></div>':'')+'<div class="fh">'+(['engineering','cutting','bending','spot','welding','grinding','packing','delivery','qc'].includes(view)?'<div class="sf-bar"><button class="btn secondary" data-sf-structure>โครงงาน / เอกสาร</button><button class="btn secondary" data-sf-queue>คิวงานผลิต</button></div>':'')+(problem?top:'')+html+(problem?'':'<div class="syncFooter">'+top+'</div>')+'</div>';if(view==='dashboard')sfFactory($('smDashboardFactory'));list();if(wasOpen&&$('planTracker'))$('planTracker').open=true;calc();
}
function download(history=false){
 const csvCell=x=>{let s=String(x??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const rows=history?[['วันเวลา (UTC)','ใบงาน','หัวข้อ','ผล','ชิ้น','หมายเหตุ'],...events.filter(x=>view!=='stock'||x.area==='stock').map(x=>[x.recorded_at,x.job,(x.area==='qc_step'?'QC':titles[x.area]),labels[x.action],x.qty,x.note])]:
 [['ใบงาน','PO','ชื่องาน','รหัสชิ้นงาน','แบบ','ค้าง','Sodick','SMT','ขั้นตอน','QC ใน SM LAB','คงคลังใน SM LAB','สถานะในหน้านี้'],...visible.map(i=>{const r=i.row,j=r.order_no;return [j,r.po,r.name,r.material,r.drawing,r.remaining,r.due,smWorkSmt(r),i.process,labels[quality(j)],balance(j),labels[state(j,view==='rework'?'qc':view)]]})];
 const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='SM-LAB-'+view+'-'+today()+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function job(j,fromList=false,area=null,finishing=false){
 const r=jobFor(j);if(!r)return;
 close();
 const d=$('floorDialog'),a=area||(view==='rework'?'qc':view),q=quality(j),hist=log(j);
 const readOnly=!finishing&&areaIds.includes(a);
 let keys=finishing?['finish']:flows[a];
 if(a==='qc')keys=q==='fail'?['repair','fail']:q==='repair'?['recheck','fail']:q==='hold'?['repair','pass','fail']:['pass','fail','hold'];
 const checks=checklists[a]||[];
 const refPic=imageNameFor(r)?jobThumb(r,true):'<p class="empty">ไม่มีรูปอ้างอิง</p>';
 d.setAttribute('aria-label',readOnly?'รายละเอียดงาน':'บันทึกใบงาน');
 const shared='<div class="bar"><h2>'+e(j)+'</h2>'+(fromList?btnH('กลับไปรายการเดิม','origin'):btnH('ปิด','close'))+'</div><div><b>'+e(r.name||r.material)+'</b>'+sub('PO '+(r.po||'—')+' · แบบ '+(r.drawing||'—')+' · ค้าง '+num(r.remaining)+' ชิ้น')+'</div><div class="line">'+(readOnly?'':pmixShortcut(j))+chip(status(r)[1])+' '+badgeQC(j)+(a==='stock'?chip('คงคลัง '+num(balance(j))+' ชิ้น'):'')+'</div>';
 const visual=a==='vision'?'<div class="bigpic"><div>รูปอ้างอิง'+refPic+'</div><div>ภาพจริง<img id="fhPreview" alt="เลือกภาพจากเครื่อง" hidden></div></div><label>ถ่ายภาพหรือเลือกไฟล์บนเครื่อง<input type="file" id="fhFile" accept="image/*" required></label>':(imageNameFor(r)?refPic:'');
 const historyPanel='<details class="help" '+(readOnly||!keys?'open':'')+'><summary>ประวัติใบงาน ('+hist.length+')</summary><div class="history">'+(hist.map(x=>entry(x)).join('')||empty)+'</div></details>';
 if(readOnly){
  const docs=smWorkDocumentStages(r);
  const evidence='<details class="help"><summary>หลักฐานเอกสาร '+docs.filter(x=>x.confirmed).length+'/'+docs.length+'</summary><ol class="sm-doc-list">'+docs.map(x=>'<li><span>'+e(x.label)+'</span><small'+(x.confirmed?' class="is-confirmed"':'')+'>'+(x.confirmed?'พบหลักฐาน':'รอยืนยัน')+'</small></li>').join('')+'</ol></details>';
  d.innerHTML='<div class="fh fhDetails">'+shared+refPic+evidence+historyPanel+'</div>';
  d.showModal();d.scrollTop=0;watchJobThumbs(d);
  return;
 }
 const form=keys?'<form id="fhForm">'+visual+'<label>ผลบันทึก · '+e(titles[a])+'<select name="action" required><option value="">เลือกผล</option>'+options(keys.map(k=>[k,labels[k]]),'')+'</select></label><div id="fhChecks" hidden>'+checks.map(s=>'<label class="check"><input type="checkbox">'+e(s)+'</label>').join('')+'</div><label id="fhQty" hidden>จำนวน (ชิ้น)<input type="number" inputmode="numeric" min="1" step="1" max="1000000" name="qty"></label><label>หมายเหตุ / จุดที่พบ / ผู้รับผิดชอบ<textarea rows="2" name="note" maxlength="500" placeholder="ระบุรายละเอียด"></textarea></label><div id="fhError" class="error" role="alert"></div><button class="btn" id="fhSave" '+(problem?'disabled':'')+'>บันทึกใน SM LAB</button></form>':visual+'<div class="line">'+btnH('ไปหน้าตรวจ QC','target','qc',true)+btnH('เปิดงานปรับปรุง','target','tasks')+'</div>';
 d.innerHTML='<div class="fh">'+shared+form+historyPanel+'</div>';
 currentForm={j,a,revision:hist[0]?.seq||0,token:crypto.randomUUID()};d.showModal();d.scrollTop=0;watchJobThumbs(d);
 if(!keys)return;
 const f=$('fhForm');
 f.onkeydown=ev=>{if(ev.key==='Enter'&&ev.target.name==='qty'){ev.preventDefault();if(f.elements.note.required)f.elements.note.focus();else $('fhSave').focus()}};
 f.elements.action.onchange=()=>{
  const k=f.elements.action.value,need=needsQty.includes(k),check=checks.length&&['pass','finish','ready'].includes(k);
  $('fhQty').hidden=!need;f.elements.qty.disabled=!need;f.elements.qty.required=need;
  $('fhChecks').hidden=!check;f.querySelectorAll('input[type=checkbox]').forEach(el=>{el.required=!!check;el.disabled=!check});
  $('fhSave').textContent=k?'บันทึก · '+labels[k]:'บันทึกใน SM LAB';
  f.elements.note.required=requiredNotes.includes(k);f.elements.note.placeholder=f.elements.note.required?'กรุณาระบุรายละเอียด':'ระบุเพิ่มเติมได้';
  $('fhError').textContent='';
 };
 const input=f.elements.action;
 const caption=document.createElement('b');caption.textContent='เลือกผล · '+titles[a];input.parentElement.after(caption);
 if(finishing&&areaIds.includes(a)){
  input.parentElement.hidden=true;
  caption.textContent='ยืนยันจบงาน · '+titles[a];
 }else if(keys.length<=4){
  const actions=document.createElement('div');actions.className='actionChoices';actions.setAttribute('role','group');actions.setAttribute('aria-label','ผลบันทึก');
  actions.innerHTML=keys.map(k=>'<button type="button" class="'+mood(k)+'" aria-pressed="false" data-choice="'+k+'">'+e(labels[k])+'</button>').join('');
  caption.after(actions);
  input.parentElement.classList.add('srSelect');
  input.tabIndex=-1;input.setAttribute('aria-hidden','true');
  function reflect(){for(const b of actions.children)b.setAttribute('aria-pressed',String(b.dataset.choice===input.value))}
  actions.onclick=ev=>{const b=ev.target.closest('[data-choice]');if(!b)return;input.value=b.dataset.choice;input.dispatchEvent(new Event('change',{bubbles:true}));reflect()};
  input.oninvalid=ev=>{ev.preventDefault();$('fhError').textContent='กรุณาเลือกผลก่อนบันทึก';actions.firstChild.focus()};
 }
 if(finishing&&a==='qc'){f.elements.qty.value=String(r.remaining);f.elements.qty.max=String(r.remaining)}
 if(finishing&&a!=='qc'){
  input.value='finish';f.elements.qty.value=String(r.remaining);
  f.elements.qty.max=String(r.remaining);
  if(!areaIds.includes(a))f.querySelector('[data-choice="finish"]')?.setAttribute('aria-pressed','true');
 }
 f.elements.action.onchange();
 if(a==='vision')$('fhFile').onchange=()=>{const file=$('fhFile').files[0];if(preview)URL.revokeObjectURL(preview);preview=file?URL.createObjectURL(file):'';const img=$('fhPreview');img.hidden=!file;if(file)img.src=preview;else img.removeAttribute('src')};
 f.onsubmit=save;
}
async function save(ev){
 ev.preventDefault();if(!currentForm||savingEvent||problem)return;
 const f=ev.currentTarget,x=currentForm,id=epoch,k=f.elements.action.value;
 const qty=needsQty.includes(k)?Number(f.elements.qty.value):0,note=f.elements.note.value.trim();
 const fail=s=>$('fhError').textContent=s;
 if(areaIds.includes(x.a)&&['start','finish'].includes(k)){
  const row=jobFor(x.j);
  if(!row)return fail('ไม่พบใบงาน กรุณาอัปเดตคิว');
  const now=phase(row,x.a);
  if(now==='finish'||now===k)return fail('บันทึกแล้ว ปิดเพื่อกลับไปดูคิวงาน');
 }
 if(requiredNotes.includes(k)&&!note)return fail('กรุณาระบุรายละเอียด');
 if(x.a==='vision'&&(!$('fhPreview').complete||!$('fhPreview').naturalWidth))return fail('กรุณาเลือกภาพที่เปิดได้');
 if(['pass','finish'].includes(k)&&qty>Number(jobFor(x.j)?.remaining))return fail('จำนวนเกินยอดค้าง');
 if(k==='issue'&&qty>balance(x.j))return fail('จำนวนเบิกเกินยอดคงคลัง');
 if((k==='ready'||x.a==='delivery'&&k==='finish'||x.a==='packing'&&['start','finish'].includes(k))&&quality(x.j)!=='pass')return fail('ต้องมีผลผ่าน QC ใน SM LAB ก่อน');
 if(!f.reportValidity())return;
 const payload={token:x.token,job:x.j,area:x.a,action:k,qty,note,revision:x.revision};
 savingEvent=true;f.querySelectorAll('button,input,textarea,select').forEach(el=>{if(!el.disabled){el.disabled=true;el.dataset.busy='1'}});$('fhSave').textContent='กำลังบันทึก…';
 try{
  const r=await rpc('sm_lab_floor',{p_data:payload});
  if(epoch!==id)return;
  if(!r?.seq||r.job!==x.j)throw Error('BAD_RESPONSE');
  if(currentForm===x)close();
  const ok=await sync();
  if(epoch!==id)return;
  repaint();
  showToast(ok?'บันทึก '+x.j+' · '+labels[k]+' แล้ว':'บันทึกแล้ว กรุณาซิงก์ข้อมูลอีกครั้ง',!ok);
 }catch(err){
  if(epoch!==id)return;
  const msg={STALE_JOB:'ใบงานมีการเปลี่ยนแปลง ปิดหน้าต่างแล้วซิงก์ก่อนบันทึกใหม่',TOKEN_CONFLICT:'ตรวจประวัติก่อนทำรายการใหม่',LOW_STOCK:'ยอดคงคลังไม่พอ',RECHECK_REQUIRED:'กรุณาส่งแก้และตรวจซ้ำก่อน',QC_REQUIRED:'ต้องมีผลผ่าน QC ใน SM LAB ก่อน',ORDER_NOT_FOUND:'ไม่พบใบงานในข้อมูลล่าสุด',TRIAL_ACCESS_REQUIRED:'บัญชีนี้ไม่มีสิทธิ์บันทึก'}[err.message]||'ยังยืนยันผลไม่ได้ ลองบันทึกซ้ำหรือซิงก์เพื่อตรวจประวัติ';
  if(currentForm===x&&err.message==='STALE_JOB'){
   const ok=await sync();
   if(id!==epoch||currentForm!==x)return;
   if(ok){close();repaint();showToast('ใบงานมีข้อมูลใหม่ ตรวจสถานะอีกครั้งก่อนทำต่อ',true);return}
  }
  if(currentForm===x){fail(msg);f.querySelectorAll('[data-busy]').forEach(el=>{el.disabled=false;delete el.dataset.busy});$('fhSave').textContent='ลองบันทึกอีกครั้ง'}else showToast(msg,true);
 }finally{if(epoch===id)savingEvent=false}
}
function init(){
 const d=document.createElement('dialog');d.id='floorDialog';d.setAttribute('aria-label','บันทึกใบงาน');document.body.append(d);
 d.oncancel=ev=>{ev.preventDefault();dismiss()};
 prefs();
 document.addEventListener('click',async ev=>{
  const step=ev.target.closest('[data-handoff]');if(step){await handoff(step);return}
  const b=ev.target.closest('[data-fh]');if(!b||(!current()&&!(currentForm&&b.dataset.fh==='close')))return;
  const k=b.dataset.fh,arg=b.dataset.arg;
  if(k==='origin'){dismiss();if(!currentForm)$('backPage').click();return}
  if(k==='close'){dismiss();return}
  if(k==='job'){job(arg);return}
  if(k==='go'||k==='orders'||k==='target'){
   const j=currentForm?.j;
   navigate(k==='orders'?'orders':arg,k==='target'?{job:j}:k==='orders'?{filter:arg}:{});
   return;
  }
  if(k==='sync'){b.disabled=true;try{if(previewMode){await sync();paint()}else await loadSnapshot()}finally{b.disabled=false}return}
  if(k==='refresh'){loadSnapshot(true);return}
  if(k==='history'||k==='csv'){download(k==='history');return}
  if(k==='mode'||k==='clear'){mode=k==='clear'||mode===arg?'all':arg;query='';page=0;paint();$('fhList').scrollIntoView({block:'nearest'});return}
  if(k==='prev'||k==='next'){page+=k==='prev'?-1:1;list();$('fhList').scrollIntoView({block:'start'})}
 });
 document.addEventListener('input',ev=>{
  if(ev.target.id==='fhSearch'){query=ev.target.value;page=0;list()}
  if(ev.target.closest('#fhCalc'))calc();
 });
 document.addEventListener('change',ev=>{
  const t=ev.target;if(t.id==='fhMode'||t.id==='fhSort'){if(t.id==='fhMode')mode=t.value;else sortBy=t.value;page=0;list()}
 });
 document.addEventListener('submit',ev=>{
  const f=ev.target;
  if(f.id==='fhCalc'){ev.preventDefault();calc()}
  if(!previewMode&&f.id==='fhPrefs'){ev.preventDefault();try{localStorage.setItem(prefKey(),JSON.stringify({limit:Number(f.elements.limit.value),sort:f.elements.sort.value}));prefs();showToast('บันทึกการแสดงผลแล้ว')}catch{showToast('ไม่สามารถบันทึกในเครื่องนี้ได้',true)}}
 });
 setInterval(async()=>{
  if(document.hidden||currentForm||savingEvent||pending||!session||!snapshot)return;
  if(!previewMode&&refreshLiveBoard())return;
  if(!ready||problem||fetching)return;
  if(view==='pmix'&&!previewMode&&!pmixPrinting&&!document.querySelector('dialog[open]')&&!document.activeElement?.closest('input,select,textarea')){
   const seq=cursor;await sync();if(view==='pmix'&&seq!==cursor&&!currentForm)renderPMIX();return;
  }
  if(!current())return;
  const before=cursor;await sync();
  if(current()&&!currentForm&&!['simulation','capacity','settings'].includes(view)&&!document.activeElement?.closest('.fh input,.fh select,.fh textarea')&&(cursor!==before||problem))paint();
 },60000);
}
function prepare(id,saved,opt){
 scope=id;query=saved?.query||opt.job||'';mode=saved?.mode||opt.filter||(opt.job?'all':id==='rework'?'blocked':['assistant','tasks'].includes(id)?'attention':stages[id]?.length?'queue':'all');
 page=saved?.page||0;sortBy=saved?.sortBy||sortBy;
}
function dismiss(){
 if(savingEvent)return;
 const form=$('fhForm');
 if(form&&(form.elements.action.value||form.elements.note.value||$('fhFile')?.value)&&!confirm('ปิดโดยไม่บันทึกผลของใบงานนี้หรือไม่'))return;
 close();if(problem)paint()
}
return {titles,init,reset,close,render,prepare,dismiss,job,balance,quality,labels,movement,locationText,planSummary,busy:()=>savingEvent||!!currentForm,buttons,phase,isSpot,prefs,sync,cutEvent,hasProblem:()=>problem,readPreview:sync,previewEvents:()=>events,capture:()=>({query,mode,page,sortBy})};
})();
// This is a view simulator for a single test account. Access is still decided by the server.
