// Delivery dates are Bangkok calendar days. Never use them as scan or import times.
function deliveryLabel(a,b=a){
 if(!planValidDate(a)||!planValidDate(b))return 'ไม่ระบุ';
 if(a===b)return planLabel(a)+' '+a.slice(0,4);
 return planLabel(a)+(a.slice(0,4)===b.slice(0,4)?'':' '+a.slice(0,4))+' – '+planLabel(b)+' '+b.slice(0,4);
}
function deliveryWindow(mode,ref=today(),f=productionFilter){
 if(mode==='today')return [ref,ref];
 if(mode==='rolling7')return [ref,planAddDays(ref,6)];
 if(mode==='week'){const mon=planMonday(ref);return [mon,planAddDays(mon,6)]}
 if(mode==='custom')return [f.fromDue,f.toDue];
 if(mode==='month'||mode==='next'){
  const d=planAt(ref);d.setUTCDate(1);if(mode==='next')d.setUTCMonth(d.getUTCMonth()+1);
  const start=d.toISOString().slice(0,10);d.setUTCMonth(d.getUTCMonth()+1,0);
  return [start,d.toISOString().slice(0,10)];
 }
 return null;
}
function sourceTime(){
 const t=snapshot?.source?.completed_at;
 return t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('th-TH-u-ca-gregory',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'}):'ไม่ทราบเวลา';
}
function deliveryInfo(rows,label='กำหนดส่งลูกค้า',extra='',stamp=true){
 let a='',b='',unknown=0;
 for(const row of rows){
  const d=row.due;
  if(!planValidDate(d)){unknown++;continue}
  if(!a||d<a)a=d;if(d>b)b=d;
 }
 const dates=a?deliveryLabel(a,b):rows.length?'ไม่มีวันส่ง':'ไม่พบงาน';
 return '<div class="deliveryInfo"><div><span>'+esc(label)+'</span> <b>'+esc(dates)+'</b>'+
 (unknown&&a?' · ไม่ระบุ '+num(unknown)+' ใบ':'')+'</div>'+
 (extra?'<strong>'+esc(extra)+'</strong>':'')+(stamp?'<small class="dueSource">'+(sfReadFailed?'โหลดไม่ได้ · ใช้ข้อมูลเดิม ':'นำเข้า PO ')+esc(sourceTime())+'</small>':'')+'</div>';
}
function duePicker(){
 const f=productionFilter,range=deliveryWindow(f.dueMode);
 return '<div class="duePick"><label>วันส่งลูกค้า <select id="dueMode">'+options([['all','ทุกช่วง'],['today','วันนี้'],['rolling7','7 วันรวมวันนี้'],['week','สัปดาห์นี้ (จ.–อา.)'],['month','เดือนนี้'],['next','เดือนหน้า'],['custom','เลือกช่วงเอง']],f.dueMode||'all')+'</select></label>'+
 (f.dueMode==='custom'?'<form id="dueDates"><label>จาก<input type="date" name="start" required value="'+esc(f.fromDue)+'"></label><label>ถึง<input type="date" name="end" required value="'+esc(f.toDue)+'"></label><button class="btn" type="submit">ใช้ช่วงนี้</button></form>':'')+
 (range?'<span>ช่วงที่ใช้ '+esc(deliveryLabel(...range))+'</span>':'')+'</div>';
}
function bindDuePicker(){
 const f=productionFilter;
 function apply(mode,dates){
  f.dueMode=mode;if(dates)[f.fromDue,f.toDue]=dates;
  f.page=0;smMonthlySelection=null;smMonitorSelection=null;renderProduction();
 }
 $('dueMode').onchange=e=>{
  const mode=e.target.value;
  apply(mode,mode==='custom'?(deliveryWindow(f.dueMode)||deliveryWindow('month')):null);
 };
 if(f.dueMode==='custom'){
  const form=$('dueDates');
  form.oninput=()=>form.elements.end.setCustomValidity('');
  form.onsubmit=e=>{
   e.preventDefault();const {start,end}=form.elements;
   if(!planValidDate(start.value)||!planValidDate(end.value)||end.value<start.value){
    end.setCustomValidity('ตรวจสอบวันเริ่มและวันสิ้นสุด');end.reportValidity();return
   }
   apply('custom',[start.value,end.value]);
  };
 }
}
