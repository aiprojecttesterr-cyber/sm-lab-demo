const scanLabels=['PO / ใบผลิต','QR เลข DWG','จำนวนผลิต','รหัสพนักงาน','กระบวนการ'];
const issueReasons=['ตัดเสีย','พับเสีย','เชื่อมเสีย','เจียรเสีย','เป็นสนิม','ชิ้นงานขาด','หาชิ้นงานไม่พบ','วัตถุดิบไม่พอ','เครื่องจักรขัดข้อง','เลขแบบไม่ตรง','ไม่มีเลขแบบ','อ่านรหัสแบบไม่ได้','อื่น ๆ'];
const dwgExceptions=['ไม่มีเลขแบบ','เลขแบบไม่ตรง','อ่านรหัสแบบไม่ได้'];
let scanFeedbackBusy=false,scanFeedbackToken=0,scanMode='scan',scanBlock='',scanPicks=[],scanQty='',scanReason='',scanMemo='',scanPending=null,scanHistory=[],scanHistoryKey=0;
const scanPage=()=>view==='scan'||view==='issue';
const isReport=()=>scanMode==='issue';
const scanCode=raw=>text(raw).toUpperCase();
const processByValue=raw=>Object.keys(PROCESS).find(k=>k===raw||PROCESS[k][0]===scanCode(raw));
const scanTyped=value=>{
 const m=/^(PO|ORDER|DWG|EMP|PROC)\s*[:|]\s*(.+)$/i.exec(text(value));
 return m?{tag:m[1].toUpperCase(),value:text(m[2])}:{tag:'',value:text(value)};
};
function dwgQR(row){
 const drawing=text(row?.drawing);
 if(!drawing||typeof qrcode!=='function')return '';
 try{
  const q=qrcode(0,'M');q.addData('DWG:'+drawing,'Byte');q.make();
  return q.createSvgTag({cellSize:4,margin:16,scalable:true});
 }catch{return ''}
}
function cancelScanFeedback(){clearReader();scanFeedbackToken++;scanFeedbackBusy=false;}
function resetFields(){
 cancelScanFeedback();stopCamera();scanValues=[];scanError='';scanReceipt='';scanEvent='';scanBlock='';scanPicks=[];
 scanQty='';scanMemo='';scanReason='';scanPending=null;
}
function scanNotice(message,bad=true){
 scanError=bad?message:'';
 const e=$('scanMessage');
 if(e){e.textContent=message;e.className=bad?'bad':'good';if(bad&&e.getBoundingClientRect().top<88)window.scrollTo(0,0)}
}
function scanFacts(items){
 return '<div class="facts5">'+items.map(([k,v])=>'<div><b>'+esc(k)+'</b><span>'+esc(v??'—')+'</span></div>').join('')+'</div>';
}
function scanDocs(row){
 if(!row)return '';
 const confirmed=smWorkDocumentStages(row).filter(s=>s.confirmed);
 return '<section class="sbox"><h2>รายละเอียดใบงาน</h2>'+scanFacts([['ใบผลิต',row.order_no],['PO ลูกค้า',row.po],['ชื่องาน',row.name],['รหัสชิ้นงาน',row.material],['DWG',row.drawing||'ยังไม่มีเลขแบบ'],['คงเหลือ',num(row.remaining)+' ชิ้น'],['ขั้นตอนล่าสุด',status(row)[1]],['Sodick',due(row.due)],['SMT',due(smWorkSmt(row))]])
 +'<h3>เอกสารและรูปที่ขึ้นทะเบียน</h3>'+(imageNameFor(row)?jobThumb(row,true):'')
 +(confirmed.length?'<ul>'+confirmed.map(x=>'<li>'+esc(x.label)+'</li>').join('')+'</ul>':'<p class="mut5">ยังไม่มีรายการเอกสารที่ยืนยันในระบบ</p>')
 +'<div class="foot5">'+pmixShortcut(row.order_no)+docLink(row)+btn('ดูรายละเอียด','data-open="'+esc(row.order_no)+'"')+'</div></section>';
}
function scanHistoryMarkup(){
 const data=scanHistory.filter(e=>isReport()?e.kind==='issue':e.kind==='production');
 const fallback=isReport()?[]:snapshot.trial_events||[];
 return data.length?data.map(e=>'<div class="recent5"><b>'+esc(e.job)+' · '+esc(e.reason||PROCESS[e.process]?.[1]||e.process)+'</b><span>'+num(e.qty)+' ชิ้น · '+esc(e.employee)+' · '+esc(clock(e.recorded_at))+'</span>'+esc(e.note)+'</div>').join(''):
 fallback.map(e=>'<div class="recent5">'+esc(e.order_no)+' · '+esc(PROCESS[e.process_code]?.[1])+' · '+esc(clock(e.scanned_at))+'</div>').join('')||'<p class="mut5">ยังไม่มีรายการ</p>';
}
async function updateScanHistory(){
 const key=++scanHistoryKey;
 if(previewMode)return;
 try{
  const rows=await rpc('sm_lab_scan_v2',{p_data:{op:'recent'}});
  if(key!==scanHistoryKey||!session||!Array.isArray(rows))return;
  scanHistory=rows;
  if($('scanRecent'))$('scanRecent').innerHTML=scanHistoryMarkup();
 }catch{if(key===scanHistoryKey&&$('scanRecent'))$('scanRecent').textContent='โหลดประวัติไม่สำเร็จ'}
}
function scanKeypad(){
 return '<div class="qty5"><label>'+(isReport()?'จำนวนชิ้นที่พบปัญหา':'จำนวนผลิต (ชิ้น)')+'<input id="scanQty" readonly inputmode="none" placeholder="0" value="'+esc(scanQty)+'"></label><div class="key5">'+['1','2','3','4','5','6','7','8','9','ล้าง','0','⌫'].map(x=>'<button type="button" data-num5="'+x+'">'+x+'</button>').join('')+'</div>'+btn('ยืนยันจำนวน','data-do5="quantity"','')+'</div>';
}
function renderScan(){
 clearReader();
 const step=scanValues.length,ready=step===5,issue=isReport(),row=step?jobFor(scanValues[0]):null;
 if(step&&!row&&!scanPending){scanBlock='ไม่พบใบผลิตนี้ในข้อมูลล่าสุด กรุณาแจ้งหัวหน้า'}
 const blocked=!!scanBlock&&!issue,locked=saving||!!scanPending;
 const names=['PO / ใบผลิต','เลข DWG',issue?'จำนวนที่พบปัญหา':'จำนวนผลิต','พนักงาน','กระบวนการ'];
 const values=[scanValues[0],scanValues[1]||'ไม่ยืนยันแบบ',num(scanValues[2]||0)+' ชิ้น',scanValues[3],PROCESS[scanValues[4]]?.[1]];
 const steps='<ol class="slots5">'+names.map((v,i)=>{
  const done=step>i,active=step===i&&!blocked&&!scanPicks.length;
  return '<li '+(active?'aria-current="step"':'')+' class="'+(done?'checked5':'')+'"><b>'+(done?'✓':i+1)+'</b><span>'+v+'</span><output data-slot="'+i+'">'+(done?esc(values[i]):'')+'</output>'+(!done?'<small>'+(active?(i===2?'กรอกจำนวน':'รอสแกน'):'ล็อก')+'</small>':'')+'</li>';
 }).join('')+'</ol>';
 const camera='<div class="cam"><span id="cameraIdle">'+btn('เปิดกล้องสแกน','id="startCamera"','')+'</span><video id="video" playsinline muted hidden></video><span id="cameraGuide" class="cam-guide" hidden></span></div><button hidden id="stopCamera" type="button" class="btn secondary">ปิดกล้อง</button>';
 const form='<details class="manual5"><summary>พิมพ์รหัสเอง</summary><form id="scanForm" class="scan-entry"><label>ตัวรับรหัสกลาง<input id="scanInput" placeholder="พิมพ์หรือวางรหัส" autocomplete="off" autocapitalize="off" spellcheck="false" required></label><button class="btn">ตรวจรหัส</button></form></details>';
 const heading=ready?'ตรวจสอบก่อนยืนยัน':blocked?'พักงาน · แจ้งหัวหน้า':scanPicks.length?'เลือกใบผลิต':step===2?(issue?'จำนวนที่พบปัญหา':'จำนวนผลิต'):'สแกน '+scanLabels[step];
 let body='';
 if(scanPicks.length){
  body='<p>PO นี้มีหลายใบผลิต เลือกให้ตรงกับชิ้นงาน</p><div class="pick5">'+scanPicks.map(x=>'<button type="button" data-po5="'+esc(x.order_no)+'"><b>'+esc(x.order_no)+'</b> · '+esc(x.drawing||'ไม่มีเลขแบบ')+'<small>'+esc(x.material)+' · '+esc(x.name)+' · '+num(x.remaining)+' ชิ้น</small></button>').join('')+'</div>';
 }else if(!blocked&&!ready){
  body=step===2?scanKeypad():camera+form;
  if(step===1&&issue)body+='<details class="help"><summary>เลขแบบหาย ไม่ตรง หรือสแกนไม่ได้</summary><div class="foot5">'+dwgExceptions.map(x=>btn(x,'data-exception5="'+x+'"')).join('')+'</div></details>';
  if(step===4)body+='<details class="help"><summary>ดูรหัสกระบวนการ</summary>'+Object.entries(PROCESS).filter(([k])=>allowedProcess(k)).map(([k,p])=>'<p>'+k+' · '+esc(p[0])+' · '+esc(p[1])+'</p>').join('')+'</details>';
 }else if(ready&&!blocked){
  body='';
  if(issue)body+='<div class="reason5"><label>ปัญหาที่พบ<select id="scanReason" '+(locked||!scanValues[1]?'disabled':'')+'>'+options([['','เลือกปัญหา'],...issueReasons.map(x=>[x,x])],scanReason)+'</select></label><label>รายละเอียดเพิ่มเติม<textarea id="scanMemo" rows="2" maxlength="200" '+(locked?'disabled':'')+' placeholder="จุดที่เสีย ตำแหน่ง หรือสิ่งที่ต้องการให้ช่วย">'+esc(scanMemo)+'</textarea></label></div>';
  body+=btn(saving?'กำลังบันทึก…':scanPending?'ลองส่งรายการเดิมอีกครั้ง':issue?'ส่งปัญหาให้หัวหน้า':'ยืนยันบันทึกการผลิต','id="saveScan" '+(saving||previewMode?'disabled':''),'');
  body+='<p class="mut5">'+(previewMode?'มุมมองจำลอง · ดูได้อย่างเดียว':issue?'ส่งเข้าคิวงานปรับปรุงใน SM LAB โดยไม่เพิ่มยอดผลิต':'บันทึกใน SM LAB แยกจากยอดต้นทาง')+'</p>';
 }
 const tools=locked?'':'<div class="foot5">'+(step&&!blocked?btn('ย้อน 1 ขั้น','data-do5="back"'):'')+(step||scanPicks.length?btn('เริ่มใหม่','id="resetScan"'):'')+(!issue?btn('แจ้งปัญหา','data-do5="report"','secondary alert5'):'')+'</div>';
 const activeJob=row&&!ready&&step!==2?'<p class="mut5">'+esc(row.order_no)+' · '+esc(row.name||row.material||'')+' · ค้าง '+num(row.remaining)+' ชิ้น</p>':'';
 $('content').innerHTML='<div class="sf5 '+(issue?'issue':'')+'"><section class="sbox"><div class="head5"><strong>'+heading+'</strong><span class="count5">'+(ready?'ครบ 5 ขั้น':'ขั้น '+(step+1)+' / 5')+'</span></div>'+steps+activeJob+'<div id="scanMessage" role="status" aria-live="polite" class="'+(scanError||blocked?'bad':'good')+'">'+esc(scanError||(blocked?scanBlock:scanReceipt))+'</div>'+body+tools+'</section>'+scanDocs(row)+'<details class="sbox"><summary>'+(issue?'ประวัติแจ้งปัญหา':'ประวัติสแกนงาน')+'</summary><div id="scanRecent">'+scanHistoryMarkup()+'</div></details></div>';
 if(row)watchJobThumbs($('content'));
 if($('scanReason'))$('scanReason').onchange=e=>{scanReason=e.target.value};
 if($('scanMemo'))$('scanMemo').oninput=e=>{scanMemo=e.target.value};
}
const procArea=k=>({30:'cutting',35:'cutting',40:'bending',45:'bending',46:'bending',47:'bending',50:'welding',55:'welding',60:'grinding',65:'grinding'})[k];
const allowedProcess=k=>!!PROCESS[k]&&(!previewMode||procArea(k)===previewMode.area);
function problemFor(row){
 if(!row)return 'ไม่พบใบผลิตในระบบ';
 if(row.conflict)return 'สถานะการสแกนขัดกัน';
 if(text(row.source_status).toUpperCase()==='DONE'||!(Number(row.remaining)>0))return 'ใบผลิตปิดแล้วหรือไม่มียอดค้าง';
 if(!text(row.drawing))return 'ไม่มีเลขแบบ';
 const events=floor.previewEvents().filter(e=>e.job===row.order_no);
 const last=a=>events.filter(e=>e.area===a).at(-1)?.action;
 if(['hold','fail','repair','recheck'].includes(last('qc')))return 'มีงานติดตรวจคุณภาพ';
 if(['todo','doing'].includes(last('tasks')))return 'มีปัญหาที่รอหัวหน้าตรวจสอบ';
 return '';
}
// The keyboard scanner collects a complete token outside all five job values.
let readerBuffer='',readerTimer=0;
function clearReader(){readerBuffer='';clearTimeout(readerTimer)}
function readerActive(e){
 return scanPage()&&!!document.querySelector('#content .sf5')&&!document.querySelector('dialog[open]')&&
 !e.target.closest?.('input:not([readonly]),textarea,select,[contenteditable="true"]');
}
function readToken(raw){
 clearReader();
 if(scanValues.length===2)return guideScan('กรอกจำนวนด้วยแป้นตัวเลขบนจอ');
 if(scanValues.length>=5||scanPicks.length||scanBlock&&!isReport())return;
 return acceptScan(raw);
}
document.addEventListener('keydown',e=>{
 if(!readerActive(e)||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key==='Escape')return clearReader();
 if(e.key==='Tab'||e.key==='Enter'){
  if(!readerBuffer)return;
  e.preventDefault();e.stopPropagation();readToken(readerBuffer);return;
 }
 if(e.key.length!==1||(!readerBuffer&&e.key===' '))return;
 e.preventDefault();
 if(readerBuffer.length<180)readerBuffer+=e.key;
 clearTimeout(readerTimer);readerTimer=setTimeout(clearReader,1800);
},true);
document.addEventListener('paste',e=>{
 if(!readerActive(e))return;
 e.preventDefault();readToken(e.clipboardData?.getData('text')||'');
},true);
window.addEventListener('blur',clearReader);
function guideScan(message){
 const box=$('scanMessage');
 if(!box)return;
 box.textContent=message;box.className='guide5';
 if(box.getBoundingClientRect().top<85)window.scrollTo(0,0);
}
function scanFocus(){
 if($('scanInput')?.closest('details')?.open)$('scanInput').focus({preventScroll:true});
}
const codeStep={PO:0,ORDER:0,DWG:1,EMP:3,PROC:4};
async function routeCode(raw,step){
 const {tag,value}=scanTyped(raw),key=scanCode(value);
 if(!key||value.length>150||/[\r\n\t]/.test(value)||scanTyped(value).tag)return {hint:'สแกนทีละ 1 รหัส'};
 if(tag&&codeStep[tag]!==step)return {other:codeStep[tag]};
 const orders=jobs().filter(r=>tag==='ORDER'?scanCode(r.order_no)===key:tag==='PO'?scanCode(r.po)===key:scanCode(r.po)===key||scanCode(r.order_no)===key);
 const drawing=jobs().some(r=>scanCode(r.drawing)===key);
 const proc=processByValue(value);
 const matches=[];
 if(orders.length)matches.push(0);
 if(drawing)matches.push(1);
 if(proc)matches.push(4);
 if(!tag&&matches.length&&!matches.includes(step)&&step!==3)return {other:matches[0]};
 if(tag==='EMP'||(!tag&&value.length<=30&&!/\s/.test(value))){
  const result=await rpc('sm_lab_scan_v2',{p_data:{op:'employee',employee:value}});
  if(typeof result?.valid!=='boolean')throw Error('BAD_RESPONSE');
  if(result.valid)matches.push(3);
 }
 if(!tag&&matches.length>1&&!matches.includes(step))return {other:matches[0]};
 if(!tag&&matches.length>1){
  const prefix=['PO: หรือ ORDER:','DWG:','','EMP:','PROC:'][step];
  return {hint:'รหัสนี้ใช้ได้หลายประเภท ใช้ '+prefix+' ตามด้วยรหัส'+(step===4&&proc?' หรือ '+PROCESS[proc][0]:'')};
 }
 if(!tag&&matches.length===1&&matches[0]!==step)return {other:matches[0]};
 return {value,key,orders,proc,employee:matches.includes(3)};
}
let resumeScanCamera=false,previousScanCode='',nextReadAt=0;
function nextScan(value,label){
 const step=scanValues.length,auto=!!stream||resumeScanCamera;
 const keep=!!stream&&!scanBlock&&(step===0||step===3);
 const live=keep?$('video'):null;
 const resume=step===2&&resumeScanCamera;
 const oldCode=previousScanCode;
 if(!live)stopCamera();
 resumeScanCamera=step===1&&auto;
 previousScanCode=oldCode;
 nextReadAt=Date.now()+1500;

 scanValues.push(value);scanError='';scanReceipt='✓ '+label;scanPicks=[];scanEvent='';
 const linked=text(session?.user?.app_metadata?.employee_code);
 if(step===2&&linked&&!previewMode&&linked.length<=30&&!/\s/.test(linked))scanValues.push(linked);
 if(!scanBlock&&step<4)scanReceipt+=' · '+(step===1?'กรอกจำนวน':'ต่อไป '+scanLabels[scanValues.length]);
 renderScan();window.scrollTo(0,0);scanFocus();
 if(live){
  const id=cameraGeneration;
  $('video').replaceWith(live);live.srcObject=stream;live.hidden=false;
  $('cameraIdle').hidden=true;$('cameraGuide').hidden=false;$('stopCamera').hidden=false;
  live.play().catch(()=>{if(id===cameraGeneration){stopCamera();scanNotice('เปิดกล้องเพื่อสแกนต่อ')}});
 }else if(resume&&!document.hidden){
  const id=cameraGeneration;
  setTimeout(()=>{if(id===cameraGeneration&&scanPage()&&scanValues.length===3&&!document.hidden)startCamera()},0);
 }
}
const scanErrors={DWG_REQUIRED:'ต้องยืนยันเลข DWG ก่อน',DWG_MISMATCH:'DWG ไม่ตรงกับใบผลิตล่าสุด กรุณาเริ่มใหม่',QTY_CHANGED:'จำนวนเกินยอดค้างล่าสุด กรุณาตรวจสอบ',QC_ON_HOLD:'ติดตรวจคุณภาพ กรุณาแจ้งหัวหน้า',OPEN_ISSUE:'มีปัญหาค้างอยู่ กรุณาแจ้งหัวหน้า',SCAN_CONFLICT:'สถานะการสแกนขัดกัน กรุณาแจ้งหัวหน้า'};
async function acceptScan(raw,source='reader'){
 if(!scanPage()||saving||scanPending||scanFeedbackBusy||scanValues.length>=5)return;
 const step=scanValues.length,issue=isReport(),row=jobFor(scanValues[0]);
 if($('scanInput'))$('scanInput').value='';
 if(scanBlock&&!issue)return;
 const fail=message=>{scanNotice(message);scanFocus()};
 if(step===2&&source!=='quantity')return guideScan('กรอกจำนวนด้วยแป้นตัวเลขบนจอ');
 if(step>0&&!row)return fail('ไม่พบใบผลิต กรุณาเริ่มใหม่');
 const token=++scanFeedbackToken;scanFeedbackBusy=true;
 const msg=$('scanMessage');
 if(msg){msg.className='guide5';msg.textContent='กำลังตรวจรหัส…';msg.setAttribute('aria-busy','true')}
 try{
  const hit=step===2?{value:raw}:await routeCode(raw,step);
  if(token!==scanFeedbackToken||scanValues.length!==step||!scanPage())return;
  if(hit.hint)return guideScan(hit.hint);
  if(hit.other!==undefined)return guideScan('อ่านได้เป็น '+scanLabels[hit.other]+' · รอสแกน '+scanLabels[step]);
  const {value,key,orders:matches,proc:k,employee}=hit;
  if(step===0){
   if(!matches.length)return fail('ไม่พบ PO หรือใบผลิตนี้ กรุณาตรวจเลขและแจ้งหัวหน้าก่อนทำงาน');
   if(matches.length>1){stopCamera();scanPicks=matches;scanReceipt='';scanError='';renderScan();window.scrollTo(0,0);return}
   const item=matches[0];
   if(!previewMode){
    const synced=await floor.readPreview();
    if(token!==scanFeedbackToken)return;
    if(!synced)return fail('ตรวจสถานะงานไม่ได้ กรุณาลองใหม่');
   }
   scanBlock=problemFor(item);
   if(!text(item.drawing))scanReason='ไม่มีเลขแบบ';
   return nextScan(item.order_no,scanBlock?scanBlock:'พบใบผลิต '+item.order_no);
  }
  if(step===1){
   if(!text(row.drawing)||key!==scanCode(row.drawing))return fail('เลขแบบไม่ตรงกับใบผลิต หยุดตรวจสอบหรือกดแจ้งปัญหา');
   return nextScan(text(row.drawing),'เลข DWG ตรงกับใบผลิต');
  }
  if(step===2){
   if(!/^[1-9][0-9]{0,6}$/.test(value)||Number(value)>1000000)return fail('กรอกจำนวนเต็มตั้งแต่ 1 ถึง 1,000,000');
   if(!issue&&Number(value)>Number(row.remaining))return fail('จำนวนเกินยอดค้าง '+num(row.remaining)+' ชิ้น');
   return nextScan(Number(value),num(value)+' ชิ้น');
  }
  if(step===3){
   if(value.length>30||/\s/.test(value))return fail('รูปแบบรหัสพนักงานไม่ถูกต้อง');
   if(!employee)return fail('ไม่พบรหัสพนักงานใน Workflag');
   return nextScan(value,'ตรวจพบรหัสพนักงาน '+value);
  }
  if(!k||!allowedProcess(k))return fail('ไม่รู้จักกระบวนการนี้ หรือเป็นรหัสต่างแผนก');
  nextScan(k,PROCESS[k][1]+' · ตรวจข้อมูลก่อนบันทึก');
 }catch(e){if(token===scanFeedbackToken)fail(uiError(e))}
 finally{if(token===scanFeedbackToken){scanFeedbackBusy=false;msg?.removeAttribute('aria-busy')}}
}
function resetScan(){
 if(saving||scanPending)return;
 resetFields();renderScan();window.scrollTo(0,0);scanFocus();
}
function scanAction(b){
 if(saving||scanFeedbackBusy||scanPending)return;
 clearReader();const d=b.dataset;
 if(d.po5!==undefined)return acceptScan('ORDER:'+d.po5);
 if(d.num5!==undefined&&scanValues.length===2){
  const n=d.num5;
  if(/^\d$/.test(n)&&scanQty.length>=7)return scanNotice('กรอกได้สูงสุด 7 หลัก กรุณาตรวจจำนวนอีกครั้ง');
  scanQty=n==='ล้าง'?'':n==='⌫'?scanQty.slice(0,-1):(scanQty+n).replace(/^0+/,'');
  $('scanQty').value=scanQty;scanNotice('',false);return;
 }
 if(d.exception5&&isReport()&&scanValues.length===1&&dwgExceptions.includes(d.exception5)){
  stopCamera();scanReason=d.exception5;nextScan('',scanReason+' · แจ้งปัญหาเท่านั้น');return;
 }
 if(d.do5==='quantity')return acceptScan(scanQty,'quantity');
 if(d.do5==='report')return navigate('issue',{transfer:true});
 if(d.do5==='back'){
  stopCamera();scanValues.pop();scanEvent='';scanError='';scanReceipt='';
  if(!scanValues.length)resetFields();
  if(scanValues.length<=1)scanReason='';
  renderScan();window.scrollTo(0,0);scanFocus();
 }
}
async function saveScan(){
 if(previewMode||saving||scanValues.length!==5||scanFeedbackBusy||!scanPage())return;
 const issue=isReport();
 if(issue&&(!scanReason||(scanReason==='อื่น ๆ'&&!scanMemo.trim())))return scanNotice('เลือกประเภทและระบุรายละเอียดเมื่อเลือกอื่น ๆ');
 if(!issue&&scanBlock)return scanNotice(scanBlock);
 const [job,drawing,qty,employee,process]=scanValues;
 scanEvent||=crypto.randomUUID();
 scanPending||={token:scanEvent,op:issue?'issue':'production',job,drawing,qty,employee,process:Number(process),reason:issue?scanReason:'',note:issue?scanMemo.trim():''};
 const payload=scanPending;
 saving=true;scanError='';renderScan();
 try{
  const result=await rpc('sm_lab_scan_v2',{p_data:payload});
  if(result?.event_id!==payload.token||result.job!==job||result.kind!==payload.op)throw Error('NO_CONFIRMATION');
  resetFields();
  scanReceipt=(issue?'แจ้งปัญหาเข้าคิวหัวหน้าแล้ว':'บันทึกการผลิตแล้ว')+' · '+job+' · '+num(qty)+' ชิ้น';
  showToast(scanReceipt);
  await Promise.allSettled([loadSnapshot(),floor.readPreview(),updateScanHistory()]);
 }catch(e){
  if(e.status>=400&&e.status<500&&e.status!==408){
   scanPending=null;scanEvent='';scanError=scanErrors[e.message]||uiError(e);
  }else scanError='ยังไม่ได้รับคำยืนยัน กดลองส่งรายการเดิมอีกครั้ง ระบบใช้เลขรายการเดิมเพื่อกันบันทึกซ้ำ';
 }finally{saving=false;if(scanPage()&&snapshot){renderScan();window.scrollTo(0,0);scanFocus()}}
}

function holeButton(order=''){
  return '<button type="button" class="btn secondary" data-hole-order="'+esc(order)+'">นับรูกลม</button>';
}
function openHoleTrial(order){
  if(previewMode||$('holeTrial')||saving||scanFeedbackBusy)return;
  const row=order?jobFor(order):null;
  if(order&&!row){showToast('ไม่พบใบงาน กรุณาเลือกอีกครั้ง',true);return;}
  stopCamera();
  const dlg=document.createElement('dialog');
  dlg.id='holeTrial';dlg.setAttribute('aria-label','ทดลองนับรูกลม');
  dlg.innerHTML='<div class="holeTop"><b>SM LAB · ทดลองนับรู</b><button type="button" class="btn secondary">ปิด</button></div>';
  const frame=document.createElement('iframe');
  frame.title='นับรูกลมด้วยกล้อง';frame.allow='camera';frame.src='./vision/';
  // Never pass job details in a URL, and never write vision counts as production.
  frame.onload=()=>frame.contentWindow?.postMessage({type:'sm-hole-job',label:row?'ใบงาน '+row.order_no+' · PO '+(row.po||'—'):''},location.origin);
  dlg.querySelector('button').onclick=()=>dlg.close();
  dlg.addEventListener('close',()=>dlg.remove(),{once:true});
  dlg.append(frame);document.body.append(dlg);dlg.showModal();
}
function stopCamera(){
  resumeScanCamera=false;previousScanCode='';nextReadAt=0;
  cameraGeneration++;
  clearInterval(frameTimer);frameTimer=undefined;
  stream?.getTracks().forEach(track=>track.stop());stream=null;
  const video=$('video');
  if($('stopCamera'))$('stopCamera').hidden=true;
  if($('startCamera'))$('startCamera').disabled=false;
  if(video){video.srcObject=null;video.hidden=true;$('cameraIdle').hidden=false;$('cameraGuide').hidden=true;}
}
async function startCamera(){
  if(stream||saving||scanFeedbackBusy||scanValues.length===2||scanValues.length>=5||!$('startCamera'))return;
  if(!navigator.mediaDevices?.getUserMedia){scanNotice('เบราว์เซอร์นี้เปิดกล้องไม่ได้ ใช้ช่องกรอกรหัสได้ครับ');return;}
  const generation=++cameraGeneration;$('startCamera').disabled=true;
  try{
    const requested=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
    if(generation!==cameraGeneration||!scanPage()||!$('video')){requested.getTracks().forEach(track=>track.stop());return;}
    stream=requested;const video=$('video');
    $('stopCamera').hidden=false;video.srcObject=stream;video.hidden=false;$('cameraIdle').hidden=true;$('cameraGuide').hidden=false;await video.play();
    let detector=null,emptyFrames=0;
    try{
      if('BarcodeDetector' in window){
        const supported=await BarcodeDetector.getSupportedFormats();
        const formats=['code_128','qr_code','code_39','ean_13','ean_8'].filter(format=>supported.includes(format));
        if(formats.length)detector=new BarcodeDetector({formats:scanValues.length===1&&formats.includes('qr_code')?['qr_code']:formats});
      }
    }catch{}
    if(generation!==cameraGeneration)return;
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
    frameTimer=setInterval(async()=>{
      if(generation!==cameraGeneration||cameraBusy||scanFeedbackBusy||saving||Date.now()<nextReadAt||video.readyState<2)return;
      cameraBusy=true;
      try{
        // Match the visible center crop so a code outside the preview cannot be selected.
        const vw=video.videoWidth,vh=video.videoHeight;
        const box=video.getBoundingClientRect();
        if(!vw||!vh||!box.width||!box.height||!ctx)return;
        const scale=Math.max(box.width/vw,box.height/vh);
        const sw=box.width/scale,sh=box.height/scale;
        const w=Math.min(1280,Math.round(sw)),h=Math.max(1,Math.round(sh*w/sw));
        if(canvas.width!==w)canvas.width=w;
        if(canvas.height!==h)canvas.height=h;
        ctx.drawImage(video,(vw-sw)/2,(vh-sh)/2,sw,sh,0,0,w,h);
        let value=null;
        if(detector)try{
          const seen=await detector.detect(canvas);
          if(seen.length>1){if(generation===cameraGeneration)scanNotice('พบหลายรหัส เล็งเฉพาะรหัสที่ต้องการ');return}
          value=seen[0]?.rawValue;
        }catch{detector=null;}
        if(!value&&typeof Code128!=='undefined'){
          const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
          if(scanValues.length===1&&typeof jsQR==='function')value=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'dontInvert'})?.data;
          if(!value)value=Code128.decodeFrame(pixels);
          if(!value&&scanValues.length!==1&&typeof jsQR==='function'&&!detector)value=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'dontInvert'})?.data;
        }
        if(generation!==cameraGeneration||scanFeedbackBusy||Date.now()<nextReadAt)return;
        if(!value){if(++emptyFrames>=5)previousScanCode='';return}
        emptyFrames=0;
        if(scanCode(value)===previousScanCode)return;
        previousScanCode=scanCode(value);nextReadAt=Date.now()+1500;
        await acceptScan(value,'camera');
      }catch{}finally{cameraBusy=false;}
    },180);
    scanNotice(scanReceipt||'เล็งกล้องที่รหัส '+scanLabels[scanValues.length],false);
  }catch{if(generation===cameraGeneration){stopCamera();scanNotice('เปิดกล้องไม่ได้ ใช้เครื่องสแกนหรือกรอกรหัสแทนได้');}}
}
// SM LAB 1.0 – extensions for the previously unused modules
// Capacity uses the authenticated SM-BOM snapshot, never prices or Excel totals.
