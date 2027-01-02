const SM_WORK_METRICS=[
  ['open','งานค้างทั้งหมด',''],['movedToday','สแกนวันนี้','is-good'],
  ['stalled','เกิน 2 วัน / ไม่เคยสแกน','is-warn'],['conflict','สแกนขัดกัน','is-danger'],
  ['overdue','เลยวันส่ง','is-overdue']
];
const SM_WORK_SORTS={due:'วันส่ง Sodick',invoice_date:'วันส่ง SMT',po:'เลข PO',name:'ชื่องาน',remaining:'จำนวนคงเหลือ',last_scan:'เวลาสแกน'};
const SM_DOCUMENT_STAGES=[
  ['DRAWING','รับแบบ DWG / PDF'],
  ['SOLIDWORKS','สร้าง 3D SolidWorks'],
  ['PROCESS_RECORD','สร้าง Process Record / แบบพับ'],
  ['BOM','สร้าง BOM / Breakdown Cost'],
  ['WORKING_TIME','สร้าง Working Time'],
  ['FLAT_PATTERN','คลี่ 3D เป็น DXF / DWG'],
  ['CUTTING_PROGRAM','เขียน Cutting Program ตาม Set'],
  ['NC_EXPORT','Export PDF / MCODE / GCODE'],
  ['WI','สร้าง WI Spot Nut / Kitting / Assembly'],
  ['CHECKSHEET','สร้าง Check Sheet'],
  ['CHECKSHEET_PDF','Export Check Sheet เป็น PDF']
];
const SM_WORK_PAGE=60;
let smWorkMetric='open',smWorkPO='',smWorkName='',smWorkDirection=1,smWorkPrintDocs=true,smWorkPrinting=false;

function smWorkSearch(row){
  const f=productionFilter;
  const tokens=norm(f.search).split(/\s+/).filter(Boolean);
  return tokens.every(token=>searchMatch(row,token)||norm(row.last_employee).includes(token)||status(row).some(v=>norm(v).includes(token)))
    && norm(row.po).includes(norm(smWorkPO))
    && norm(row.name).includes(norm(smWorkName))
    && (f.dept==='ทั้งหมด'||status(row)[2]===f.dept);
}
function smWorkMatrixRows(){
  const span=deliveryWindow(productionFilter.dueMode);
  return jobs().filter(r=>smWorkSearch(r)&&(!span||(planValidDate(r.due)&&r.due>=span[0]&&r.due<=span[1])));
}
function smWorkSummary(){
  const items=smMonitorItems(smWorkMatrixRows());
  return SM_WORK_METRICS.map(([id,label,tone])=>'<button type="button" class="'+tone+'" data-sm-work-metric="'+id+'" aria-pressed="'+(id===smWorkMetric)+'">'
    +'<span>'+label+'</span><b>'+num(id==='open'?items.length:items.filter(item=>item[id]).length)+'</b><small>PO</small></button>').join('');
}
function mobileSourceText(){
 return (sfReadFailed?'อัปเดตไม่สำเร็จ · ':'')+'ต้นทาง '+clock(snapshot?.source?.completed_at);
}
function mobileSource(){
 return '<div class="mobileSource'+(sfReadFailed?' is-stale':'')+'" role="status">'+esc(mobileSourceText())+'</div>';
}
function renderProduction(){
 const f=productionFilter;
 const tabs=[['list','รายการงาน','list'],['week','รายสัปดาห์','data'],['month','รายเดือน','planning']];
 const bar='<div class="viewSwitch" aria-label="มุมมองงาน">'+tabs.map(([key,label,icon])=>'<button type="button" data-tab="'+key+'" aria-pressed="'+(workTab===key)+'">'+glyph(icon)+label+'</button>').join('')+'</div>';
 const search='<label class="sm-production-search" for="search"><input id="search" type="search" aria-label="ค้นหาใบงาน" autocomplete="off" placeholder="ใบงาน / PO / ขั้นตอน / รหัสผู้สแกน" value="'+esc(f.search)+'"></label>';
 const filters=[f.dept!=='ทั้งหมด'?f.dept:'',smWorkName,smWorkPO].filter(Boolean).join(' · ');
 const filterNote=filters?'<div class="inlineNote">กรองตาม '+esc(filters)+' '+btn('ล้างตัวกรอง','data-clear-work')+'</div>':'';
 $('content').innerHTML='<div class="sm-production">'+'<div class="workBar">'+bar+(workTab==='month'?'':search)+'</div>'+
  (workTab==='month'?smMonthlyRender(jobs()):duePicker()+filterNote+(workTab==='week'?smMonitorRender(smWorkMatrixRows()):
  '<section id="smWorkSummary" class="sm-summary" aria-label="กรองงานค้าง">'+smWorkSummary()+'</section>'+smMonthlySelectionMarkup()+smMonitorSelectionMarkup()+'<div id="results"></div>'))+'</div>';
 if(workTab==='month'){smMonthlyBind();return}
 bindDuePicker();if(workTab==='week')smMonitorBind();
 $('search').oninput=e=>{
  f.search=e.target.value;f.page=0;
  if(workTab==='week'){
   const matrix=$('smMonitorMatrix'),old=matrix.querySelector('.sm-monitor-scroll'),x=old.scrollLeft;
   matrix.outerHTML=smMonitorRender(smWorkMatrixRows());smMonitorBind();
   $('smMonitorMatrix').querySelector('.sm-monitor-scroll').scrollLeft=x;
  }else{$('smWorkSummary').innerHTML=smWorkSummary();productionResults()}
 };
 if(workTab==='week')return;
 for(const id of ['smMonthlyClear','smMonitorClear'])if($(id))$(id).onclick=()=>{smMonthlySelection=null;smMonitorSelection=null;f.page=0;renderProduction()};
 $('smWorkSummary').onclick=e=>{
   const card=e.target.closest('[data-sm-work-metric]');if(!card)return;
   smWorkMetric=smWorkMetric===card.dataset.smWorkMetric?'open':card.dataset.smWorkMetric;smMonthlySelection=null;smMonitorSelection=null;f.page=0;
   renderProduction();
 };
 productionResults();
}

function smWorkItems(){
  const f=productionFilter,rows=smWorkMatrixRows();
  const monthly=smMonthlySelection?new Set(smMonthlySelectedRows(jobs()).map(row=>norm(row.order_no))):null;
  const items=smMonitorItems(rows).filter(item=>
    (smWorkMetric==='open'||item[smWorkMetric])
    && (!smMonitorSelection||smMonitorMatches(item,smMonitorSelection))
    && (!monthly||monthly.has(norm(item.row.order_no))));
  return items.sort((a,b)=>{
    const left=f.sort==='invoice_date'?smWorkSmt(a.row):a.row[f.sort];
    const right=f.sort==='invoice_date'?smWorkSmt(b.row):b.row[f.sort];
    if(left==null||left==='')return right==null||right===''?a.row.order_no.localeCompare(b.row.order_no,'en',{numeric:true}):1;
    if(right==null||right==='')return -1;
    const comparison=f.sort==='remaining'?Number(left)-Number(right):String(left).localeCompare(String(right),'th',{numeric:true});
    return smWorkDirection*comparison||a.row.order_no.localeCompare(b.row.order_no,'en',{numeric:true});
  });
}
function smWorkHeader(){
  const smtSort=productionFilter.sort==='invoice_date';
  return '<tr><th scope="col">วันส่ง Sodick</th><th scope="col"'+(smtSort?' aria-sort="'+(smWorkDirection===1?'ascending':'descending')+'"':'')+'>'
    +'<button type="button" id="smWorkSmtSort">วันส่ง SMT '+(smtSort?(smWorkDirection===1?'↑':'↓'):'↕')+'</button></th><th scope="col">เหลือ</th><th scope="col" class="sm-job-heading">'
    +'<button type="button" data-sm-work-filter="po" aria-pressed="'+!!smWorkPO+'" title="กรองหรือเรียงเลข PO">PO ↕</button> / '
    +'<button type="button" data-sm-work-filter="name" aria-pressed="'+!!smWorkName+'" title="กรองหรือเรียงชื่องาน">ชื่องาน ↕</button>'
    +'</th><th scope="col">เวลาเคลื่อนไหว</th><th scope="col">หลักฐานเอกสาร</th></tr>';
}
let smtRows=null,smtByJob=new Map();
function smWorkSmt(row){
  if(!row)return null;
  if(published)return resolveSmt(plannedSmt(sharedRank(row.order_no)||{}),row);
  const current=session&&snapshot?planEnsure():planBoard;
  const list=(current?.original||current)?.jobs;
  if(smtRows!==list){smtRows=list;smtByJob=new Map((list||[]).map(j=>[j.id,plannedSmt(j)]))}
  return resolveSmt(smtByJob.get(row.order_no),row);
}
function smWorkSmtCell(row){
  const date=smWorkSmt(row);
  return '<td class="sm-due sm-smt">'+(date?'<time datetime="'+esc(date)+'">'+esc(due(date))+'</time>'
    :'<span aria-label="ยังไม่มีวันส่ง SMT">—</span>')+'</td>';
}
function smWorkProgress(item){
  const row=item.row,[code,label]=status(row),rank=SM_MONTH_RANK[code];
  const invoiced=row.has_invoice===true||!['','-','0','N/A','NULL','NONE','—'].includes(String(row.invoice_no??'').trim().toUpperCase());
  const known=invoiced||Number.isInteger(rank),stage=invoiced?9:known?rank+1:null;
  const flags=[item.conflict?'สแกนขัดกัน':'',item.overdue?'เลยวันส่ง':'',
    item.stalled&&row.last_scan?'ไม่พบสแกนเกิน 2 วัน':item.movedToday?'สแกนวันนี้':''].filter(Boolean);
  const tone=item.overdue||item.conflict?'danger':item.stalled?'warn':'good';
  const step=invoiced?'มีเลข Invoice · 100%':code==='PKF'?'แพ็กเสร็จ · '+(row.has_invoice===false||'invoice_no' in row?'รอเลข Invoice':'ยังยืนยัน Invoice ไม่ได้'):known?label+' ('+code+')':label;
  return '<div class="sm-work-progress is-'+tone+'">'
    +'<div class="sm-work-track" '+(known?'role="progressbar" aria-label="'+esc(step)+'" aria-valuemin="0" aria-valuemax="9" aria-valuenow="'+stage+'"':'aria-hidden="true"')+'>'
    +(known?'<span style="width:'+Math.round(stage/9*100)+'%"></span>':'')+'</div>'
    +'<div class="sm-work-progress-caption"><strong>'+esc(step)+'</strong>'
    +(row.last_employee&&!row.conflict?'<small>ผู้สแกน '+esc(row.last_employee)+'</small>':'')
    +(row.trial_scan?'<span class="trial-tag">ทดลอง</span>':'')
    +(!row.last_scan&&known?'<small>จาก POonline</small>':'')
    +(flags.length?'<small class="sm-work-flags">'+esc(flags.join(' · '))+'</small>':'')+'</div></div>';
}
function smWorkDocumentStages(row){
  const confirmed=new Set(Array.isArray(row.document_stages)?row.document_stages:[]);
  return SM_DOCUMENT_STAGES.map(([key,label])=>({label,confirmed:confirmed.has(key)}));
}
function smWorkDocuments(row,printing){
  const stages=smWorkDocumentStages(row),count=stages.filter(stage=>stage.confirmed).length;
  const next=stages.findIndex(stage=>!stage.confirmed);
  const drawing=row.drawing?' · เลขแบบ '+row.drawing:'';
  const photo=imageNameFor(row)?'มีรูปงาน':'';
  return '<div class="sm-doc-summary"><div class="sm-doc-line">'
    +'<span class="sm-doc-progress" aria-hidden="true">'+stages.map((stage,i)=>'<i'+(stage.confirmed?' class="is-confirmed"':'')+' title="'+esc((i+1)+'. '+stage.label+(stage.confirmed?' · พบหลักฐาน':' · รอยืนยัน'))+'"></i>').join('')+'</span>'
    +'<strong>'+count+' / '+stages.length+' ขั้น</strong></div><div class="sm-doc-caption">'
    +'<small>'+esc((next<0?'ครบตามหลักฐาน':'รอยืนยัน '+(next+1)+'. '+stages[next].label)+drawing)+'</small>'
    +(photo?'<small class="sm-doc-photo">'+photo+'</small>':'')
    +(printing?'':'<button type="button" class="sm-doc-open" data-sm-work-docs="'+esc(row.order_no)+'">ดู 11 ขั้น</button>')+'</div></div>';
}
function smWorkOpenDocuments(order){
  const row=jobFor(order);
  if(!row)return;
  const stages=smWorkDocumentStages(row);
  $('detailTitle').textContent='หลักฐานเอกสาร · '+row.order_no;
  $('detailBody').innerHTML=(row.drawing?'<p>เลขแบบ '+esc(row.drawing)+'</p>':'')
    +'<ol class="sm-doc-list">'+stages.map(stage=>'<li><span>'+esc(stage.label)+'</span><small'+(stage.confirmed?' class="is-confirmed"':'')+'>'
      +(stage.confirmed?'พบหลักฐาน':'รอยืนยัน')+'</small></li>').join('')+'</ol>'
    +btn('ดูรายละเอียดใบงาน','data-back-job="'+esc(order)+'"');
  if(!$('detail').open)$('detail').showModal();$('detail').scrollTop=0;
}
function docLink(row){
 const steps=smWorkDocumentStages(row);
 return btn('หลักฐาน '+steps.filter(s=>s.confirmed).length+'/'+steps.length,'data-sm-work-docs="'+esc(row.order_no)+'"');
}
function smWorkRow(item,docs=true,printing=false){
  const row=item.row;
  const open=' data-open="'+esc(row.order_no)+'"';
  const reference=[row.material,row.drawing].filter(Boolean).join(' · ');
  const title=printing?'<strong>'+esc(row.order_no)+'</strong>':'<button type="button"'+open+'>'+esc(row.order_no)+'</button>';
  return '<tr><td class="sm-due">'+(item.overdue?'<span class="trial-badge warn">'+esc(due(row.due))+'</span>':esc(due(row.due)))+'</td>'
    +smWorkSmtCell(row)
    +'<td class="sm-qty">'+num(row.remaining)+' ชิ้น</td><td class="sm-job-cell"><div class="job-with-thumb">'+jobThumb(row)+'<div class="sm-job-info">'
    +title+'<span class="sm-job-name">'+esc(row.name||'—')+'</span><small>'+esc(reference||'—')+(row.po?' · PO '+esc(row.po):'')+'</small>'
    +smWorkProgress(item)+'</div></div></td>'
    +'<td class="sm-last"><small>'+esc(row.last_scan?clock(row.last_scan):'ยังไม่พบสแกน')+'</small></td>'
    +(docs?'<td class="sm-doc-cell">'+(printing?smWorkDocuments(row,true):docLink(row)+pmixShortcut(row.order_no))+'</td>':'')+'</tr>';
}
function productionResults(){
  const f=productionFilter,items=smWorkItems(),max=Math.max(1,Math.ceil(items.length/SM_WORK_PAGE));
  f.page=Math.min(f.page,max-1);
  const visible=items.slice(f.page*SM_WORK_PAGE,(f.page+1)*SM_WORK_PAGE);
  const filterLabel=[smWorkPO?'PO: '+smWorkPO:'',smWorkName?'ชื่องาน: '+smWorkName:'',SM_WORK_METRICS.find(metric=>metric[0]===smWorkMetric&&smWorkMetric!=='open')?.[1]].filter(Boolean).join(' · ');
  $('results').innerHTML=deliveryInfo(items.map(i=>i.row),'วันส่งในผลลัพธ์',num(items.length)+' ใบงาน')+'<section class="trial-card sm-detail"><header class="sm-detail-header"><div><h2>รายการใบงาน</h2>'
    +'<p>แสดง '+num(visible.length)+' / '+num(items.length)+' PO'+(filterLabel?' · '+esc(filterLabel):'')+'</p></div>'
    +'<div class="lineTools">'+btn('กรองและพิมพ์','id="workToggle" data-more-work aria-expanded="'+extraWork+'" aria-controls="workTools"')+'<button type="button" class="btn secondary tiny" id="smWorkReset" '+(filterLabel||f.search||f.dept!=='ทั้งหมด'||smMonitorSelection||smMonthlySelection||f.sort!=='due'||smWorkDirection!==1?'':'hidden')+'>ล้างตัวกรอง</button></div></header>'
    +'<div class="sm-detail-tools" id="workTools" '+(extraWork?'':'hidden')+'><label>แผนก<select id="department">'+options(DEPTS.map(d=>[d,d]),f.dept)+'</select></label>'
    +'<label>เรียงตาม<select id="jobSort">'+options(Object.entries(SM_WORK_SORTS),f.sort)+'</select></label>'
    +'<button type="button" class="btn secondary tiny" id="smWorkDirection" aria-label="สลับลำดับ">'+(smWorkDirection===1?'น้อย → มาก':'มาก → น้อย')+'</button>'
    +'<label><input type="checkbox" id="smWorkPrintDocs" '+(smWorkPrintDocs?'checked':'')+'>แสดงหลักฐานเอกสารในใบพิมพ์</label>'
    +'<button type="button" class="btn secondary tiny phoneOnly" data-sm-work-filter="po">กรอง PO</button><button type="button" class="btn secondary tiny phoneOnly" data-sm-work-filter="name">กรองชื่องาน</button><button type="button" class="btn secondary tiny" id="smWorkPrint" '+(!visible.length||smWorkPrinting?'disabled':'')+' aria-label="พิมพ์หน้านี้" title="พิมพ์หน้านี้" data-ui-tool="printer">'+glyph("printer")+'พิมพ์</button></div>'
    +'<div class="trial-table sm-detail-table" tabindex="0" aria-label="รายละเอียดงาน เลื่อนซ้ายขวาได้"><table><thead>'+smWorkHeader()+'</thead><tbody>'
    +(visible.length?visible.map(item=>smWorkRow(item)).join(''):'<tr><td colspan="6" class="empty-state">ไม่พบงานตรงกับตัวกรอง</td></tr>')+'</tbody></table></div>'
    +(max>1?'<div class="paging">'+btn('ก่อนหน้า','data-page="-1" '+(f.page===0?'disabled':''))+'<b>หน้า '+(f.page+1)+' / '+max+'</b>'
      +btn('ถัดไป','data-page="1" '+(f.page>=max-1?'disabled':''))+'</div>':'')+'</section>';
  watchJobThumbs($('results'),true);
  $('department').onchange=e=>{f.dept=e.target.value;f.page=0;renderProduction();};
  $('jobSort').onchange=e=>{const selected=e.target.value;f.sort=selected;f.page=0;smWorkDirection=1;productionResults();$('jobSort').focus({preventScroll:true});};
  $('smWorkDirection').onclick=()=>{smWorkDirection*=-1;f.page=0;productionResults();$('smWorkDirection').focus({preventScroll:true});};
  $('smWorkSmtSort').onclick=()=>{smWorkDirection=f.sort==='invoice_date'?-smWorkDirection:1;f.sort='invoice_date';f.page=0;productionResults();$('smWorkSmtSort').focus({preventScroll:true});};
  $('smWorkReset').onclick=()=>{smWorkClear();renderProduction();};
  $('smWorkPrintDocs').onchange=e=>{smWorkPrintDocs=e.target.checked;};
  $('smWorkPrint').onclick=()=>smWorkPrint(visible);
  $('results').querySelectorAll('[data-sm-work-filter]').forEach(b=>{b.onclick=()=>smWorkFilter(b.dataset.smWorkFilter);});
}
function smWorkClear(){
  Object.assign(productionFilter,{dueMode:'all',fromDue:'',toDue:'',dept:'ทั้งหมด',search:'',sort:'due',page:0});
  smWorkPO='';smWorkName='';smWorkDirection=1;smWorkMetric='open';smMonthlySelection=null;smMonitorSelection=null;
}
function smWorkFilter(key){
  const f=productionFilter,isPO=key==='po',label=SM_WORK_SORTS[key];
  $('detailTitle').textContent='ตัวกรอง '+label;
  $('detailBody').innerHTML='<form class="sm-detail-filter" id="smWorkFilterForm"><label>ค้นหาค่าในคอลัมน์นี้<input name="query" value="'+esc(isPO?smWorkPO:smWorkName)+'"></label>'
    +'<label>เรียงลำดับ<select name="direction">'+options([['keep','คงลำดับที่ใช้อยู่'],['1','เรียง A → Z / น้อย → มาก'],['-1','เรียง Z → A / มาก → น้อย']],'keep')+'</select></label>'
    +'<div><button type="button" class="btn secondary" id="smWorkClearColumn">ล้างคอลัมน์นี้</button><button type="submit" class="btn">ตกลง</button></div></form>';
  const submit=(value,direction)=>{
    if(isPO)smWorkPO=text(value);else smWorkName=text(value);
    if(direction!=='keep'){f.sort=key;smWorkDirection=Number(direction);}
    f.page=0;$('detail').close();renderProduction();
    $('results').querySelector('[data-sm-work-filter="'+key+'"]')?.focus({preventScroll:true});
  };
  const form=$('smWorkFilterForm');
  form.onsubmit=e=>{e.preventDefault();submit(form.elements.query.value,form.elements.direction.value);};
  $('smWorkClearColumn').onclick=()=>submit('','keep');
  $('detail').showModal();form.elements.query.focus();
}
async function smWorkPrint(items){
  if(smWorkPrinting||pmixPrinting)return;
  smWorkPrinting=true;$('smWorkPrint').disabled=true;
  const root=$('smProductionPrint'),docs=smWorkPrintDocs,account=session?.user?.id||session?.access_token;
  try{
    const headings=['วันส่ง Sodick','วันส่ง SMT','เหลือ','PO / ชื่องาน','เวลาเคลื่อนไหว',...(docs?['หลักฐานเอกสาร']:[])];
    root.innerHTML='<h1>งานอยู่ที่ไหน · รายการ PO</h1><p>'+esc(due(today()))+' · '+num(items.length)+' PO</p>'
      +'<table><thead><tr>'+headings.map(label=>'<th>'+label+'</th>').join('')+'</tr></thead><tbody>'+items.map(item=>smWorkRow(item,docs,true)).join('')+'</tbody></table>';
    const images=[...root.querySelectorAll('[data-job-image]')];
    let timer;
    await Promise.race([Promise.allSettled(images.map(async img=>{await showThumb(img);if(img.src)await img.decode();})),
      new Promise(resolve=>{timer=setTimeout(resolve,3500);})]);
    clearTimeout(timer);
    if(view!=='production'||workTab!=='list'||!account||account!==(session?.user?.id||session?.access_token)){root.replaceChildren();return;}
    document.body.classList.add('sm-production-printing');window.print();
  }catch{
    document.body.classList.remove('sm-production-printing');root.replaceChildren();showToast('เปิดหน้าพิมพ์ไม่สำเร็จ',true);
  }finally{smWorkPrinting=false;if($('smWorkPrint'))$('smWorkPrint').disabled=false;}
}
window.addEventListener('afterprint',()=>{
  document.body.classList.remove('sm-production-printing');$('smProductionPrint')?.replaceChildren();
});

