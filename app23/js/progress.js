function status(row){
  const move=floor.movement(row);
  if(move?.process)return PROCESS[move.process];
  return previewMode&&PROCESS[row.previewProcess]||scanStatus(row);
}
function scanStatus(row){
  if(row.conflict)return ['—','ข้อมูลสแกนขัดกัน','ไม่ระบุ'];
  if(PROCESS[row.last_process])return PROCESS[row.last_process];
  const code=text(row.po_process).toUpperCase();
  if(!row.last_scan&&code==='POS')return PROCESS[10];
  if(!row.last_scan&&code==='PMIXF')return PROCESS[25];
  return ['—',row.last_scan?'ไม่รู้จักรหัสกระบวนการ':'ยังไม่พบสแกน','ไม่ระบุ'];
}
function pmixState(row){
  if(row.conflict)return 'review';
  const code=status(row)[0];
  if(code==='PMIXS')return 'working';
  if(code==='PMIXF'||(row.last_process>=30&&PROCESS[row.last_process])||row.pmix_date)return 'history';
  return Number(row.remaining)>0?'waiting':'review';
}
function searchMatch(row,query){
  const q=norm(query);return !q||[row.order_no,row.po,row.name,row.drawing,row.material].some(x=>norm(x).includes(q));
}
function options(items,current){
  return items.map(([value,label])=>'<option value="'+esc(value)+'"'+(current===value?' selected':'')+'>'+esc(label)+'</option>').join('');
}
function tiles(items,value,attr){
  return '<div class="status-tiles">'+items.map(([id,label,count])=>'<button type="button" '+attr+'="'+esc(id)+'" aria-pressed="'+(id===value)+'"><b>'+num(count)+'</b><span>'+esc(label)+'</span></button>').join('')+'</div>';
}
// Original SM FLOW monitoring rules; data source is the existing authenticated snapshot.
const SM_MONITOR_BASE=['POS','PMIXF','CUS','CUF','BNS','BNF','WST','WES','WEF','GRF','QCF'];
let smMonitorSelection=null,smMonitorSort={key:'week',direction:1};
const smMonitorMonthFormat=new Intl.DateTimeFormat('th-TH-u-ca-gregory',{month:'long',year:'numeric',timeZone:'UTC'});
const smMonitorDateFormat=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Bangkok'});
const smMonitorDay=value=>{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const date=new Date(value+'T00:00:00Z');
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?date:null;
};
function smMonitorWeek(value){
  const date=smMonitorDay(value);if(!date)return {key:'NO_DATE',week:0,start:Infinity};
  const day=date.getUTCDay()||7;
  const start=date.getTime()-(day-1)*86400000;
  date.setUTCDate(date.getUTCDate()+4-day);
  const year=date.getUTCFullYear(),yearStart=Date.UTC(year,0,1);
  const week=Math.ceil(((date.getTime()-yearStart)/86400000+1)/7);
  return {key:year+'-W'+String(week).padStart(2,'0'),week,start};
}
const smMonitorMonth=key=>key==='NO_DATE'?'ไม่พบวันส่ง':smMonitorMonthFormat.format(new Date(key+'-01T00:00:00Z'));
function smMonitorItem(row,reference=today()){
  const date=smMonitorDay(row.due),week=smMonitorWeek(row.due),month=date?row.due.slice(0,7):'NO_DATE';
  const code=status(row)[0],process=code==='—'?'ไม่ทราบ':code;
  let scanDate=null;
  const activity=floor.movement(row)?.event.recorded_at||row.last_scan;
  if(activity){const scan=new Date(activity);if(Number.isFinite(scan.getTime()))scanDate=smMonitorDateFormat.format(scan);}
  const scanDay=smMonitorDay(scanDate),ref=smMonitorDay(reference);
  const movedToday=!!scanDate&&scanDate===reference;
  const idleDays=scanDay&&ref?Math.max(0,Math.floor((ref-scanDay)/86400000)):null;
  return {row,month,week,process,movedToday,stalled:!movedToday&&(idleDays===null||idleDays>2),
    overdue:!!date&&row.due<reference,conflict:!!row.conflict,prep:process==='POS'||process.startsWith('PMIX')};
}
function smMonitorItems(rows,reference=today()){
  // The RPC provides one row per production order. Deduplicate defensively, never count pieces.
  const unique=new Map();
  for(const row of rows){
    const key=norm(row.order_no);
    if(!key||!(Number(row.remaining)>0)||text(row.source_status).toUpperCase()==='DONE')continue;
    if(!unique.has(key))unique.set(key,smMonitorItem(row,reference));
  }
  return [...unique.values()];
}
function smMonitorTone(items){
  if(items.some(i=>i.overdue||i.conflict))return 'danger';
  if(items.some(i=>i.stalled))return 'warn';
  if(items.some(i=>i.movedToday))return 'good';
  if(items.some(i=>i.prep))return 'prep';
  return '';
}
function smMonitorData(rows,reference=today()){
  const items=smMonitorItems(rows,reference);
  const observed=new Set(items.map(i=>i.process));
  const included=new Set([...SM_MONITOR_BASE,...observed]);
  const columns=Object.values(PROCESS).map(p=>p[0]).filter(p=>included.has(p));
  for(const p of included)if(!columns.includes(p))columns.push(p);
  const months=new Map(),totals=new Map(columns.map(c=>[c,0]));
  for(const item of items){
    totals.set(item.process,totals.get(item.process)+1);
    if(!months.has(item.month))months.set(item.month,{total:0,weeks:new Map()});
    const month=months.get(item.month);month.total++;
    if(!month.weeks.has(item.week.key))month.weeks.set(item.week.key,{week:item.week,total:0,cells:new Map()});
    const week=month.weeks.get(item.week.key);week.total++;
    if(!week.cells.has(item.process))week.cells.set(item.process,[]);
    week.cells.get(item.process).push(item);
  }
  return {items,columns,months,totals,current:smMonitorWeek(reference).key};
}
function smMonitorMatches(item,selection){
  return !!selection&&item.month===selection.month&&item.week.key===selection.week&&item.process===selection.process;
}
function smMonitorRender(rows){
  const data=smMonitorData(rows);
  const {items,columns,months,totals,current}=data;
  const validSort=['week','total',...columns];
  if(!validSort.includes(smMonitorSort.key))smMonitorSort={key:'week',direction:1};
  const header=(key,label)=>'<th scope="col"'+(smMonitorSort.key===key?' aria-sort="'+(smMonitorSort.direction===1?'ascending':'descending')+'"':'')+'><button type="button" data-sm-monitor-sort="'+esc(key)+'">'+esc(label)+'<span class="sm-monitor-sort-arrow" aria-hidden="true">'+(smMonitorSort.key===key?(smMonitorSort.direction===1?'↑':'↓'):'↕')+'</span></button></th>';
  const byMonth=[...months.entries()].sort((a,b)=>a[0]==='NO_DATE'?1:b[0]==='NO_DATE'?-1:a[0].localeCompare(b[0]));
  const count=(week,key)=>key==='total'?week.total:(week.cells.get(key)||[]).length;
  const weekOrder=(a,b)=>a.week.start===b.week.start?0:a.week.start<b.week.start?-1:1;
  const body=byMonth.map(([month,group])=>{
    const weeks=[...group.weeks.values()].sort((a,b)=>{
      if(smMonitorSort.key==='week')return weekOrder(a,b)*smMonitorSort.direction;
      return (count(a,smMonitorSort.key)-count(b,smMonitorSort.key))*smMonitorSort.direction||weekOrder(a,b);
    });
    return '<tr class="sm-monitor-month"><th colspan="'+(columns.length+2)+'" scope="rowgroup"><div>'+esc(smMonitorMonth(month))+'<span>'+num(group.total)+' PO</span></div></th></tr>'
      +weeks.map(w=>{
        const isCurrent=w.week.key===current;
        return '<tr class="'+(isCurrent?'sm-monitor-current':'')+'"><th scope="row">สัปดาห์ '+(w.week.week||'—')+(isCurrent?'<small>สัปดาห์นี้</small>':'')+'</th>'
          +columns.map(process=>{
            const cell=w.cells.get(process)||[],tone=smMonitorTone(cell);
            const selection={month,week:w.week.key,process};
            const selected=smMonitorSelection&&Object.keys(selection).every(k=>selection[k]===smMonitorSelection[k]);
            return '<td class="'+(tone?'sm-monitor-tone-'+tone:'')+'">'+(cell.length?'<button type="button" data-sm-monitor-month="'+esc(month)+'" data-sm-monitor-week="'+esc(w.week.key)+'" data-sm-monitor-process="'+esc(process)+'" aria-pressed="'+!!selected+'" title="ดู '+num(cell.length)+' PO" aria-label="'+esc(smMonitorMonth(month)+' สัปดาห์ '+w.week.week+' '+process+' '+num(cell.length)+' PO')+'">'+num(cell.length)+'</button>':'')+'</td>';
          }).join('')+'<td class="sm-monitor-total">'+num(w.total)+'</td></tr>';
      }).join('');
  }).join('');
  return '<section id="smMonitorMatrix" class="trial-card sm-monitor-matrix" aria-labelledby="smMonitorTitle">'
    +'<div class="sm-monitor-head"><div><p class="sm-monitor-kicker">งานอยู่ขั้นไหน</p><h2 id="smMonitorTitle">จำนวน PO ตามเดือนส่ง / สัปดาห์ / ขั้นตอนล่าสุด</h2></div><span class="sm-monitor-count">'+num(items.length)+' PO</span></div>'
    +deliveryInfo(items.map(i=>i.row),'วันส่งในตาราง')
    +'<div class="sm-monitor-legend" aria-label="ความหมายของสี"><span><i class="sm-monitor-key good"></i>สแกนวันนี้</span><span><i class="sm-monitor-key warn"></i>ไม่เคลื่อนไหวเกิน 2 วัน / ไม่พบสแกน</span><span><i class="sm-monitor-key danger"></i>เกินวันส่ง / ขั้นตอนขัดกัน</span><span><i class="sm-monitor-key prep"></i>อยู่ช่วง POS / PMIX</span></div>'
    +'<span class="smSwipe">ปัดซ้าย–ขวาเพื่อดูขั้นตอน · แตะยอดเพื่อดูงาน</span><div class="sm-monitor-scroll" tabindex="0" aria-label="ตารางจำนวนใบสั่งผลิต เลื่อนซ้ายขวาได้"><table class="sm-monitor-table"><thead><tr>'+header('week','เดือนส่ง / สัปดาห์')+columns.map(c=>header(c,c)).join('')+header('total','รวม PO')+'</tr></thead><tbody>'+ (body||'<tr><td colspan="'+(columns.length+2)+'">ไม่พบใบสั่งผลิตค้าง</td></tr>')+'</tbody><tfoot><tr><th scope="row">รวม PO</th>'+columns.map(c=>'<td>'+num(totals.get(c))+'</td>').join('')+'<td>'+num(items.length)+'</td></tr></tfoot></table></div>'
    +'<p class="sm-monitor-help">* นับใบสั่งผลิตค้าง ไม่ใช่จำนวนชิ้น · คลิกตัวเลขเพื่อดูรายการ PO ในช่องนั้น · สีเป็นสัญญาณให้ตรวจสอบ ไม่ได้แก้ไขข้อมูลต้นทาง · ยังไม่มีประวัติสแกนทั้งหมดสำหรับตรวจ Process ถอยหลัง</p></section>';
}
function smMonitorSelectionMarkup(){
  if(!smMonitorSelection)return '';
  const s=smMonitorSelection,week=s.week==='NO_DATE'?'—':Number(s.week.split('W')[1]);
  return '<div class="sm-monitor-selection" role="status"><strong>รายการที่เลือก: '+esc(smMonitorMonth(s.month)+' · สัปดาห์ '+week+' · '+s.process)+'</strong><button type="button" id="smMonitorClear" class="btn secondary tiny">แสดงทุกงาน</button></div>';
}
function smMonitorBind(){
  const matrix=$('smMonitorMatrix');
  matrix.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    if(button.dataset.smMonitorSort){
      const key=button.dataset.smMonitorSort,oldScroll=matrix.querySelector('.sm-monitor-scroll');
      const left=oldScroll.scrollLeft,top=oldScroll.scrollTop;
      smMonitorSort={key,direction:smMonitorSort.key===key?-smMonitorSort.direction:(key==='week'?1:-1)};
      matrix.outerHTML=smMonitorRender(smWorkMatrixRows());smMonitorBind();
      const scroll=$('smMonitorMatrix').querySelector('.sm-monitor-scroll');scroll.scrollLeft=left;scroll.scrollTop=top;
      const replacement=[...$('smMonitorMatrix').querySelectorAll('[data-sm-monitor-sort]')].find(b=>b.dataset.smMonitorSort===key);
      replacement?.focus({preventScroll:true});
      return;
    }
    if(!button.dataset.smMonitorProcess)return;
    changeWork('list',()=>{
      smWorkMetric='open';smMonthlySelection=null;smMonitorSelection={month:button.dataset.smMonitorMonth,week:button.dataset.smMonitorWeek,process:button.dataset.smMonitorProcess};productionFilter.page=0;
    });
  });
}
// Original SM FLOW 7-stage monthly plan, scoped to the currently available backlog.
const SM_MONTH_STAGES=[
  {code:'PMIXF',label:'เตรียมโปรแกรม (PMIX)',rank:1,day:8},
  {code:'CUF',label:'Cutting',rank:2,day:15},
  {code:'BNF',label:'Bending',rank:3,day:18},
  {code:'WEF',label:'Welding',rank:4,day:21},
  {code:'GRF',label:'Grinding',rank:5,day:23},
  {code:'QCF',label:'QC',rank:6,day:25},
  {code:'PKF',label:'Packing',rank:7,day:27}
];
const SM_MONTH_RANK={POS:0,PMIXS:0,PMIXF:1,CUS:1,CUF:2,BNS:2,BNF:3,WVD:3,WST:3,WES:3,WEF:4,GRS:4,GRF:5,QCS:5,QCF:6,PKS:6,PKF:7};
let smMonthlyMonth='',smMonthlySelection=null;
const smMonthlyDateLabel=new Intl.DateTimeFormat('th-TH-u-ca-gregory',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const smMonthlyValid=month=>typeof month==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(month)&&!!smMonitorDay(month+'-01');
const smMonthlySelected=()=>smMonthlyValid(smMonthlyMonth)?smMonthlyMonth:today().slice(0,7);
const smMonthlyStorageKey=()=>'sm-lab-monthly-deadlines-v1:'+String(session?.user?.id||'local');
function smMonthlyDefaults(month){
  return Object.fromEntries(SM_MONTH_STAGES.map(s=>[s.code,month+'-'+String(s.day).padStart(2,'0')]));
}
function smMonthlyStored(){
  try{const data=JSON.parse(localStorage.getItem(smMonthlyStorageKey())||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{};}catch{return {};}
}
function smMonthlyPlan(month){
  const plan=smMonthlyDefaults(month),saved=smMonthlyStored()[month];
  for(const stage of SM_MONTH_STAGES)if(smMonitorDay(saved?.[stage.code]))plan[stage.code]=saved[stage.code];
  return plan;
}
function smMonthlySavePlan(month,values){
  if(previewMode)return false;
  if(!smMonthlyValid(month)||!SM_MONTH_STAGES.every(s=>smMonitorDay(values[s.code])))return false;
  try{localStorage.setItem(smMonthlyStorageKey(),JSON.stringify({...smMonthlyStored(),[month]:Object.fromEntries(SM_MONTH_STAGES.map(s=>[s.code,values[s.code]]))}));return true;}catch{return false;}
}
function smMonthlyComplete(row,stage){
  // POonline PMIX date is explicit completion evidence for PMIX, as in the old app.
  if(stage.code==='PMIXF'&&smMonitorDay(text(row.pmix_date).slice(0,10)))return true;
  const rank=SM_MONTH_RANK[status(row)[0]];
  return Number.isFinite(rank)&&rank>=stage.rank;
}
function smMonthlyCohort(rows,month){
  return smMonitorItems(rows).filter(item=>item.month===month).map(item=>item.row);
}
function smMonthlyResults(rows,month,reference=today()){
  const cohort=smMonthlyCohort(rows,month),plan=smMonthlyPlan(month),ref=smMonitorDay(reference);
  return {cohort,stages:SM_MONTH_STAGES.map(stage=>{
    const pending=cohort.filter(row=>!smMonthlyComplete(row,stage)),done=cohort.length-pending.length;
    const date=plan[stage.code],deadline=smMonitorDay(date),days=deadline&&ref?Math.round((deadline-ref)/86400000):null;
    const percent=cohort.length?Math.round(done/cohort.length*100):null;
    let state='ontrack',message=days===null?'ยังไม่ได้ตั้งวัน':'เหลือ '+num(days)+' วัน';
    if(!cohort.length){state='empty';message='ไม่มี PO ค้าง';}
    else if(!pending.length){state='done';message='ทำครบแล้ว';}
    else if(days!==null&&days<0){state='late';message='เกินกำหนด '+num(-days)+' วัน';}
    else if(days!==null&&days<=3){state='risk';message='ใกล้กำหนด '+num(days)+' วัน';}
    return {stage,date,pending,done,percent,state,message};
  })};
}
function smMonthlyRender(rows){
  const month=smMonthlySelected(),data=smMonthlyResults(rows,month),total=data.cohort.length;
  const cards=data.stages.map(item=>{
    const stage=item.stage,selected=smMonthlySelection?.month===month&&smMonthlySelection?.stage===stage.code;
    return '<article class="sm-month-card is-'+item.state+'"><header><span>'+esc(stage.label)+'</span><time datetime="'+esc(item.date)+'">'+esc(smMonthlyDateLabel.format(smMonitorDay(item.date)))+'</time></header>'
      +'<div class="sm-month-progress" role="progressbar" aria-label="'+esc(stage.label)+'" aria-valuemin="0" aria-valuemax="100"'+(item.percent===null?' aria-valuetext="ไม่มี PO ค้าง"':' aria-valuenow="'+item.percent+'"')+'><i style="width:'+(item.percent||0)+'%"></i></div>'
      +'<div class="sm-month-numbers"><strong>ทำแล้ว '+num(item.done)+' / '+num(total)+' PO</strong><span>'+(item.percent===null?'—':num(item.percent)+'%')+'</span></div>'
      +'<footer><button type="button" data-sm-month-stage="'+stage.code+'" aria-pressed="'+!!selected+'"'+(!item.pending.length?' disabled':'')+'>รอรับอีก '+num(item.pending.length)+' PO</button><em>'+esc(item.message)+'</em></footer></article>';
  }).join('');
  const late=data.stages.filter(s=>s.state==='late').length,risk=data.stages.filter(s=>s.state==='risk').length;
  return '<section class="trial-card sm-month-plan" id="smMonthlyPlan" aria-labelledby="smMonthlyTitle"><div class="sm-month-head"><div><p class="sm-month-kicker">แผนรายเดือน</p><h2 id="smMonthlyTitle">แผนทั้งเดือนตามขั้น · เฉพาะ PO ค้าง</h2><p class="sm-month-scope">ข้อมูล Supabase ปัจจุบันมีเฉพาะใบสั่งผลิตที่ยังค้าง ไม่รวมงานที่ส่งครบแล้ว</p></div>'
    +'<div class="sm-month-tools"><label>เดือนแผน<input type="month" id="smMonthlyMonth" value="'+esc(month)+'"></label><button type="button" class="btn secondary" id="smMonthlySettings" aria-label="ตั้งค่าปฏิทิน" title="ตั้งค่าปฏิทิน" data-ui-tool="gear">'+glyph("gear")+'ปฏิทิน</button></div></div>'
    +deliveryInfo(data.cohort,'วันส่งในเดือนที่เลือก',num(total)+' ใบงาน')
    +'<span class="smSwipe">ปัดซ้าย–ขวาเพื่อดูครบ 7 ขั้นตอน</span><div class="sm-month-grid" tabindex="0" aria-label="แผนรายเดือน 7 ขั้นตอน เลื่อนซ้ายขวาได้">'+cards+'</div>'
    +'<p class="sm-month-summary">'+esc(smMonitorMonth(month))+' · '+num(total)+' PO ค้าง · ขั้นที่เลยวันแผน '+num(late)+' · ใกล้วันแผน '+num(risk)+' · วันที่ตั้งแผนนี้ไม่เปลี่ยนวันส่งราย PO</p>'
    +'<p class="sm-month-note">“รอรับอีก” เป็นจำนวน PO ค้างที่ยังไม่พบสถานะผ่านขั้นนั้น ไม่ใช่จำนวน PO ที่กำลังอยู่ในแผนกนั้น</p>'
    +'<dialog class="sm-month-dialog" id="smMonthlyDialog" aria-labelledby="smMonthlyDialogTitle"><form id="smMonthlyForm"><div class="dialog-head"><h2 id="smMonthlyDialogTitle">ตั้งค่าปฏิทิน · '+esc(smMonitorMonth(month))+'</h2><button type="button" class="icon-btn" id="smMonthlyClose" aria-label="ปิด">×</button></div><div class="sm-month-fields">'
    +SM_MONTH_STAGES.map(stage=>'<label>'+esc(stage.label)+'<input required type="date" name="'+stage.code+'" value="'+esc(smMonthlyPlan(month)[stage.code])+'"></label>').join('')
    +'</div><p class="sm-month-dialog-note">บันทึกวันแผนบนเบราว์เซอร์นี้สำหรับบัญชีที่ใช้งาน ไม่แก้ไข Supabase หรือวันส่งงาน</p><div class="sm-month-actions"><button type="button" class="btn secondary" id="smMonthlyDefaults">ใช้วันเริ่มต้น</button><button type="submit" class="btn">บันทึกปฏิทิน</button></div></form></dialog></section>';
}
function smMonthlySelectedRows(rows){
  if(!smMonthlySelection)return rows;
  const stage=SM_MONTH_STAGES.find(s=>s.code===smMonthlySelection.stage);
  return stage?smMonthlyCohort(rows,smMonthlySelection.month).filter(row=>!smMonthlyComplete(row,stage)):[];
}
function smMonthlySelectionMarkup(){
  if(!smMonthlySelection)return '';
  const stage=SM_MONTH_STAGES.find(s=>s.code===smMonthlySelection.stage);
  return '<div class="sm-monitor-selection" role="status"><strong>รอรับอีก: '+esc(smMonitorMonth(smMonthlySelection.month)+' · '+(stage?.label||''))+'</strong><button type="button" id="smMonthlyClear" class="btn secondary tiny">แสดงทุกงาน</button></div>';
}
function smMonthlyBind(){
  $('smMonthlyMonth').onchange=e=>{if(smMonthlyValid(e.target.value)){smMonthlyMonth=e.target.value;smMonthlySelection=null;productionFilter.page=0;renderProduction();}};
  const dialog=$('smMonthlyDialog'),form=$('smMonthlyForm');
  $('smMonthlySettings').onclick=()=>dialog.showModal();
  $('smMonthlyClose').onclick=()=>dialog.close();
  $('smMonthlyDefaults').onclick=()=>{const defaults=smMonthlyDefaults(smMonthlySelected());for(const stage of SM_MONTH_STAGES)form.elements[stage.code].value=defaults[stage.code];};
  form.onsubmit=e=>{e.preventDefault();const values=Object.fromEntries(SM_MONTH_STAGES.map(s=>[s.code,form.elements[s.code].value]));if(!smMonthlySavePlan(smMonthlySelected(),values)){showToast('บันทึกปฏิทินไม่สำเร็จ กรุณาตรวจสอบวันที่หรือการตั้งค่าพื้นที่จัดเก็บ',true);return;}dialog.close();renderProduction();showToast('บันทึกปฏิทินบนเครื่องนี้แล้ว');};
  $('smMonthlyPlan').addEventListener('click',event=>{
    const b=event.target.closest('[data-sm-month-stage]');if(!b||b.disabled)return;
    changeWork('list',()=>{smWorkClear();smMonthlySelection={month:smMonthlySelected(),stage:b.dataset.smMonthStage}});
  });
}
