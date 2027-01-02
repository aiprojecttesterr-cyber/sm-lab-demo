function renderPMIX(){
  const f=pmixFilter, rows=jobs();
  $('content').innerHTML=tiles(Object.entries(PMIX_FILTERS).map(([id,label])=>[id,label,id==='all'?rows.length:rows.filter(r=>pmixState(r)===id).length]),f.group,'data-pmix')
    +'<div class="trial-filter pmixFilters"><label class="search-filter">ค้นหาคิว PMIX<input id="search" type="search" placeholder="ใบผลิต / PO / ชื่องาน / Drawing / Material" value="'+esc(f.search)+'"></label>'
    +'<label>วันส่ง<select id="deliveryWindow">'+options([['all','ทุกช่วง'],['late','เลยกำหนด'],['soon','ภายใน 7 วัน']],f.window)+'</select></label></div><div id="results"></div>';
  $('search').oninput=e=>{f.search=e.target.value;f.page=0;pmixResults();};

  $('deliveryWindow').onchange=e=>{f.window=e.target.value;f.page=0;pmixResults();};
  pmixResults();
}
function pmixResults(){
  const f=pmixFilter, now=today(), end=deadline(7);
  const rows=jobs().filter(r=>searchMatch(r,f.search)&&(f.group==='all'||pmixState(r)===f.group)
    &&(f.window==='all'||(f.window==='late'&&r.due&&r.due<now)||(f.window==='soon'&&r.due>=now&&r.due<=end)));
  if(f.smtSort)rows.sort((a,b)=>{
    const first=smWorkSmt(a),second=smWorkSmt(b);
    if(!first)return second?1:0;
    if(!second)return -1;
    return f.smtSort*first.localeCompare(second);
  });
  showPMIXTable(rows,f,now);
}
function btn(label,attr,cls='secondary tiny',symbol=''){
  return '<button class="btn '+cls+'" type="button" '+attr+'>'+(symbol?glyph(symbol):'')+esc(label)+'</button>';
}
function showPMIXTable(rows,filter,reference){
  const pageSize=60, max=Math.max(1,Math.ceil(rows.length/pageSize));
  filter.page=Math.min(filter.page,max-1);
  const slice=rows.slice(filter.page*pageSize,(filter.page+1)*pageSize);
  const smtSort=filter.smtSort,sortAria=smtSort?(smtSort===1?'ascending':'descending'):'none';
  const heading='<th scope="col">'+(canPrintPMIX()?'เลือก':'')+'</th><th scope="col">วันส่ง Sodick</th><th scope="col" aria-sort="'+sortAria+'">'
    +'<button type="button" id="pmixSmtSort">วันส่ง SMT '+(smtSort===1?'↑':smtSort===-1?'↓':'↕')+'</button></th>'
    +'<th scope="col" class="sm-job-heading">ใบสั่งผลิต / ชื่องาน</th><th scope="col">PO</th><th scope="col">เวลาเคลื่อนไหว</th>'
    +'<th scope="col">วันที่ PMIX</th><th scope="col">คงเหลือ</th><th scope="col">หลักฐานเอกสาร</th><th scope="col">รายละเอียด</th>';
  const cells=slice.map(row=>{
    const item=smMonitorItem(row,reference);
    item.overdue=item.overdue&&row.remaining>0;
    return '<tr><td>'+(canPrintPMIX()?'<input type="checkbox" data-pick="'+esc(row.order_no)+'" aria-label="เลือก '+esc(row.order_no)+'" '+(printSelection.has(row.order_no)?'checked':'')+'>':'')+'</td>'
      +'<td class="nowrap">'+(item.overdue?'<span class="trial-badge warn">'+esc(due(row.due))+'</span>':esc(due(row.due)))+'</td>'
      +smWorkSmtCell(row)
      +'<td class="sm-job-cell"><div class="job-with-thumb">'+jobThumb(row)+'<div class="sm-job-info"><button type="button" data-open="'+esc(row.order_no)+'">'+esc(row.order_no)+'</button>'
      +'<span class="sm-job-name">'+esc(row.name||'—')+'</span><small>'+esc([row.material,row.drawing].filter(Boolean).join(' · '))+'</small>'
      +smWorkProgress(item)+'</div></div></td><td>'+esc(row.po||'—')+'</td>'
      +'<td class="sm-last"><small>'+esc(row.last_scan?clock(row.last_scan):'ยังไม่พบสแกน')+'</small></td>'
      +'<td class="nowrap">'+esc(due(row.pmix_date))+'</td><td class="sm-qty">'+num(row.remaining)+'</td>'
      +'<td class="sm-doc-cell">'+docLink(row)+'</td>'
      +'<td>'+floor.buttons(row,'engineering')+pmixShortcut(row.order_no)+btn('ดูงาน','data-open="'+esc(row.order_no)+'"')+'</td></tr>';
  }).join('');
  $('results').innerHTML=deliveryInfo(rows,'วันส่งในผลลัพธ์')+'<div class="smMobileSort"><span>เรียงวันส่ง SMT</span><button type="button" class="btn secondary" id="pmixPhoneSort">'+(smtSort===1?'ใกล้ก่อน ↑':smtSort===-1?'ไกลก่อน ↓':'ลำดับเดิม ↕')+'</button></div><div class="trial-card"><div class="table-tools"><b>'+num(rows.length)+' รายการ</b>'
    +(canPrintPMIX()?'<div class="row"><span id="printCount"></span>'+btn('PMIX','id="printPMIX" aria-label="พิมพ์ใบ PMIX ที่เลือก"')+btn('ล้างที่เลือก','id="clearPicked"')+'</div>':'')+'</div>'
    +'<div class="trial-table sm-detail-table sm-pmix-table" tabindex="0" aria-label="คิว PMIX เลื่อนซ้ายขวาได้"><table><thead><tr>'+heading+'</tr></thead><tbody>'
    +(cells||'<tr><td colspan="10" class="empty-state">ไม่พบงานตรงกับตัวกรอง</td></tr>')+'</tbody></table></div>'
    +(max>1?'<div class="paging">'+btn('ก่อนหน้า','data-page="-1" '+(filter.page===0?'disabled':''))+'<b>หน้า '+(filter.page+1)+' / '+max+'</b>'+btn('ถัดไป','data-page="1" '+(filter.page>=max-1?'disabled':''))+'</div>':'')+'</div>';
  watchJobThumbs($('results'),true);
  $('pmixPhoneSort').onclick=$('pmixSmtSort').onclick=event=>{
    filter.smtSort=filter.smtSort===0?1:filter.smtSort===1?-1:0;filter.page=0;
    const target=event.currentTarget.id;pmixResults();$(target).focus({preventScroll:true});
  };
  updatePrintSelection();
}
function updatePrintSelection(){
  if(!$('printCount'))return;
  $('printCount').parentElement.hidden=!printSelection.size;
  $('printCount').textContent='เลือก '+num(printSelection.size)+' งาน';
  $('printPMIX').disabled=!printSelection.size||pmixPrinting;$('clearPicked').disabled=!printSelection.size;
}
function openJob(order){
  const row=jobFor(order);if(!row)return;
  $('detailTitle').textContent=row.order_no;
  const qr=dwgQR(row);
  const fields=[['ชื่องาน',row.name],['คงเหลือ',num(row.remaining)+' ชิ้น'],['รหัสชิ้นงาน',row.material],['Drawing',row.drawing],['PO',row.po],['วันส่ง Sodick',due(row.due)],['วันส่ง SMT',due(smWorkSmt(row))],['สถานะล่าสุด',status(row)[1]],['เวลาสแกน',clock(row.last_scan)],['รหัสผู้สแกนล่าสุด',row.conflict?'ข้อมูลขัดกัน':row.last_employee||'—'],['วันที่ PMIX',due(row.pmix_date)]];
  $('detailBody').innerHTML=(imageNameFor(row)?jobThumb(row,true):'')+(qr?'<div class="dwgLabel">'+qr+'<b>QR เลข DWG<br>'+esc(row.drawing)+'</b></div>':'')+'<div class="job-fields">'+fields.map(([label,value])=>'<div><b>'+esc(label)+'</b> '+esc(value||'—')+'</div>').join('')+'</div><div class="scan-tools">'
    +pmixShortcut(row.order_no)+btn('สแกน','data-ui-tool="scan" aria-label="สแกนใบงานนี้" data-scan-order="'+esc(row.order_no)+'"','','scan')
    +btn('ตรวจ QC','data-task="qc" data-task-job="'+esc(row.order_no)+'"')
    +btn('เปิดงานปรับปรุง','data-task="tasks" data-task-job="'+esc(row.order_no)+'"')+docLink(row)+'</div>';
  $('detail').scrollTop=0;
  if(!$('detail').open)$('detail').showModal();
  watchJobThumbs($('detailBody'));
}
