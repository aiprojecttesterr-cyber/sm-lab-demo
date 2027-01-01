floor.init();

$('loginForm').onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget,b=form.querySelector('button[type="submit"]');
  b.disabled=true;showLogin('กำลังเข้าสู่ระบบ…');
  try{
    setSession(await req('/auth/v1/token?grant_type=password',{email:text(form.elements.email.value),password:form.elements.password.value}));
    form.elements.password.value='';await loadSnapshot();
  }catch{form.elements.password.value='';showLogin('เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจอีเมลและรหัสผ่าน',true);}
  finally{b.disabled=false;}
};
$('refresh').onclick=()=>loadSnapshot(true);
$('logout').onclick=()=>{
  if(saving||fetching)return;
  if((planBoard?.original||planBoard)?.dirty&&!confirm('มีแผนที่ยังไม่ได้บันทึก ต้องการออกจากระบบและทิ้งการแก้ไขหรือไม่'))return;
  if((scanValues.length||scanPending)&&!confirm('มีรายการสแกนที่ยังไม่ได้บันทึก ต้องการออกจากระบบหรือไม่'))return;
  if($('detail').open)$('detail').close();
  cancelScanFeedback();snapshot=null;setSession(null);scanValues=[];scanError='';scanReceipt='';scanEvent='';printSelection.clear();showLogin();
};
$('closeDetail').onclick=()=>$('detail').close();
$('logout').insertAdjacentHTML('afterbegin',glyph('exit'));
document.addEventListener('submit',e=>{
  if(e.target.id==='scanForm'){e.preventDefault();const field=$('scanInput'),raw=field.value;field.value='';readToken(raw);}
});
document.addEventListener('change',e=>{
  if(!e.target.matches('[data-pick]'))return;
  if(e.target.checked)printSelection.add(e.target.dataset.pick);else printSelection.delete(e.target.dataset.pick);
  updatePrintSelection();
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if(d.pmixOne!==undefined){
    if(!pmixPrinting&&!smWorkPrinting){
      b.disabled=true;b.setAttribute('aria-busy','true');
      const caption=b.lastChild;caption.textContent='เตรียมพิมพ์';
      printPMIX(d.pmixOne).finally(()=>{b.disabled=false;b.removeAttribute('aria-busy');caption.textContent='พิมพ์ PMIX'});
    }
    return;
  }
  if(d.holeOrder!==undefined){openHoleTrial(d.holeOrder);return;}
  if(scanPage()&&b.closest('.sf5')&&b.matches('[data-num5],[data-po5],[data-do5],[data-exception5]')){scanAction(b);return}
  if(d.menu!==undefined){drawer(true);return}
  if(d.sfStructure!==undefined){sfDoc=true;navigate('flow');return}
  if(d.sfQueue!==undefined){sfDoc=false;sfScope='all';sfFilter='all';sfSearch='';sfPage=0;sfDept=({engineering:'eng',cutting:'cut',bending:'bend',spot:'weld',welding:'weld',grinding:'grind',qc:'qc',packing:'pack',delivery:'pack'})[view]||'all';navigate('flow');return}
  if(d.nav){
  if(d.nav==='flow'&&sfDoc){
   sfDoc=false;
   if(view==='flow'){drawer(false);nav();loadFlow();window.scrollTo(0,0);return}
  }
  navigate(d.nav);return
 }
  if(d.tab){if(d.tab!==workTab)changeWork(d.tab);return}
  if(d.clearWork!==undefined){smWorkClear();renderProduction();return}
  if(d.taskJob){navigate(d.task,{job:d.taskJob});return}
  if(d.moreWork!==undefined){
    extraWork=!extraWork;$('workToggle').setAttribute('aria-expanded',String(extraWork));$('workTools').hidden=!extraWork;return
  }
  if(d.backJob){openJob(d.backJob);return}
  if(d.smWorkDocs){smWorkOpenDocuments(d.smWorkDocs);return;}
  if(d.open){openJob(d.open);return;}
  if(d.scanOrder&&!saving&&!scanPending){
    if(scanValues.length&&norm(scanValues[0])!==norm(d.scanOrder)&&!confirm('มีรายการสแกนค้างอยู่ ต้องการเริ่มใบงานใหม่หรือไม่'))return;
    $('detail').close();navigate('scan');
    if(view==='scan'&&(!scanValues.length||norm(scanValues[0])!==norm(d.scanOrder))){resetScan();acceptScan('ORDER:'+d.scanOrder)}
    return;
  }
  if(d.dept){navigate('production',{dept:d.dept});return;}
  if(d.pmix){pmixFilter.group=d.pmix;pmixFilter.page=0;renderPMIX();return;}
  if(d.page){const f=view==='pmix'?pmixFilter:productionFilter;f.page=Math.max(0,f.page+Number(d.page));(view==='pmix'?pmixResults:productionResults)();$('results').scrollIntoView({block:'start'});return;}
  if(b.id==='saveScan')saveScan();
  else if(b.id==='resetScan')resetScan();
  else if(b.id==='startCamera')startCamera();
  else if(b.id==='stopCamera')stopCamera();
  else if(b.id==='printPMIX')printPMIX();
  else if(b.id==='clearPicked'){printSelection.clear();pmixResults();}
});
window.addEventListener('pagehide',stopCamera);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&scanPage())stopCamera()});
if(previewMode){bootPreview()}else{
enablePreview();
try{const cached=JSON.parse(sessionStorage.getItem(SESSION_KEY));if(cached?.access_token){session=cached;showLogin('กำลังตรวจบัญชี…');loadSnapshot();}}catch{}

}
