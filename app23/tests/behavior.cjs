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
async function all(){
await exec(async()=>{
const originalReq=req;
let renewals=0,resolveRenew;
const signIn=()=>setSession({access_token:'first',refresh_token:'mock',user:{id:'test'}});
signIn();
req=async path=>{
 if(path.includes('refresh_token')){renewals++;return new Promise(ok=>{resolveRenew=ok})}
 if(session.access_token==='first')throw {status:401};
 return session.access_token;
};
const waitRenew=async()=>{for(let i=0;i<10&&!resolveRenew;i++)await Promise.resolve();assert.ok(resolveRenew)};
const parallel=Promise.all([rpc('read'),rpc('read')]);
await waitRenew();
resolveRenew({access_token:'second',user:{id:'test'}});
test('one refresh for concurrent reads',(await parallel).join()==='second,second'&&renewals===1);
signIn();resolveRenew=null;
const late=rpc('read').catch(err=>err.message);
await waitRenew();setSession(null);resolveRenew({access_token:'old',user:{id:'test'}});
test('sign out survives a late refresh',(await late)==='SESSION_CHANGED'&&!session);
req=originalReq;
let ids=sections.flatMap(g=>g[1]);test('menu no duplicates and weekly',new Set(ids).size===ids.length&&MENU.every(m=>ids.includes(m.id))&&ids.includes('weekly'));
session={user:{id:'sample'}};
floor.reset();floor.prefs();test('restored legacy preference',floor.debug().limit===24&&floor.debug().sortBy==='qty');
stored['smFloorView:sample']='{"limit":48,"sort":"latest"}';floor.reset();floor.prefs();test('account preference',floor.debug().limit===48&&floor.debug().sortBy==='latest');
const sample={order_no:'TEST-A',po:'DEMO-01',remaining:6,source_status:'REMAIN',last_process:30,due:'2026-12-30',invoice_date:'2026-12-29',name:'EXAMPLE',last_scan:'2026-12-29T12:00:00+07:00'};
snapshot={jobs:[sample,{...sample,order_no:'TEST-B',material:'B'}]};let board=planEnsure();
test('P32 Saturday defaults to Monday',nextShippingDay('2027-01-02')==='2027-01-04');
test('P32 invoice date never substitutes for SMT',!smWorkSmt(sample));
test('P32 IV cannot return to planning',!planLiveJobs([{...sample,has_invoice:true}]).length);
const dispatchCases=['2027-01-04','2027-01-06'].map(date=>({first:true,ship:date,parts:[{date,start:405,end:465,i:0,people:1}]}));
dispatchForecast(dispatchCases,{pcCut:'17'},Date.parse('2027-01-04T16:30:00+07:00'));
test('P32 remaining shift and later schedule',dispatchCases[0].estimate.delay==='+1 วัน'&&dispatchCases[1].estimate.delay==='');
const paper=dispatchSheets([...Array(21).fill({date:today(),order_no:'A'}),{date:today(),order_no:'B',iv:'IV'}]);
test('P32 separate actual from 20-up plan',paper.split('class="dpSheet"').length===4&&paper.includes('ส่งจริง'));
test('reprints 6 pcs, same PO different orders preserved',planLiveJobs([sample,{...sample}]).reduce((a,b)=>a+b.qty,0)===6&&board.jobs.length===2);
view='cutting';const item=smMonitorItem(sample);test('cutting before finish',floor.peek(item,'queue'));
const ev={job:'TEST-A',area:'cutting',action:'finish',qty:6,recorded_at:'2026-12-29T05:00:02Z'};
const get=()=>sfCollect(board,'all','2026-12-29',null).find(r=>r.j.id==='TEST-A');
floor.testEvent(ev);test('finish latest to bending',!floor.peek(item,'queue')&&get().stage==='bend'&&sample.last_process===30);
view='bending';test('available at bending',floor.peek(item,'queue'));view='cutting';
floor.testEvent({...ev,qty:3});test('partial review',get().group==='review');
floor.testEvent({...ev,recorded_at:'2026-12-29T05:00:00Z'});test('conflict review',get().group==='review');
floor.testEvent({...ev,recorded_at:'2026-12-29T04:00:00Z'});test('later scan wins',floor.peek(item,'queue')&&get().stage==='cut');
view='planning';receivePlan({revision:0,edit:true});board=planEnsure();rpc=async (route,{p_data})=>{assert.equal(route,'sm_lab_plan_v1');assert.equal(p_data.base,0);return {revision:1,edit:true,plan:p_data.plan}};renderPlanningBoard=()=>{};board.jobs[0].smtDate='2026-12-28';planMove(sample.order_no,'2026-12-31');await planSave();planBoard=null;board=planEnsure();
test('SMT plan priority on card/search/scan',smWorkSmt(sample)==='2026-12-31'&&planCard(board.jobs.find(j=>j.id===sample.order_no),board).includes('SMT '+planLabel('2026-12-31'))&&scanDocs(sample).includes(due('2026-12-31')));
test('published order first even when customer due is later',rankJobs('TEST-A','TEST-B')<0&&sfSort({j:{id:'TEST-A',day:'2026-12-31',due:'2027-01-02'}},{j:{id:'TEST-B',day:null,due:'2026-12-20'}})<0);
planMove('TEST-A','2027-01-01');test('draft does not move employee queue',smWorkSmt(sample)==='2026-12-31'&&savedBoard().jobs[0].day==='2026-12-31');
receivePlan({revision:2,edit:true,plan:{jobs:[{id:'TEST-B',day:'2027-01-04'}]}});
await planSave();test('stale draft protected and employee sees latest',planBoard.dirty&&published.revision===2&&onBoard('TEST-B')==='2027-01-04'&&!onBoard('TEST-A'));
test('selected trial week retained',pcTry({jobs:[{due:'2027-01-11'}],week:'2026-12-28'}).includes('value="2026-12-28"'));
test('invoice only 100%', [null,'','  ','-',0,'NULL'].every(invoice_no=>smWorkProgress(smMonitorItem({...sample,last_process:85,invoice_no})).includes('width:89%'))&&[ {invoice_no:'IV-1'},{has_invoice:true} ].every(r=>smWorkProgress(smMonitorItem({...sample,...r})).includes('width:100%')));

test('employee factory shortcut keeps department and scan actions',previewDepartments.every(id=>roleShortcuts(viewPreset(id,false).allowed).join()===[id,'scan','issue','factory3d'].join()));
test('factory shortcut uses existing route and keeps supervisor navigation',MENU.some(m=>m.id==='factory3d')&&previewDepartments.every(id=>{const a=viewPreset(id,true).allowed;return roleShortcuts(a).join()===a.slice(0,4).join()}));
test('read-only preview for 6 departments',previewDepartments.join()==='cutting,bending,spot,welding,grinding,qc'&&previewDepartments.every(id=>[false,true].every(lead=>{const p=viewPreset(id,lead);return p.allowed.includes('scan')&&p.allowed.includes('issue')&&p.allowed.includes('tasks')===lead})));
watchJobThumbs=()=>{};pmixFilter.group='all';elm('pmixPhoneSort').focus=()=>{};renderPMIX();
test('phone sort visible in PMIX',elm('results').innerHTML.includes('pmixPhoneSort'));
for(const dir of [1,-1,0]){elm('pmixPhoneSort').onclick({currentTarget:{id:'pmixPhoneSort'}});test('PMIX sort '+dir,pmixFilter.smtSort===dir)}

session.user.app_metadata={employee_code:'T01',sm_lab_area:'cutting'};view='scan';sample.drawing='D-123';
watchJobThumbs=()=>{};let ends=0;stream={getTracks:()=>[{stop:()=>ends++}]};
rpc=async(name,body)=>{if(name==='sm_lab_floor')return [];if(name==='sm_lab_scan_v2'&&body.p_data.op==='employee')return {valid:body.p_data.employee==='T01'};throw Error('mock forbidden')};
await acceptScan('ORDER:BAD');test('bad scan held',scanValues.length===0&&ends===0);
await acceptScan('ORDER:TEST-A','camera');test('camera stays on after PO',scanValues.length===1&&ends===0);
await acceptScan('ORDER:TEST-A');await acceptScan('DWG:ZZZ');test('PO repeat / wrong DWG blocked',scanValues.length===1);
await acceptScan('DWG:D-123','camera');test('camera paused for qty',scanValues.length===2&&ends===1&&resumeScanCamera);
await acceptScan('7','quantity');test('over qty blocked',scanValues.length===2);
await acceptScan('6','quantity');test('correct qty',scanValues.length===3);
await acceptScan('EMP:UNKNOWN');test('bad employee blocked',scanValues.length===3);
await acceptScan('EMP:T01','camera');await acceptScan('PROC:CUF','camera');
test('only three steps, no scanner on review',scanValues.length===3&&ends===1&&(elm('content').innerHTML.match(/checked5/g)||[]).length===3&&!elm('content').innerHTML.includes('startCamera'));
scanAction({dataset:{do5:'phase1'}});test('finish selected',scanChoice==='1');
session.user.id='changed';await saveScan();test('changed account blocked',!scanPending&&scanError.includes('บัญชี'));session.user.id='sample';
scanAction({dataset:{do5:'back'}});test('back to qty',scanValues.length===2);
resetScan();await acceptScan('PO:DEMO-01');test('separate orders require selection',scanPicks.length===2&&scanValues.length===0);
});
}
all().catch(e=>{console.error(e.stack.slice(-800));process.exitCode=1});
