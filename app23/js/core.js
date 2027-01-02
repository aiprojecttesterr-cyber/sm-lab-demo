'use strict';
const API="https://hriwwbwuxrhxotklyyxo.supabase.co", KEY="sb_publishable_mWiseGMNkijpXL5KUpaQQQ_ZMbnEckz", MENU=[{"id":"dispatch","label":"แผนส่ง","title":"แผนส่ง"},{"id":"dashboard","label":"ภาพรวมโรงงาน","title":"ภาพรวมโรงงาน"},{"id":"orders","label":"Order Management","title":"Customer PO / Production Order"},{"id":"planning","label":"วางแผน และ งานค้าง","title":"วางแผน และ งานค้าง"},{"id":"capacity","label":"Capacity Planning","title":"Capacity Planning"},{"id":"engineering","label":"Engineering","title":"จัดการเอกสารการผลิต"},{"id":"stock","label":"Stock","title":"คลังชิ้นงานและวัตถุดิบ"},{"id":"purchasing","label":"Purchasing","title":"Purchasing Management"},{"id":"production","label":"งานอยู่ที่ไหน","title":"งานอยู่ที่ไหน"},{"id":"pmix","label":"PMIX / Program","title":"PMIX / Cutting Program"},{"id":"cutting","label":"Cutting","title":"Cutting — ตัด"},{"id":"bending","label":"Bending","title":"Bending — พับ"},{"id":"spot","label":"Spot Nut","title":"Spot Nut"},{"id":"welding","label":"Welding","title":"Welding — เชื่อม"},{"id":"grinding","label":"Grinding","title":"Grinding — เจียร"},{"id":"scan","label":"Workflag Scan","title":"สแกนงาน"},{"id":"qc","label":"QC","title":"ตรวจสอบคุณภาพ"},{"id":"rework","label":"Defect / Rework","title":"Defect & Rework Management"},{"id":"packing","label":"Packing","title":"Packing"},{"id":"delivery","label":"Delivery","title":"แผนส่งมอบ"},{"id":"assistant","label":"Production Assistant","title":"Production Assistant"},{"id":"tasks","label":"Improvement","title":"งานปรับปรุงและปัญหา"},{"id":"vision","label":"Vision Lab","title":"ทดลองจำแนกภาพ"},{"id":"simulation","label":"Simulation","title":"Simulation Lab"},{"id":"master","label":"Master Data","title":"Master Data"},{"id":"data","label":"Data Management","title":"Data Management"},{"id":"integration","label":"Module Integration","title":"Module Integration"},{"id":"settings","label":"บัญชี / ตั้งค่า","title":"บัญชีและฐานข้อมูล"}];
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=value=>String(value??'').trim();
const norm=value=>text(value).toLocaleLowerCase('th');
const num=value=>value===null||value===undefined?'—':Number(value).toLocaleString('th-TH');
const clock=value=>value?new Date(value).toLocaleString('th-TH-u-ca-gregory',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'}):'—';
const due=value=>value?clock(value+'T12:00:00+07:00').split(' ')[0]:'—';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const deadline=days=>{const d=new Date(today()+'T12:00:00+07:00');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);};
MENU.push({id:'issue',label:'แจ้งปัญหา',title:'แจ้งปัญหา'},{id:'flow',label:'คิวงานผลิต',title:'คิวงานผลิต'},{id:'factory3d',label:'Factory Live',title:'Factory Live'});
const ACTIVE={weekly:'ตารางรายสัปดาห์',scan:'สแกนงาน',production:'งานอยู่ที่ไหน',pmix:'PMIX',planning:'กระดานวางแผนงาน'};
const SESSION_KEY='sm-lab-real-trial-session';
const PROCESS={
  10:['POS','รับใบสั่งผลิต','รอผลิต'],20:['PMIXS','เริ่มเตรียมโปรแกรม','PMIX'],25:['PMIXF','เตรียมโปรแกรมเสร็จ','PMIX'],
  30:['CUS','เริ่มตัด','ตัด'],35:['CUF','ตัดเสร็จ','ตัด'],40:['BNS','เริ่มพับ','พับ'],45:['BNF','พับเสร็จ','พับ'],
  46:['WVD','รอเวนเดอร์','พับ'],47:['WST','รอ SODICK','พับ'],50:['WES','เริ่มเชื่อม','เชื่อม'],55:['WEF','เชื่อมเสร็จ','เชื่อม'],
  60:['GRS','เริ่มเจียร','เจียร'],65:['GRF','เจียรเสร็จ','เจียร'],70:['QCS','เริ่มตรวจ','QC'],75:['QCF','ตรวจเสร็จ','QC'],
  80:['PKS','เริ่มแพ็ค','แพ็ค'],85:['PKF','แพ็คเสร็จ','แพ็ค']
};
const DEPTS=['ทั้งหมด','รอผลิต','PMIX','ตัด','พับ','เชื่อม','เจียร','QC','แพ็ค','ไม่ระบุ'];
const PMIX_FILTERS={'all':'ทั้งหมด','waiting':'รอเตรียม','working':'กำลังเตรียม','history':'มีประวัติ PMIX','review':'ตรวจสอบสถานะ'};
let snapshotReadAt=null;
let session=null, refreshPromise, view='production', snapshot=null, fetching=false, toastTimer;
let productionFilter={dueMode:'all',fromDue:'',toDue:'',search:'',dept:'ทั้งหมด',sort:'due',page:0};
let pmixFilter={search:'',group:'waiting',window:'all',page:0,smtSort:0};
const printSelection=new Set();
let scanValues=[], scanError='', scanReceipt='', scanEvent='', saving=false;
let stream=null, frameTimer, cameraGeneration=0, cameraBusy=false;
const jobs=()=>snapshot?.jobs||[];
const jobFor=value=>jobs().find(row=>norm(row.order_no)===norm(value));
function showToast(message,bad=false){
  const box=$('toast');box.textContent=message;box.className=bad?'error':'';box.style.display='block';
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.style.display='none',4300);
}
function showLogin(message='',bad=false){
  endIntro();dispatchDay='';dispatchWeek=false;clearDispatchPrint();resetFields();scanMode='scan';scanHistory=[];scanHistoryKey++;
  verifiedCreatorId=null;$('roleMenu').hidden=$('roleOpen').hidden=true;closeView();
  sfAmbientStop?.();
  if($('navBody'))$('menuSearch').value='';
  $('printList').replaceChildren();$('smProductionPrint').replaceChildren();$('planPrint').replaceChildren();
  $('sourceStatus').textContent='';$('toast').style.display='none';$('toast').textContent='';capacityPanel='cpChart';
  drawer(false);route='';routes.clear();navVersion++;workTab='list';extraWork=false;
  document.title='เข้าสู่ระบบ · SM LAB';$('password').type='password';$('passwordToggle').textContent='แสดง';$('passwordToggle').setAttribute('aria-pressed','false');
  pmixFilter={search:'',group:'waiting',window:'all',page:0,smtSort:0};printSelection.clear();scanValues=[];scanError='';scanReceipt='';scanEvent='';
  $('detail').close();
  $('holeTrial')?.close();smCapacity.reset();floor.reset();stopCamera();cancelPlanningDrag();planBoard=null;published=null;planOffline=false;sfScope='all';sfDept='all';sfDay='';sfSearch='';sfDoc=false;sfFilter='all';sfPage=0;sfReadFailed=false;sfTVPrev=new Map();sfTVSnap=null;clearJobImages();$('workspace').hidden=true;$('login').hidden=false;
  smWorkClear();$('content').replaceChildren();$('detailBody').replaceChildren();$('detailTitle').textContent='';$('printList').replaceChildren();
  const box=$('loginMessage');box.textContent=message;box.className=bad?'bad':'';
}
let sessionGeneration=0;
function setSession(value,renewal=false){
  if(!renewal){sessionGeneration++;refreshPromise=null}
  session=value;
  try{if(value)sessionStorage.setItem(SESSION_KEY,JSON.stringify(value));else sessionStorage.removeItem(SESSION_KEY);}catch{}
}
async function req(route,body,authenticated=false){
  if(previewMode)throw Error('PREVIEW_ONLY');
  const headers={apikey:KEY,'Content-Type':'application/json'};
  if(authenticated&&session?.access_token)headers.Authorization='Bearer '+session.access_token;
  const fallback=new AbortController(),timer=setTimeout(()=>fallback.abort(),20000);
  try{
    const res=await fetch(API+route,{method:'POST',headers,body:JSON.stringify(body),signal:fallback.signal,cache:'no-store'});
    const data=await res.json().catch(()=>null);
    if(!res.ok)throw Object.assign(new Error(data?.message||data?.msg||'REQUEST_FAILED'),{status:res.status});
    return data;
  }finally{clearTimeout(timer);}
}
async function rpc(name,body={}){
  if(previewMode){
    if(name==='sm_lab_floor'&&Object.keys(body.p_data||{}).join()==='after')
      return previewMode.events.filter(e=>e.seq>body.p_data.after).slice(0,500);
    return previewMode.read(name,body);
  }
  const generation=sessionGeneration,original=session;
  const check=()=>{if(generation!==sessionGeneration)throw Error('SESSION_CHANGED')};
  const send=async()=>{
    const result=await req('/rest/v1/rpc/'+name,body,true);
    check();return result;
  };
  try{return await send();}
  catch(error){
    if(error.status!==401||!session?.refresh_token)throw error;
    check();
    // A parallel call may already have renewed this login.
    if(session===original){
      refreshPromise??=req('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token})
        .then(value=>{check();setSession(value,true)})
        .finally(()=>{if(generation===sessionGeneration)refreshPromise=null});
      await refreshPromise;
    }
    check();return send();
  }
}
function uiError(error){
  const names={TRIAL_ACCESS_REQUIRED:'บัญชีนี้ยังไม่มีสิทธิ์เปิดข้อมูลทดลอง',EMPLOYEE_NOT_FOUND:'ไม่พบรหัสพนักงานใน Workflag',ORDER_NOT_FOUND:'ไม่พบใบสั่งผลิตในข้อมูลล่าสุด',INVALID_SCAN:'ข้อมูลสแกนไม่ครบหรือรหัสไม่ถูกต้อง',SCAN_ID_MISMATCH:'รายการนี้เปลี่ยนไป กรุณาเริ่มสแกนใหม่'};
  return names[error?.message]||(error?.status===401?'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง':'เชื่อมต่อ Supabase ไม่สำเร็จ กรุณาลองอีกครั้ง');
}
async function loadSnapshot(refreshImages=false){
  if(previewMode)return;
  if(fetching)return;
  fetching=true;$('refresh').disabled=true;
  try{
    const activeGeneration=sessionGeneration;
    await readPlan();
    if(sessionGeneration!==activeGeneration)return;
    const result=await rpc('sm_trial_read');
    const [,floorSynced]=await Promise.all([showViewSwitch(),floor.sync()]);
    if(!Array.isArray(result?.jobs))throw Error('BAD_SNAPSHOT');
    if(!snapshot||refreshImages)await loadJobImages();
    // Identical reprints never add to counts. Retain distinct production orders even when they share a customer PO.
    const prints=new Set();
    result.jobs=result.jobs.filter(r=>{
      if(!r.order_no)return true;
      const k=JSON.stringify(r);
      if(prints.has(k))return false;
      prints.add(k);return true;
    });
    if(refreshImages)smCapacity.refreshBom();
    snapshotReadAt=new Date();snapshot=result;sfReadFailed=false;$('sourceStatus').textContent='อัปเดต Supabase '+clock(snapshot.source?.completed_at);
    if($('workspace').hidden){floor.prefs();$('login').hidden=true;$('workspace').hidden=false;beginDispatch(floorSynced);}
    else if(!scanPage()||!stream)render(floorSynced);
  }catch(error){
    if(!snapshot||error.status===401||error.status===403){
      snapshot=null;setSession(null);showLogin(uiError(error),true);
    }else {
      sfReadFailed=true;sfFreshness();$('sourceStatus').textContent=mobileSourceText();showToast(uiError(error),true);
    }
  }finally{fetching=false;$('refresh').disabled=false;}
}
function initialView(){
  const id=location.hash.slice(1);
  return id==='weekly'||MENU.some(m=>m.id===id)?id:'dashboard';
}
// Navigation state stays in this tab. URLs contain only the module name.
const sections=[
 ['งานหลัก',['dispatch','dashboard','production','weekly','scan','issue','orders','qc']],
 ['วางแผนการผลิต',['planning','capacity','simulation','pmix','engineering']],
 ['หน้างานผลิต',['flow','factory3d','cutting','bending','spot','welding','grinding']],
 ['คุณภาพและติดตาม',['rework','tasks','assistant','vision']],
 ['คลังและจัดส่ง',['purchasing','stock','packing','delivery']],
 ['จัดการระบบ',['data','master','integration','settings']]
];
const uiPath={
 dispatch:'M2 5h12v12H8m-4 0H2z M14 9h5l3 5v3h-2m-4 0h-2 M8 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M20 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 gear:'M19.4 10.3 21.9 10.7 21.9 13.3 19.4 13.7 18.4 16.0 19.9 18.1 18.1 19.9 16.0 18.4 13.7 19.4 13.3 21.9 10.7 21.9 10.3 19.4 8.0 18.4 5.9 19.9 4.1 18.1 5.6 16.0 4.6 13.7 2.1 13.3 2.1 10.7 4.6 10.3 5.6 8.0 4.1 5.9 5.9 4.1 8.0 5.6 10.3 4.6 10.7 2.1 13.3 2.1 13.7 4.6 16.0 5.6 18.1 4.1 19.9 5.9 18.4 8.0z M15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0',
 printer:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
 previous:'M15 6l-6 6 6 6',
 issue:'M12 3L2 21h20L12 3Z M12 9v5 M12 17v1',
 weekly:'M3 5h18v16H3z M3 10h18 M3 15h18 M9 10v11 M15 10v11 M7 3v4 M17 3v4',
 factory3d:'M3 4h18v13H3z M8 21h8 M12 17v4 M10 7l5 3.5-5 3.5z',
 dashboard:'M3 3h7v7H3z M14 3h7v11h-7z M3 14h7v7H3z M14 18h7v3h-7z',
 production:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13z M15 9a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
 scan:'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M7 8v8m3-8v8m4-8v8m3-8v8',
 orders:'M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6m-6 4h4',
 qc:'M12 2l8 3v7q0 6-8 10-8-4-8-10V5z M8 12l3 3 5-6',
 planning:'M3 5h18v16H3z M7 3v4m10-4v4M3 10h18m-14 4h3m3 3h4',
 capacity:'M3 19a10 10 0 1 1 18 0H3z M11 16l5-7',
 cutting:'M3 21V9l6 4V9l6 4V4h5l1 17zM7 17h1m4 0h1m4 0h1',
 rework:'M20 4a6 6 0 0 1-7 8L6 20a2 2 0 0 1-3-3l8-7a6 6 0 0 1 8-8l-4 4 2 2z',
 stock:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5',
 data:'M4 20V4m0 16h17M8 16v-4m5 4V6m5 10V9',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
 camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
 refresh:'M20 11a8 8 0 1 0-1 6M20 4v7h-7',back:'M20 12H4m7-7-7 7 7 7',menu:'M3 5h18M3 12h18M3 19h18',
 arrow:'M9 6l6 6-6 6',close:'M6 6l12 12M18 6 6 18',exit:'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5'
};
function glyph(key){return '<svg aria-hidden="true" class="uiIcon" viewBox="0 0 24 24"><path d="'+(uiPath[key]||uiPath.list)+'"/></svg>'}
const uiLabel=id=>ACTIVE[id]||floor.titles[id]||MENU.find(m=>m.id===id)?.label||'SM LAB';
const uiGroup=id=>sections.findIndex(s=>s[1].includes(id));
// Both entry points use the original SM FLOW matrix and its existing filters.
const workRoute=tab=>tab==='week'?'weekly':'production';
const activeRoute=()=>view==='production'?workRoute(workTab):view;
function navButton(id,label,groupWork=false){
 const active=id===activeRoute()||(groupWork&&id==='production'&&activeRoute()==='weekly');
 return '<button class="nav-item '+(active?'active':'')+'" type="button" data-nav="'+id+'" '+(active?'aria-current="page"':'')+'>'+glyph(id)+esc(label)+'</button>';
}
function nav(){
 if(previewMode)return roleNav();
 const current=uiGroup(view);
 $('sectionName').textContent='SM LAB  /  '+sections[current][0];
 document.title=uiLabel(activeRoute())+' · SM LAB';
 $('menu').innerHTML=sections.map(([name,ids],i)=>{
  const links=ids.map(id=>navButton(id,uiLabel(id))).join('');
  return i?'<details class="group" '+(i===current?'open':'')+'><summary>'+glyph(ids[0])+name+glyph('arrow')+'</summary>'+links+'</details>':'<div class="firstLinks">'+links+'</div>';
 }).join('');
 $('mobileMenu').innerHTML=[['dispatch','แผนส่ง'],['production','หางาน'],['scan','สแกน'],['qc','ตรวจ QC']].map(([id,label])=>navButton(id,label,true)).join('')+'<button class="nav-item '+(!['dispatch','production','scan','qc'].includes(view)?'active':'')+'" type="button" data-menu>'+glyph('menu')+'เมนู</button>';
 $('backPage').hidden=!history.state?.smBack;
 $('menuSearch').value='';
 $('menuEmpty').hidden=true;
}
function drawer(open){
 const d=$('navSheet');
 if(open){$('drawerBody').append($('navBody'));if(!d.open)d.showModal();$('drawerClose').focus()}
 else {if(d.open)d.close();$('rail').append($('navBody'))}
}
$('navSheet').onclose=()=>{if(!$('navSheet').open)drawer(false)};
$('drawerClose').onclick=()=>drawer(false);
$('navSheet').onclick=e=>{if(e.target===$('navSheet')&&e.clientX>$('navSheet').getBoundingClientRect().right)drawer(false)};
$('menuSearch').oninput=e=>{
 const q=norm(e.target.value);
 if(!q){nav();return}
 let count=0;
 for(const b of $('menu').querySelectorAll('[data-nav]')){
  b.hidden=!norm(b.textContent+' '+(b.dataset.nav==='weekly'?'SM FLOW งานอยู่ที่ไหน ':'')+b.dataset.nav+' '+sections[uiGroup(b.dataset.nav)][0]).includes(q);if(!b.hidden)count++;
 }
 for(const g of $('menu').querySelectorAll('details')){g.hidden=![...g.querySelectorAll('button')].some(b=>!b.hidden);g.open=!g.hidden}
 $('menuEmpty').hidden=!!count;
};
$('menuSearch').onkeydown=e=>{if(e.key==='Enter')$('menu').querySelector('button:not([hidden])')?.click()};
$('menu').addEventListener('toggle',e=>{if(e.target.open&&!$('menuSearch').value)for(const g of $('menu').querySelectorAll('details'))if(g!==e.target)g.open=false},true);
$('sideToggle').onclick=()=>{
 if(matchMedia('(max-width: 980px)').matches){drawer(true);return}
 const collapsed=$('workspace').classList.toggle('compact');$('sideToggle').setAttribute('aria-expanded',String(!collapsed));
};
$('backPage').onclick=()=>history.back();
$('passwordToggle').onclick=()=>{
 const show=$('password').type==='password';$('password').type=show?'text':'password';
 $('passwordToggle').textContent=show?'ซ่อน':'แสดง';$('passwordToggle').setAttribute('aria-pressed',String(show));
};
let workTab='list',extraWork=false,capacityPanel='cpChart';
const routes=new Map();
let route='',navVersion=0;
function remember(){
 if(!route||!snapshot)return;
 routes.set(route,{id:view,y:window.scrollY,
  queue:view==='flow'?{sfScope,sfDept,sfDay,sfSearch,sfDoc,sfFilter,sfPage}:null,
  workTab,extraWork,capacityPanel,floor:floor.capture(),prod:{...productionFilter},pmix:{...pmixFilter},metric:smWorkMetric,po:smWorkPO,name:smWorkName,dir:smWorkDirection,month:smMonthlyMonth,monthly:smMonthlySelection,weekly:smMonitorSelection,sort:smMonitorSort,
  positions:[...$('content').querySelectorAll('.sm-monitor-scroll,.sm-month-grid,.trial-table,.pl-backlog-items,.pl-calendar-scroll,.cp-scroll')].map(el=>[el.scrollLeft,el.scrollTop])});
 if(routes.size>100)routes.delete(routes.keys().next().value);
}
function restore(info){
 if(!info)return;
 if(view==='flow'&&info.queue)({sfScope,sfDept,sfDay,sfSearch,sfDoc,sfFilter,sfPage}=info.queue);
 workTab=info.workTab;extraWork=info.extraWork;capacityPanel=info.capacityPanel;Object.assign(productionFilter,info.prod);Object.assign(pmixFilter,info.pmix);
 smWorkMetric=info.metric;smWorkPO=info.po;smWorkName=info.name;smWorkDirection=info.dir;smMonthlyMonth=info.month;smMonthlySelection=info.monthly;smMonitorSelection=info.weekly;smMonitorSort=info.sort;
}
function recordRoute(id,replace=false){
 if(previewMode){
  if(!replace&&route)previewStack.push({id:activeRoute(),key:route});
  route=crypto.randomUUID();return;
 }
 route=crypto.randomUUID();
 history[replace?'replaceState':'pushState']({smRoute:route,smBack:!replace},'','#'+id);
 $('backPage').hidden=replace;
}
function navigate(id,opt={}){
 if(dispatchIntro&&id!=='factory3d'&&id!=='dispatch')return;
 if(id==='dispatch')endIntro();
 const target=id;
 if(id==='weekly')id='production';
 if(!previewAllows(id))return;
 if(previewMode&&opt.pop)opt={...opt,previewBack:true,pop:false};
 if(!MENU.some(m=>m.id===id)||!snapshot)return;
 if((id==='scan'||id==='issue')&&scanMode!==id){
  if(saving||scanPending){showToast('โปรดตรวจผลการส่งรายการเดิมก่อน',true);return}
  if(id==='issue'&&scanMode==='scan'&&scanPage()&&(scanValues.length||scanPicks.length)){
    scanError='';scanReceipt=scanBlock||'แจ้งปัญหาสำหรับใบผลิตเดิม';
    if(scanValues.length>=2){scanValues.length=2;scanQty='';scanEvent='';scanReceipt='ระบุเฉพาะจำนวนชิ้นที่พบปัญหา'}
  }else{
    if(scanValues.length&&!opt.pop&&!confirm('เริ่มรายการใหม่และยกเลิกรายการที่กำลังกรอกหรือไม่'))return;
    resetFields();
  }
  scanMode=id;
 }
 drawer(false);
 if(route&&id===view&&!opt.pop&&!opt.previewBack&&!opt.filter&&!opt.job&&!opt.dept){
  if(id==='production'){const tab=target==='weekly'?'week':'list';if(tab!==workTab)changeWork(tab)}
  nav();window.scrollTo(0,0);return
 }
 const ticket=++navVersion;
 const info=opt.previewBack?routes.get(opt.key):opt.pop?routes.get(history.state?.smRoute):null;
 remember();
 if(info?.id===id)route=opt.previewBack?opt.key:history.state.smRoute;
 else recordRoute(target,!route||!!opt.pop||!!opt.previewBack);
 cancelScanFeedback();stopCamera();cancelPlanningDrag();if($('detail').open)$('detail').close();
 $('holeTrial')?.close();$('smMonthlyDialog')?.close();
 sfAmbientStop?.();floor.close();view=id;restore(info);
 if(opt.dept){smWorkClear();workTab='list';productionFilter.dept=opt.dept}
 if(id==='production'&&!info)workTab=target==='weekly'?'week':'list';
 if(floor.titles[id]&&id!=='capacity')floor.prepare(id,info?.floor,opt);
 nav();const result=render(opt.floorSynced===true);window.scrollTo(0,0);
 if(scanPage())void updateScanHistory();
 $('screenTitle').focus({preventScroll:true});
 Promise.resolve(result).then(()=>requestAnimationFrame(()=>{
  if(ticket!==navVersion||!snapshot)return;
  if(info){
   $('content').querySelectorAll('.sm-monitor-scroll,.sm-month-grid,.trial-table,.pl-backlog-items,.pl-calendar-scroll,.cp-scroll').forEach((el,i)=>{if(info.positions[i])el.scrollTo(...info.positions[i])});
   window.scrollTo(0,info.y);
  }
  if(opt.job&&jobFor(opt.job)&&$('fhList'))floor.job(opt.job,true);
 }));
}
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('popstate',()=>{
 if(!snapshot||$('workspace').hidden)return;
 const dialog=document.querySelector('dialog[open]');
 if(dialog&&route&&history.state?.smRoute!==route){
  history.pushState({smRoute:route,smBack:!!history.state?.smRoute},'','#'+activeRoute());
  if(dialog.id==='floorDialog')floor.dismiss();else dialog.close();
  return;
 }
 navigate(initialView(),{pop:true});
});
function changeWork(tab,change){
 if(!['list','week','month'].includes(tab))return;
 if(tab!==workTab){remember();recordRoute(workRoute(tab))}
 workTab=tab;change?.();nav();render();window.scrollTo(0,0);
}


function render(floorSynced=false){
  $('screenTitle').textContent=activeRoute()==='weekly'?'งานอยู่ที่ไหน · รายสัปดาห์':ACTIVE[view]||floor.titles[view]||MENU.find(m=>m.id===view)?.title||'SM LAB';
  if(view==='dispatch')return renderDispatch();
  else if(view==='production')renderProduction();
  else if(view==='pmix')renderPMIX();
  else if(scanPage())renderScan();
  else if(view==='planning')renderPlanningBoard();
  else if(view==='capacity')return smCapacity.render();
  else if(view==='flow')return sfDoc?renderShop():loadFlow(floorSynced===true);
  else if(view==='factory3d')sfFactory();
  else return floor.render(floorSynced===true);
}
// One order, one position: projection of the latest authenticated Workflag snapshot.
