const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||require('path').join(__dirname,'../../index.html'),'utf8');let src=html.split('<script>')[1].split('</script>')[0];new vm.Script(src);
const noop=()=>{},els={},stored={smFloorView:'{"limit":24,"sort":"qty"}'};const elm=id=>els[id]??={closest:()=>null,removeAttribute:noop,getBoundingClientRect:()=>({top:100}),parentElement:{querySelectorAll:()=>[]},insertAdjacentHTML:noop,querySelectorAll:()=>[],innerHTML:'',dataset:{},textContent:'',setAttribute:noop,addEventListener:noop,append:noop,replaceChildren:noop,close:noop,querySelector:()=>null,scrollIntoView:noop,reportValidity:()=>true,style:{},classList:{add:noop,remove:noop},elements:{}};
const document={documentElement:{outerHTML:""},addEventListener:noop,body:elm('body'),getElementById:elm,createElement:elm,querySelectorAll:()=>[]};const ctx={history:{},document,window:{scrollTo:noop,addEventListener:noop},location:{hash:'#planning'},localStorage:{getItem:k=>stored[k]??null,setItem:(k,v)=>stored[k]=v},sessionStorage:{getItem:()=>null},console,Intl,URL,URLSearchParams,TextEncoder,setInterval:noop,setTimeout:noop,clearTimeout:noop,structuredClone,assert,stored,elm};
Object.assign(ctx,{clearInterval:noop,matchMedia:()=>({matches:false}),crypto:require('node:crypto'),requestAnimationFrame:noop});
Object.assign(elm("scanInput"),{focus:noop});Object.assign(elm("video"),{play:async()=>{},replaceWith:noop});
src=src.replace('return {titles,init,reset,close,render,prepare,dismiss,job,', 'return {titles,init,reset,close,render,prepare,dismiss,job,debug:()=>({limit,sortBy}),peek:matches,testEvent:e=>byJob.set(e.job,[e]),');
const test=(name,v)=>{assert.ok(v,name);console.log('pass',name)};
ctx.test=test;
const exec=(code,c=ctx)=>vm.runInNewContext(src+'\n(async()=>{'+code.toString().slice(10,-1)+'})()',c);
const out={};ctx.FormData=class {constructor(){return new Map(Object.entries({dept:'ทั้งหมด',hours:7.75,people:4,days:6,mins:10}))}};elm('fhCalc').checkValidity=()=>true;
function save(id){
 const l=html.split('<div id="workspace"')[1].split('<dialog id="navSheet"')[0];
 let body='<div id="workspace"'+l.replace('class="shell" hidden','class="shell"').replace(/(id="(?:backPage|roleOpen|roleMenu)"[^>]*?) hidden/g,'$1');
 for(let pass=0;pass<4;pass++)body=body.replace(/<([\w-]+) ([^<>]*?\bid="([^"]+)"[^<>]*)><\/\1>/g,(all,tag,attrs,key)=>{
 const node=els[key]; if(!node)return all;
 return '<'+tag+' '+attrs+(node.hidden&&!attrs.includes('hidden')?' hidden':'')+'>'+(node.innerHTML||node.textContent||'')+'</'+tag+'>';
 });
 out[id]=body;console.log(id,elm('content').innerHTML.length,body.length,elm('screenTitle').textContent);
}
Object.assign(ctx,{save,cancelAnimationFrame:noop,noop,fixture:JSON.parse(html.match(/const columns=(\["Laser1".*?\]);/)[1])});
ctx.Date=class extends Date{constructor(...a){super(...(a.length?a:['2026-12-29T05:00:00Z']))} static now(){return 1798520400000}};ctx.document.querySelector=()=>null;ctx.history.state={smBack:true};
exec(async()=>{
session={user:{id:'sample',email:'example-long-test-user-operator@demo.invalid'}};
const tm=new Date().toISOString(),sample={order_no:'DEMO-00012345',po:'DEMO-202612-00001234',remaining:12345,source_status:'REMAIN',last_process:30,due:today(),invoice_date:today(),name:'EXAMPLE-LASER-LONG-PART-NAME-123456789 ทดสอบข้อความยาว',last_scan:tm,drawing:'DWG-TEST-123456789012',material:'TEST-ABCD'};
snapshotReadAt=tm;snapshot={source:{completed_at:tm},jobs:[10,20,25,30,35,40,45,50,55,60,65,70,75,80,85].map((p,i)=>({...sample,order_no:sample.order_no+i,po:sample.po+i,last_process:p,remaining:i?6:12345})),trial_events:[]};
watchJobThumbs=noop;sfAmbientMount=noop;rpc=async name=>name==='sm_lab_capacity'?{version:1,updated:tm,machines:fixture,rows:[[today(),sample.material,sample.drawing,...Array(16).fill(1)]]}:[];
elm('sourceStatus').textContent='ล่าสุด 29 ธ.ค. 2026 18:00';
for(const id of [...sections.flatMap(g=>g[1]),'month','documents','teams','review']){
 view=({weekly:'production',month:'production',documents:'flow',teams:'capacity',review:'scan'})[id]||id;
 workTab=id==='weekly'?'week':id==='month'?'month':'list';sfDoc=id==='documents';capacityPanel=id==='teams'?'cpBoard':'cpChart';scanMode=view==='issue'?'issue':'scan';
 elm('content').innerHTML='';elm('content').querySelector=k=>k==='[data-sf-back]'?elm('goBack'):null;
 try{
 nav();if(id==='planning'){let b=planEnsure();b.jobs[0].day=today();b.jobs[0].smtDate=today()}
 if(id==='review'){scanValues=[sample.order_no+'0',sample.drawing,'12345'];session.user.app_metadata={employee_code:'TEST01',sm_lab_area:'cutting'};scanQty=12345}
 await render();
 }catch(e){throw e}
 assert(elm('content').innerHTML.length>200,id);
 if(id==='review')assert(elm('content').innerHTML.includes('เริ่มงาน')&&elm('content').innerHTML.includes('TEST01 · ตัด'));
 save(id);
}
}).then(()=>{
 assert.equal(Object.keys(out).length,35);
 for(const [k,body] of Object.entries(out))assert(body.includes('id="content" class="content"><'),k);
 assert(html.includes('id="loginForm"')&&html.includes('id="roleView"'));
 if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(out));
}).catch(e=>{console.error(e);process.exitCode=1});
