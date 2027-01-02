const PLAN_DAYS=['จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'];
const PLAN_SORTS=[['due','ส่งเร็วที่สุด'],['later','ส่งช้าที่สุด'],['quantity','จำนวนมากที่สุด'],['manual','ลำดับจัดเอง']];
const planDateFormat=new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'short',timeZone:'UTC'});
const planYear=new Intl.DateTimeFormat('th-TH',{year:'numeric',timeZone:'UTC'});
const planAt=date=>new Date(date+'T12:00:00Z');
const planLabel=date=>planValidDate(date)?planDateFormat.format(planAt(date)):'ไม่ระบุ';
const planValidDate=date=>typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(planAt(date).getTime())&&planAt(date).toISOString().slice(0,10)===date;
let planBoard=null;
let planDrag=null;
let suppressPlanClick=0;

function planAddDays(date,days){
  const utc=planAt(date);utc.setUTCDate(utc.getUTCDate()+days);return utc.toISOString().slice(0,10);
}
function planMonday(date){
  return planAddDays(date,-((planAt(date).getUTCDay()+6)%7));
}
function planWeek(week){
  return PLAN_DAYS.map((_,i)=>planAddDays(week,i));
}
function planLocalDate(week){
  const days=planWeek(week);return days.includes(today())?today():week;
}
// Reuse the authenticated sm_trial_read snapshot shared with Production and PMIX.
function planLiveJobs(rows,previous=[]){
  const fresh=new Map();
  for(const row of rows){
    const id=text(row.order_no), qty=Number(row.remaining);
    if(row.has_invoice||text(row.source_status).toUpperCase()==='DONE'||!id||!Number.isFinite(qty)||qty<=0||fresh.has(id))continue;
    const dueDate=text(row.due);
    fresh.set(id,{id,name:text(row.name)||id,po:text(row.po),qty,
      material:text(row.material),drawing:text(row.drawing),process:status(row)[1],
      processCode:status(row)[0],conflict:!!row.conflict,
      due:planValidDate(dueDate)?dueDate:null,dept:status(row)[2],day:null,note:'',smtDate:null});
  }
  // Saved order, date and notes are planning-only. PO fields always come from the latest snapshot.
  const merged=[];
  for(const old of previous){
    const job=fresh.get(old.id);
    if(!job)continue;
    merged.push({...job,day:planValidDate(old.day)?old.day:null,note:text(old.note).slice(0,160),smtDate:planValidDate(old.smtDate)?old.smtDate:null});
    fresh.delete(old.id);
  }
  return [...merged,...fresh.values()];
}
function planRead(key){
  try{return localStorage.getItem(key);}catch{return null;}
}
let pendingSample=new URLSearchParams(location.search||'').get('sample');
function trialWeek(b,date,include=false){
 if(b.original||!planValidDate(date))return b;
 const week=planMonday(date),days=planWeek(week);
 const count=b.jobs.filter(j=>days.includes(j.due)).length;
 if(!count){b.note='ไม่มีใบงานค้างที่กำหนดส่งในสัปดาห์นี้';return b}
 const placed=b.jobs.map(j=>({...j,day:days.includes(j.due)?j.due:include?j.day:null}));
 return {...b,original:b,jobs:placed,week,day:week,trialWeek:week,include,pcTab:'week',pcDrill:null,pcData:null,
  qcOff:new Set(b.qcOff||[]),pcCut:'prev',pcOT:false,undo:[],dirty:false,selected:null,search:'',
  note:'จำลองจากวันส่งลูกค้า '+count+' ใบ • ลองย้ายวันได้โดยไม่ทับแผนเดิม'};
}
function pcTry(b){
 if(b.original)return '<div class="pw-bar pw-active"><div><b>กำลังจำลอง · '+planLabel(b.trialWeek)+' – '+planLabel(planAddDays(b.trialWeek,5))+'</b><br>ไม่บันทึกทับ • '+(b.include?'รวมการ์ดอื่นจากแผนเดิม':'เฉพาะงานที่จัดในแบบจำลอง')+'</div>'+planBtn('ดูสัปดาห์ส่ง','homeSample')+planBtn('กลับแผนเดิม','exitSample','pl-primary')+'</div>';
 const week=b.sampleDate||b.week;
 return '<div class="pw-bar"><label>สัปดาห์ส่งลูกค้า <input type="date" id="pwDate" value="'+week+'"></label><label><input id="pwPlus" type="checkbox" '+(b.include?'checked':'')+'> รวมงานอื่นที่วางไว้</label>'+planBtn('ลองจัด PO จริง 1 สัปดาห์','trySample','pl-primary')+'</div>';
}

function planEnsure(){
  const key='sm-lab-planning-live-v2:'+String(session?.user?.id||'browser');
  if(planBoard?.key===key){
    if(planBoard.source!==snapshot){
      const b=planBoard;
      b.jobs=planLiveJobs(jobs(),b.jobs);
      b.source=snapshot;b.undo=b.undo.map(x=>({...x,jobs:planLiveJobs(jobs(),x.jobs)}));
      if(!b.jobs.some(job=>job.id===b.selected))b.selected=null;
      b.note='อัปเดตข้อมูล PO ล่าสุดแล้ว';
    }
    return planBoard;
  }
  const currentWeek=planMonday(today()),raw=planRead(key);
  let saved=null;
  try{saved=JSON.parse(raw);}catch{}
  const legacy=saved?.version===2&&Array.isArray(saved.jobs)&&saved.jobs.some(j=>j?.day||j?.smtDate);
  saved=published?.data?{...published.data,version:2}:null;
  const usable=saved?.version===2&&Array.isArray(saved.jobs)&&saved.jobs.every(job=>
    job&&typeof job.id==='string'&&(job.day===null||planValidDate(job.day)));
  const week=usable&&planValidDate(saved.week)?planMonday(saved.week):currentWeek;
  const day=usable&&planWeek(week).includes(saved.day)?saved.day:planLocalDate(week);
  planBoard={key,raw,legacy,base:published?.revision??0,source:snapshot,jobs:planLiveJobs(jobs(),usable?saved.jobs:[]),week,day,shipOff:Array.isArray(saved?.shipOff)?saved.shipOff.filter(planValidDate):[],sort:'due',search:'',
    pcCut:usable&&['17','noon'].includes(saved.pcCut)?saved.pcCut:'prev',pcOT:usable&&saved.pcOT===true,undo:[],selected:null,dirty:false,note:''};
  if(usable&&PLAN_SORTS.some(option=>option[0]===saved.sort))planBoard.sort=saved.sort;
  return planBoard;
}
function planQueue(board){
  const rows=board.jobs.filter(job=>!job.day);
  if(board.sort==='manual')return rows;
  const direction=board.sort==='later'?-1:1;
  const byDue=(a,b)=>!a.due?(!b.due?0:1):!b.due?-1:direction*a.due.localeCompare(b.due);
  if(board.sort==='quantity')return rows.sort((a,b)=>b.qty-a.qty||byDue(a,b));
  return rows.sort(byDue);
}
function planCommit(jobs,note,sort=planBoard.sort){
  const b=planBoard;
  if(planSaving)return;
  if(!b.original&&!published?.edit){showToast('ดูแผนได้อย่างเดียว');return}
  if(JSON.stringify(b.jobs)===JSON.stringify(jobs)&&sort===b.sort)return;
  b.undo.push({jobs:b.jobs,sort:b.sort,dirty:b.dirty});
  if(b.undo.length>25)b.undo.shift();
  b.pcDrill=null;b.jobs=jobs;b.sort=sort;b.dirty=true;b.note=note;
  renderPlanningBoard();
}
function planMove(id,day,neighbor=null,after=false){
  const b=planBoard, job=b.jobs.find(row=>row.id===id);
  if(!job||neighbor===id)return;
  if(day&&b.shipOff?.includes(day)){showToast('วันหยุดส่ง · เลือกวันอื่น',true);return}
  b.selected=null;
  if(day&&planWeek(b.week).includes(day))b.day=day;
  const reorderingQueue=day===null&&neighbor!==null;
  const ordered=reorderingQueue?[...b.jobs.filter(row=>row.day),...planQueue(b)]:b.jobs;
  const jobs=ordered.filter(row=>row.id!==id);
  const near=neighbor?jobs.findIndex(row=>row.id===neighbor&&row.day===day):-1;
  const at=near>=0?near+Number(after):jobs.length;
  jobs.splice(at,0,{...job,day});
  const sort=day===null&&near>=0?'manual':b.sort;
  const message=day?'จัด '+job.name+' ส่งวันที่ '+planLabel(day)+' แล้ว':'คืน '+job.name+' เข้าคิวแล้ว';
  if(job.day===day&&neighbor===null){b.note='งานอยู่ในวันหรือคิวที่เลือกอยู่แล้ว';renderPlanningBoard();return;}
  planCommit(jobs,message,sort);
}
function planUndo(){
  const b=planBoard,old=b.undo.pop();
  if(!old)return;
  if(old.shipOff)b.shipOff=old.shipOff;
  b.pcDrill=null;if(old.pcCut){b.pcCut=old.pcCut;b.pcOT=old.pcOT}b.jobs=old.jobs;b.sort=old.sort;b.dirty=old.dirty;b.selected=null;b.note='ย้อนการแก้ไขล่าสุดแล้ว';
  renderPlanningBoard();
}
// Published work and an editor's unsaved draft are always separate.
let published=null,planOffline=false,planSaving=false,planPolling=false;
const sharedRank=id=>published?.order.get(id);
const onBoard=id=>sharedRank(id)?.day;
function rankJobs(a,b){
 const x=sharedRank(a),y=sharedRank(b);
 if(!x?.day||!y?.day)return Number(!!y?.day)-Number(!!x?.day);
 return x.day.localeCompare(y.day)||x.rank-y.rank;
}
function receivePlan(x){
 if(!Number.isSafeInteger(x?.revision)||x.revision<0)throw Error('BAD_PLAN');
 if(published&&x.revision<published.revision)return;
 const same=published?.revision===x.revision;
 const data=x.plan||(same?published.data:null);
 if(x.revision&&!Array.isArray(data?.jobs))throw Error('BAD_PLAN');
 const order=new Map((data?.jobs||[]).map((j,rank)=>[j.id,{...j,rank}]));
 published={saved:x.saved||null,revision:x.revision,edit:!previewMode&&x.edit===true,data,order,stamp:JSON.stringify(x.stamp)};
 planOffline=false;
 if(!same&&planBoard&&!planBoard.original&&!planBoard.dirty&&!planSaving){
  const b=planBoard;
  planBoard=null;
  const fresh=planEnsure();
  if(b.base>0)Object.assign(fresh,{week:b.week,day:b.day,search:b.search,pcTab:b.pcTab});
 }
}
async function readPlan(){
 const gen=sessionGeneration;
 try{
  const x=await rpc('sm_lab_plan_v1',{p_data:{since:published?.revision??-1}});
  if(gen===sessionGeneration)receivePlan(x);
 }catch{if(gen===sessionGeneration)planOffline=true}
}
function savedBoard(){
 const b=planEnsure();
 if(!b.original&&!b.dirty&&b.base===(published?.revision??0))return b;
 const data=published?.data||{};
 return {...b,jobs:planLiveJobs(jobs(),data.jobs),pcCut:data.pcCut||'prev',pcOT:!!data.pcOT};
}
function planCaption(){
 if(planOffline)return 'ออฟไลน์ · ยังยืนยันแผนล่าสุดไม่ได้';
 if(!published)return 'กำลังตรวจแผน';
 return 'แผนกลาง · '+[...published.order.values()].filter(x=>x.day).length+' ใบ';
}
function serializePlan(b){
 const source=b.sort==='manual'?b.jobs:b.jobs.filter(j=>j.day||j.smtDate||j.note);
 return {shipOff:b.shipOff||[],jobs:source.map(({id,day,note,smtDate})=>({id,day,note,smtDate:day})),sort:b.sort,week:b.week,day:b.day,pcCut:b.pcCut,pcOT:b.pcOT};
}
async function planSave(){
 const b=planBoard;
 if(previewMode||!b||b.original||planSaving||!published?.edit)return;
 if(b.base!==published.revision){b.note='มีแผนใหม่แล้ว · ตรวจแผนล่าสุดก่อน';renderPlanningBoard();return}
 if(!b.dirty&&b.base>0){showToast('ยืนยันแผนนี้แล้ว');return}
 const gen=sessionGeneration,oldStamp=published.stamp;
 const plan=serializePlan(b);
 if(plan.jobs.some(j=>j.day&&plan.shipOff.includes(j.day))){showToast('ยังมีงานในวันหยุดส่ง · ย้ายงานก่อนยืนยัน',true);return}
 const snapshotAtSave=JSON.stringify(plan);
 planSaving=true;b.note='กำลังบันทึกแผน…';renderPlanningBoard();
 try{
  const x=await rpc('sm_lab_plan_v1',{p_data:{base:b.base,plan}});
  if(gen!==sessionGeneration)return;
  if(x.revision!==b.base+1)throw Error('BAD_PLAN');
  receivePlan(x);b.base=x.revision;
  if(published.stamp!==oldStamp)sfReadFailed=true;
  const after=JSON.stringify(serializePlan(b));
  b.dirty=after!==snapshotAtSave;b.undo=[];
  b.note=b.dirty?'บันทึกแล้ว · ยังมีการแก้ไขเพิ่ม':'ยืนยันวันส่ง SMT แล้ว';
  showToast(b.note);
  if(sfReadFailed&&!fetching)await loadSnapshot();
 }catch(err){
  if(gen!==sessionGeneration)return;
  await readPlan();
  b.note=b.base!==published?.revision?'มีแผนใหม่ · ยังไม่ได้เขียนทับ':'บันทึกไม่สำเร็จ · ตรวจการเชื่อมต่อแล้วลองอีกครั้ง';
  showToast(b.note,true);
 }finally{
  planSaving=false;
  if(session&&view==='planning'&&gen===sessionGeneration)renderPlanningBoard();
 }
}
async function checkWorkUpdates(){
 if(previewMode||!session||!snapshot||document.hidden||planPolling||fetching||planSaving||planDrag||saving||scanPage()||pmixPrinting||
    document.querySelector('dialog[open]')||(view!=='dispatch'&&document.activeElement?.closest('input,textarea,select,[contenteditable]'))||floor.busy())return;
 const gen=sessionGeneration,previous=published,offline=planOffline;
 planPolling=true;
 try{
  const x=await rpc('sm_lab_plan_v1',{p_data:{since:previous?.revision??-1}});
  if(gen!==sessionGeneration||previous!==published||planSaving||fetching||planDrag||scanPage()||saving||pmixPrinting||
     document.querySelector('dialog[open]')||(view!=='dispatch'&&document.activeElement?.closest('input,textarea,select,[contenteditable]'))||floor.busy())return;
  if(!previous||previous.stamp!==JSON.stringify(x.stamp)||sfReadFailed||floor.hasProblem()){
   await loadSnapshot();return;
  }
  if(offline||x.revision!==previous.revision||x.edit!==previous.edit){
   receivePlan(x);render();
  }
 }catch{
  if(gen===sessionGeneration&&!planOffline){planOffline=true;showToast('ตรวจแผนล่าสุดไม่ได้ · แสดงข้อมูลเดิม',true);if(!scanPage())render()}
 }finally{planPolling=false}
}
setInterval(checkWorkUpdates,15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkWorkUpdates()});
function planEditor(id){
  const b=planEnsure(), old=b.jobs.find(job=>job.id===id);
  if(!old)return;
  $('detailTitle').textContent='รายละเอียดแผน · '+old.id;
  $('detailBody').innerHTML='<form id="planEdit" class="pl-edit">'
    +'<div class="pl-detail-image">'+planImage(old,true)+'</div>'
    +'<div class="job-fields">'+[['ชื่องาน',old.name],['PO',old.po||'—'],['จำนวนคงเหลือ',num(old.qty)],['ลูกค้าต้องการ',planLabel(old.due)],['แผนก',old.dept],['Part Number',old.material||'—'],['Drawing',old.drawing||'—'],['กระบวนการล่าสุด',old.process||'—'],['ผู้สแกนล่าสุด',smCapacity.trackText(jobFor(id))],['สถานะ',planState(old)]].map(([label,value])=>'<div><b>'+esc(label)+'</b> '+esc(value)+'</div>').join('')+'</div>'
    +pmixShortcut(old.id)+smCapacity.routeInfo(id)
    +'<div>SMT '+esc(sharedRank(old.id)?.day||'—')+'</div><div id="dispatchHistory"></div>'
    +'<label>หมายเหตุแผน<textarea name="note" maxlength="160" rows="2">'+esc(old.note||'')+'</textarea></label>'
    +'<div class="pl-edit-actions">'+(old.day?'<button class="btn secondary" type="button" id="planReturn">คืนเข้าคิว</button>':'')
    +'<button class="btn" type="submit">ตกลง</button></div></form>';
  watchJobThumbs($('detailBody'));
  dispatchHistory(id);
  const form=$('planEdit');
  form.onsubmit=e=>{
    e.preventDefault();
    const current=planEnsure();
    $('detail').close();
    if(!current.jobs.some(job=>job.id===id)){renderPlanningBoard();return;}
    planCommit(current.jobs.map(job=>job.id===id?{...job,note:text(form.elements.note.value).slice(0,160),smtDate:null}:job),'อัปเดตหมายเหตุแผนแล้ว');
  };
  if($('planReturn'))$('planReturn').onclick=()=>{$('detail').close();planMove(id,null);};
  if(!$('detail').open)$('detail').showModal();
}
function planBtn(label,action,extra=''){
  return '<button class="pl-btn '+extra+'" type="button" data-pl-action="'+action+'">'+label+'</button>';
}
function planImage(job,large=false){
  // Use the same image lookup and authenticated thumbnail loader as the other SM LAB pages.
  // Some PO records use material as their drawing reference; try both identifiers.
  const name=imageNameFor({drawing:job.drawing,material:job.material})
    ||imageNameFor({drawing:job.material,material:job.drawing});
  return '<span class="pl-image'+(large?' pl-image-large':'')+'">'
    +(name?'<img data-job-image="'+esc(name)+'" alt="รูปชิ้นงาน '+esc(job.name)+'" decoding="async" hidden>'
      +'<span class="pl-image-empty pl-image-loading">กำลังโหลดรูป</span>'
      :'<span class="pl-image-empty" title="ไม่พบชื่อรูปที่ตรงกับ Drawing / Part Number">ไม่มีรูป</span>')+'</span>';
}
function planState(job){
  if(job.conflict)return 'ข้อมูลขัดกัน';
  if(!job.process||job.process==='ยังไม่พบสแกน')return 'รอข้อมูลผลิต';
  return 'มีข้อมูลกระบวนการ';
}
function smJobSignal(item,reference=today()){
  if(!item)return 'warn';
  if(item.overdue||item.conflict)return 'danger';
  const due=item.row?.due, start=smMonitorDay(reference), end=smMonitorDay(due);
  if(!end||!start||item.stalled||item.process==='ไม่ทราบ'||(end-start)/86400000<=3)return 'warn';
  return 'good';
}
function smJobSignalClass(item){return 'sm-job-signal sm-signal-'+smJobSignal(item)}
function smPlanSignal(job,row=jobFor(job.id)){return smJobSignalClass(row?smMonitorItem(row):null)}
// Keep the trial board separate from the saved plan. Only date priority is shared.
function plannedSmt(job){return job.day||null}
function resolveSmt(planned,row){
  return planned||null;
}
function planCard(job,board){
  const base=jobFor(job.id);
  const smt=sharedRank(job.id)?.day||null;
  const currentStep=job.day&&base?floor.locationText(base):job.process;
  const selected=job.id===board.selected;
  return '<article class="pl-card'+(job.day?' is-planned':'')+(selected?' is-picked':'')+' '+smPlanSignal(job,base)+'" data-pl-card="'+esc(job.id)+'">'
    +'<div class="pl-card-head"><button type="button" class="pl-card-title" title="'+esc(job.name)+'" data-pl-edit="'+esc(job.id)+'">'+esc(job.name)+'</button>'
    +'<span class="pl-card-part" title="'+esc(job.material||job.drawing||'')+'">'+esc(job.material||job.drawing||'—')+'</span></div>'
    +'<div class="pl-card-subhead"><span class="pl-card-order">'+esc(job.id)+'</span><span class="pl-card-process-name" title="'+esc(currentStep||'')+'">'+esc(currentStep||'ยังไม่ทราบ')+'</span></div>'
    +'<div class="pl-card-photo"><button type="button" class="pl-image-open" data-pl-edit="'+esc(job.id)+'" aria-label="ดูรูปและรายละเอียด '+esc(job.name)+'">'+planImage(job)+'</button>'
    +'<div class="pl-card-overlays">'
    +(job.due?'<span class="pl-date-tag pl-date-sodick" title="วันที่ลูกค้าต้องการจาก POonline">sodick '+esc(planLabel(job.due))+'</span>':'')
    +(smt?'<span class="pl-date-tag pl-date-smt" title="วันส่ง SMT ที่ยืนยันแล้ว">SMT '+esc(planLabel(smt))+'</span>':'')
    +'<strong class="pl-card-count" title="จำนวนคงเหลือ '+num(job.qty)+' ชิ้น">'+num(job.qty)+'</strong>'
    +'<button type="button" class="pl-handle" data-pl-handle="'+esc(job.id)+'" aria-label="ลากหรือเลือก '+esc(job.name)+'" aria-pressed="'+selected+'">⠿</button>'
    +'</div></div>'
    +pmixShortcut(job.id)
    +'<button type="button" class="pl-btn setDay" data-pick-day="'+esc(job.id)+'">'+(job.day?'ย้ายวันส่ง':'จัดวันส่ง')+'</button>'
    +(job.day?'<button type="button" class="pc-card" data-pl-edit="'+esc(job.id)+'" data-pc-start="'+esc(job.id)+'"></button>':'')
    +(job.note?'<div class="pl-card-foot">'+esc(job.note)+'</div>':'')+'</article>';
}

function planLane(day,index,b){
  const jobs=b.jobs.filter(job=>job.day===day);
  const className='pl-lane'+(day===b.day?' day-current':'')+(day===today()?' day-today':'');
  return '<section class="'+className+'" data-pl-drop="'+day+'"><button type="button" class="pl-lane-date" data-pl-day="'+day+'" aria-pressed="'+(b.day===day)+'">'
    +'<span>'+(b.shipOff.includes(day)?'หยุดส่ง':PLAN_DAYS[index])+'</span><strong>'+planLabel(day)+'</strong><small>'+jobs.length+' งาน · '+num(jobs.reduce((sum,job)=>sum+job.qty,0))+' ชิ้นส่ง</small><span class="pc-peak" data-peak="'+day+'"></span></button>'
    +'<div class="pl-lane-items">'+(jobs.length?jobs.map(job=>planCard(job,b)).join(''):'<div class="pl-drop-hint">ลากงานมาวางที่นี่</div>')+'</div></section>';
}
function planRenderQueue(b){
  const q=norm(b.search), rows=planQueue(b).filter(job=>!q||[job.id,job.name,job.po,job.dept].some(value=>norm(value).includes(q)));
  $('planQueueItems').innerHTML=rows.length?rows.map(job=>planCard(job,b)).join(''):'<div class="pl-drop-hint">ไม่พบงานรอจัดแผน</div>';
  if(typeof $('planQueueItems').querySelectorAll==='function')watchJobThumbs($('planQueueItems'));
}
function renderPlanningBoard(){
  let b=planEnsure();
  if(pendingSample){const d=pendingSample;pendingSample=null;b=planBoard=trialWeek(b,d)}
  const days=planWeek(b.week),queue=planQueue(b);
  const oldQueue=$('planQueueItems')?.scrollTop||0,oldScroll=$('planningApp')?.querySelector('.pl-calendar-scroll')?.scrollLeft||0;
  const scheduled=b.jobs.filter(job=>days.includes(job.day));
  const selected=b.jobs.find(job=>job.id===b.selected);
  $('content').innerHTML='<div class="planning-app" id="planningApp">'
    +'<div class="sf-bar"><button class="btn secondary" data-nav="flow">คิวงานผลิต</button><button class="btn secondary" data-nav="factory3d">Factory Live</button></div>'
    +deliveryInfo(b.jobs,'วันส่งลูกค้า · ทุกใบในกระดาน','แผนส่ง SMT '+deliveryLabel(days[0],days[5]))
    +pcTry(b)
    +'<section class="pl-top"><div class="pl-context"><span class="pl-demo">PO จริงจาก Supabase</span><span>'+(b.original?'ทดลองเท่านั้น':esc(planCaption()))+'</span></div><div class="pl-top-actions">'
    +'<button class="pl-btn" type="button" data-pl-action="undo" '+(b.undo.length?'':'disabled')+'>ย้อนการจัดแผน</button>'
    +planBtn('พิมพ์','print')+(!b.original&&published?.edit?(b.legacy?planBtn('เรียกแผนเดิมในเครื่อง','legacy'):'')+(b.base!==published.revision?planBtn('โหลดแผนล่าสุด','reload'):planSaving?'กำลังบันทึก…':planBtn('ยืนยันแผน','save','pl-primary')):'')+'</div></section>'
    +(!b.original&&published?.edit?'<details class="help dpHoliday"><summary>วันหยุดส่ง</summary><div>'+days.map(d=>'<button type="button" data-offday="'+d+'" aria-pressed="'+b.shipOff.includes(d)+'">'+esc(planLabel(d))+(b.shipOff.includes(d)?' ✓':'')+'</button>').join('')+'</div></details>':'')
    +'<details class="help"><summary>สถานะรูปงาน</summary><div class="pl-image-audit" role="status">รูปใน Storage '+imageNames.size+' ไฟล์ · จับคู่ PO ได้ '+b.jobs.filter(j=>!!(imageNameFor({drawing:j.drawing,material:j.material})||imageNameFor({drawing:j.material,material:j.drawing}))).length+'/'+b.jobs.length+' งาน</div></details>'
    +'<div class="pl-weekbar"><div class="pl-week-actions">'+planBtn('ก่อนหน้า','prev')+'<b>'+planLabel(days[0])+' – '+planLabel(days[5])+' '+planYear.format(planAt(days[5]))+'</b>'
    +planBtn('ถัดไป','next')+planBtn('วันนี้','today')+'</div><div class="pl-stats"><span>รอจัดแผน <b>'+queue.length+'</b></span><span>ส่งสัปดาห์นี้ <b>'+scheduled.length+'</b></span><span>จำนวนชิ้น <b>'+num(scheduled.reduce((sum,job)=>sum+job.qty,0))+'</b></span></div></div>'
    +'<div class="pl-status" role="status"><span>'+esc(selected?'เลือก '+selected.name+' แล้ว · แตะวันส่ง SMT':b.note||'ลากการ์ดไปวันส่ง SMT หรือกด “จัดวันส่ง” • แตะวันเริ่มบนการ์ดเพื่อดูขั้นตอน')+'</span>'
    +(selected?planBtn('ยกเลิก','cancel'):'')+(!b.original&&b.dirty?'<b>รอยืนยันแผน</b>':'')+'</div>'
    +'<section id="pcRoot" aria-label="แผนกำลังผลิต"></section>'
    +'<div class="pl-daystrip">'+days.map((day,index)=>'<button type="button" data-pl-day="'+day+'" data-pl-drop="'+day+'" aria-pressed="'+(day===b.day)+'"><small>'+(b.shipOff.includes(day)?'หยุดส่ง':PLAN_DAYS[index])+'</small><b>'+planLabel(day)+'</b></button>').join('')+'</div>'
    +'<div class="pl-workboard"><aside class="pl-backlog" data-pl-drop="queue"><header><h2>งานรอจัดแผน</h2><span>'+queue.length+'</span></header><div class="pl-queue-tools">'
    +'<select id="planSort" aria-label="เรียงงานรอจัดแผน">'+options(PLAN_SORTS,b.sort)+'</select><input id="planSearch" type="search" aria-label="ค้นหางาน" placeholder="ค้นหา PO / ใบผลิต" value="'+esc(b.search||'')+'"></div>'
    +(selected?.day?planBtn('คืนงานที่เลือก','return','pl-return'):'')+'<div class="pl-backlog-items" id="planQueueItems"></div></aside>'
    +'<div class="pl-calendar-scroll"><div class="pl-calendar">'+days.map((day,i)=>planLane(day,i,b)).join('')+'</div></div></div></div>';
  const root=$('planningApp');
  smCapacity.attachPlan();
  planRenderQueue(b);
  $('planQueueItems').scrollTop=oldQueue;
  const grid=root.querySelector('.pl-calendar-scroll');if(grid)grid.scrollLeft=oldScroll;
  if(typeof root.querySelectorAll==='function')watchJobThumbs(root);
  $('planSearch').oninput=event=>{b.search=event.target.value;planRenderQueue(b);};
  $('planSort').onchange=event=>{planCommit(b.jobs,'เปลี่ยนลำดับคิวแล้ว',event.target.value);};
  root.addEventListener('click',planClick);
  root.addEventListener('pointerdown',planPointerDown);
}
function planClick(event){
  const button=event.target.closest('button');if(!button)return;
  const d=button.dataset,b=planBoard;
  if(d.offday&&published?.edit&&!b.original&&!planSaving&&planWeek(b.week).includes(d.offday)){
    if(b.jobs.some(j=>j.day===d.offday)){showToast('ย้ายงานออกจากวันนี้ก่อนเลือกวันหยุดส่ง',true);return}
    b.undo.push({jobs:b.jobs,sort:b.sort,dirty:b.dirty,shipOff:b.shipOff});
    b.shipOff=b.shipOff.includes(d.offday)?b.shipOff.filter(v=>v!==d.offday):b.shipOff.concat(d.offday);
    b.dirty=true;b.note='รอยืนยันแผน';renderPlanningBoard();
    const box=document.querySelector('.dpHoliday');if(box)box.open=true;
    return;
  }
  if(d.pickDay){
    const j=b.jobs.find(x=>x.id===d.pickDay);if(!j)return;
    $('detailTitle').textContent='เลือกวันส่ง SMT · '+j.id;
    $('detailBody').innerHTML='<b>'+esc(j.name)+'</b><div class="dayChoices">'+planWeek(b.week).map((day,i)=>'<button type="button" class="btn secondary" data-schedule="'+day+'" '+(day===j.day||b.shipOff.includes(day)?'disabled':'')+'>'+PLAN_DAYS[i]+' '+esc(planLabel(day))+'</button>').join('')+'</div>'+(j.day?btn('คืนงานเข้าคิว','data-schedule=""'):'');
    $('detailBody').querySelectorAll('[data-schedule]').forEach(el=>el.onclick=()=>{$('detail').close();planMove(j.id,el.dataset.schedule||null)});
    $('detail').showModal();return;
  }
  if(d.plEdit){planEditor(d.plEdit);return;}
  if(d.plHandle){
    if(Date.now()<suppressPlanClick)return;
    b.selected=b.selected===d.plHandle?null:d.plHandle;renderPlanningBoard();return;
  }
  if(d.plDay){
    if(b.selected)planMove(b.selected,d.plDay);
    else{b.pcDrill=null;b.day=d.plDay;renderPlanningBoard();}
    return;
  }
  switch(d.plAction){
    case 'trySample':{
      const date=$('pwDate').value;
      if(!planValidDate(date)||!/^20[0-9]{2}-/.test(date)){showToast('กรุณาเลือกวันที่ในสัปดาห์ส่ง');return}
      const next=trialWeek(b,date,$('pwPlus').checked);
      if(next===b){showToast(b.note);return}
      planBoard=next;renderPlanningBoard();return;
    }
    case 'exitSample':if(b.original){planBoard=b.original.dirty||b.original.base===published?.revision?b.original:null;renderPlanningBoard()}return;
    case 'homeSample':if(b.original){b.day=b.week=b.trialWeek;b.pcTab='week';b.pcDrill=null;renderPlanningBoard()}return;
    case 'prev':case 'next':case 'today':
      b.week=d.plAction==='today'?planMonday(today()):planAddDays(b.week,d.plAction==='next'?7:-7);
      b.pcDrill=null;b.day=planLocalDate(b.week);renderPlanningBoard();break;
    case 'undo':planUndo();break;
    case 'reload':
      if(!planSaving&&confirm('ทิ้งการแก้ไขที่ยังไม่บันทึกและโหลดแผนกลางล่าสุด?')){planBoard=null;renderPlanningBoard()}return;
    case 'legacy':{
      if(!published?.edit||planSaving||!confirm('เรียกแผนเดิมเป็นฉบับร่าง ตรวจแล้วกดบันทึกเพื่อใช้แทนแผนกลาง'))return;
      const local=JSON.parse(b.raw);
      planCommit(planLiveJobs(jobs(),local.jobs),'เรียกแผนเดิมแล้ว · ตรวจสอบก่อนบันทึก');
      if(planValidDate(local.week)){b.week=planMonday(local.week);b.day=planLocalDate(b.week);renderPlanningBoard()}return;
    }
    case 'save':planSave();break;
    case 'print':planPrint();break;
    case 'cancel':b.selected=null;renderPlanningBoard();break;
    case 'return':if(b.selected)planMove(b.selected,null);break;
  }
}
function planDropAt(x,y){
  const point=document.elementFromPoint(x,y),target=point?.closest('[data-pl-drop]');
  if(!target)return null;
  const card=point.closest('[data-pl-card]');
  const rect=card?.getBoundingClientRect();
  return {target,day:target.dataset.plDrop==='queue'?null:target.dataset.plDrop,
    neighbor:card?.dataset.plCard||null,after:!!rect&&y>rect.top+rect.height/2};
}
function planPointerDown(event){
  const handle=event.target.closest('[data-pl-handle]');
  if(!handle||event.button!==0||!event.isPrimary||planDrag)return;
  planDrag={id:handle.dataset.plHandle,pointer:event.pointerId,x:event.clientX,y:event.clientY,
    card:handle.closest('.pl-card'),handle,target:null,ghost:null};
  handle.setPointerCapture?.(event.pointerId);
}
document.addEventListener('pointermove',event=>{
  const drag=planDrag;if(!drag||drag.pointer!==event.pointerId)return;
  if(!drag.ghost){
    if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5)return;
    drag.ghost=drag.card.cloneNode(true);drag.ghost.classList.add('pl-ghost');drag.ghost.setAttribute('aria-hidden','true');
    drag.ghost.style.width=Math.min(200,drag.card.getBoundingClientRect().width)+'px';
    document.body.appendChild(drag.ghost);drag.card.classList.add('pl-dragging');
  }
  event.preventDefault();
  drag.ghost.style.transform='translate('+(event.clientX+9)+'px,'+(event.clientY+10)+'px)';
  const found=planDropAt(event.clientX,event.clientY)?.target;
  if(found!==drag.target){drag.target?.classList.remove('pl-drop-active');found?.classList.add('pl-drop-active');drag.target=found;}
},{passive:false});
function cancelPlanningDrag(){
  if(!planDrag)return;
  const drag=planDrag;planDrag=null;
  drag.ghost?.remove();drag.card.classList.remove('pl-dragging');drag.target?.classList.remove('pl-drop-active');
}
document.addEventListener('pointerup',event=>{
  const drag=planDrag;if(!drag||drag.pointer!==event.pointerId)return;
  const dropping=!!drag.ghost,target=dropping?planDropAt(event.clientX,event.clientY):null;
  cancelPlanningDrag();
  if(!dropping)return;
  suppressPlanClick=Date.now()+260;
  if(target&&view==='planning')planMove(drag.id,target.day,target.neighbor,target.after);
});
document.addEventListener('pointercancel',event=>{if(planDrag?.pointer===event.pointerId)cancelPlanningDrag();});
function planPrint(){
  const b=planBoard,days=planWeek(b.week);
  const rows=days.map((day,i)=>{
    const list=b.jobs.filter(job=>job.day===day);
    return '<section><h2>'+PLAN_DAYS[i]+' '+planLabel(day)+'</h2>'+(list.length?list.map(job=>'<article><strong>'+esc(job.name)+'</strong><p>'+esc(job.id)+' · '+num(job.qty)+' ชิ้น · ส่ง '+planLabel(job.due)+'</p>'+(job.note?'<small>'+esc(job.note)+'</small>':'')+'</article>').join(''):'<p>—</p>')+'</section>';
  }).join('');
  $('planPrint').innerHTML='<header><h1>กระดานวางแผนงาน'+(b.original?' · จำลอง':'')+'</h1><p>'+planLabel(days[0])+' – '+planLabel(days[5])+' '+planYear.format(planAt(days[5]))+' · PO จริงจาก Supabase</p></header><div>'+rows+'</div>';
  document.body.classList.add('plan-printing');window.print();
}
window.addEventListener('afterprint',()=>{document.body.classList.remove('plan-printing');$('planPrint')?.replaceChildren();});
window.addEventListener('beforeunload',event=>{if(!previewMode&&session&&(planBoard?.original||planBoard)?.dirty){event.preventDefault();event.returnValue='';}});

