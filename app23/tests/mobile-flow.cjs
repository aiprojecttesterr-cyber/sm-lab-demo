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
 let seed=20270101;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const areas=['cutting','bending','spot','welding','grinding','qc','packing'];
 const total={},count=k=>total[k]=(total[k]||0)+1;
 const records=[];
 let dropped=false;
 rpc=async(name,{p_data:p})=>{
  assert.equal(name,'sm_lab_floor');
  if(!p.action)return records.filter(e=>e.seq>p.after);
  assert.equal(p.revision,records.length);
  const e={...p,seq:records.length+1,recorded_at:new Date(Date.UTC(2026,11,29,10,records.length)).toISOString()};
  records.push(e);
  if(dropped){dropped=false;throw Error('reply lost')}
  return e;
 };
 for(let i=0;i<12000;i++){
  floor.reset();records.length=0;
  const ix=i%6,a=areas[ix],spot=ix===2||rand()<.5,lead=rand()<.5;
  const r={order_no:'TEST',name:'demo',remaining:2+Math.floor(rand()*98),source_status:'REMAIN',last_process:[25,35,45,45,55,65][ix],last_scan:'2026-12-29T09:00:00Z'};
  smCapacity.needsSpot=()=>ix===3?false:spot;
  view=a;session={user:{id:'tester',app_metadata:{sm_lab_role:lead?'leader':'employee'}}};snapshot={jobs:[r]};
  const inQueue=()=>floor.matches(smMonitorItem(r),'queue');
  assert.ok(inQueue(),a+' entry');
  assert.equal(viewPreset(a,lead).data.jobs.length,1);
  const tap=async k=>{
   const before=records.length;
   const b=()=>floor.handoff({dataset:{order:r.order_no,lane:a,handoff:k}});
   if(rand()<.1){dropped=true;count('lostResponse')}
   if(rand()<.35){await Promise.all([b(),b()]);await b();count('repeat')}
   else await b();
   assert.equal(records.length,before+1);
   assert.equal(floor.phase(r,a),k);
  };
  if(rand()<.5)await tap('ack');
  if(rand()<.25)count('noStart');else await tap('start');
  if(rand()<.3){
   const was=floor.phase(r,a);floor.reset();await floor.sync();
   assert.equal(floor.phase(r,a),was);assert.ok(inQueue());count('reopen')
  }
  const partial=rand()<.2&&ix!==5;
  if(!partial&&[0,1,3,4].includes(ix)&&rand()<.25){
   r.last_process=[35,45,0,55,65][ix];r.last_scan='2026-12-29T12:00:00Z';count('scan')
  }else{
   await rpc('sm_lab_floor',{p_data:{job:'TEST',area:a,action:ix===5?'pass':'finish',qty:partial?1:r.remaining,revision:records.length}});
   await floor.sync()
  }
  if(partial){assert.ok(inQueue());count('partial');continue}
  assert.ok(!inQueue(),a+' left');
  view=ix===1&&!spot?'welding':areas[ix+1];
  assert.ok(inQueue(),a+' -> '+view);
  if(view!=='packing')assert.equal(viewPreset(view,false).data.jobs.length,1,a+' preview '+view);
  if(ix===1){count('bend-'+view);view=spot?'welding':'spot';assert.ok(!inQueue())}
  count('sent')
 }
 console.log(total)
}).catch(e=>{console.error(e.stack);process.exitCode=1});
