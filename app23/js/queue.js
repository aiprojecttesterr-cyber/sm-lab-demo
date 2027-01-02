const SF_STATIONS=[
 ['eng','Engineer / PMIX'],['cut','ตัด'],['bend','ต๊าป / พับ'],['weld','Spot / เชื่อม'],['grind','เจียร'],['qc','QC'],['pack','แพ็ก / ส่ง'],['hold','รอ / ตรวจข้อมูล']
];
const SF_STATUS={POS:['eng','รอเตรียมงาน'],PMIXS:['eng','กำลังเตรียมโปรแกรม'],PMIXF:['cut','รอตัด'],CUS:['cut','กำลังตัด'],CUF:['bend','รอขั้นถัดไป'],BNS:['bend','กำลังพับ'],BNF:['weld','รอขั้นถัดไป'],WVD:['hold','รอเวนเดอร์'],WST:['hold','รอ SODICK'],WES:['weld','กำลังเชื่อม'],WEF:['grind','รอขั้นถัดไป'],GRS:['grind','กำลังเจียร'],GRF:['qc','รอตรวจ QC'],QCS:['qc','กำลังตรวจ'],QCF:['pack','รอแพ็ก'],PKS:['pack','กำลังแพ็ก'],PKF:['pack','แพ็กเสร็จ / รอส่ง']};
// A floor confirmation is evidence for queues, not a write to Workflag or to the BOM.
function cutDecision(row,ev){
 if(!row||!ev||!['start','pause','finish'].includes(ev.action))return null;
 const code=scanStatus(row)[0];
 if(!['CUS','CUF','PMIXF','POS','PMIXS'].includes(code))return null;
 const floorTime=Date.parse(ev.recorded_at),scanTime=Date.parse(row.last_scan);
 const result=ev.action==='finish'?'CUF':'CUS';
 const review={code:'—',label:'ตรวจสอบเวลาจบตัด',state:'ตรวจสอบเวลาหน้างาน / สแกน',action:'review'};
 if(!Number.isFinite(floorTime)||(!Number.isFinite(scanTime)&&(row.last_scan||['CUS','CUF'].includes(code))))return review;
 if(scanTime>floorTime)return {action:'scan',code};
 if(scanTime===floorTime)return code===result&&ev.action!=='pause'?{action:'scan',code}:review;
 if(ev.action==='finish'&&Number(ev.qty)!==Number(row.remaining))return {...review,state:'ตรวจจำนวนจบตัด '+num(ev.qty)+' / '+num(row.remaining),label:'ตรวจจำนวนจบตัด'};
 const label={start:'กำลังตัด',pause:'พักงานตัด',finish:'ตัดเสร็จ'}[ev.action];
 return {action:ev.action,code:result,label,state:label+' · หน้างาน '+clock(ev.recorded_at)};
}
function queueCard(j){
 const r=jobFor(j.id),move=r&&floor.movement(r);
 if(move?.area==='cutting'&&!cutDecision(r,move.event)){
  return {...j,processCode:status(r)[0],process:status(r)[1],handoff:move};
 }
 if(move&&move.area!=='cutting'){
  const code=status(r)[0];
  return {...j,processCode:code,process:status(r)[1],handoff:move};
 }
 const event=floor.cutEvent(j.id);
 if(!event)return j;
 const choice=cutDecision(jobFor(j.id),event);
 if(!choice||choice.action==='scan')return j;
 return {...j,process:choice.label,processCode:choice.code,conflict:choice.action==='review',cut:choice};
}
function sfStatus(j){
 if(j.handoff?.partial)return ['hold','จบบางส่วน · ตรวจจำนวน'];
 if(j.handoff?.area==='spot')return ['weld',j.handoff.action==='finish'?'รอเชื่อม':'Spot Nut'];
 if(j.handoff?.area==='delivery')return ['pack',j.handoff.action==='finish'?'ส่งแล้ว · ตรวจ Invoice':'กำลังจัดส่ง'];
 if(j.cut)return [j.cut.action==='review'?'hold':SF_STATUS[j.processCode][0],j.cut.state];
 return SF_STATUS[j.processCode]||['hold','ตรวจข้อมูลล่าสุด']}
function sfStageForPart(i){return i<4?'cut':i<8?'bend':i<14?'weld':i===14?'grind':'qc'}
const SF_DOCS=[
 ['Engineer',['รับ Monthly PO · ตรวจว่าเคยผลิตหรือไม่','งานเดิม: ตรวจ Drawing, 3D/2D, BOM และโปรแกรมเดิม','งานใหม่: ทำ 3D / ตรวจ Assembly → แบบพับและ 2D → ใบเสนอราคา → BOM','เตรียมโปรแกรมแต่ละเครื่อง (งานเดียวใช้ได้หลายเครื่อง)','จัดทำเอกสารสนับสนุนทุกแผนกและเตรียมโปรแกรมรายวัน']],
 ['Cutting',['Turret Punching 1 เครื่อง: Tooling, ความหนาเหล็ก, รูและรูต๊าป','Laser 3 เครื่อง: งานแผ่น / เครื่องที่รองรับท่อ (รอยืนยันหมายเลขเครื่อง)','Drawing, โปรแกรมตัด, แผนตัด, ตรวจชิ้นแรก']],
 ['Tapping',['Drawing รูต๊าป งานแผ่น / ท่อ','ขนาดเกลียว, จุดต๊าป, วิธีตรวจ, บันทึกงาน']],
 ['Bending',['4 เครื่อง ทำงานเป็นทีม','แบบพับ, ลำดับการพับ, Tooling, ระยะและด้านพับ, ตรวจชิ้นแรก']],
 ['Spot Nut',['Drawing / BOM, ตำแหน่งและขนาด M4 / M5 / M6','ค่าตั้งอ้างอิง, WI, ตรวจขนาดและตำแหน่ง']],
 ['Welding',['ทีม 1 งานใหญ่ / Body: 14 คน','ทีม 2 งานเล็ก: 4 คน (ช่วยงานเกินทีม 1 ตามแผน)','ทีม 3 งานกลาง: 4 คน','Drawing, BOM, แนวเชื่อม, ค่าไฟอ้างอิง, Jig, WI, In-process check, NG / Rework, บันทึกผลิต']],
 ['Welding Robot',['Yaskawa YRC1000 · 2 เครื่อง (อยู่แผนกเชื่อม)','โปรแกรม / Revision / Backup, ค่าตั้งอ้างอิง, Jig, WI, Alarm / Downtime, บันทึกผลิต']],
 ['Grinding',['รับงานจากทุกกลุ่มเชื่อม','เจียรแนวเชื่อม, ผิวงาน, รอยไหม้','Drawing, WI, จุดตรวจผิว, NG / Rework, บันทึกผลิต']],
 ['QC',['In-process, Final inspection','NG / Rework, ตรวจซ้ำ','เอกสารและประวัติ — รอเชื่อมงาน QC ของทีม']],
 ['Packing / Delivery',['Packing WI, ใบตรวจ, รายการส่งลูกค้า, เอกสารส่งมอบ']]
];
let sfScope='all',sfDept='all',sfDay='',sfSearch='',sfDoc=false,sfFilter='all',sfPage=0,sfReadFailed=false;
const SF_PAGE_SIZE=24;
const SF_ACTIVE=new Set(['PMIXS','CUS','BNS','WES','GRS','QCS','PKS']);
function sfRows(){return savedBoard().jobs}
function sfDocs(){return '<div class="sf-docgrid">'+SF_DOCS.map(([title,items])=>'<section><h2>'+esc(title)+'</h2><ul>'+items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></section>').join('')+'</div>'}
function sfFreshness(){
 if(view!=='dashboard'&&view!=='factory3d')document.querySelectorAll?.('.dueSource').forEach(el=>el.textContent=(sfReadFailed?'โหลดไม่ได้ · ใช้ข้อมูลเดิม ':'นำเข้า PO ')+sourceTime());
 if(view==='production'||view==='pmix'){
  const stamp=$('content').querySelector('.mobileSource');
  if(stamp){stamp.textContent=mobileSourceText();stamp.classList.toggle('is-stale',sfReadFailed)}
 }
 const last=esc(clock(snapshotReadAt)),source=esc(clock(snapshot?.source?.completed_at));
 const label=sfReadFailed?'อัปเดตไม่สำเร็จ · แสดงข้อมูลล่าสุดที่มี':'อ่านข้อมูล '+last;
 const el=$('sfLiveStatus');if(el){el.className='sf-feed'+(sfReadFailed?' sf-feed-error':'');el.innerHTML='<span class="sf-feed-dot"></span><span>'+label+' · ต้นทาง '+source+'</span>';}
 const tv=$('sfTVTime');if(tv){tv.textContent=(sfReadFailed?'อัปเดตไม่สำเร็จ · ข้อมูลล่าสุด ':'จากสแกนล่าสุด · ')+clock(snapshotReadAt)+' · ต้นทาง '+clock(snapshot?.source?.completed_at);tv.className=sfReadFailed?'sf-tv-error':'';}
}
function sfDetail(id){
 const raw=sfRows().find(x=>x.id===id),r=jobFor(id);if(!raw||!r)return;const j=queueCard(raw);
 const [stage,state]=sfStatus(j);
 $('detailTitle').textContent=j.name+' · '+j.id;
 $('detailBody').innerHTML='<div class="sf-detail-top"><strong>'+esc(state)+'</strong><span>'+num(j.qty)+' ชิ้นคงเหลือ</span></div><div class="pl-detail-image">'+planImage(j,true)+'</div><div class="job-fields">'+[['PO',j.po],['Part Number',j.material],['Drawing',j.drawing],['กระบวนการล่าสุด',j.process],['ผู้สแกนล่าสุด',smCapacity.trackText(r)],['วันส่งลูกค้า',planLabel(j.due)],['วันส่งตามแผน',j.day?planLabel(j.day):'ยังไม่ได้วาง']].map(([k,v])=>'<div><b>'+esc(k)+'</b> '+esc(v||'—')+'</div>').join('')+'</div><div class="sf-detail-actions">'+pmixShortcut(j.id)+'<button type="button" class="btn secondary" data-open="'+esc(j.id)+'" aria-label="รายละเอียดใบงาน" title="รายละเอียดใบงาน" data-ui-tool="orders">'+glyph("orders")+'รายละเอียด</button><button type="button" class="btn" data-scan-order="'+esc(j.id)+'" aria-label="สแกนใบงานนี้" title="สแกนใบงานนี้" data-ui-tool="scan">'+glyph("scan")+'สแกน</button></div>';
 $('detail').scrollTop=0;watchJobThumbs($('detailBody'));if(!$('detail').open)$('detail').showModal();
}
// Projection only: planned next step is not evidence of a worker or a physical location.
function sfCollect(board,scope,date,scheduled,query=''){
 const test=norm(query),out=[],now=today();
 for(const source of board.jobs){
  const j=queueCard(source);
  let [stage,state]=sfStatus(j),task='',planReview=false;
  if(test&&![j.id,j.po,j.name,j.material,j.drawing].some(x=>norm(x).includes(test)))continue;
  if(scope==='day'){
   if(!scheduled)continue;
   const p=scheduled.get(j.id);
   if(!p)continue;
   if(p.reason){if(j.day>date)continue;stage='hold';task='ตรวจแผน: '+p.reason;planReview=true;}
   else if(stage==='pack'&&j.day&&j.day<=date){task='ตามวันส่ง · ไม่ได้คำนวณเวลาแพ็ก';}
   else {
    const parts=(p.parts||[]).filter(x=>j.cut?.action!=="finish"||sfStageForPart(x.i)!=="cut"),first=parts[0];
    // Schedule suggestions must not move an unfinished job to another station.
    const relevant=stage==='eng'||stage==='hold'?parts:parts.filter(x=>sfStageForPart(x.i)===stage);
    const ready=relevant.filter(x=>x.date<=date);
    if(!ready.length){if(first&&parts.some(x=>x.date<=date)){task='รอขั้นก่อนหน้า · '+state;planReview=true;}else continue;}
    const exact=ready.filter(x=>x.date===date),use=exact.length?exact:ready;
    if(!task)task=stage==='eng'?'เตรียมก่อนเริ่มผลิต':(exact.length?'แผนวันนี้: ':'แผนค้าง: ')+[...new Set(use.map(x=>smCapacity.shopMachine(x.i)))].join(' / ');
   }
  }
  const group=j.handoff?.area==='delivery'&&j.handoff.action==='start'?'active':j.handoff?.area==='spot'&&j.handoff.action==='start'?'active':stage==='hold'?'review':j.cut?.action==='pause'?'waiting':j.processCode==='PKF'?'ready':SF_ACTIVE.has(j.processCode)?'active':'waiting';
  const due=j.due||'',urgent=!!due&&due<=now;
  out.push({j,stage,state,task,group,urgent,overdue:urgent&&due<now,planReview});
 }
 return out;
}
function sfMatch(row,filter){return filter==='all'||(filter==='urgent'?row.urgent:filter==='unplanned'?!row.j.day:row.group===filter)}
function sfSort(a,b){
 if(a.j.day||b.j.day){const n=Number(!!b.j.day)-Number(!!a.j.day)||(a.j.day||'').localeCompare(b.j.day||'')||rankJobs(a.j.id,b.j.id);if(n)return n}
 return (a.j.due||'9999').localeCompare(b.j.due||'9999')||(a.j.day||'9999').localeCompare(b.j.day||'9999')||a.j.id.localeCompare(b.j.id);
}
function sfCard(r){
 const {j,stage,state,task,group,urgent,overdue}=r;
 const area=({eng:'engineering',cut:'cutting',bend:'bending',weld:floor.isSpot(jobFor(j.id))?'spot':'welding',grind:'grinding',qc:'qc',pack:j.processCode==='PKF'?'delivery':'packing'})[stage];
 const stageLabel=area==='delivery'?'จัดส่ง':area==='spot'?'Spot Nut':area==='welding'?'เชื่อม':SF_STATIONS.find(([k])=>k===stage)?.[1]||'ตรวจข้อมูล';
 return '<div class="sf-job" data-sf-job="'+esc(j.id)+'"><div class="sf-job-top"><span>'+esc(stageLabel)+'</span>'+'</div>'+planCard(j,{selected:null})+floor.buttons(jobFor(j.id),area)+'<div class="sf-state sf-'+group+'"><strong>'+esc(j.day&&jobFor(j.id)?floor.locationText(jobFor(j.id)):state)+'</strong>'+(task?'<span>'+esc(task)+'</span>':'')+'</div><button class="sf-open" type="button" data-pl-edit="'+esc(j.id)+'">ดูงาน / สแกน <span aria-hidden="true">›</span></button></div>';
}
async function loadFlow(floorSynced=false){
 smCapacity.warmRoute();
 const id=navVersion;
 if(!document.querySelector?.('#sfResults'))$('content').innerHTML='<p role="status">กำลังตรวจสถานะล่าสุด…</p>';
 if(floorSynced!==true)await floor.sync();
 if(view==='flow'&&snapshot&&id===navVersion&&!sfDoc)renderShop();
}
function sfRefreshCards(typing=false){
 const root=$('content'),board=savedBoard(),date=sfDay|| (board.original?board.day:today());
 const data=sfScope==='day'&&!sfDoc&&board.jobs.some(j=>j.day)?smCapacity.shopPlan(board,date):null,scheduled=data?.plans||null;
 const collected=sfCollect(board,sfScope,date,scheduled,sfSearch);
 const inDept=collected.filter(r=>sfDept==='all'||r.stage===sfDept);
 const filtered=inDept.filter(r=>sfMatch(r,sfFilter)).sort(sfSort);
 const totals=Object.fromEntries(SF_STATIONS.map(([k])=>[k,0]));collected.forEach(r=>totals[r.stage]++);
 const pages=Math.max(1,Math.ceil(filtered.length/SF_PAGE_SIZE));sfPage=Math.min(Math.max(sfPage,0),pages-1);
 const start=sfPage*SF_PAGE_SIZE,shown=filtered.slice(start,start+SF_PAGE_SIZE);
 const switchScope='<div class="sf-switch"><button type="button" data-sf-scope="all" aria-pressed="'+(sfScope==='all')+'">คิวปัจจุบัน</button><button type="button" data-sf-scope="day" aria-pressed="'+(sfScope==='day')+'">งานตามแผนรายวัน</button></div>';
 const stages='<div class="sf-stage-grid" role="group" aria-label="เลือกแผนก">'+[['all','ทุกแผนก'],...SF_STATIONS].map(([k,label])=>'<button type="button" class="sf-stage-tile" data-sf-dept="'+k+'" aria-pressed="'+(sfDept===k)+'"><span>'+esc(label)+'</span><b>'+num(k==='all'?collected.length:totals[k])+'</b></button>').join('')+'</div>';
 const filterDefs=[['all','ทั้งหมด'],['urgent','ถึงกำหนด / เลยกำหนด'],['active','เริ่มแล้ว'],['waiting','รอทำ'],['ready','แพ็กเสร็จ / รอส่ง'],['review','รอตรวจ / ติดขัด'],...(sfScope==='all'?[['unplanned','ยังไม่วางแผน']]:[])];
 const filters='<div class="sf-filterbar" role="group" aria-label="กรองงาน">'+filterDefs.map(([k,label])=>'<button type="button" data-sf-filter="'+k+'" aria-pressed="'+(sfFilter===k)+'">'+esc(label)+' <b>'+num(inDept.filter(r=>sfMatch(r,k)).length)+'</b></button>').join('')+'</div>';
 const plannedCount=board.jobs.filter(j=>j.day).length;
 const failed=scheduled?[...scheduled.values()].filter(p=>p.reason).length:0;
 const notice=sfScope==='day'?(!plannedCount?'<div class="sf-warn">ยังไม่มีงานในแผนกลาง <button class="btn secondary" data-nav="planning">จัดแผน</button></div>':!scheduled?'<div class="sf-warn">'+(smCapacity.shopFault()?'โหลด SM-BOM ไม่สำเร็จ · กดอัปเดต':'กำลังโหลด SM-BOM')+'</div>':'<div class="sf-plan-notice">แผน'+(board.original?'จำลอง':'กลาง')+' · งานถึงวันที่เลือกที่ยังไม่ผ่านขั้นนั้น'+(failed?' · '+failed+' ใบยังคำนวณเวลาไม่ได้':'')+' <button type="button" class="sf-textbtn" data-nav="planning">ดูแผนส่ง</button></div>'):'';
 const dateBar=sfScope==='day'?'<div class="sf-datebar"><button type="button" data-sf-date="-1" aria-label="วันก่อนหน้า">‹</button><input type="date" id="sfDay" aria-label="วันผลิต" value="'+esc(date)+'"><button type="button" data-sf-date="1" aria-label="วันถัดไป">›</button><button type="button" data-sf-date="today">วันนี้</button></div>':'';
 const prev='<button type="button" data-sf-page="-1" '+(sfPage===0?'disabled':'')+' aria-label="ก่อนหน้า" title="ก่อนหน้า" data-ui-tool="previous">'+glyph("previous")+'</button>',next='<button type="button" data-sf-page="1" '+(sfPage>=pages-1?'disabled':'')+' aria-label="ถัดไป" title="ถัดไป" data-ui-tool="arrow">'+glyph("arrow")+'</button>';
 const pager=pages>1?'<nav class="sf-pager" aria-label="หน้าใบงาน">'+prev+'<b>'+num(sfPage+1)+' / '+num(pages)+'</b>'+next+'</nav>':'';
 const empty='<div class="sf-empty-card"><b>'+(!scheduled&&sfScope==='day'?'ยังไม่มีข้อมูลคิวแผน':'ไม่พบงานในรายการนี้')+'</b><span>'+((sfSearch||sfFilter!=='all')?'ลองล้างตัวกรองหรือเปลี่ยนคำค้น':'เลือกแผนกอื่น หรือดูคิวปัจจุบัน')+'</span><button type="button" class="btn secondary" data-sf-reset>ดูทั้งหมด</button></div>';
 const warnings=(planOffline?'<div class="sf-warn">ตรวจแผนล่าสุดไม่ได้</div>':'')+(floor.hasProblem()?'<div class="sf-warn">โหลดบันทึกหน้างานไม่ได้ · กรุณาอัปเดตก่อนใช้คิว</div>':'')+notice;
 const heading='<h2>'+esc(sfDept==='all'?'ทุกแผนก':SF_STATIONS.find(([k])=>k===sfDept)?.[1]||'ทุกแผนก')+'</h2><span>'+num(filtered.length)+' ใบ · '+num(filtered.reduce((a,r)=>a+r.j.qty,0))+' ชิ้นคงเหลือ</span>';
 const matches=deliveryInfo(filtered.map(r=>r.j),'วันส่งในคิว',sfScope==='day'?'แผนผลิตถึง '+deliveryLabel(date):'',false)+filters+
 '<div class="sf-result-head"><small>'+(filtered.length?num(start+1)+'–'+num(start+shown.length)+' จาก '+num(filtered.length)+' ใบ · เรียงวันส่งลูกค้า':'')+'</small>'+pager+'</div>'+
 (shown.length?'<div class="sf-cardgrid">'+shown.map(sfCard).join('')+'</div>':empty)+pager;

 const field=root.querySelector('#sfSearch');
 if(field&&typing){
  // Keep the field attached, including the IME composition and selection.
  $('sfWarnings').innerHTML=warnings;
  $('sfHeading').innerHTML=heading;
  $('sfMatches').innerHTML=matches;
  root.querySelector('[data-sf-clear]').hidden=!field.value;
  root.querySelectorAll('[data-sf-dept]').forEach(button=>{
   const k=button.dataset.sfDept;
   button.querySelector('b').textContent=num(k==='all'?collected.length:totals[k]);
  });
 }else{
  root.innerHTML='<div class="sf-shell sf14"><div class="sf-primary"><div>'+switchScope+dateBar+'</div><div class="sf-actions"><button type="button" class="btn" data-nav="scan">'+glyph('scan')+' สแกนงาน</button><details class="sf-more"><summary>อื่น ๆ</summary><div><button class="btn secondary" data-nav="planning">กระดานวางแผน</button><button class="btn secondary" data-nav="factory3d">Factory Live</button><button class="btn secondary" data-sf-doc>โครงงาน / เอกสาร</button></div></details></div></div><div id="sfWarnings">'+warnings+'</div><div class="sf-feed" id="sfLiveStatus" role="status"></div>'+
 '<section class="sf-section"><div class="sf-section-head"><h2>เลือกแผนก</h2><span>จำนวนใบงาน</span></div>'+stages+'</section>'+
 '<section class="sf-section" id="sfResults"><div class="sf-searchline"><div id="sfHeading" aria-live="polite">'+heading+'</div><div class="sf-searchbox"><input type="search" id="sfSearch" aria-label="ค้นหางาน" placeholder="ค้นหา PO / ใบงาน / Drawing" enterkeyhint="search" autocomplete="off" spellcheck="false" value="'+esc(sfSearch)+'"><button type="button" data-sf-clear aria-label="ล้างการค้นหา" '+(sfSearch?'':'hidden')+'>×</button></div></div><div id="sfMatches">'+matches+'</div></section></div>';
 }
 sfFreshness();
 root.querySelectorAll('[data-sf-scope]').forEach(b=>b.onclick=()=>{sfScope=b.dataset.sfScope;sfPage=0;sfFilter='all';sfRefreshCards()});
 root.querySelectorAll('[data-sf-dept]').forEach(b=>b.onclick=()=>{sfDept=b.dataset.sfDept;sfPage=0;sfRefreshCards()});
 root.querySelectorAll('[data-sf-filter]').forEach(b=>b.onclick=()=>{sfFilter=b.dataset.sfFilter;sfPage=0;sfRefreshCards()});
 root.querySelectorAll('[data-sf-page]').forEach(b=>b.onclick=()=>{sfPage+=Number(b.dataset.sfPage);sfRefreshCards();$('sfResults')?.scrollIntoView({block:'start'})});
 root.querySelectorAll('[data-sf-date]').forEach(b=>b.onclick=()=>{sfDay=b.dataset.sfDate==='today'?today():planAddDays(date,Number(b.dataset.sfDate));sfPage=0;sfRefreshCards()});
 if($('sfDay'))$('sfDay').onchange=e=>{if(planValidDate(e.target.value)){sfDay=e.target.value;sfPage=0;sfRefreshCards()}};
 const input=$('sfSearch');
 if(input){
  const search=()=>{
   if(sfSearch===input.value)return;
   sfSearch=input.value;sfPage=0;sfRefreshCards(true);
  };
  input.oninput=e=>{if(!e.isComposing)search()};
  input.oncompositionend=search;
  input.onkeydown=e=>{
   if(!e.isComposing&&e.key==='Enter'){e.preventDefault();search();input.blur()}
  };
  root.querySelectorAll('[data-sf-clear]').forEach(b=>b.onclick=()=>{
   input.value='';search();input.focus({preventScroll:true});
  });
 }
 root.querySelectorAll('[data-sf-reset]').forEach(b=>b.onclick=()=>{sfScope='all';sfDept='all';sfFilter='all';sfSearch='';sfPage=0;sfRefreshCards()});
 root.querySelectorAll('[data-pl-edit]').forEach(el=>el.onclick=()=>sfDetail(el.dataset.plEdit));
 root.querySelectorAll('[data-sf-doc]').forEach(el=>el.onclick=()=>{sfDoc=true;renderShop()});
 watchJobThumbs(root,true);
}
function renderShop(){
 if(!sfDoc){sfRefreshCards(document.activeElement?.id==='sfSearch');return}
 const root=$('content');
 root.innerHTML='<div class="sf-shell"><div class="sf-bar"><button type="button" class="btn" data-sf-back>กลับคิวงาน</button><button type="button" class="btn secondary" data-nav="planning">กระดานวางแผน</button></div><div class="sf-warn">โครงสร้างเอกสารที่ล็อกไว้ · ยังไม่ได้ใส่ไฟล์หรือสร้างใบงานใหม่</div>'+sfDocs()+'</div>';
 root.querySelector('[data-sf-back]').onclick=()=>{sfDoc=false;renderShop()};
}
// Isometric scene is an original visualization, not a machine monitoring or physical-position feed.
let sfTVPrev=new Map(),sfTVFrame=0,sfTVMoves=[],sfTVSnap=null;
// Current outstanding PO cohort due through the current Bangkok calendar month.
