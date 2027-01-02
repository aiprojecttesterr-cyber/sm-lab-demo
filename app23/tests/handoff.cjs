const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(require('path').join(__dirname,'../../index.html'),'utf8');let src=html.split('<script>')[1].split('</script>')[0];new vm.Script(src);
const noop=()=>{},els={},stored={smFloorView:'{"limit":24,"sort":"qty"}'};const elm=id=>els[id]??={closest:()=>null,removeAttribute:noop,getBoundingClientRect:()=>({top:100}),parentElement:{querySelectorAll:()=>[]},insertAdjacentHTML:noop,querySelectorAll:()=>[],innerHTML:'',dataset:{},textContent:'',setAttribute:noop,addEventListener:noop,append:noop,replaceChildren:noop,close:noop,querySelector:()=>null,scrollIntoView:noop,reportValidity:()=>true,style:{},classList:{add:noop,remove:noop},elements:{}};
const document={documentElement:{outerHTML:""},addEventListener:noop,body:elm('body'),getElementById:elm,createElement:elm,querySelectorAll:()=>[]};const ctx={history:{},document,window:{scrollTo:noop,addEventListener:noop},location:{hash:'#planning'},localStorage:{getItem:k=>stored[k]??null,setItem:(k,v)=>stored[k]=v},sessionStorage:{getItem:()=>null},console,Intl,URL,URLSearchParams,TextEncoder,setInterval:noop,setTimeout:noop,clearTimeout:noop,structuredClone,assert,stored,elm};
Object.assign(ctx,{clearInterval:noop,matchMedia:()=>({matches:false}),crypto:require('node:crypto'),requestAnimationFrame:noop});
Object.assign(elm("scanInput"),{focus:noop});Object.assign(elm("video"),{play:async()=>{},replaceWith:noop});
src=src.replace('return {titles,init,reset,close,render,prepare,dismiss,job,', 'return {titles,init,reset,close,render,prepare,dismiss,job,debug:()=>({limit,sortBy}),peek:matches,testEvent:e=>byJob.set(e.job,[e]),');
const test=(name,v)=>{assert.ok(v,name);console.log('pass',name)};
ctx.test=test;
const exec=(code,c=ctx)=>vm.runInNewContext(src+'\n(async()=>{'+code.toString().slice(10,-1)+'})()',c);
ctx.document.getElementById=id=>id==="fhCalc"?null:elm(id);
src=src.replace('return {titles,init,reset,close,render,prepare,dismiss,job,','return {handoff,matches,titles,init,reset,close,render,prepare,dismiss,job,');
exec(async()=>{
 session={user:{id:'sample'}};view='cutting';
 const r={order_no:'SAMPLE',name:'demo',remaining:6,last_process:25,last_scan:'2026-12-29T09:00:00Z',source_status:'REMAIN'};
 snapshot={jobs:[r]};
 const records=[];
 rpc=async(name,{p_data:p})=>{
  assert.equal(name,'sm_lab_floor');
  if(!p.action)return records.filter(e=>e.seq>p.after);
  assert.equal(p.revision,records.length);
  const e={...p,seq:records.length+1,recorded_at:new Date(Date.UTC(2026,11,29,10,records.length)).toISOString()};
  records.push(e);return e;
 };
 const push=async(area,action,qty=0)=>{
  await rpc('sm_lab_floor',{p_data:{job:r.order_no,area,action,qty,revision:records.length}});await floor.sync();
 };
 const tap=async k=>floor.handoff({dataset:{order:r.order_no,lane:view,handoff:k}});
 for(const a of ['engineering','cutting','bending','spot','welding','grinding','qc','packing','delivery']){
  assert.equal(floor.buttons(r,a).match(/data-handoff=/g).length,3);
 }
 test('ready for cutting',floor.matches(smMonitorItem(r),'queue'));
 await tap('ack');
 test('ack does not change production',records.length===1&&records[0].qty===0&&floor.phase(r,view)==='ack'&&status(r)[0]==='PMIXF');
 await tap('start');test('start after ack',status(r)[0]==='CUS');
 await push('cutting','finish',6);view='bending';
 test('handoff into bending',floor.matches(smMonitorItem(r),'queue')&&floor.phase(r,view)==='wait');
 await tap('start');test('no mandatory ack',status(r)[0]==='BNS'&&records.length===4);
 await push('bending','finish',2);
 test('partial finish is not full completion',floor.phase(r,view)==='partial'&&status(r)[0]!=='BNF');
 r.last_process=45;r.last_scan='2026-12-29T10:04:30Z';
 test('later scan takes precedence',status(r)[0]==='BNF'&&floor.phase(r,view)==='finish');
 await push('spot','start');test('spot kept separate',floor.isSpot(r));
 await push('spot','finish',6);view='welding';test('spot to welding',floor.matches(smMonitorItem(r),'queue'));
 await push('welding','finish',6);view='grinding';test('welding to grinding',floor.matches(smMonitorItem(r),'queue'));
 await push('grinding','finish',6);view='qc';await tap('ack');await tap('start');
 test('QC start is not a pass',status(r)[0]==='QCS'&&records.at(-1).area==='qc_step');
 await push('qc','pass',6);view='packing';test('QC to packing',floor.matches(smMonitorItem(r),'queue'));
 await push('packing','finish',6);view='delivery';test('packing to delivery',floor.matches(smMonitorItem(r),'queue'));
 await push('delivery','finish',6);test('no invoice invented',!r.has_invoice&&status(r)[0]==='PKF'&&floor.phase(r,view)==='finish');
view='scan';session.user.app_metadata={employee_code:'EMP17',sm_lab_area:'cutting'};scanValues=['SAMPLE','D1'];
 nextScan(2,'2');test('linked account skips employee step',scanValues.length===3&&scanAccount().employee==='EMP17'&&scanAccount().pair.join()==='30,35');
 session.user.app_metadata={};scanValues=['SAMPLE','D1'];nextScan(2,'2');
 test('unlinked account blocked',!scanAccount().valid&&!elm('content').innerHTML.includes('saveScan'));
}).catch(e=>{console.error(e.stack);process.exitCode=1});
