const smCapacity=(()=>{
 const columns=["Laser1","Laser2","Laser3","Turret","Bending1","Bending2","Bending3","Bending4","Spot","Robot1","Robot2","Welding1","Welding2","Welding3","Grinding","QC"];
 const groups=['ตัด','ตัด','ตัด','ตัด','พับ','พับ','พับ','พับ','ติดน็อต','เชื่อม','เชื่อม','เชื่อม','เชื่อม','เชื่อม','เจียร','ตรวจสอบ'];
 const endRank=[2,2,2,2,3,3,3,3,4,4,4,4,4,4,5,6];
 const key=v=>text(v).toUpperCase().replace(/\s/g,'');
 const drawing=v=>key(v).replace(/^REF\./,'');
 const fmt=n=>Number(n).toLocaleString('th-TH',{maximumFractionDigits:2});
 const hours=m=>m>0&&m<0.6?'&lt;0.01':fmt(m/60);
 const by=(map,k,r)=>{if(!k)return;if(!map.has(k))map.set(k,[]);map.get(k).push(r)};
 function index(bom){
  if(!bom||bom.version!==1||!Array.isArray(bom.rows)||!bom.rows.length||JSON.stringify(bom.machines)!==JSON.stringify(columns))throw Error('SM_BOM_FORMAT');
  const mat=new Map(),draw=new Map(),known=columns.map(()=>false);
  for(const r of bom.rows){
   if(!Array.isArray(r)||r.length!==19||r.slice(3).some(x=>x!==null&&(!Number.isFinite(x)||x<0)))throw Error('SM_BOM_ROW');
   by(mat,key(r[1]),r);by(draw,drawing(r[2]),r);
   columns.forEach((_,i)=>{if(r[i+3]>0)known[i]=true});
  }
  return {mat,draw,known};
 }
 function match(row,idx){
  const code=key(row.material),dw=drawing(row.drawing);
  const candidates=idx.mat.get(code)||[],drawings=idx.draw.get(dw)||[];
  let pool=candidates;
  if(dw&&code){
   pool=candidates.filter(r=>drawing(r[2])===dw);
   if(!pool.length){
    if(candidates.length&&candidates.every(r=>!drawing(r[2]))&&!drawings.length)pool=candidates;
    else if(!candidates.length&&drawings.length&&drawings.every(r=>!key(r[1])))pool=drawings;
    else return {refs:candidates.length?candidates:drawings,reason:candidates.length?'Drawing ไม่ตรง':drawings.length?'รหัสชิ้นงานไม่ตรง':'ไม่พบใน SM-BOM'};
   }
  }else if(!code)pool=drawings;
  if(!pool.length)return {reason:'ไม่พบใน SM-BOM'};
  if(pool.some(r=>r.slice(3).some((v,i)=>v!==pool[0][i+3])))return {refs:pool,reason:'หลายแถว เวลาต่างกัน'};
  if(!pool[0].slice(3).some(v=>v>0))return {refs:pool,reason:'ยังไม่มีเวลาผลิต'};
  return {record:pool[0]};
 }
 function compute(items,idx){
  const machines=columns.map((name,i)=>({name,dept:groups[i],known:idx.known[i],mins:0,work:[]}));
  const issues=[],done=[],included=[];
  for(const item of items){
   const r=item.row,n=Number(r.remaining),rank=SM_MONTH_RANK[item.process],linked=match(r,idx);
   let reason=r.conflict?'สแกนขัดกัน':!Number.isFinite(rank)?'ไม่ทราบขั้นตอน':!Number.isFinite(n)||n<=0?'ตรวจจำนวน':linked.reason;
   if(rank>=6&&!r.conflict){done.push(item);continue}
   if(reason){issues.push({item,reason,refs:reason===linked.reason?linked.refs:null});continue}
   const a=linked.record;
   included.push(item);
   machines.forEach((m,i)=>{
    const unit=a[i+3];if(!unit||rank>=endRank[i])return;
    const minutes=unit*n;m.mins+=minutes;m.work.push({item,unit,minutes,source:a[0]});
   });
  }
  return {machines,issues,done,included,total:machines.reduce((sum,m)=>sum+m.mins,0)};
 }
 // Use regular minutes as the denominator even when an overtime shift is available.
 const REG=9*60-60-15,OT=180,MAX=100*(REG+OT)/REG,EPS=1e-7;
 const initialUnits=()=>columns.map((_,i)=>i===11?14:i===12||i===13?4:1);
 let request=0,period='',start='',end='',days=0,units=initialUnits();
 function reset(){clearPlanBom();shopCache=null;request++;period=start=end='';days=0;units=initialUnits()}
 function workdays(a,b){
  const from=Date.parse(a+'T00:00:00Z'),to=Date.parse(b+'T00:00:00Z');
  if(!Number.isFinite(from+to)||to<from)return -1;
  const count=(to-from)/86400000+1;
  return count-Math.floor((count+(new Date(from).getUTCDay()+6)%7)/7);
 }
 function rangeFor(month,all,now=today()){
  const valid=month!=='*'&&month!=='NO_DATE';
  const last=valid?month:month==='*'?all.reduce((last,x)=>x.month!=='NO_DATE'&&x.month>last?x.month:last,now.slice(0,7)):now.slice(0,7);
  const first=valid&&month!==now.slice(0,7)?month+'-01':now;
  const finish=new Date(Date.UTC(+last.slice(0,4),+last.slice(-2),0)).toISOString().slice(0,10);
  return [first,finish];
 }
 function limits(m,i,nDays=days){
  if(!m.known)return null;
  const normal=nDays*REG*units[i],available=normal+nDays*OT*units[i];
  return {normal,available,delta:available-m.mins,ratio:normal?100*m.mins/normal:null,over:m.mins-available>EPS};
 }
 // Keep existing Welding2 work. Move regular overflow first, then use any spare OT there only if Welding1 exhausts OT.
 function balance(result){
  const a=result.machines[11],b=result.machines[12];
  b.known=true;
  const before=a.mins,base=b.mins;
  const l1=limits(a,11),l2=limits(b,12);
  const first=l1?Math.min(Math.max(0,before-l1.normal),Math.max(0,l2.normal-base)):0;
  const second=l1?Math.min(Math.max(0,before-first-l1.available),Math.max(0,l2.available-base-first)):0;
  const moved=first+second;
  result.transfer={before,base,moved};
  if(moved<=EPS)return;
  let keep=before>l1.normal?l1.normal:before,need=moved;
  const stay=[];
  for(const entry of [...a.work].sort((x,y)=>(x.item.row.due||'9999').localeCompare(y.item.row.due||'9999'))){
   const held=Math.min(keep,entry.minutes);keep-=held;
   const part=Math.min(need,entry.minutes-held);need-=part;
   if(part>EPS)b.work.push({...entry,minutes:part,split:part+EPS<entry.minutes,from1:true});
   if(entry.minutes-part>EPS)stay.push({...entry,minutes:entry.minutes-part,split:part>EPS});
  }
  a.work=stay;a.mins=before-moved;b.mins=base+moved;
 }
 const pct=n=>n==null?'—':fmt(n)+'%';
 const chartGroups=[['Laser',[0,1,2]],['Turret',[3]],['พับ',[4,5,6,7]],['Spot',[8]],['Robot',[9,10]],['เชื่อม 1',[11]],['เชื่อม 2',[12]],['เชื่อม 3',[13]],['เจียร',[14]],['QC',[15]]];
 function chart(result){
  const data=chartGroups.map(([label,ids])=>{
   let mins=0,normal=0,known=false;
   for(const i of ids){const m=result.machines[i],l=limits(m,i);if(!l)continue;known=true;mins+=m.mins;normal+=l.normal}
   return {label,known,mins,normal,p:normal?100*mins/normal:null};
  });
  const high=Math.max(MAX,...data.map(x=>x.p||0)),step=[25,50,100,200,250,500,1000,2000,5000,10000,20000].find(v=>high<=v*7)||Math.ceil(high/6);
  const ceiling=Math.ceil(high*1.12/step)*step,base=258,span=230,y=v=>base-span*v/ceiling;
  const line=(v,color,style)=>'<line x1="70" x2="1006" y1="'+y(v)+'" y2="'+y(v)+'" stroke="'+color+'" '+style+'/>';
  let grid='',bars='',labels='';
  for(let tick=0;tick<=ceiling;tick+=step){
   grid+=line(tick,'#e1e9ef','')+'<text x="61" y="'+(y(tick)+4)+'" text-anchor="end" fill="#486479">'+fmt(tick)+'%</text>';
  }
  data.forEach(({label,p,known,normal,mins},i)=>{
   const x=118+i*93,top=y(p||0),color=p>MAX+EPS?'#b73942':p>100+EPS?'#b76a00':'#08796c';
   const value=!known?'ไม่มีเวลา':!normal?(mins?'ไม่พร้อม':'—'):pct(p);
   if(p>0)bars+='<rect x="'+(x-26)+'" y="'+top+'" width="52" height="'+(base-top)+'" rx="4" fill="'+color+'"><title>'+label+' · '+hours(mins)+' / '+hours(normal)+' ชม. · '+value+'</title></rect>';
   labels+='<text x="'+x+'" y="'+(top-9)+'" fill="'+(p==null?'#617789':color)+'" font-weight="700" stroke="white" stroke-width="3" paint-order="stroke">'+value+'</text><text x="'+x+'" y="281" fill="#173249" font-weight="600">'+label+'</text>';
  });
  const {before,base:own,moved}=result.transfer;
  return '<div class="cp-box"><div class="cp-header"><h3>การใช้กำลังผลิตตามกระบวนการ (%)</h3><div class="cp-legend"><span>เวลาปกติ 100%</span><span>รวม OT '+pct(MAX)+'</span><span>เกินกำลังรวม OT</span></div></div>'+
  '<div class="cp-plot"><svg viewBox="0 0 1020 301" role="img" aria-label="เปอร์เซ็นต์งานเทียบกับเวลาปกติ" xmlns="http://www.w3.org/2000/svg" font-size="13" text-anchor="middle">'+grid+bars+line(MAX,'#bc720e','stroke-dasharray="6 4" stroke-width="1.6"')+line(100,'#183b54','stroke-width="1.6"')+labels+'</svg></div>'+
  '<div class="cp-flow"><b>เชื่อม 1 → เชื่อม 2</b> แบ่งภาระ '+hours(moved)+' ชม. • เชื่อม 1 จาก '+hours(before)+' เหลือ '+hours(result.machines[11].mins)+' ชม. • เชื่อม 2 จาก '+hours(own)+' เป็น '+hours(result.machines[12].mins)+' ชม.</div>'+
  '<p>คิดเฉพาะเครื่องที่มีข้อมูลเวลาและทีมเชื่อม 2 • อัตราเกิน 100% ต้องใช้ OT หรือปรับแผน'+(result.issues.length?' • ยังไม่รวม '+fmt(result.issues.length)+' ใบงานที่รอตรวจ':'')+'</p></div>';
 }
 const monthLabel=m=>m==='*'?'ทุกเดือนที่ค้าง':m==='NO_DATE'?'ไม่ระบุวันส่ง':new Date(m+'-01T12:00:00Z').toLocaleDateString('th-TH-u-ca-gregory',{month:'long',year:'numeric',timeZone:'UTC'});
 const jobLink=r=>'<button type="button" class="cp-link" data-open="'+esc(r.order_no)+'">'+esc(r.order_no)+'</button>';
 function detail(title,list,issue){
  const rows=list.map(x=>{
   const r=x.item.row;
   return '<tr><td>'+jobLink(r)+pmixShortcut(r.order_no)+'</td><td>'+esc(r.material||'—')+'<small>'+esc(r.drawing||'—')+'</small></td><td>'+esc(due(r.due))+'</td><td>'+esc(x.item.process)+'</td><td>'+fmt(r.remaining)+'</td>'+(issue?'<td>'+esc(x.reason)+'</td><td>'+esc(x.refs?.map(a=>a[0]).join(', ')||'—')+'</td>':'<td>'+fmt(x.unit)+'</td><td>'+fmt(x.minutes)+(x.from1?'<small>รับจากเชื่อม 1</small>':x.split?'<small>แบ่งไปเชื่อม 2 แล้ว</small>':'')+'</td><td>'+x.source+'</td>')+'</tr>';
  }).join('');
  const counts=new Map();if(issue)for(const x of list)counts.set(x.reason,1+(counts.get(x.reason)||0));
  const hint=issue?'<p>'+Array.from(counts,([k,n])=>esc(k)+' '+fmt(n)).join(' · ')+'</p>':list.some(x=>x.from1||x.split)?'<p>จำนวนชิ้นเป็นยอดค้างทั้งใบงาน นาทีแสดงเฉพาะส่วนที่จัดให้ทีมนี้ เป็นการจำลองเวลาทำงาน</p>':'';
  return '<div class="cp-box cp-details"><button type="button" class="btn secondary" id="cpClose" aria-label="ปิดรายละเอียด" title="ปิดรายละเอียด" data-ui-tool="close">'+glyph("close")+'</button><h3>'+esc(title)+' · '+fmt(list.length)+' ใบงาน</h3>'+hint+'<div class="cp-scroll"><table><thead><tr><th>ใบงาน</th><th>Item / Drawing</th><th>กำหนดส่ง</th><th>ล่าสุด</th><th>ชิ้นค้าง</th>'+(issue?'<th>เหตุผลที่ไม่นับ</th><th>แถว BOM ที่พบ</th>':'<th>นาที/ชิ้น</th><th>นาทีที่รับ</th><th>แถว BOM</th>')+'</tr></thead><tbody>'+rows+'</tbody></table></div></div>';
 }
 async function render(){
  const ticket=++request,host=$('content'),active=()=>ticket===request&&view==='capacity'&&!!session&&!!snapshot;
  host.innerHTML='<div class="cp-box" role="status">กำลังจับคู่ใบงานกับ SM-BOM…</div>';
  let bom,idx;
  try{bom=await rpc('sm_lab_capacity');if(!active())return;idx=index(bom);planLoading=null;rememberBom(bom,idx)}
  catch(err){if(!active())return;host.innerHTML='<div class="cp-box" role="alert">โหลดเวลา SM-BOM ไม่สำเร็จ • '+esc(err.message==='TRIAL_ACCESS_REQUIRED'?'ตรวจสิทธิ์บัญชี':'ตรวจการเชื่อมต่อและข้อมูลต้นทาง')+' <button type="button" class="btn">ลองอีกครั้ง</button></div>';host.querySelector('button').onclick=render;return}
  const all=smMonitorItems(jobs()),months=['*',...Array.from(new Set(all.map(x=>x.month))).sort()];
  if(!months.includes(period)){
   period=months.find(k=>k!=='NO_DATE'&&k>=today().slice(0,7))||'*';
   [start,end]=rangeFor(period,all);
  }
  days=workdays(start,end);
  host.innerHTML='<section class="smcp"><div class="cp-box"><div class="cp-header"><div><h2>กำลังการผลิต</h2><p>SM-BOM · '+fmt(bom.rows.length)+' แถว · สำเนาข้อมูล ณ '+esc(clock(bom.updated))+' น. (เวลาไทย) • ไม่ซิงก์ Drive อัตโนมัติ</p></div><button class="btn secondary" type="button" id="cpRefresh" aria-label="อัปเดตข้อมูล" title="อัปเดตข้อมูล" data-ui-tool="refresh">'+glyph("refresh")+'</button></div>'+
   '<button type="button" class="pc-enter" id="pcJump">แผนผลิตตามวันส่งที่จัดไว้ <b>ดูรายวัน / สัปดาห์ ↗</b></button>'+
   '<form id="cpSetup"><label>เดือนส่งตาม PO<select name="month">'+months.map(k=>'<option value="'+esc(k)+'" '+(k===period?'selected':'')+'>'+esc(monthLabel(k))+'</option>').join('')+'</select></label>'+
   '<label>เริ่มนับกำลัง<input type="date" name="from" required value="'+start+'"></label><label>ถึงวันที่<input type="date" name="until" required value="'+end+'"></label><button class="btn" type="submit">ประเมินกำลัง</button></form>'+
   '<p id="cpMessage" role="status"></p></div><div id="cpSummary"></div><div class="viewSwitch" id="capacitySwitch"><button type="button" aria-pressed="true" data-panel="cpChart">กราฟภาระงาน</button><button type="button" aria-pressed="false" data-panel="cpBoard" aria-label="ตั้งค่าเครื่องและทีม" title="ตั้งค่าเครื่องและทีม" data-ui-tool="gear">'+glyph("gear")+'เครื่องและทีม</button></div><div id="cpChart"></div><div id="cpBoard" hidden></div><div id="cpDetail"></div>'+
   '<details class="cp-box cp-notes"><summary>วิธีคิดและข้อจำกัด</summary><p>ใช้ชิ้นค้างของใบงานที่ยังไม่จบ × นาทีต่อชิ้นในแต่ละคอลัมน์ G–V โดยไม่ใช้ Total Time เลือกเดือนตามวันส่งของ PO เท่านั้น ไม่ใช่ตารางจัดคิวตามวันผลิต</p>'+
   '<p>หลังจบตัด พับ เชื่อม เจียร และ QC จะตัดภาระของขั้นที่ผ่านแล้วออกตามลำดับ งานที่เริ่มแล้วยังคิดเต็มจำนวนค้าง รวม Spot ในกลุ่มที่จบเมื่อเชื่อมเสร็จเพราะไม่มีรหัสจบ Spot แยก</p>'+
   '<p>จับคู่ Item และ Drawing โดยตัด REF. หน้าเลขแบบออก หากต้นทางขาดรหัสหนึ่งจะใช้อีกรหัสเมื่อไม่ขัดกัน แถวซ้ำที่เวลาแตกต่างกันจะพักไว้ให้ตรวจ ข้อมูลว่างไม่ถูกประเมินเพิ่ม หากลงเวลาบวกหลายเครื่องจะนับทุกช่อง</p>'+
   '<p>จันทร์–เสาร์ 08:00–17:00 พัก 12:00–13:00 และ 15:00–15:15 สุทธิ 465 นาทีต่อวัน กำลังปกติ = วันทำงาน × 465 นาที × จำนวนที่พร้อม ไม่หักวันหยุดพิเศษ เลือกช่วงวันเพื่อปรับตัวหาร ส่วนเดือนส่งใช้เลือก PO เท่านั้น</p>'+
   '<p>กราฟใช้ชั่วโมงงานหารด้วยกำลังปกติของกลุ่มเครื่องที่มีเวลาใน BOM ถ้าเกิน 100% จึงพิจารณา OT 17:00–20:00 สูงสุด 3 ชม. ต่อวัน จำนวนที่พร้อมเริ่มต้นที่ 1 ต่อเครื่อง ยกเว้นทีมเชื่อม 1, 2, 3 ใช้ 14, 4, 4 คน ปรับได้ในตาราง</p>'+
   '<p>เชื่อม 1 เก็บงานวันส่งใกล้ก่อน แล้วแบ่งชั่วโมงส่วนเกินให้เชื่อม 2 ตามเวลาปกติที่ว่าง โดยกันงานเดิมทีม 2 ไว้ ถ้าเชื่อม 1 ยังเกินกำลังรวม OT จึงแบ่งเพิ่มตาม OT ว่างของทีม 2 ใช้เวลาเท่ากันต่อชิ้น ไม่ย้ายงานจริงใน PO และไม่ดึงกำลังจากเชื่อม 3</p></details></section>';
  $('pcJump').onclick=()=>{const b=planEnsure();b.pcTab='week';b.pcDrill=null;navigate('planning')};
  const form=$('cpSetup'),panel=$('cpDetail'),board=$('cpBoard'),sum=$('cpSummary'),message=$('cpMessage');
  let result,selected='';
  function choosePanel(which){
    $('cpChart').hidden=which!=='cpChart';board.hidden=which!=='cpBoard';
    $('capacitySwitch').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.panel===which)));
    selected='';show();
  }
  $('capacitySwitch').onclick=ev=>{if(ev.target.dataset.panel){capacityPanel=ev.target.dataset.panel;choosePanel(capacityPanel)}};
  function show(){
    if(selected==='review')panel.innerHTML=detail('รอตรวจสอบ',result.issues,true);
    else if(selected!==''){const m=result.machines[Number(selected)];panel.innerHTML=detail(m.name,m.work,false)}
    else panel.innerHTML='';
    if($('cpClose'))$('cpClose').onclick=()=>{selected='';show();$('capacitySwitch').scrollIntoView({block:'center'})};
  }
  const tile=(label,v,note,action)=>'<'+(action?'button type="button" data-cp="review"':'div')+' class="cp-tile'+(action?' cp-review':'')+'"><span>'+label+'</span><strong>'+v+'</strong><small>'+note+'</small></'+(action?'button':'div')+'>';
  function repaint(){
    const cohort=all.filter(i=>period==='*'||i.month===period);result=compute(cohort,idx);
    balance(result);
    const overloaded=result.machines.filter((m,i)=>{const l=limits(m,i);return l&&m.mins>l.normal+EPS}).length;
    message.textContent=days?days+' วันทำงาน (จ.–ส.) • 08:00–17:00 หักพัก 12:00–13:00 และ 15:00–15:15 • 100% = '+hours(days*REG)+' ชม. ต่อคน/เครื่อง • OT 17:00–20:00 เพิ่มได้ '+fmt(days*3)+' ชม.':'ช่วงนี้ไม่มีวันทำงาน จันทร์–เสาร์ กรุณาเลือกช่วงใหม่';
    $('cpChart').innerHTML=chart(result);
    sum.innerHTML=deliveryInfo(cohort.map(i=>i.row),'วันส่งของงานที่เลือก','กำลังผลิต '+deliveryLabel(start,end))+tile('ชั่วโมงงานค้าง',hours(result.total),'รวมเวลาทุกเครื่อง')+tile('นำมาคิดภาระ',fmt(result.included.length)+' / '+fmt(cohort.length),'ใบงาน • ผ่าน QC แล้ว '+fmt(result.done.length))+tile('ยังไม่นำมาคิด',fmt(result.issues.length),'ใบงาน • ดูเหตุผล ↗',result.issues.length)+tile('เกินเวลาปกติ',days?fmt(overloaded):'—','เครื่อง / ทีมที่ต้องปรับแผน');
    board.innerHTML='<div class="cp-box"><div class="cp-header"><h3>เครื่องและทีมงาน</h3><small>กดชื่อเพื่อดูใบงาน • แก้จำนวนที่พร้อมเพื่อจำลองแผน</small></div><div class="cp-scroll"><table><thead><tr><th>เครื่อง / ทีม</th><th>ใบงาน</th><th>งานค้าง (ชม.)</th><th>พร้อมใช้</th><th>ปกติ (ชม.)</th><th>รวม OT (ชม.)</th><th>เหลือ / ขาด ปกติ</th><th>เหลือ / ขาด รวม OT</th><th>% ปกติ</th></tr></thead><tbody>'+
    result.machines.map((m,i)=>{
      const lim=limits(m,i),ratio=lim?.ratio;
      const cls=lim?.over?'cp-over':lim&&m.mins>lim.normal+EPS?'cp-ot':'';
      const title=(m.work.length?'<button type="button" class="cp-link" data-cp="'+i+'">'+m.name+' ↗</button>':'<b>'+m.name+'</b>')+'<small>'+m.dept+((i>=11&&i<=13)?' • คน':' • เครื่อง')+'</small>';
      return '<tr class="'+cls+'"><td>'+title+'</td>'+(m.known?'<td>'+new Set(m.work.map(x=>x.item.row.order_no)).size+'</td><td><b>'+hours(m.mins)+'</b><div class="cp-meter"><i style="width:'+Math.min(100,ratio??(m.mins?100:0))+'%"></i></div></td><td><input aria-label="จำนวนที่พร้อม '+m.name+'" data-units="'+i+'" type="number" min="0" max="999" step="1" required value="'+units[i]+'"></td><td>'+hours(lim.normal)+'</td><td>'+hours(lim.available)+'</td><td><b>'+(m.mins>lim.normal+EPS?'ขาด ':'เหลือ ')+hours(Math.abs(lim.normal-m.mins))+'</b></td><td><b>'+(lim.over?'ขาด ':'เหลือ ')+hours(Math.abs(lim.delta))+'</b></td><td>'+(lim.normal?pct(ratio):m.mins?'ไม่พร้อม':'—')+'</td>':'<td colspan="8" class="cp-empty">ยังไม่ระบุเวลาใน SM-BOM</td>')+'</tr>';
    }).join('')+'</tbody></table></div>'+(result.issues.length?'<p class="cp-caution">ยอดนี้ยังขาด '+fmt(result.issues.length)+' ใบงาน ตรวจรายการก่อนยืนยันกำลังผลิต</p>':'')+'</div>';
    show();
  }
  function setup(){
    const f=form.elements;
    if(period!==f.month.value)[f.from.value,f.until.value]=rangeFor(f.month.value,all);
    if(!form.reportValidity())return;
    const n=workdays(f.from.value,f.until.value);
    if(n<0){message.textContent='วันที่สิ้นสุดต้องไม่ก่อนวันเริ่ม ยังแสดงผลชุดก่อนหน้า';return}
    period=f.month.value;start=f.from.value;end=f.until.value;days=n;selected='';repaint();
  }
  form.onsubmit=ev=>{ev.preventDefault();setup()};
  form.onchange=setup;
  board.onchange=ev=>{const input=ev.target;if(input.dataset.units==null)return;const i=Number(input.dataset.units);if(!input.reportValidity()){input.value=units[i];return}units[i]=Number(input.value);repaint()};
  board.onclick=sum.onclick=ev=>{const b=ev.target.closest('[data-cp]');if(!b)return;selected=b.dataset.cp;show();panel.scrollIntoView({block:'start'})};
  $('cpRefresh').onclick=async ev=>{const b=ev.currentTarget;b.disabled=true;try{await loadSnapshot()}finally{b.disabled=false}};
  repaint();choosePanel(capacityPanel);
 }
 // Planning is a second view on the same BOM and available teams. Never pool OT across dates.
 let planIndex=null,planStamp=0,planSource='',planLoading=null,planFault=false;
 function rememberBom(bom,idx){
  planIndex=idx;planStamp=Date.now();planSource=bom.updated;planFault=false;
 }
 function clearPlanBom(){planIndex=null;planStamp=0;planLoading=null;planFault=false;planSource=''}
 function ensureBom(force=false){
  if(planLoading)return planLoading.done;
  if(!session||(!force&&((planIndex&&Date.now()-planStamp<300000)||planFault)))return;
  const ticket={};planLoading=ticket;
  return ticket.done=rpc('sm_lab_capacity').then(bom=>{
   if(planLoading===ticket)rememberBom(bom,index(bom));
  }).catch(()=>{if(planLoading===ticket){planIndex=null;planFault=true}}).finally(()=>{
   if(planLoading!==ticket)return;
   planLoading=null;
   if(view==='planning'&&session&&planBoard&&$('pcRoot'))drawPlan(planBoard);
   if(view==='flow'&&session&&!sfDoc&&planIndex)renderShop();
   if(['welding','spot'].includes(view)&&session&&planIndex&&!document.querySelector('dialog[open]')&&document.activeElement?.id!=='fhSearch')floor.render();
  });
 }
 // Day offsets are working minutes. Noon and the afternoon break consume no capacity.
 const prevWork=d=>{let x=planAddDays(d,-1);return planAt(x).getUTCDay()===0?planAddDays(x,-1):x};
 function wall(t,end=false){
  const passed=n=>end?t>n+EPS:t>=n-EPS;
  const v=480+t+(passed(240)?60:0)+(passed(360)?15:0);
  const x=end?Math.ceil(v-EPS):Math.floor(v+EPS);
  return String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0');
 }
 const pcWhen=x=>planLabel(x.date)+' '+wall(x.start);
 function buildWeek(b,idx){
  const shifts=b.pcOT?REG+OT:REG;
  const byId=new Map(smMonitorItems(jobs()).map(x=>[norm(x.row.order_no),x]));
  const slots=planWeek(b.week).map(date=>({date,items:[],issues:[],done:[],transfer:{moved:0},machines:compute([],idx).machines,total:0}));
  const calendar=new Map(),plans=new Map();
  const roster=b.jobs.filter(j=>j.day).sort((x,y)=>x.day.localeCompare(y.day));
  const line=(d,i)=>{const key=d+'#'+i;if(!calendar.has(key))calendar.set(key,[]);return calendar.get(key)};
  for(const j of roster){
   const item=byId.get(norm(j.id));if(!item)continue;
   item.day=j.day;
   const ship=slots.find(s=>s.date===j.day);
   const r=compute([item],idx),plan={item,parts:[],ship:j.day};
   plans.set(j.id,plan);
   const skip=reason=>{plan.reason=reason;ship?.issues.push({item,reason})};
   if(r.issues.length){skip(r.issues[0].reason);continue}
   if(!r.total){plan.done=true;ship?.done.push(item);continue}
   const down=r.machines.find((m,i)=>m.mins&&!units[i]&&!(i===11&&units[12]));
   if(down){skip(down.name+' ไม่พร้อม');continue}
   let date=b.pcCut==='noon'||b.pcCut==='17'?j.day:prevWork(j.day);
   let cursor=b.pcCut==='noon'?240:b.pcCut==='17'?REG:shifts;
   const horizon=planAddDays(j.day,-730);
   let failed=false;
   // Finish the whole batch before the next operation. Reserve real free intervals including other orders.
   for(let i=columns.length-1;i>=0;i--){
    let left=r.machines[i].mins;if(!left)continue;
    while(left>EPS){
     if(cursor<=EPS){date=prevWork(date);cursor=shifts}
     if(date<horizon){failed=true;break}
     const ids=i===11?[11,12]:[i];
     const points=new Set([0,cursor]);
     for(const k of ids)for(const x of line(date,k)){
      if(x.start<cursor)points.add(x.start);
      if(x.end<cursor)points.add(x.end);
     }
     const edges=[...points].sort((a,b)=>b-a);
     const windows=edges.slice(1).map((start,n)=>{
      const end=edges[n],mid=(start+end)/2;
      const free=ids.map(k=>units[k]-line(date,k).reduce((a,x)=>a+(x.start<mid&&x.end>mid?x.people:0),0));
      return {start,end,free};
     });
     const qty=Math.max(1,Math.floor(Number(item.row.remaining)));
     const spare=windows.reduce((t,w)=>t+(w.end-w.start)*Math.min(qty,w.free[0]),0);
     let extra=i===11?Math.max(0,left-spare):0;
     for(const w of windows){
      if(left<=EPS)break;
      const span=w.end-w.start;
      if(span<=EPS)continue;
      const first=Math.min(qty,w.free[0],Math.ceil((left-EPS)/span));
      const second=extra>EPS?Math.min(qty-first,w.free[1]||0,Math.ceil((extra-EPS)/span)):0;
      const add=(k,people,mins)=>{
       if(people<=0||mins<=EPS)return;
       const x={i:k,date,start:w.end-mins/people,end:w.end,people,minutes:mins,item,from1:k===12&&i===11};
       plan.parts.push(x);line(date,k).push(x);left-=mins;
       cursor=Math.min(cursor,x.start);
      };
      const primary=Math.min(left,first*span);
      add(i,first,primary);
      const moved=Math.min(left,extra,second*span);
      if(moved>EPS){add(12,second,moved);extra-=moved}
     }
     if(left>EPS)cursor=0;
    }
    if(failed)break;
   }
   if(failed){
    for(const x of plan.parts){const arr=line(x.date,x.i);arr.splice(arr.indexOf(x),1)}
    plan.parts=[];skip('ต้องวางแผนเกิน 2 ปี • ตรวจเวลาและจำนวน');continue;
   }
   plan.parts.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
   plan.first=plan.parts[0];plan.last=plan.parts.at(-1);
   const now=new Date(Date.now()+7*3600000).toISOString();
   plan.late=!!plan.first&&(plan.first.date+'T'+wall(plan.first.start)<now.slice(0,16));
   for(const x of plan.parts){
    const slot=slots.find(s=>s.date===x.date);if(!slot)continue;
    const m=slot.machines[x.i];m.work.push(x);m.mins+=x.minutes;slot.total+=x.minutes;
    if(!slot.items.includes(item))slot.items.push(item);
    m.ot=(m.ot||0)+Math.max(0,x.end-Math.max(REG,x.start))*x.people;
    if(x.from1)slot.transfer.moved+=x.minutes;
   }
  }
  for(const s of slots){
   s.machines[12].known=true;s.levels=s.machines.map((m,i)=>limits(m,i,1));
   s.alerts=s.machines.filter((m,i)=>m.known&&m.ot>EPS).length;
  }
  const week={date:'week',items:[...new Set(slots.flatMap(s=>s.items))],issues:slots.flatMap(s=>s.issues),done:slots.flatMap(s=>s.done),
    total:slots.reduce((a,s)=>a+s.total,0),transfer:{moved:slots.reduce((a,s)=>a+s.transfer.moved,0)}};
  week.machines=slots[0].machines.map((m,i)=>({...m,ot:slots.reduce((a,s)=>a+(s.machines[i].ot||0),0),mins:slots.reduce((t,s)=>t+s.machines[i].mins,0),work:slots.flatMap(s=>s.machines[i].work)}));
  week.levels=week.machines.map((m,i)=>limits(m,i,slots.length));
  const shipping=[...plans.values()].filter(p=>slots.some(s=>s.date===p.ship));
  const earliest=shipping.filter(p=>p.first).sort((a,b)=>a.first.date.localeCompare(b.first.date)||a.first.start-b.first.start)[0];
  return {slots,week,shipping,earliest,plans,day:slots.find(s=>s.date===b.day)||slots[0]};
 }
 function routeInfo(id){
  const p=planBoard?.pcData?.plans.get(id);if(!p)return '';
  return '<section class="pc-route"><b>แผนส่ง '+planLabel(p.ship)+'</b> · '+(p.reason?esc(p.reason):p.done?'ไม่มีภาระตาม BOM ที่เหลือ':(p.late?'<strong class="pc-neg">เลยเวลาเริ่มตามแผน</strong>':'เริ่มช้าสุด')+' '+pcWhen(p.first))+
   p.parts.map(x=>'<div><b>'+columns[x.i]+(x.from1?' (ช่วยทีม 1)':'')+'</b> '+planLabel(x.date)+' · '+wall(x.start)+'–'+wall(x.end,true)+'<small>'+x.people+' '+([11,12,13].includes(x.i)?'คน':'เครื่อง')+' · '+fmt(x.minutes)+' นาทีงาน</small></div>').join('')+'</section>';
 }
 const pcTone=(m,l)=>!m.known||!m.mins?'idle':l.over?'red':m.ot>EPS||m.mins>l.normal+EPS?'gold':'green';
 const pcRate=(m,l)=>!m.known?'ไม่มีเวลา':l.normal?pct(l.ratio):m.mins?'ไม่พร้อม':'—';
 function pcPeak(s){
  const pick=s.machines.map((m,i)=>({m,l:s.levels[i]})).filter(x=>x.m.known&&x.m.mins>0)
    .sort((a,b)=>(b.l.ratio??Infinity)-(a.l.ratio??Infinity))[0];
  return pick?'<span class="pc-tag '+pcTone(pick.m,pick.l)+'">'+pick.m.name+' '+pcRate(pick.m,pick.l)+' ผลิต</span>':'<span class="pc-tag idle">'+(s.issues.length?'รอตรวจ':'ไม่มีภาระในแผน')+'</span>';
 }
 function trackText(r){
  if(r.conflict)return 'สแกนขัดกัน • ต้องตรวจ';
  if(!r.last_scan)return 'ไม่มีสแกน';
  return (r.last_employee?'รหัส '+r.last_employee:'ไม่ทราบผู้สแกน')+' · '+clock(r.last_scan)+(r.trial_scan?' · ทดลอง':'');
 }
 const pcLabel=s=>s.date==='week'?'รวมสัปดาห์':planLabel(s.date);
 function pcCell(s,i,mini){
  const m=s.machines[i],l=s.levels[i];
  if(!m.known)return '<span class="pc-dim">—</span>';
  const body='<b>'+pcRate(m,l)+'</b>'+(mini?'<small>'+hours(m.mins)+' ชม.</small>':'');
  return m.mins?'<button type="button" class="pc-tag '+pcTone(m,l)+'" data-pc-machine="'+i+'" data-slot="'+s.date+'" aria-label="'+m.name+' '+pcLabel(s)+' '+pcRate(m,l)+' ดูใบงาน">'+body+'</button>':'<span class="pc-dim">'+body+'</span>';
 }
 function pcTable(data,weekly){
  const {week,slots,day}=data;
  const rows=weekly?[...slots,week]:[day];
  const heads=weekly?slots.map((s,i)=>'<th class="'+(s===day?'pc-mark':'')+'"><button type="button" data-pc-date="'+s.date+'">'+PLAN_DAYS[i]+'<small>'+pcLabel(s)+'</small></button></th>').join('')+'<th>รวม 6 วัน</th>':'<th>ใช้กำลัง</th><th>งาน / ปกติ<br>(ชม.)</th><th>ปกติ<br>เหลือ / ขาด</th><th>รวม OT<br>เหลือ / ขาด</th>';
  const delta=n=>'<td class="'+(n < -EPS?'pc-neg':'')+'">'+(n<-EPS?'−':'+')+hours(Math.abs(n))+'</td>';
  return '<div class="pc-scroll"><table class="'+(weekly?'pc-week':'pc-day')+'"><thead><tr><th>เครื่อง / ทีม</th>'+heads+'</tr></thead><tbody>'+
   week.machines.map((m,i)=>{
    if(!m.known)return '';
    const l=day.levels[i],mins=day.machines[i].mins;
    return '<tr><th>'+m.name+'<small>'+m.dept+' × '+units[i]+'</small></th>'+rows.map(s=>'<td class="'+(s===day&&weekly?'pc-mark':s===week?'pc-sum':'')+'">'+pcCell(s,i,weekly)+'</td>').join('')+
      (weekly?'':'<td>'+hours(mins)+' / '+hours(l.normal)+'</td>'+delta(l.normal-mins)+delta(l.delta))+'</tr>';
   }).join('')+'</tbody></table></div>';
 }
 function pcDrill(s,i){
  const issue=i==='review',m=issue?null:s.machines[Number(i)];
  const lines=issue?s.issues:[...(m?.work||[])].sort((x,y)=>x.date.localeCompare(y.date)||x.start-y.start);
  if(!lines.length)return '';
  return '<section class="pc-drill"><button type="button" class="pc-close" data-pc-hide aria-label="ปิด" title="ปิด" data-ui-tool="close">'+glyph("close")+'</button><b>'+pcLabel(s)+' · '+(issue?'ยังไม่คำนวณ':m.name+' · '+hours(m.mins)+' ชม.')+'</b>'+
   lines.map(({item,minutes,date,start,end,reason,from1,split})=>'<button type="button" class="pc-job" data-pc-job="'+esc(item.row.order_no)+'"><span><b>'+esc(item.row.order_no)+' · '+esc(item.row.name)+'</b><small>'+esc(status(item.row)[1])+' · '+esc(trackText(item.row))+'</small></span><span>ส่ง '+planLabel(item.day)+' · '+(issue?esc(reason):planLabel(date)+' '+wall(start)+'–'+wall(end,true)+' • '+fmt(minutes)+' นาที'+(from1?' จากเชื่อม 1':'')+(split?' (แบ่งเวลา)':''))+'</span></button>').join('')+'</section>';
 }
 function weeklyTargets(b,dates){
  const off=b.qcOff||new Set(),last=planAddDays(dates[0],6);
  const rows=new Map(), pending=[], sunday=[];
  for(const job of b.jobs){
   if(b.original&&!job.day)continue;
   const due=job.day||job.due;
   if(!due){pending.push(job);continue}
   if(due<dates[0])continue;
   let qc=due;
   for(let n=0;n<2;){qc=prevWork(qc);if(!off.has(qc))n++}
   if(due===last)sunday.push({job,qc});
   if(qc<dates[0]||qc>=last)continue;
   const key=(job.dept||'รอแผนก')+' · '+(job.process||'รอกระบวนการ');
   if(!rows.has(key))rows.set(key,[]);
   rows.get(key).push({job,qc,due});
  }
  const card=j=>'<b>'+esc(j.name)+'</b> · '+fmt(j.qty)+' ชิ้น<small>'+esc(j.id)+'</small>';
  return '<section><h3>แผนผลิตรายสัปดาห์ · เป้าส่งเข้า QC</h3><small>แต่ละช่องคือวันเข้า QC ตามแผนกและขั้นตอนล่าสุด • นับถอยหลัง 2 วันทำงานจากวันส่งบนกระดาน '+(b.original?'เฉพาะใบงานที่วางในแบบจำลอง':'หากยังไม่วาง ใช้วันลูกค้าต้องการ')+'</small>'+
   '<details><summary>ข้ามวันอาทิตย์ · วันหยุดพิเศษ '+off.size+' วัน</summary><label>เพิ่มวันหยุดสำหรับเป้า QC <input type="date" data-off-date></label> '+[...off].sort().map(d=>'<button type="button" data-remove-off="'+d+'">'+d+' ×</button>').join('')+'<small>ระบุวันหยุดโรงงานเพิ่มเติมได้ในหน้านี้ มีผลเฉพาะเป้า QC ระหว่างเปิดแผน ตารางกำลังผลิตด้านล่างใช้เงื่อนไขเดิม</small></details>'+
   '<div class="pc-scroll"><table class="pc-week"><thead><tr><th>แผนก / ขั้นตอน</th>'+dates.map((d,i)=>'<th>'+PLAN_DAYS[i]+'<small>'+planLabel(d)+(off.has(d)?' · หยุด':'')+'</small></th>').join('')+'</tr></thead><tbody>'+
   [...rows].sort(([a],[b])=>a.localeCompare(b,'th')).map(([key,list])=>'<tr><th>'+esc(key)+'</th>'+dates.map(d=>'<td style="min-width:140px;vertical-align:top">'+(list.filter(x=>x.qc===d).map(x=>'<div style="background:#e6f5f2;color:#145c51;border-radius:8px;padding:7px;margin:4px;white-space:normal;overflow-wrap:anywhere">'+card(x.job)+'<small>เข้า QC '+planLabel(x.qc)+'<br>ส่ง '+planLabel(x.due)+'</small></div>').join('')||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
   (!rows.size?'<p>ยังไม่มีเป้าเข้า QC ในสัปดาห์นี้</p>':'')+
   (sunday.length?'<p>ส่งวันอาทิตย์ '+planLabel(last)+'</p>'+sunday.map(x=>card(x.job)+' เข้า QC '+planLabel(x.qc)).join('<br>'):'')+
   '<details><summary>รอข้อมูลวันส่ง · '+pending.length+' ใบ</summary>'+pending.map(j=>'<p>'+card(j)+'</p>').join('')+'</details></section>';
 }
 function pcCross(b,data){
  const earlier=data.shipping.filter(p=>p.first?.date<b.week);
  const before=earlier.reduce((a,p)=>a+p.parts.filter(x=>x.date<b.week).reduce((t,x)=>t+x.minutes,0),0);
  const count=data.shipping.filter(p=>p.first).length;
  const prev=planAddDays(b.week,-7);
  const old=buildWeek({...b,week:prev,day:prev},planIndex).week;
  return '<div class="pw-note"><b>ส่งสัปดาห์นี้ '+data.shipping.length+' ใบ • คิดเวลาได้ '+count+' ใบ</b><br>'+earlier.length+' ใบต้องเริ่มก่อนสัปดาห์ส่ง รวม '+hours(before)+' ชม.งานก่อนสัปดาห์นี้'+(data.week.issues.length?'<br><strong class="pc-neg">ยอดยังไม่ครบ • ตรวจ BOM หรือสถานะ '+data.week.issues.length+' ใบ</strong>':'')+'</div>'+
   '<div class="pw-pair">'+[old,data.week].map((w,n)=>'<button type="button" data-pc-period="'+(n?b.week:prev)+'">'+(n?'สัปดาห์ที่เปิด':'สัปดาห์ก่อน')+' · '+planLabel(n?b.week:prev)+'<br><b>'+hours(w.total)+' ชม.งาน</b><small>'+w.items.length+' ใบที่มีภาระผลิต</small></button>').join('')+'</div>';
 }
 function drawPlan(b){
  const el=$('pcRoot');if(!el)return;
  const tab=b.pcTab||'',dates=planWeek(b.week),weekly=tab==='week';
  const setTab=k=>{b.pcTab=k;b.pcDrill=null};
  const data=b.pcData=planIndex?buildWeek(b,planIndex):null;
  {
   const s=data&&(weekly?data.week:data.day);
   
   const overload=data?.slots.filter(x=>x.alerts).length||0;
   const head='วันส่งลูกค้า → แผนผลิต';
   const late=data?.shipping.filter(x=>x.late).length||0;
   const cutoff=b.pcCut==='noon'?'วันส่ง 12:00':b.pcCut==='17'?'วันส่ง 17:00':'วันทำงานก่อนส่ง '+(b.pcOT?'20:00':'17:00');
   const subtitle=data?'ผลิตเสร็จภายใน'+cutoff+' · '+(b.pcOT?'จำลองกะ OT':'ไม่ใช้ OT')+(late?' · <b class="pc-neg">เลยเวลาเริ่ม '+late+' ใบ</b>':'')+(data.week.issues.length?' · <b class="pc-neg">รอตรวจ '+data.week.issues.length+' ใบ</b>':''):'';
   const tabs=[['day','รายวัน'],['week','รายสัปดาห์']];
   const controls='<div class="pc-top"><div><strong>'+head+'</strong><small>'+subtitle+'</small></div><div class="pc-tabs">'+tabs.map(([k,l])=>'<button type="button" data-pc-tab="'+k+'" aria-pressed="'+(tab===k)+'">'+l+'</button>').join('')+(tab?'<button type="button" data-pc-tab="" aria-label="ย่อตาราง">ย่อ</button>':'')+'</div></div>';
   const picker='<div class="pc-picker">'+dates.map((d,i)=>'<button type="button" data-pc-date="'+d+'" aria-pressed="'+(d===b.day)+'">'+['จ.','อ.','พ.','พฤ.','ศ.','ส.'][i]+' '+Number(d.slice(-2))+'</button>').join('')+'</div>';
   let body='';
   if(!data)body=planFault?'<p role="alert">โหลด SM-BOM ไม่สำเร็จ ยังไม่แสดงยอด <button type="button" data-pc-refresh>ลองอีกครั้ง</button></p>':'<p>กำลังโหลดเวลาผลิต…</p>';
   else if(tab){
    body+='<div class="pc-settings"><label>ผลิตเสร็จภายใน <select id="pcCut">'+[['prev','วันทำงานก่อนส่ง'],['noon','วันส่ง 12:00'],['17','วันส่ง 17:00']].map(([v,n])=>'<option value="'+v+'" '+((b.pcCut||'prev')===v?'selected':'')+'>'+n+'</option>').join('')+'</select></label><label><input type="checkbox" id="pcOT" '+(b.pcOT?'checked':'')+'> จำลองกะถึง 20:00</label></div>';
    if(!weekly)body+=picker;
    if(weekly)body+=pcCross(b,data);
    if(data.earliest)body+='<button class="pc-start" type="button" data-pc-jump="'+data.earliest.first.date+'">งานส่งสัปดาห์นี้ · ต้องเริ่มภายใน '+pcWhen(data.earliest.first)+' ↗</button>';
    if(!weekly)body+='<small>ภาระในวันผลิตที่เลือก รวมงานที่ส่งสัปดาห์อื่นด้วย</small>';
    if(overload)body+='<small>มีงานในช่วง OT '+overload+' วัน</small>';
    {
     body+='<div class="pc-totals"><strong>'+pcLabel(s)+' · '+s.items.length+' ใบ</strong><span>'+hours(s.total)+' ชม.งาน</span>'+(s.machines.some(m=>m.ot>EPS)?'<span>ในเวลา OT '+hours(s.machines.reduce((t,m)=>t+(m.ot||0),0))+' ชม.</span>':'')+(s.transfer.moved>EPS?'<span>เชื่อม 1 → 2 รวม '+hours(s.transfer.moved)+' ชม.</span>':'')+(s.done.length?'<span>ไม่เหลือเวลาตาม BOM '+s.done.length+' รายการ</span>':'')+(s.issues.length?'<button type="button" class="pc-tag red" data-pc-machine="review" data-slot="'+s.date+'">งานส่งที่ไม่นับ '+s.issues.length+' ใบ · ดูเหตุผล ↗</button>':'')+'</div>';
     if(!s.items.length)body+='<p>ไม่มีภาระผลิตที่คำนวณได้ในช่วงนี้ • ดูวันเริ่มที่การ์ดงานส่ง</p>';
     body+='<div class="pc-key"><span class="pc-tag green">ปกติ 100% = 465 นาที</span><span class="pc-tag gold">มีงานหลัง 17:00</span><span class="pc-tag red">ตรวจสอบ</span><small>แตะ % ดูงาน'+(weekly?' · เลื่อนซ้ายขวาดูครบ 6 วัน':'')+'</small></div>';
     if(b.pcDrill){
      const t=b.pcDrill.slot==='week'?data.week:data.slots.find(x=>x.date===b.pcDrill.slot);
      if(t)body+=pcDrill(t,b.pcDrill.i);
     }
     body+=pcTable(data,weekly);
     const missing=s.machines.filter(m=>!m.known).map(m=>m.name);
     body+='<details><summary>วิธีคิด · SM-BOM '+esc(clock(planSource))+'</summary><p>การ์ดอยู่วันส่งลูกค้า ตารางเป็นประมาณการวันผลิต คิดเฉพาะการ์ดที่วางแล้วทุกสัปดาห์ เรียงวันส่งใกล้ก่อน วันเดียวกันให้สิทธิ์ตามลำดับการ์ด ใช้จำนวนคงเหลือ × นาทีต่อชิ้น ย้อนจาก QC ถึงขั้นที่ยังไม่จบ ทำครบล็อตก่อนย้ายขั้น งานเริ่มแล้วใช้ยอดค้างเต็มจนสแกนจบ • เปิด OT จะวางงานชิดเวลาจบกะ แม้กำลังปกติยังว่าง</p><p>ใช้เวลาทุกช่องที่มีค่าใน BOM ตามลำดับเครื่อง เวลาทีมแบ่งตามกำลังว่าง เชื่อม 2 ช่วยส่วนเกินเชื่อม 1 ไม่ดึงทีม 3 • คิด จ.–ส. หักพักเที่ยงและ 15:00–15:15 รองรับงานข้ามสัปดาห์ • ยังไม่รวมวันหยุดพิเศษ รอวัตถุดิบ แพ็ก ขนส่ง และขั้นที่ไม่มีเวลา</p><p>100% = 7 ชม. 45 นาที ต่อคนหรือเครื่องต่อวัน • รวม OT 10 ชม. 45 นาที (138.71%) • สัปดาห์คิดจากเวลารวม 6 วัน รวมวันที่ยังว่าง ตั้งจำนวนเครื่องและทีมที่หน้ากำลังผลิต มีผลระหว่างเข้าใช้ครั้งนี้</p>'+(missing.length?'<p>ไม่มีเวลาใน BOM ทั้งชุด จึงไม่แสดง '+missing.join(', ')+'</p>':'')+'<p>ใช้สำเนา BOM บน Supabase • แผนอยู่ในเบราว์เซอร์นี้เท่านั้น</p></details>';
    }
    body+='<div class="pc-end"><small>ต้นทาง '+esc(clock(snapshot.source?.completed_at))+' · อ่านล่าสุด '+esc(clock(snapshotReadAt))+'</small><button type="button" data-pc-refresh aria-label="อัปเดต" title="อัปเดต" data-ui-tool="refresh">'+glyph("refresh")+'</button><button type="button" data-nav="capacity" aria-label="ตั้งค่ากำลังผลิต" title="ตั้งค่ากำลังผลิต" data-ui-tool="gear">'+glyph("gear")+'</button></div>';
   }
   el.innerHTML=controls+body+(weekly?'<details><summary>เป้าส่งเข้า QC · ก่อนส่ง 2 วันทำงาน (แยกจากกำลังผลิต)</summary>'+weeklyTargets(b,dates)+'</details>':'');
   if(weekly){
    const field=el.querySelector('[data-off-date]');
    const refreshOff=()=>{drawPlan(b);el.querySelector('[data-off-date]').closest('details').open=true};
    if(field)field.onchange=()=>{if(planValidDate(field.value)){(b.qcOff ||= new Set()).add(field.value);refreshOff()}};
    el.querySelectorAll('[data-remove-off]').forEach(btn=>btn.onclick=()=>{b.qcOff.delete(btn.dataset.removeOff);refreshOff()});
   }
  }
  el.parentElement.querySelectorAll('[data-peak]').forEach(node=>{
    const s=data?.slots?.find(x=>x.date===node.dataset.peak);
    node.innerHTML=s?pcPeak(s)+(s.issues.length?'<small class="pc-neg">รอตรวจ '+s.issues.length+'</small>':''):'';
  });
  if(el.querySelector('#pcCut')){
   const change=()=>{b.undo.push({jobs:b.jobs,sort:b.sort,dirty:b.dirty,pcCut:b.pcCut,pcOT:b.pcOT});if(b.undo.length>25)b.undo.shift();b.pcCut=$('pcCut').value;b.pcOT=$('pcOT').checked;b.pcDrill=null;b.dirty=true;b.note='เปลี่ยนเงื่อนไขเวลาแล้ว';renderPlanningBoard()};
   $('pcCut').onchange=change;$('pcOT').onchange=change;
  }
  el.parentElement.querySelectorAll('[data-pc-start]').forEach(node=>{
   const p=data?.plans.get(node.dataset.pcStart);
   node.textContent=!p?'':p.reason?'ตรวจ • '+p.reason:p.done?'ไม่เหลือภาระใน BOM':(p.late?'เลยเวลาเริ่ม ':'เริ่ม ')+pcWhen(p.first);
   node.className='pc-card'+(p?.late||p?.reason?' pc-neg':'');
  });
  el.onclick=ev=>{
   const button=ev.target.closest('button');if(!button)return;
   const d=button.dataset;
   if(d.nav){if(d.nav==='capacity')capacityPanel='cpBoard';return}
   if(d.pcRefresh!==undefined){if(!fetching){planStamp=0;planFault=false;loadSnapshot()}return}
   if(d.pcPeriod){b.week=b.day=d.pcPeriod;setTab('week');renderPlanningBoard();return}
   if(d.pcJump){b.week=planMonday(d.pcJump);b.day=d.pcJump;setTab('day');renderPlanningBoard();return}
   if(d.pcJob){planEditor(d.pcJob);return}
   if(d.pcTab!==undefined)setTab(d.pcTab);
   else if(d.pcDate){
    if(b.selected){showToast('เลือกช่องวันส่งบนกระดานเพื่อวางการ์ด');return}
    b.day=d.pcDate;
    setTab('day');
    renderPlanningBoard();return
   }
   else if(d.pcMachine)b.pcDrill={slot:d.slot,i:d.pcMachine};
   else if(d.pcHide!==undefined)b.pcDrill=null;
   else return;
   const scroll=el.querySelector('.pc-scroll'),pos=[scroll?.scrollLeft||0,scroll?.scrollTop||0];
   drawPlan(b);
   if(d.pcMachine||d.pcHide!==undefined)el.querySelector('.pc-scroll')?.scrollTo(...pos);
   if(d.pcMachine)el.querySelector('.pc-drill')?.scrollIntoView({block:'nearest'});
  };
 }
 function attachPlan(){
  const b=planEnsure();drawPlan(b);ensureBom();
 }

 let shopCache=null;
 return {dispatchLimits:ot=>({shift:REG+(ot?OT:0),units:units.slice()}),wall,render,reset,attachPlan,routeInfo,trackText,
 needsSpot:r=>!!(r&&planIndex&&match(r,planIndex).record?.[11]>0),
 warmRoute:()=>{if(!previewMode)return ensureBom()}, refreshBom:()=>{planStamp=0;planFault=false},
 shopPlan:(b,date)=>{ensureBom();if(!planIndex)return null;const key=[snapshot,b.jobs,date,b.pcCut,b.pcOT,planIndex,units.join(',')];if(shopCache&&key.every((v,i)=>v===shopCache.key[i]))return shopCache.value;const value=buildWeek({...b,week:planMonday(date),day:date},planIndex);shopCache={key,value};return value},
 shopMachine:i=>columns[i],shopFault:()=>planFault};
})();

