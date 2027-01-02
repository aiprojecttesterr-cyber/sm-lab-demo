const previewDepartments=['cutting','bending','spot','welding','grinding','qc'];
const viewProfiles = {
 cutting:['ตัด',['PMIXF','CUS']],bending:['พับ',['CUF','BNS']],
 welding:['เชื่อม',['BNF','WES']],spot:['เชื่อมนอต',[]],
 grinding:['เจียร',['WEF','GRS']],qc:['ตรวจคุณภาพ',['GRF','QCS']],
 packing:['แพ็กสินค้า',['QCF','PKS']],delivery:['จัดส่ง',['PKF']],
 engineering:['วิศวกรรม / PMIX',['POS','PMIXS']],
 planning:['วางแผน',null],stock:['คลังชิ้นงาน',null],purchasing:['จัดซื้อ',null]
};
function viewPreset(area,lead){
 const [name,departmentCodes]=viewProfiles[area];
 const engineering=area==='engineering',planning=area==='planning',wide=engineering||planning;
 const codes=wide?null:departmentCodes;
 const pages=engineering?['engineering','pmix','flow','scan','issue','tasks','orders','production','planning','capacity','delivery']:
 planning?['planning','capacity','flow','production','orders','delivery','tasks','issue','scan']:[area];
 if(!wide){
  if(codes&&area!=='delivery')pages.push('scan','issue');
  if(area==='qc')pages.push('rework');
  if(lead)pages.push('orders','production','tasks');
 }
 pages.push('factory3d','dispatch');
 const allowed=[...new Set(pages.flatMap(id=>id==='production'?[id,'weekly']:[id]))];
 const label=engineering?'วิศวกร':planning?'วางแผน':(lead?'หัวหน้า':'พนักงาน')+' · '+name;
 const events=floor.previewEvents(),byJob=new Map();
 for(const ev of events){
  if(!byJob.has(ev.job))byJob.set(ev.job,new Map());
  const record=byJob.get(ev.job);
  if(!record.has(ev.area)||record.get(ev.area).seq<ev.seq)record.set(ev.area,ev);
 }
 const rows=jobs().filter(row=>{
  if(!codes)return true;
  const recorded=byJob.get(row.order_no),last=recorded?.get(area)?.action;
  if(area==='cutting'||area==='bending'){
   const m=floor.movement(row);
   const cut=(!m||m.area==='cutting')&&cutDecision(row,recorded?.get('cutting'));
   if(cut&&!(lead&&last)){
    if(area==='cutting')return cut.action==='review'||['PMIXF','CUS'].includes(cut.code);
    if(cut.action==='review')return false;
    if(cut.action!=='scan')return cut.action==='finish'&&last!=='finish';
   }
  }
  if(area==='qc'&&['fail','hold','repair','recheck'].includes(last))return true;
  if(area==='packing'&&recorded?.get('qc')?.action==='pass'&&status(row)[0]!=='PKF'&&last!=='finish')return true;
  if(lead&&last)return true;
  if(area==='spot')return floor.isSpot(row);
  if(area==='welding'&&floor.isSpot(row))return false;
  const m=floor.movement(row);
  if(m){
    if(m.partial)return m.area===area;
    if(m.area==='spot')return area===(m.action==='finish'?'welding':'spot');
    if(m.area==='delivery')return area==='delivery'&&m.action!=='finish';
    return codes.includes(status(row)[0]);
  }
  if(row.last_scan&&PROCESS[row.last_process]&&!row.conflict&&!['todo','doing'].includes(recorded?.get('tasks')?.action))return codes.includes(status(row)[0]);
  const task=recorded?.get('tasks');
  if(lead&&task&&task.action!=='done'&&procArea(/ขั้น ([0-9]+)/.exec(task.note)?.[1])===area)return true;
  if(['finish','ready','pass'].includes(last))return false;
  return codes.includes(status(row)[0])||['start','pause','prepare','delay'].includes(last);
 });
 const ids=new Set(rows.map(r=>r.order_no));
 const visibleEvents=events.filter(ev=>ids.has(ev.job)&&(wide||allowed.includes(ev.area)||ev.area==='qc'&&['packing','delivery'].includes(area)));
 const data={jobs:rows.map(r=>{
  const m=floor.movement(r);
  return {...r,previewSpot:floor.isSpot(r),previewProcess:m?.process||r.last_process};
 }),source:snapshot.source,trial_events:(snapshot.trial_events||[]).filter(ev=>ids.has(ev.order_no))};
 const note=area==='spot'?'งานรอเชื่อมนอตและงานระหว่างทำ':!codes?'เห็นใบงานทุกแผนก':lead?'คิวปัจจุบันและงานที่แผนกเคยบันทึก':'เฉพาะคิวของแผนก';
 const cutInfo=new Map();
 if(area==='bending')for(const id of ids){
   const e=byJob.get(id)?.get('cutting');
   if(e)cutInfo.set(id,{action:e.action,recorded_at:e.recorded_at,qty:e.qty});
 }
 return {label,area,allowed,lead,data,events:visibleEvents,cutInfo,note};
}
let verifiedCreatorId=null;
async function showViewSwitch(){
 const id=session?.user?.id;
 if(previewMode||!id||!crypto.subtle)return;
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('smlab-view:'+id));
 if(session?.user?.id===id&&Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')==='6855a2def3580479d445e08bad444e2dd6023ee7b2058017df458f3ac01b3063'){verifiedCreatorId=id;$('roleMenu').hidden=$('roleOpen').hidden=false;}
}
function changePreview(){
 if(!$('roleView').open||!session||!snapshot)return;
 const role=$('rvLevel').value;
 if(!['staff','lead','engineer','planning'].includes(role))return;
 const wide=role==='engineer'||role==='planning';
 $('rvDeptField').hidden=wide;
 $('rvDept').disabled=wide;
 const area=wide?(role==='engineer'?'engineering':'planning'):$('rvDept').value;
 if(!wide&&!previewDepartments.includes(area))return;
 const preset=viewPreset(area,role==='lead');
 const frame=document.createElement('iframe');
 frame.title='ตัวอย่าง '+preset.label;frame.name='smView';
 const permittedImages=new Set(jobs().map(imageNameFor).filter(Boolean));
 frame.smPreview={...preset,dispatchRows:deliveryRows,userId:session.user.id,tracking:floor.planSummary(),shared:published&&{
   revision:published.revision,stamp:published.stamp?JSON.parse(published.stamp):undefined,saved:published.saved,plan:{shipOff:published.data?.shipOff,week:published.data?.week,day:published.data?.day,pcCut:published.data?.pcCut,pcOT:published.data?.pcOT,jobs:preset.data.jobs.map(r=>sharedRank(r.order_no)).filter(Boolean).sort((a,b)=>a.rank-b.rank).map(({id,day,smtDate})=>({id,day,smtDate}))}},
  imageName:row=>{const name=imageNameFor(row);return permittedImages.has(name)?name:''},
  thumb:img=>{if(permittedImages.has(img.dataset.jobImage))return showThumb(img)},
  read:async(name,body)=>{
  if(!session||!$('roleView').open||frame!==$('rvStage').firstChild)throw Error('PREVIEW_CLOSED');
  if(name==='sm_lab_plan_v1'){
    const {revision,stamp}=await rpc(name,{p_data:{since:published?.revision??-1}});
    return {revision,stamp};
  }
  if(name==='sm_lab_dispatch_v1'){const result=await rpc(name,body);for(const r of result.actual||[])permittedImages.add(imageNameFor(r));return result;}
  if(name==='sm_lab_capacity'&&preset.allowed.includes('capacity'))return rpc(name);
  if(name==='sm_lab_scan_v2'&&body?.p_data?.op==='employee')return rpc(name,{p_data:{op:'employee',employee:body.p_data.employee}});
  throw Error('PREVIEW_ONLY');
 }};
 $('rvScope').textContent=preset.note+' · '+num(preset.data.jobs.length)+' ใบงาน · '+preset.allowed.length+' เมนู';
 frame.srcdoc=previewSource;
 $('rvStage').replaceChildren(frame);fitView();
}
function fitView(){
 const host=$('rvStage'),frame=host?.firstElementChild;
 if(!frame||!host.clientWidth||!host.clientHeight)return;
 const pad=matchMedia('(max-width:760px)').matches||host.dataset.size==='full'?0:24;
 const avail=host.clientWidth-pad;
 const width=({phone:390,tablet:820})[host.dataset.size]||avail;
 const scale=Math.min(1,avail/width);
 if(scale<=0)return;
 Object.assign(frame.style,{maxWidth:'none',width:width+'px',height:Math.floor((host.clientHeight-pad)/scale)+'px',transform:'scale('+scale+')'});
}
function switchWidth(size){
 $('rvStage').dataset.size=size;fitView();
 for(const b of document.querySelectorAll('.rvSizes button'))b.setAttribute('aria-pressed',String(b.dataset.size===size));
}
function closeView(){
 $('rvStage').replaceChildren();
 if($('roleView').open)$('roleView').close();
}
function enablePreview(){
 window.addEventListener('resize',fitView);
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(fitView).observe($('rvStage'));
 $('rvDept').innerHTML=options(previewDepartments.map(id=>[id,viewProfiles[id][0]]),previewDepartments[0]);
 $('roleMenu').onclick=()=>{drawer(false);$('roleOpen').click()};
 $('roleOpen').onclick=async()=>{
  if(!session||!snapshot||$('roleOpen').hidden||saving||scanFeedbackBusy)return;
  stopCamera();
  $('roleView').showModal();
  switchWidth(matchMedia('(max-width:760px)').matches?'full':'phone');
  $('rvScope').textContent='กำลังอ่านคิวงาน…';
  const [ready]=await Promise.all([floor.readPreview(),smCapacity.warmRoute(),readPlan()]);
  if(!$('roleView').open)return;
  if(!ready){closeView();showToast('อ่านบันทึกไม่สำเร็จ กรุณากดอัปเดตแล้วลองใหม่',true);return}
  changePreview();
 };
 $('roleDone').onclick=closeView;
 $('roleView').onclose=()=>$('rvStage').replaceChildren();
 $('rvLevel').onchange=$('rvDept').onchange=changePreview;
 for(const b of document.querySelectorAll('.rvSizes button'))b.onclick=()=>switchWidth(b.dataset.size);
}
const previewAllows=id=>!previewMode||previewMode.allowed.includes(id);
function roleShortcuts(allowed){
 return allowed.includes('factory3d')&&!allowed.includes('orders')?[...allowed.filter(id=>id!=='factory3d').slice(0,3),'factory3d']:allowed.slice(0,4);
}
function roleNav(){
 const {allowed,label}=previewMode;
 if(!$('dpReturn')){
  const b=document.createElement('button');b.id='dpReturn';b.className='square';b.dataset.nav='dispatch';
  b.title='แผนส่ง';b.setAttribute('aria-label','แผนส่ง');b.innerHTML=glyph('dispatch');
  $('roleOpen').before(b);
 }
 $('dpReturn').hidden=view==='dispatch';
 $('sectionName').textContent=label;
 document.title=uiLabel(activeRoute())+' · '+label;
 $('menu').innerHTML='<div class="firstLinks">'+allowed.map(id=>navButton(id,uiLabel(id))).join('')+'</div>';
 const short={capacity:'กำลังผลิต',flow:'คิวงาน',pmix:'PMIX',factory3d:'โรงงาน',weekly:'สัปดาห์',production:'หางาน',orders:'ใบงาน',planning:'แผน',engineering:'เอกสาร',qc:'ตรวจ QC',scan:'สแกน',issue:'แจ้งปัญหา',rework:'งานแก้',tasks:'ติดตาม',stock:'คลัง',purchasing:'จัดซื้อ',packing:'แพ็ก',delivery:'จัดส่ง',spot:'เชื่อมนอต'};
 const bar=$('mobileMenu'),links=roleShortcuts(allowed);
 bar.style.gridTemplateColumns='repeat('+(links.length+1)+',minmax(0,1fr))';
 bar.innerHTML=links.map(id=>navButton(id,short[id]||uiLabel(id))).join('')+'<button class="nav-item" type="button" data-menu>'+glyph('menu')+'เมนู</button>';
 $('menuSearch').value='';$('menuEmpty').hidden=true;
 $('backPage').hidden=!previewStack.length;
}
function bootPreview(){
 const p=previewMode;
 document.body.classList.add('asEmployee');
 session={user:{id:p.userId}};
 if(p.shared)receivePlan(p.shared);
 snapshot=structuredClone(p.data);snapshotReadAt=new Date();
 $('login').hidden=true;$('workspace').hidden=false;
 $('backPage').onclick=()=>{if(previewStack.length){const prev=previewStack.pop();navigate(prev.id,{pop:true,key:prev.key})}};
 const protect=()=>{
  for(const b of document.querySelectorAll('[data-nav],[data-task],[data-fh="go"],[data-fh="target"],[data-scan-order]')){
   const id=b.dataset.nav||b.dataset.task||(b.hasAttribute('data-scan-order')?'scan':b.dataset.arg);
   if(!previewAllows(id))b.setAttribute('data-preview-hide','');
  }
  for(const b of document.querySelectorAll('#fhSave,#saveScan')){
   if(!b.disabled){b.disabled=true;b.textContent='ดูตัวอย่างเท่านั้น · ปิดการบันทึก'}
  }
 };
 new MutationObserver(protect).observe(document.body,{childList:true,subtree:true});
 document.addEventListener('submit',event=>{
  if(['fhForm','loginForm','fhPrefs','smMonthlyForm'].includes(event.target.id)){
   event.preventDefault();event.stopImmediatePropagation();
  }
 },true);
 beginDispatch(false);protect();
}

