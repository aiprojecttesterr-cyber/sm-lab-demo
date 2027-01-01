function sfProgress(rows,reference=today()){
 const month=reference.slice(0,7),unique=new Map();
 let undated=0;
 for(const r of rows){
  const id=norm(r.order_no);
  if(!id||!(Number(r.remaining)>0)||text(r.source_status).toUpperCase()==='DONE'||unique.has(id))continue;
  unique.set(id,r);
 }
 const cohort=[];
 for(const r of unique.values()){
  if(!smMonitorDay(r.due)){undated++;continue;}
  if(r.due.slice(0,7)<=month)cohort.push(r);
 }
 const unknown=cohort.filter(r=>!Number.isFinite(SM_MONTH_RANK[status(r)[0]])).length;
 const labels=['PMIX','ตัด','พับ','เชื่อม','เจียร','QC','แพ็ก'];
 const stages=SM_MONTH_STAGES.map((s,i)=>{
   const done=cohort.filter(r=>smMonthlyComplete(r,s)).length;
   return {label:labels[i],done,percent:cohort.length?Math.round(done/cohort.length*100):null};
 });
 return {month,total:cohort.length,unknown,undated,stages};
}
// P19. Decorative animation only. All points are in the original 941 x 1672 artwork.
function sfAmbientFrame(g,src,t){
 const tau=2*Math.PI,round=Math.round;
 const cycle=(period,offset=0)=>((t+offset)%period)/period;
 const pulse=(p,a,b)=>p<=a||p>=b?0:Math.sin(Math.PI*(p-a)/(b-a))**2;
 const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(round(x),round(y),w,h)};
 const copy=(x,y,w,h,dx=0,dy=0)=>g.drawImage(src,x,y,w,h,x+round(dx),y+round(dy),w,h);
 function glow(x,y,r,color,k){
  if(k<.025)return;
  const grad=g.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,color);grad.addColorStop(1,'rgba(0,0,0,0)');
  g.save();g.globalCompositeOperation='lighter';g.globalAlpha=k;g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2);g.restore();
 }
 function spark(x,y,level,phase,warm=false,dir=1){
  if(level<.05)return;
  glow(x,y,warm?15:21,warm?'#ff9225':'#52ceff',.67*level);
  g.save();g.globalAlpha=level;
  const c=warm?'#ffb23d':'#65dcff';
  box(x-6,y-1,13,3,c);box(x-1,y-6,3,13,c);box(x-2,y-2,5,5,'#ffffec');
  for(let k=0;k<5;k++){
   const v=(phase*2+k*.37)%1,sign=warm?dir:k%2?-1:1;
   const px=x+sign*v*(13+3*(k%4)),py=y-(warm?-1:1)*v*(6+k*3)+v*v*9;
   g.globalAlpha=level*(1-v*.84);box(px,py,3,2,k%2?'#fff9b0':warm?'#ff8724':'#b8f4ff');
  }
  g.restore();
 }
 g.clearRect(0,0,941,1672);g.imageSmoothingEnabled=false;
 // Restore the asphalt behind the four original road sprites, leaving all markings in place.
 // The two long routes use different lanes. The left verge stays free of wheels.
 g.save();g.beginPath();g.rect(481,60,117,1598);g.clip();
 g.drawImage(src,536,504,62,177,536,105,62,177);
 g.drawImage(src,545,530,49,72,545,397,49,72);
 g.drawImage(src,498,588,72,118,498,751,72,118);
 g.drawImage(src,512,1005,51,76,512,1126,51,76);
 // Decelerate as the truck nears FG, idle for a moment, then leave the frame.
 const age=cycle(27,15)*27;
 const truckY=round(age<17?1660-86*age:age<19?198-86*(age-17)+21.5*(age-17)**2:age<23?112:112-19*(age-23)**2);
 const idle=age>=19&&age<23?round(Math.sin(tau*t*1.7)):0;
 const ty=truckY+idle;
 g.save();g.translate(0,ty-110);
 g.beginPath();g.moveTo(546,110);g.lineTo(587,110);g.lineTo(594,117);g.lineTo(594,137);g.lineTo(597,137);g.lineTo(597,156);g.lineTo(595,156);g.lineTo(595,268);g.lineTo(591,275);g.lineTo(542,275);g.lineTo(538,270);g.lineTo(538,155);g.lineTo(536,155);g.lineTo(536,138);g.lineTo(539,138);g.lineTo(539,118);g.closePath();g.clip();
 copy(536,109,62,168);g.restore();
 const blink=pulse(cycle(3.6),.04,.20)+pulse(cycle(3.6),.23,.39);
 for(const x of [546,586]){
  box(x-2,ty+6,5,3,'#b65f17');
  if(blink>.05){g.globalAlpha=blink;box(x-3,ty+5,7,4,'#fff4a1');g.globalAlpha=1;glow(x,ty+6,13,'#ffad36',blink*.82)}
 }
 // Left lane. The load and the steel frame surround a seated operator.
 const fy=round(-23+1688*cycle(23.5,8.1));
 g.save();g.translate(505,fy);
 box(0,5,29,66,'#0b1225');box(3,1,23,75,'#0b1225');
 box(3,6,24,43,'#4c5770');box(5,9,20,36,'#202939');
 box(3,4,23,2,'#abb7cd');box(3,6,2,35,'#8997ad');box(25,6,2,35,'#8997ad');
 worker(15,48,13,1,false,0,false);
 box(0,39,29,28,'#090e1a');box(2,41,26,24,'#ffa915');box(4,42,22,16,'#583719');
 box(5,43,20,13,'#ffdd9f');box(13,43,4,13,'#d6a158');box(5,50,20,2,'#ecb869');
 box(2,62,26,3,'#ffcd30');box(4,69,22,3,'#f3a923');box(2,66,5,2,'#fef1a4');box(23,66,5,2,'#fef1a4');g.restore();
 // Separate walking ranges; no crossing in front of either vehicle.
 for(const [i,a,b,period,offset] of [[0,142,781,29,6],[1,882,1580,32,23]]){
  const p=cycle(period,offset),u=p<.5?p*2:2-2*p;
  const s=Math.max(0,Math.min(1,(u-.045)/.91)),y=round(a+(b-a)*s);
  worker(492,y,14+i,1,false,s>0&&s<1?Math.sin(tau*t*1.42+i):0,p>.5);
 }
 g.restore();
 // Three laser heads sweep behind their window frames, out of phase.
 for(const [x,y,w,lightX,lightY,period,offset] of [[318,1417,73,420,1345,6.9,2.3],[644,940,74,724,866,7.8,5.1],[806,952,63,884,866,8.4,.5]]){
  const p=cycle(period,offset),k=Math.min(1,pulse(p,.03,.75)*3.5);
  const led=.2+.8*pulse(cycle(2.75,offset),0,.64);
  g.globalAlpha=led;box(lightX-3,lightY-1,7,5,'#a7ff86');g.globalAlpha=1;glow(lightX,lightY,10,'#69fd9b',led*.55);
  if(k<.03)continue;
  g.save();g.beginPath();g.rect(x,y,w,17);g.clip();
  const pX=round(x+5+(w-10)*(.5-.5*Math.cos(tau*(p-.03)/.72))),pY=y+11+round(2*Math.sin(tau*p*3));
  glow(pX,pY,16,'#44edff',.8*k);
  g.globalAlpha=k;box(pX-1,y,3,pY-y,'#74eeff');box(pX-4,pY,9,2,'#f5ffff');box(pX-1,pY-1,3,4,'white');
  for(let i=0;i<3;i++)box(pX+(i-1)*5,pY+3+round(2*Math.sin(t*11+i)),2,2,'#ffd57c');
  g.restore();
 }
 // Turret punch and four press brakes. Only the moving tooling is redrawn.
 const stroke=p=>p<.30?.5-.5*Math.cos(Math.PI*p/.30):p<.48?1:p<.9?.5+.5*Math.cos(Math.PI*(p-.48)/.42):0;
 const press=round(stroke(Math.min(1,cycle(4.9,1.5)*3))*7);
 if(press){box(123,1413,18,press+1,'#d49906');copy(121,1412,23,18,0,press)}
 for(const [i,x] of [59,170,274,378].entries()){
  const d=round(6*stroke(Math.min(1,cycle(7.3+i*.31,[.3,4.2,6.9,2.1][i])*2.45)));
  if(d){box(x,1268,60,d,'#132747');copy(x,1268,60,9,0,d)}
 }
 // Grinding wheels.
 for(const [x,offset] of [[83,1.7],[197,5.3]]){
  const p=cycle(8.2,offset);spark(x+1,191,pulse(p,.04,.29),p*4,true,-1);
 }
 // Industrial arms with a fixed pedestal, elbow, and a short torch traverse.
 function robot(dx,offset){
  const p=cycle(7.6,offset),reach=(.5-.5*Math.cos(tau*p)),arc=Math.min(1,2.2*pulse(p,.13,.65));
  const wx=665+dx+round(10*reach),wy=350+round(2*Math.sin(tau*p)),ex=690+dx+round(5*reach),ey=328-round(3*reach);
  const strokeLine=(x1,y1,x2,y2,w,c)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()};
  const pivot=(x,y,r)=>{for(const [rr,c] of [[r+2,'#241900'],[r,'#ffcb08'],[r-2,'#ffe747'],[3,'#75521a'],[1.6,'#ffbd0d']]){g.beginPath();g.arc(x,y,rr,0,tau);g.fillStyle=c;g.fill()}};
  g.save();g.translate(dx,0);
  // Local backing for the moving joints, copying only unoccupied mesh and wall pixels.
  g.beginPath();g.moveTo(646,372);g.lineTo(649,342);g.lineTo(682,315);g.lineTo(700,315);g.lineTo(728,341);g.lineTo(711,355);g.lineTo(691,343);g.lineTo(687,375);g.lineTo(683,387);g.lineTo(646,387);g.closePath();g.clip();
  for(let x=645;x<730;x+=7)g.drawImage(src,644,315,7,55,x,315,7,55);
  for(let x=645;x<730;x+=7)g.drawImage(src,644,348,7,15,x,367,7,15);
  box(646,374,42,13,'#081528');box(647,377,40,10,'#adc8e7');box(650,381,34,6,'#1e4b8a');
  g.restore();g.save();g.lineCap='round';
  for(const [a,b,u,v] of [[721+dx,351,ex,ey],[ex,ey,wx,wy]]){
   strokeLine(a,b,u,v,19,'#21180c');strokeLine(a,b,u,v,14,'#d28a03');strokeLine(a,b-1,u,v-1,12,'#ffce08');strokeLine(a,b-4,u,v-4,3,'#ffef76');
  }
  pivot(ex,ey,8);pivot(721+dx,351,6);
  strokeLine(wx,wy+2,wx,369,7,'#091727');strokeLine(wx,wy+4,wx,366,3,'#6796b0');
  g.restore();spark(wx,372,arc*(.88+.1*Math.sin(t*9)),p*3);
 }
 robot(0,.6);robot(154,4.4);
 // Slow, staggered light on the actual benches, never on the department signs.
 const benches=[];
 for(let i=0;i<7;i++){benches.push([148,579+66.4*i],[350,579+66.4*i])}
 benches.push([91,373],[205,373],[91,432],[205,432],[709,740],[857,740],[709,804],[857,804]);
 for(let i=0;i<benches.length;i++){
  const p=cycle(23.1,((i*9)%22)*1.05),k=pulse(p,0,.105);
  if(k>.02)spark(benches[i][0]+round(p*58),benches[i][1],k*(.91+.08*Math.cos(t*9)),p*8);
 }
 // Engineering monitor.
 const screen=cycle(6.4,1.5);
 g.save();g.beginPath();g.rect(294,1586,25,11);g.clip();
 g.globalAlpha=.7;box(294,1586+screen*11,25,2,'#78f6ff');
 for(let i=0;i<3;i++)box(295,1587+3*i,round(3+((screen*22+8*i)%17)),1,'#b6ffff');g.restore();
 // All workers use the same helmet, body and boot dimensions.
 function worker(x,y,phase,face,visor=false,stride=0,back=false){
  const p=cycle(9.7+phase*.19,phase*1.87),turn=p<.11||p>.84?0:p<.46?face:-face;
  const outline='#0b1224',gold='#ffcb14';
  g.save();g.translate(x,y);g.scale(.84,.84);
  g.fillStyle='#15153442';g.beginPath();g.ellipse(0,0,12,3,0,0,tau);g.fill();
  const step=round(2.7*stride);
  box(-9,-8+step,8,9,outline);box(1,-8-step,8,9,outline);
  box(-7,-8+step,5,5,'#295fa8');box(2,-8-step,5,5,'#295fa8');
  g.translate(0,-round(Math.abs(stride)));
  box(-11,-17,22,10,outline);box(-8,-20,16,14,outline);box(-6,-19,12,11,'#1359a7');box(-5,-18,10,6,'#348ce1');
  box(-9,-15-step,3,5,'#ffbe68');box(6,-15+step,3,5,'#ffbe68');box(-4,-13,8,2,'#98def9');box(-1,-18,2,4,'#ffe6b3');
  g.translate(turn,turn===0?1:0);
  box(-9,-29,18,10,outline);box(-6,-22,12,5,outline);box(-7,-28,14,7,'#efab57');box(-5,-23,10,4,'#ffd18b');
  box(-10,-34,20,8,outline);box(-7,-37,14,4,outline);box(-4,-39,8,4,outline);box(-12,-30,24,5,outline);
  box(-8,-33,16,5,gold);box(-6,-35,12,6,gold);box(-3,-37,6,6,'#ffde45');box(-10,-29,20,2,gold);box(-5,-34,4,2,'#fff7b3');
  if(back){box(-8,-27,16,6,'#212b43');box(-6,-24,12,5,'#18253b');box(-5,-27,10,2,'#b68104');box(-4,-19,8,2,'#305999')}
  else if(visor){box(-8+turn,-26,16,10,outline);box(-6+turn,-25,12,7,'#364962');box(-5+turn*2,-24,10,3,'#71d5e1');box(-4+turn*2,-24,4,1,'#efffff')}
  else{box(-4+turn*2,-24,2,3,outline);box(2+turn*2,-24,2,3,outline);box(-1+turn,-21,3,1,'#b37539')}
  g.restore();
 }
 // Identical scale at every station. Short steps happen at different times, with long rests.
 const posts=[[61,597,1,1,0,-15],[442,728,-1,1,0,-17],[64,868,1,1,0,-16],[257,994,1,1,0,-16],
  [149,452,1,1,0,-16],[768,829,-1,1,0,-14],[39,1296,1,0,0,-12],[445,1302,-1,0,0,-9],
  [41,1465,1,0,0,-14],[306,1482,1,0,13,0],[145,228,-1,0,0,-11],[343,1641,-1,0,-11,0]];
 for(const [i,[x,y,face,visor,dx,dy]] of posts.entries()){
  const u=cycle(8.5+i*.28,1.93*i),v=Math.min(1,Math.max(0,Math.min((u-.13)/.12,(.77-u)/.12)));
  const f=v*v*(3-2*v),stride=v>0&&v<1?Math.sin(tau*v*1.5):0;
  worker(round(x+dx*f),round(y+dy*f),i,face,visor,stride,false);
 }
}
let sfAmbientStop=null;
function sfAmbientMount(map){
 if(sfAmbientStop)sfAmbientStop();
 const c=map.querySelector('canvas'),img=map.querySelector('img'),g=c?.getContext('2d');
 if(!g||!img)return;
 const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 let frame=0,last=-1e3,visible=true,closed=false,observer;
 function dispose(){
  if(closed)return;closed=true;cancelAnimationFrame(frame);observer?.disconnect();
  document.removeEventListener('visibilitychange',resume);reduce?.removeEventListener?.('change',resume);img.removeEventListener('load',resume);
  if(sfAmbientStop===dispose)sfAmbientStop=null;
 }
 function draw(ms){
  frame=0;if(!map.isConnected){dispose();return}
  if(closed||!visible||document.hidden||reduce?.matches)return;
  if(ms-last>=40){sfAmbientFrame(g,img,ms/1000);last=ms}
  frame=requestAnimationFrame(draw);
 }
 function resume(){
  if(!map.isConnected){dispose();return}
  cancelAnimationFrame(frame);frame=0;
  if(closed||!img.complete||!img.naturalWidth)return;
  if(reduce?.matches){g.clearRect(0,0,941,1672);return}
  if(visible&&!document.hidden)frame=requestAnimationFrame(draw);
 }
 sfAmbientStop=dispose;
 if(window.IntersectionObserver){observer=new IntersectionObserver(entries=>{visible=entries[entries.length-1].isIntersecting;resume()});observer.observe(map)}
 img.addEventListener('load',resume);document.addEventListener('visibilitychange',resume);reduce?.addEventListener?.('change',resume);resume();
}

function sfFactory(root=$('content')){
 const rows=sfRows(),counts=Object.fromEntries(SF_STATIONS.map(([k])=>[k,0]));
 for(const j of rows)counts[sfStatus(j)[0]]++;
 if(!root.querySelector('#sfPixelMap')){
  root.innerHTML='<section class="sf-factory sf-pixel" id="sfFactory"><div class="sf-tvhead"><div><b>Factory Live</b><br><small id="sfTVTime"></small></div><button id="sfTVFull" type="button">เต็มจอ</button></div><div class="sf-map" id="sfPixelMap"><img src="./factory-map-p15.webp" alt="ผังโรงงาน SM LAB แบบพิกเซล 2 มิติ"><canvas class="sm-live-motion" width="941" height="1672" aria-hidden="true"></canvas><div class="sf-progress" id="sfProgress" aria-label="ความคืบหน้าของ PO คงเหลือ"></div></div><div class="sf-map-note" id="sfProgressNote"></div><div class="sf-totals" id="sfTVTotals"></div></section>';
  $('sfTVFull').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else if($('sfFactory').requestFullscreen)$('sfFactory').requestFullscreen().catch(()=>showToast('เบราว์เซอร์ไม่รองรับเต็มจอ',true));else showToast('เบราว์เซอร์ไม่รองรับเต็มจอ',true)};
 }
 if(!sfAmbientStop||!$('sfPixelMap').dataset.ambient){sfAmbientMount($('sfPixelMap'));$('sfPixelMap').dataset.ambient='1'}
 cancelAnimationFrame(sfTVFrame);sfFreshness();
 const p=sfProgress(jobs());
 $('sfProgress').innerHTML='<div class="sf-progress-total"><span>PO '+num(p.total)+'</span><b>'+(p.total?'100%':'—')+'</b></div>'+p.stages.map(s=>'<div class="sf-progress-row" title="'+esc(s.label+' ผ่านถึงขั้น '+s.done+' / '+p.total+' PO')+'"><span>'+esc(s.label)+'</span><b>'+(s.percent===null?'—':s.percent+'%')+'</b><span class="sf-progress-track"><span class="sf-progress-fill" style="width:'+(s.percent??0)+'%"></span></span></div>').join('');
 $('sfProgressNote').textContent='PO คงเหลือเดือนก่อน + ถึง '+smMonitorMonth(p.month)+' · ผ่านถึงขั้นตามสถานะล่าสุด (ไม่รวม PO ที่ปิดแล้ว)'+(p.unknown?' · ไม่ทราบสถานะ '+num(p.unknown)+' PO':'')+(p.undated?' · ไม่ระบุวันส่ง '+num(p.undated)+' PO':'')+' · ภาพเคลื่อนไหวจำลอง';
 $('sfTVTotals').innerHTML=SF_STATIONS.map(([k,n])=>'<span>'+esc(n)+' <b>'+num(counts[k])+'</b></span>').join('');
}
// Called from the shared 60-second refresh cycle.
function refreshLiveBoard(){
 if(!['flow','factory3d','dashboard'].includes(view))return false;
 if(!fetching&&!document.querySelector('dialog[open]')&&document.activeElement?.id!=='sfSearch')loadSnapshot();
 return true;
}
// Refresh an overdue board as soon as the operator returns to the tab.
document.addEventListener('visibilitychange',()=>{
 if(!previewMode&&!document.hidden&&session&&snapshot&&snapshotReadAt&&
    Date.now()-Number(snapshotReadAt)>=60000)refreshLiveBoard();
});
