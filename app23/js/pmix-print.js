const PMIX_SLOTS=2;
const PMIX_MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
let pmixPrinting=false;

function pmixPrintDate(value,numeric=false){
  const parts=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value??''));
  if(!parts||!PMIX_MONTHS[Number(parts[2])-1])return '—';
  const [,year,month,day]=parts;
  return day+'-'+(numeric?month:PMIX_MONTHS[Number(month)-1])+'-'+year.slice(-2);
}
function pmixPrintField(label,value,extra=''){
  return '<div class="pmix-form-row two-col '+extra+'"><div class="pmix-form-label">'+esc(label)+'</div><div class="pmix-form-value wrap">'+esc(value??'')+'</div></div>';
}
function pmixPrintDelivery(row,extra=''){
  return '<div class="pmix-delivery-row '+extra+'"><div class="pmix-form-label">วันที่ส่งมอบ</div><div class="pmix-delivery-value">'+pmixPrintDate(row.due,true)+'</div></div>';
}
function pmixPrintPhoto(row,extra){
  const name=imageNameFor(row);
  return '<div class="pmix-job-image '+extra+'">'+(name?'<img data-job-image="'+esc(name)+'" alt="รูป '+esc(row.material)+'" hidden>':'')
    +'<span class="pmix-photo-empty"'+(name?' hidden':'')+'>ไม่พบรูปภาพงาน</span></div>';
}
function pmixPrintProcess(names){
  return '<div class="pmix-process-grid"><div class="left">กระบวนการ</div>'+names.map(name=>'<div><b>'+name+'</b></div>').join('')+'</div>'
    +'<div class="pmix-process-grid"><div>วันที่เสร็จ</div><div></div><div></div><div></div></div>';
}
function pmixPrintHalf(row,date){
  const order=row.order_no;
  const pieces=num(Number(row.open_qty)>0?row.open_qty:row.remaining)+' PC';
  const note='PMIX date : '+pmixPrintDate(row.pmix_date)+' ('+num(row.pmix_qty)+' PC)';
  const identity=pmixPrintField('ใบออเดอร์',order)+pmixPrintField('รหัสชิ้นงาน',row.material)+pmixPrintField('ชื่องาน',row.name);
  const barcode=order?Code128.toSVG(order):'',qr=dwgQR(row);
  return '<section class="pmix-print-half"><article class="pmix-form pmix-production-form">'
    +'<div class="pmix-form-title"><span>ใบสั่งผลิต</span><div class="pmix-barcode-wrap">'+barcode+'</div></div>'+identity
    +'<div class="pmix-production-detail"><div class="pmix-production-info">'
    +pmixPrintField('แบบเลขที่',row.drawing,'pmix-production-drawing')
    +'<div class="pmix-form-row two-col pmix-production-qty'+(qr?' withDwg':'')+'"><div class="pmix-form-label">จำนวน</div><div class="pmix-form-value pmix-qty-box">'+esc(pieces)+'</div>'+(qr?'<div class="dwgPaper">'+qr+'</div>':'')+'</div>'
    +pmixPrintField('หมายเหตุ',note,'pmix-production-note')+pmixPrintDelivery(row,'pmix-production-delivery')
    +'</div>'+pmixPrintPhoto(row,'pmix-job-image-large')+'</div>'
    +pmixPrintProcess(['ตัด','พับ','เชื่อม'])+pmixPrintProcess(['เจียร์','ตรวจ','บรรจุ'])
    +'<div class="pmix-print-footer"><span>FM-SM-002</span><span>Print date : '+date+'</span></div></article>'
    +'<article class="pmix-form pmix-material-form"><div class="pmix-form-title">ใบตัดวัตถุดิบ</div>'+identity
    +pmixPrintPhoto(row,'pmix-material-image-large')+pmixPrintField('หมายเหตุ',note,'pmix-material-note')
    +pmixPrintDelivery(row)+pmixPrintField('วันที่เสร็จ','')
    +'<div class="pmix-material-bottom"><strong>'+esc(pieces)+'</strong><span>Print date : '+date+'</span></div></article></section>';
}
function pmixPrintPages(rows){
  const date=pmixPrintDate(today());
  const pages=[];
  for(let i=0;i<rows.length;i+=PMIX_SLOTS){
    const second=rows[i+1];
    pages.push('<div class="pmix-print-page">'+pmixPrintHalf(rows[i],date)+(second?pmixPrintHalf(second,date):'<div aria-hidden="true"></div>')+'</div>');
  }
  return pages.join('');
}
async function loadPMIXPrintImages(root){
  const pictures=[...root.querySelectorAll('[data-job-image]')];
  if(!pictures.length)return;
  let timeout;
  try{
    const finishes=pictures.map(async image=>{
      await showThumb(image);
      if(image.src)await image.decode().catch(()=>{});
    });
    await Promise.race([Promise.allSettled(finishes),new Promise(resolve=>{timeout=setTimeout(resolve,15000);})]);
  }finally{clearTimeout(timeout);}
  for(const image of pictures){
    if(!image.complete||image.naturalWidth===0){
      image.parentElement?.querySelector('.pmix-photo-empty')?.removeAttribute('hidden');
      image.remove();
    }else image.hidden=false;
  }
}
function cleanupPMIXPrint(){
  document.body.classList.remove('pmix-print-mode');
  $('printList').replaceChildren();
  $('printList').setAttribute('aria-hidden','true');
}
function canPrintPMIX(){
  const user=session?.user;
  if(!user?.id)return false;
  if(previewMode)return previewMode.lead===true;
  return user.id===verifiedCreatorId||['leader','supervisor','manager','admin','owner'].includes(user.app_metadata?.sm_lab_role);
}
const pmixIssued=new Set();
function firstPMIX(r){
 return r&&!r.conflict&&!r.pmix_date&&r.remaining>0&&r.source_status!=='DONE'&&['POS','PMIXS'].includes(status(r)[0]);
}
function mayIssuePMIX(r){
 return canPrintPMIX()||(!previewMode&&session?.user?.app_metadata?.sm_lab_role==='engineer'&&(!r||firstPMIX(r)&&!pmixIssued.has(r.order_no)));
}
function pmixShortcut(order){
  if(!order)return '';
  if(!canPrintPMIX()){
    if(session?.user?.app_metadata?.sm_lab_role!=='engineer')return '';
    const row=jobFor(order);
    if(!row||!mayIssuePMIX(row))return '';
  }
  return '<button type="button" class="pmix-one" data-pmix-one="'+esc(order)+'" aria-label="พิมพ์ PMIX ใบงาน '+esc(order)+'"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1"/></svg>พิมพ์ PMIX</button>';
}
async function printPMIX(single){
  if(!mayIssuePMIX()||pmixPrinting||smWorkPrinting)return;
  const origin=view,owner=session?.user?.id;
  const rows=jobs().filter(row=>single===undefined?printSelection.has(row.order_no):text(row.order_no)===text(single));
  if(single!==undefined&&rows.length!==1){
    showToast('ไม่พบใบงานที่ตรงเพียงใบเดียว กรุณาตรวจเลขงาน',true);return;
  }
  if(!session||!owner||(single===undefined&&origin!=='pmix'))return;
  const valid=()=>rows.every(r=>mayIssuePMIX(r)&&jobs().includes(r))&&view===origin&&session?.user?.id===owner&&(!single||jobs().includes(rows[0]));
  if(!rows.length||!valid()){showToast('พิมพ์ซ้ำได้เฉพาะหัวหน้าขึ้นไป',true);return;}
  pmixPrinting=true;updatePrintSelection();
  const root=$('printList');
  try{
    root.innerHTML=pmixPrintPages(rows);
    await loadPMIXPrintImages(root);
    if(!valid()){cleanupPMIXPrint();return;}
    document.body.classList.add('pmix-print-mode');
    root.setAttribute('aria-hidden','false');
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(!valid()){cleanupPMIXPrint();return;}
    const fresh=rows.filter(firstPMIX).map(r=>r.order_no);
    if(fresh.length&&!previewMode&&session.user.id!==verifiedCreatorId){
      if(await rpc('sm_lab_issue_pmix',{p_jobs:fresh})!==true||!valid()){cleanupPMIXPrint();return}
      for(const id of fresh){pmixIssued.add(id);printSelection.delete(id)}
    }
    window.print();
  }catch(error){
    cleanupPMIXPrint();showToast(error.message==='PMIX_REPRINT'?'ตรวจสถานะ PMIX อีกครั้ง หากออกใบแล้วให้หัวหน้าพิมพ์ซ้ำ':'ไม่สามารถเตรียมใบ PMIX ได้ กรุณาลองใหม่',true);
  }finally{
    pmixPrinting=false;updatePrintSelection();
  }
}
window.addEventListener('afterprint',cleanupPMIXPrint);

'use strict';
