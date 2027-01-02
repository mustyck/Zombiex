'use strict';
/* Hikâye Modu: kamerasız, karakter kendi yürür, zombiler karşıdan gelir.
   Mekân WebGL ile çizilir; silah, ses, zombi resimleri index.html'den gelir. */
const Story=(()=>{
const glc=$('gl');let gl=null,prog,loc={},built=false,meshes=[],sprites=new Map(),mat={};
const HALF=1.5,CEIL=3.2;
const DIR=[[0,-1],[1,0],[0,1],[-1,0]];
/* Zindan: 5 kapı. legs: [yön, uzunluk, yükselme] (yön: 0 ileri, 1 sağ, 3 sol)
   waves: her düz bölümün başında gelen zombiler (0 gezen, 1 koşan, 2 iri, 3 patron) */
const GATES=[
  {name:'GİRİŞ',legs:[[0,12,0],[1,9,0],[0,9,0]],waves:[[0,0],[0,0,1],[0,1,0]]},
  {name:'MERDİVENLER',legs:[[0,9,0],[1,9,0],[0,10,0],[3,9,0]],waves:[[0,1],[0,0,1],[0,2],[1,0,0]]},
  {name:'DEHLİZLER',legs:[[0,10,0],[3,9,0],[0,9,0],[1,10,0]],waves:[[1,0,0],[2,0,1],[0,1,1],[2,0,0]]},
  {name:'KULE YOLU',legs:[[0,11,0],[1,10,0],[0,10,0],[3,11,2.6]],waves:[[0,0,2],[1,1,0],[2,2,0],[3,0]]},
  {name:'TAHT SALONU',legs:[[0,23,0]],waves:[[3]],hall:true},
  /* 2. bölüm: metro istasyonu */
  {name:'İSTASYON GİRİŞİ',legs:[[0,12,0],[3,9,0],[0,9,0]],waves:[[],[],[]]},
  {name:'YÜRÜYEN MERDİVEN',legs:[[0,9,0],[3,9,0],[0,10,0],[1,9,0]],waves:[[],[],[],[]]},
  {name:'AKTARMA KORİDORU',legs:[[0,10,0],[1,9,0],[0,9,0],[3,10,0]],waves:[[],[],[],[]]},
  {name:'ÜST GEÇİT',legs:[[0,11,0],[3,10,0],[0,10,0],[1,9,0]],waves:[[],[],[],[]]},
  {name:'PERON',legs:[[0,23,0]],waves:[[3]],hall:true},
  /* 3. bölüm: istasyondan istasyona raylar; 4. bölüm: vagonlar (aşağıda eklenir) */
  ];
for(const [A,B,last] of [[14,14],[13,16],[16,13],[14,17],[15,18,1]])GATES.push({A,B,last,open:true});
for(const g of GATES.slice(10)){const {A,B}=g;g.legs=lineLegs(A,B,g.last);g.stops=lineStops(A,B);g.make=makeLine;}
for(let i=0;i<4;i++)GATES.push({legs:[[0,24,0]],stops:[2.5,10,16],make:makeWagon});
GATES.push({legs:[[0,8,0],[0,13,3.6],[0,18,0],[1,11,0]],stops:[2.5,22],make:makeExit,open:true,look:39,far:true});
/* 5. bölüm: cadde. sp: zombilerin yanlara yayılması, out: gök görünür, rain: yağmur, drop: yukarıdan atlarlar */
/* 5. bölüm: her kısım bir sonrakine mağaza kapısından ya da sokaktan bağlanır. in: z bundan büyükken kapalı mekân */
GATES.push({legs:[[0,8,0],[0,10,3.6],[0,26,0],[1,20,0],[0,11,0]],stops:[2.5,20,29,46,54],make:makeStreet1,open:true,out:true,rain:true,sp:2.4,in:-15,inFar:-51},
  {legs:[[0,18,0],[0,18,0],[3,18,0],[0,12,0]],stops:[2.5,10,20,27,38],make:makeStreet2,open:true,out:true,rain:true,sp:1.4,drop:17,in:-18},
  {legs:[[0,46,0],[3,10,0],[0,11,0]],stops:[2.5,14,24,34],make:makeStreet3,open:true,out:true,rain:true,sp:2.6,inFar:-53},
  {legs:[[0,16,0],[0,42,0]],stops:[2.5,18,28,38],make:makeStreet4,open:true,out:true,rain:true,sp:2.4,in:-16},
  {legs:[[0,20,0]],stops:[2.5,12],make:makeHospital,open:true,out:true,rain:true,sp:2.4});
/* ---------- 6. bölüm: hastanenin içi (senaryolu, altyazılı) ----------
   ev: s metreye gelince oynayan sahne. satır: [konuşan, yazı, {look,sfx,dark,do}] ; konuşan '' ise anlatım
   fix: duraklardaki zombiler (0,1,2 çeşit, 3 patron, 'don' donmuş, 'tuk' tüküren, 'kol' kolu uzayan) */
const ME='Kahraman';
GATES.push(
 {legs:[[0,14,0],[0,16,0],[1,14,0]],link:true,stops:[15,30],fix:[[0,0,0],[3]],make:makeEmergency,open:true,sp:1.2,amb:[.24,.26,.29],boss:{bi:2,name:'ENFEKTE GÜVENLİK GÖREVLİSİ',hp:900},
  ev:[{s:0,lines:[['','Kahraman hastaneye sığındı. Kapıyı arkasından kapattı.',{look:Math.PI,sfx:'scratch'}]]},
     {s:6,lines:[['TELSİZ','“Acil çıkış… kilitli…”',{look:-1.1,sfx:'radio'}]]},
     {s:24,lines:[['NOT','“Acil çıkışın anahtarı güvenlik odasında.”',{look:1.15,sfx:'reload',do:'heal'}]]},
     {s:38,lines:[[ME,'Anahtar bende. Acil çıkış açıldı.',{sfx:'reload'}]]}]},
 {legs:[[0,36,0]],link:true,stops:[9,23],fix:[[1,'tuk'],[0,'kol',2]],make:makeLab,open:true,sp:1.2,amb:[.2,.27,.23],
  ev:[{s:5,lines:[[ME,'Kafeslerden biri açık!',{sfx:'roar'}]]}]},
 {legs:[[0,22,0],[1,16,0]],link:true,stops:[10,26],fix:[['don','don',0],[0,0,'tuk']],make:makeMorgue,open:true,sp:1.2,amb:[.1,.17,.3],
  ev:[{s:18,lines:[[ME,'Arka kapının önü zombi dolu. Yan çıkıştan gitmeliyim.',{sfx:'groan'}]]}]},
 {legs:[[0,18,0],[0,14,0],[0,14,0]],link:true,stops:[8,30],fix:[[0,2,0],[2,'tuk','kol',0]],make:makeAdmin,open:true,sp:1.1,amb:[.25,.24,.22],
  ev:[{s:18,lines:[['KAMERA','“Personel çıkışı” açık görünüyor.',{look:1.35,sfx:'radio'}]]}]},
 {legs:[[0,34,0]],stops:[6,18],fix:[[0,1,0,0],[3]],make:makeGarden,open:true,out:true,rain:true,sp:2.2,boss:{bi:3,name:'BAHÇE CANAVARI',hp:2600},
  ev:[{s:28,lines:[[ME,'Helikopter! Ordu gelmiş, onlara ulaşmalıyım.',{sfx:'heli'}]]},
     {s:33.4,lines:[['','Arkanda dev bir gölge…',{look:Math.PI,do:'giant',sfx:'roar'}],[ME,'KOŞ!',{do:'run',sfx:'breath'}]]}]});
/* ---------- 7. bölüm: kaçış. Tek parça şehir: aşamalar arasında yükleme ve duvar yok.
   parts: aşamaların başladığı metre (kayıt noktası) */
GATES.push({legs:[[0,40,0],[1,30,0],[2,24,0],[1,40,0],[0,36,0],[0,36,0]],make:makeEscape,open:true,out:true,rain:true,sp:2,heli:true,
  parts:[0,40,70,94,170],stops:[5,22,44,57,73,85,101,117,137,153,173,188],
  fix:[[0,0,0,1],[0,1,0,0,2],[0,0,'tuk',1],[0,2,'kol',0],[1,0,1],[0,'tuk',0,2],[0,0,1,'kol',0],[2,'tuk',1,0,0],[0,1,'kol',0],[2,0,'tuk',1,0],[0,0,1,2,'tuk','kol'],[3]],
  boss:{bi:4,name:'DEV ZOMBİ',hp:4500},
  ev:[{s:138,lines:[[ME,'Helikopter sesi! Çıkış yolu orada.',{sfx:'heli'}]]}]});
const OUTRO=['Helikopter yükselirken şehir alevler içinde kaldı.','Tünel, raylar, hastane… hepsi artık geride.','Kahraman hayatta kaldı.','Ama salgın henüz bitmedi.','SON'],FLY=11,STEP=3.2;
/* yan yatmış otobüs */
function busDown(x,z,len){box('car3',x-1.4,x+1.4,0,2.2,z-len,z);for(let w=z-.6;w-1.2>z-len;w-=1.6)card('glass',[x-.9,2.22,w],[x+.9,2.22,w],[x+.9,2.22,w-1.1],[x-.9,2.22,w-1.1]);
  for(const zz of [z-1,z-len+1]){box('tire',x+1.4,x+1.65,.05,.95,zz-.45,zz+.45);box('tire',x+1.4,x+1.65,1.25,2.15,zz-.45,zz+.45);}fires.push([x,2.2,z-1],[x-.5,1.6,z+.1]);torches.push([x,2.8,z+.8]);}
/* yan duran helikopter: burnu solda (batı), kuyruğu sağda */
function chopper(x,z){const B=(m,a,b,y0,y1,d)=>box(m,x+a,x+b,y0,y1,z-d,z+d);
  B('army',-1.7,1.3,.75,2.45,1);B('army',-2.5,-1.7,.75,1.6,.85);B('glass',-2.4,-1.7,1.6,2.35,.86);B('glass',-1.4,-.5,1.45,2.1,1.02);B('iron',-.2,.9,.85,2.1,1.01);
  B('army',1.3,4.6,1.7,2.2,.28);B('army',4.3,4.9,1.7,3.5,.1);B('army',3.6,4.5,1.8,1.92,.7);B('iron',-.12,.12,2.45,3.05,.12);
  for(const d of [-1,1]){box('iron',x-2,x+1.6,.05,.18,z+d-.07,z+d+.07);for(const e of [-1.2,.8])box('iron',x+e-.06,x+e+.06,.18,.8,z+d-.06,z+d+.06);}
  B('redlamp',4.45,4.75,3.5,3.75,.12);card('lamp',[x-2.52,.95,z+.3],[x-2.52,.95,z-.3],[x-2.52,1.25,z-.3],[x-2.52,1.25,z+.3]);
  torches.push([x-3,3,z+2.5],[x+2.5,3,z+2.5],[x,3.6,z+1]);}
function makeEscape(){const rects=[[-7,7,-56,5],[-24,-7,-43,-37],[7,38,-43,-37],[28,32,-37,-14],[22,78,-21,-11],[65,75,-11,8],[63,77,-104,-21]];
  city(rects,[[0,-1,-104,63,77]]);up('asphalt',50,90,-135,-104,0,3);area(63,77,-118,-104);
  /* 1) cadde: terk edilmiş arabalar, devrilmiş otobüs */
  for(let z=-2;z>-36;z-=4)card('yellow',[-.08,.012,z],[.08,.012,z],[.08,.012,z-2],[-.08,.012,z-2]);
  car(-4,-8,1,{boom:true});car(3.8,-14,2);busDown(-4.6,-18,7);car(4.4,-26,0,{boom:true});car(-3.6,-31,3,{flip:true});floorMess(-6.5,6.5,-36,0,40,51);
  for(const [x,z,k] of [[-5.6,-5,-1],[5.6,-21,1],[-5.6,-35,-1]])streetLamp(x,z,k);blockX(-7,7,-52);
  /* 2) kavşaktan sağa: dar, karanlık sokak */
  blockZ(-17,-43,-37);blockZ(35.5,-43,-37);streetSign('signE1',4.5,-43.5,0);floorMess(8,30,-42.5,-37.5,14,57);torches.push([2,3,-40],[14,3,-38],[25,3,-42]);
  box('army',12,13.2,0,1.05,-37.9,-37.1);box('army',21,22.4,0,1.05,-42.9,-42.1);
  /* 3) ara sokak */
  streetSign('signE2',33,-37.8,1);for(const [x,z] of [[28.5,-31],[31.5,-23]]){box('army',x-.35,x+.35,0,1.05,z-.7,z+.7);torches.push([x,2.6,z]);card('lamp',[x-.15,2.9,z],[x+.15,2.9,z],[x+.15,3.05,z],[x-.15,3.05,z]);}
  floorMess(28.5,31.5,-36,-22,10,63);torches.push([30,3,-16]);
  /* 4) ikinci cadde ve sola dönüş */
  blockZ(24,-21,-11);blockZ(76.5,-21,-11);blockX(65,75,4);car(39,-12.6,0,{boom:true,x:true});car(47,-19.4,3,{x:true});car(56,-12.4,2,{boom:true,x:true,flip:true});car(62,-19.4,1,{x:true,flip:true});
  for(const [x,z,k] of [[36,-20,-1],[52,-12,1],[66,-20,-1]])streetLamp(x,z,k);streetSign('signE3',74,-18.5,1);floorMess(34,72,-20,-12,26,71);
  car(66,-32,2,{boom:true});car(74,-40,0);busDown(65.6,-44,8);car(74,-52,3,{boom:true});
  for(const [x,z,k] of [[64.4,-28,-1],[75.6,-46,1],[64.4,-62,-1],[75.6,-78,1]])streetLamp(x,z,k);
  /* 5) son cadde: sonda helikopter */
  for(let z=-22;z>-84;z-=4)card('yellow',[69.92,.012,z],[70.08,.012,z],[70.08,.012,z-2],[69.92,.012,z-2]);
  streetSign('signE4',65,-56,0);car(65.5,-68,1,{boom:true});car(74.5,-72,2,{boom:true,flip:true});floorMess(64,76,-86,-24,36,83);{const keep=buf;buf={};chopper(70,-95);heliMesh=toMeshes(buf);buf=keep;} /* ayrı ağ: havalanınca çizilmez */
  skyline(rects);door=null;}
/* sokakların arkasındaki binalar: yukarıdan bakınca şehir görünsün */
function skyline(rects){up('asphalt',-70,150,-170,70,-.06,6);
  for(let x=-56,i=0;x<132;x+=10,i++)for(let z=-150,j=0;z<44;z+=10,j++){const w=6+hash(i,j)*2.4,d=6+hash(j,i+3)*2.4,x0=x+1,z0=z+1,x1=x0+w,z1=z0+d;
    if(rects.some(r=>x0<r[1]+1.5&&x1>r[0]-1.5&&z0<r[3]+1.5&&z1>r[2]-1.5)||x1>52&&x0<88&&z0<-96)continue;const h=5+hash(i+7,j+1)*8;
    wl('brick',x0,z1,x1,z1,0,h,3);wl('brick',x1,z0,x0,z0,0,h,3);wl('brick',x0,z0,x0,z1,0,h,3);wl('brick',x1,z1,x1,z0,0,h,3);up('conc',x0,x1,z0,z1,h,3);
    for(let k=0;k<3;k++){const u=x0+.6+hash(i*3+k,j)*(w-1.8),y=1+hash(j*5+k,i)*(h-2.4);card('windowlit',[u,y,z1+.04],[u+.9,y,z1+.04],[u+.9,y+1.2,z1+.04],[u,y+1.2,z1+.04]);}
    if(hash(i*11,j*7)>.72)for(let k=0;k<5;k++)fires.push([x0+w*(.2+k*.15),h+.6+hash(k,i)*.8,z0+d*(.3+hash(k,j)*.4)]);}}
/* binip havalanınca: şehrin üstünden uçuş, sonra karanlık ekran ve son yazısı */
function board(){S.fly=0;S.said=-1;S.z=[];S.items=[];S.shots=[];lock=null;loose();$('hud').hidden=true;SFX.heli();setTimeout(()=>{if(S&&S.fly!=null)SFX.heli();},3200);}
function say(t){if(!prefs.sound||!window.speechSynthesis)return;try{const u=new SpeechSynthesisUtterance(t);u.lang='tr-TR';u.rate=.9;speechSynthesis.speak(u);}catch(e){}}
function flyStep(dt){S.fly+=dt;const i=Math.min(OUTRO.length-1,Math.floor((S.fly-FLY-.6)/STEP));if(i>S.said){S.said=i;say(OUTRO[i]);}}
function outroDraw(W,H){const t=S.fly,black=t<1.4?Math.max(0,1-Math.abs(t-.8)/.6):clamp((t-FLY+1.4)/1.4,0,1);if(t<.8){c.fillStyle=`rgba(0,0,0,${t/.8})`;c.fillRect(0,0,W,H);return;}
  c.fillStyle=`rgba(0,0,0,${black})`;c.fillRect(0,0,W,H);if(t<FLY)return;c.textAlign='center';
  for(let i=0;i<=S.said;i++){const last=i===OUTRO.length-1;c.globalAlpha=clamp((t-FLY-.6-i*STEP)/.8,0,1);c.fillStyle=last?'#ffd21f':'#fff';c.font=(last?'900 44px':'italic 600 16px')+' system-ui';
    const words=OUTRO[i].split(' '),rows=[''];for(const w of words){const a=rows[rows.length-1]?rows[rows.length-1]+' '+w:w;if(c.measureText(a).width>W-40&&rows[rows.length-1])rows.push(w);else rows[rows.length-1]=a;}
    rows.forEach((r,k)=>c.fillText(r,W/2,H*.2+i*H*.12+k*22+(last?26:0)));}
  c.globalAlpha=1;if(t>FLY+.6+STEP*OUTRO.length){c.fillStyle='rgba(255,255,255,.6)';c.font='700 14px system-ui';c.fillText('dokun: devam et',W/2,H-26);}}
const SFX={bang:()=>{burst(.35,260,1);tone(90,40,.35,.5,'sine')},scratch:()=>{for(let i=0;i<5;i++)setTimeout(()=>burst(.16,3200,.18,'highpass'),i*230)},
  breath:()=>{for(let i=0;i<3;i++)setTimeout(()=>burst(.28,800,.22),i*520)},radio:()=>{burst(1.1,2600,.22,'highpass');setTimeout(()=>tone(900,880,.12,.15,'square'),200)},
  wind:()=>burst(1.6,420,.35),reload:()=>SND.reload(),groan:()=>voice('inle',true),roar:()=>voice('kukre',true),
  heli:()=>{for(let i=0;i<24;i++)setTimeout(()=>burst(.07,190,.25+i*.02),i*115)}};
/* ---------- sahne oynatıcı ---------- */
function line(){const C=S.cine,l=C.lines[C.i];C.t=0;C.o=l[2]||{};C.who=l[0];C.text=l[1];C.dur=2.2+l[1].length*.055;
  if(C.o.sfx)SFX[C.o.sfx]();
  if(C.o.do==='heal'){S.hp=100;floats.push({x:innerWidth/2,y:innerHeight*.45,s:'CAN YENİLENDİ',c:'#8ee03c',t:1.6});}
  if(C.o.do==='giant')giant();}
function play(lines){S.cine={lines,i:0};S.shots=[];lock=null;$('hud').classList.add('cine');line();}
function nextLine(){const C=S.cine;if(!C)return;if(++C.i<C.lines.length)line();else endCine();}
function endCine(){S.cine=null;$('hud').classList.remove('cine');}
/* ekrana dokununca sahne ilerler; sağ üstteki ATLA bütün sahneyi geçer */
function tap(x,y){if(on&&S&&S.fly!=null&&!S.over){if(!S.paused&&S.fly>FLY+.6+STEP*OUTRO.length)end(true);return true;}
  if(!on||!S||!S.cine||S.paused)return false;const C=S.cine;
  if(x>innerWidth-110&&y<innerHeight*.17){for(const l of C.lines.slice(C.i+1))if(l[2]&&(l[2].do==='heal'))S.hp=100;endCine();}else if(C.t>.35)nextLine();return true;}
function cineDraw(W,H){const C=S.cine,o=C.o;
  if(o.dark){c.fillStyle='rgba(0,0,0,.9)';c.fillRect(0,0,W,H);}
  if(o.do==='run'){shake=.5;}
  c.fillStyle='#000';c.fillRect(0,0,W,H*.1);c.fillRect(0,H*.84,W,H*.16);
  c.textAlign='center';c.font='700 13px system-ui';c.fillStyle='rgba(255,255,255,.75)';c.fillText('ATLA ⏭',W-48,H*.1+24);c.fillText('dokun: ilerle',W/2,H-14);
  c.font=(C.who?'600 ':'italic 600 ')+'17px system-ui';const words=C.text.split(' '),rows=[''];
  for(const w of words){const t=rows[rows.length-1]?rows[rows.length-1]+' '+w:w;if(c.measureText(t).width>W-40&&rows[rows.length-1])rows.push(w);else rows[rows.length-1]=t;}
  const h=rows.length*24+(C.who?22:0)+18,y=H*.84-h-8;c.fillStyle='rgba(0,0,0,.72)';c.fillRect(10,y,W-20,h);let ty=y+24;
  if(C.who){c.font='900 13px system-ui';c.fillStyle='#ffd21f';c.fillText(C.who.toUpperCase(),W/2,ty-4);ty+=22;c.font='600 17px system-ui';}
  c.fillStyle='#fff';for(const r of rows){c.fillText(r,W/2,ty);ty+=24;}}

/* ---------- hastane mekânları ---------- */
/* dikdörtgenlerden iç mekân: zemin, tavan, duvarlar kendiliğinden */
function ward(rects,holes,H){const uniq=k=>[...new Set(rects.flatMap(r=>[r[k],r[k+1]]))].sort((a,b)=>a-b),X=uniq(0),Z=uniq(2),has=(x,z)=>rects.some(r=>x>r[0]&&x<r[1]&&z>r[2]&&z<r[3]),E={};
  for(const r of rects)area(...r);
  for(let i=0;i+1<X.length;i++)for(let j=0;j+1<Z.length;j++){const x0=X[i],x1=X[i+1],z0=Z[j],z1=Z[j+1],mx=(x0+x1)/2,mz=(z0+z1)/2;if(!has(mx,mz))continue;
    up('wfloor',x0,x1,z0,z1,0,1.6);dn('wceil',x0,x1,z0,z1,H,1.6);const add=(nx,nz,at,a,b)=>{const k=nx+','+nz+','+at;(E[k]||(E[k]=[])).push([a,b]);};
    if(!has(X[i]-.1,mz))add(-1,0,x0,z0,z1);if(!has(x1+.1,mz))add(1,0,x1,z0,z1);if(!has(mx,z0-.1))add(0,-1,z0,x0,x1);if(!has(mx,z1+.1))add(0,1,z1,x0,x1);}
  for(const k in E){const [nx,nz,at]=k.split(',').map(Number);let runs=E[k];
    for(const [hx,hz,ha,h0,h1] of holes||[])if(hx===nx&&hz===nz&&ha===at)runs=runs.flatMap(([a,b])=>[[a,Math.min(b,h0)],[Math.max(a,h1),b]]).filter(([a,b])=>b-a>.05);
    for(const [a,b] of runs){if(nz===-1)wl('wwall',a,at,b,at,0,H);else if(nz===1)wl('wwall',b,at,a,at,0,H);else if(nx===-1)wl('wwall',at,b,at,a,0,H);else wl('wwall',at,a,at,b,0,H);}}}
/* yaw yönünde yürüyene bakan levha: yaw 0 kuzey, 1 doğu, 3 batı */
function plate(m,x,z,yaw,w,y0,y1){const [rx,rz]=DIR[(yaw+1)%4],P=(u,y)=>[x+rx*u,y,z+rz*u];card(m,P(-w/2,y0),P(w/2,y0),P(w/2,y1),P(-w/2,y1));}
/* kuzeye yürürken geçilen açık kapı (kx: kapı ekseni) */
function gateway(kx,z,x0,x1,H,sign){wl('wwall',x0,z,kx-1,z,0,H);wl('wwall',kx+1,z,x1,z,0,H);wl('wwall',kx-1,z,kx+1,z,2.5,H);for(const d of [-1,1])box('steel',kx+d-.07,kx+d+.07,0,2.5,z-.08,z+.08);if(sign)plate(sign,kx,z+.09,0,1.8,2.55,3.2);}
function floorMess(x0,x1,z0,z1,n,seed){for(let i=0;i<n;i++){const x=x0+hash(i,seed)*(x1-x0),z=z0+hash(i,seed+3)*(z1-z0),w=.18+hash(i,seed+5)*.34,y=.012+i*.0003;
    card('blood',[x-w,y,z+w],[x+w,y,z+w],[x+w,y,z-w],[x-w,y,z-w]);}}
/* yerde yatan görevli */
function body(x,z){S.props.push({t:0,id:22,x,z,h:1.8,lie:true,tint:[.85,.8,.8]});}
function bed(x,z,tip){if(tip){box('steel',x-.3,x+.3,0,.9,z-1,z-.9);box('wdoor',x-.28,x+.28,0,.75,z-.9,z+.9);return;}box('steel',x-.45,x+.45,.55,.65,z-1,z+1);box('wdoor',x-.4,x+.4,.65,.78,z-.95,z+.95);for(const a of [-.4,.4])for(const b of [-.9,.9])box('steel',x+a-.03,x+a+.03,0,.55,z+b-.03,z+b+.03);}
function chair(x,z){box('steel',x-.35,x+.35,.12,.22,z-.3,z+.3);box('seat',x-.35,x+.35,.22,.75,z+.2,z+.3);for(const d of [-.42,.36])box('tire',x+d,x+d+.06,0,.5,z-.28,z+.22);}
function lampsAt(x,z0,z1,H){for(let z=z1-2;z>z0+1;z-=4.5){card('lamp',[x-.16,H-.02,z+.7],[x+.16,H-.02,z+.7],[x+.16,H-.02,z-.7],[x-.16,H-.02,z-.7]);torches.push([x,H-.5,z]);}}

function makeEmergency(){const H=3.6;ward([[-7,7,-16,3],[-2.5,2.5,-32,-16],[-2.5,11,-32,-27],[1,8,-27,-20]],[[0,1,-27,3,6.6],[1,0,11,-32,-27]],H);
  gateway(0,3,-7,7,H);box('glass',-.98,.98,0,2.5,3,3.05);plate('sign7',0,2.9,2,2,2.6,3.5);
  box('car1',-5,-2.6,0,1.05,-7.6,-6.9);box('conc',-5.1,-2.5,1.05,1.12,-7.7,-6.8);body(-3.4,-9.2);floorMess(-4.6,-2,-10,-8.4,6,7);
  chair(3,-4);chair(-2.2,-12);floorMess(-6,6,-15,0,26,3);gateway(0,-16,-7,7,H,'sign16');
  bed(-1.8,-19.5);bed(1.6,-23,true);bed(-1.8,-26,true);floorMess(-2,2,-31,-17,18,11);
  /* eczane: sağda açık kapılı oda */
  shelves([4,6.6],-26.6,-21);plate('sign17',4.8,-26.94,0,2.6,2.6,3.4);plate('sign17',7.9,-23.5,1,2.6,2.2,3);
  plate('sign18',8.5,-31.93,0,1.8,2.5,3.2);box('steel',7.8,9.2,0,2.4,-32,-31.92);plate('sign25',10.94,-30,1,1.8,2.55,3.2);
  lampsAt(0,-16,3,H);lampsAt(-4,-16,3,H);lampsAt(4,-16,3,H);lampsAt(0,-32,-16,H);lampsAt(4.5,-27,-19,H);for(const x of [5,9]){torches.push([x,3,-29.5]);card('lamp',[x-.6,H-.02,-29.35],[x+.6,H-.02,-29.35],[x+.6,H-.02,-29.65],[x-.6,H-.02,-29.65]);}door=null;}
function cage(x,z,open,art){const w=.8,d=.9;for(let u=-d;u<=d+.01;u+=.3)for(const xx of x<0?[x+w]:[x-w]){if(open&&Math.abs(u)<.5)continue;box('steel',xx-.02,xx+.02,0,2.4,z+u-.02,z+u+.02);}
  for(const zz of [z-d,z+d])for(let u=-w;u<=w+.01;u+=.4)box('steel',x+u-.02,x+u+.02,0,2.4,zz-.02,zz+.02);box('iron',x-w,x+w,2.4,2.5,z-d,z+d);
  if(!open)S.props.push({t:art%3,id:art,x,z,h:1.75,tint:[.8,1.15,.75]});}
function makeLab(){const H=3.6;ward([[-4,4,-33,3]],[[0,1,3,-4,4],[0,-1,-33,-4,4]],H);gateway(0,3,-4.5,4.5,H);
  for(let z=-6,n=0;z>-34;z-=4,n++){cage(-3.1,z,false,n*3+1);cage(3.1,z-1,n===3,n*5+2);}
  for(const z of [-2,-15.5,-27]){box('steel',-3.9,-3,.8,.9,z-1,z+1);box('car1',-3.6,-3.4,.9,1.25,z-.4,z-.2);box('army',-3.5,-3.35,.9,1.15,z+.2,z+.4);}
  floorMess(-2.5,2.5,-34,0,22,23);plate('sign19',0,-32.93,0,1.8,2.55,3.2);lampsAt(0,-33,3,H);lampsAt(-2.4,-33,3,H);door=null;}
function makeMorgue(){const H=3.4;ward([[-3,3,-30,3],[-3,13,-25,-19]],[[0,1,3,-3,3],[0,-1,-30,-1.2,1.2],[1,0,13,-25,-19]],H);gateway(0,3,-4.5,4.5,H);
  /* çekmeceli soğutucu dolaplar */
  for(let z=-1;z>-18;z-=1.15)for(let y=.15;y<2.4;y+=.75){box('steel',2.72,3,y,y+.68,z-1.05,z);box('iron',2.69,2.72,y+.3,y+.36,z-.7,z-.35);}
  /* soğuk hava deposu: aralık kapı ve buz */
  box('iron',-3,-2.86,0,2.7,-11,-9.6);box('wdoor',-2.9,-1.9,0,2.6,-7.9,-7.75);plate('sign20',-2.85,-9,3,1.8,2.7,3.3);card('ice',[-2.99,0,-7.9],[-2.99,0,-9.6],[-2.99,2.6,-9.6],[-2.99,2.6,-7.9]);
  for(const z of [-5,-13]){box('steel',-2,-1.1,.75,.85,z-.9,z+.9);box('paper',-1.9,-1.2,.85,1.05,z-.8,z+.8);for(const a of [-1.9,-1.25])box('steel',a,a+.05,0,.75,z-.05,z+.05);}
  /* arka kapı: dışarıda sürü */
  area(-5,5,-36,-30);up('asphalt',-5,5,-36,-30,0,3);wl('brick',-5,-36,5,-36,0,5,3);wl('wwall',-3,-30,-1.2,-30,0,H);for(const d of [-1.2,1.2])box('steel',d-.08,d+.08,0,2.6,-30.1,-29.9);wl('wwall',-1.2,-30,1.2,-30,2.6,H);plate('sign1',0,-29.9,0,1.6,2.65,3.25);
  for(let i=0;i<11;i++)S.props.push({t:i%3,id:i*7+3,x:-2.6+hash(i,1)*5.2,z:-31-hash(i,2)*3.6,h:1.75,tint:[.6,.7,.9],sway:1});
  torches.push([0,2.6,-33]);
  plate('sign21',2.95,-22,1,2.2,2.5,3.2);plate('sign21',1.4,-24.95,0,2,2.2,2.9);floorMess(-2,2,-28,0,16,31);
  lampsAt(0,-30,3,H);for(const x of [5,10]){torches.push([x,2.9,-22]);card('lamp',[x-.6,H-.02,-21.85],[x+.6,H-.02,-21.85],[x+.6,H-.02,-22.15],[x-.6,H-.02,-22.15]);}
  plate('sign22',12.94,-22,1,2,2.55,3.2);door=null;}
function makeAdmin(){const H=3.4;ward([[-2.5,2.5,-43,3],[2.5,8,-23,-13]],[[1,0,2.5,-23,-13],[-1,0,2.5,-23,-13],[0,1,3,-2.5,2.5],[0,-1,-43,-2.5,2.5]],H);gateway(0,3,-4.5,4.5,H);
  for(let z=-4,n=0;z>-42;z-=6,n++){for(const s of [-1,1]){if(s>0&&z<=-12&&z>=-24)continue;const x=s*2.46;box('steel',x-.05,x+.05,0,2.35,z-.75,z+.75);box('wdoor',x-.07,x+.07,0,2.25,z-.65,z+.65);card('glass',[x-s*.09,1.3,z-.4],[x-s*.09,1.3,z+.4],[x-s*.09,1.9,z+.4],[x-s*.09,1.9,z-.4]);}}
  /* güvenlik merkezi: ekran duvarı */
  for(let z=-22.4,i=0;z<-15;z+=2.2,i++)for(const y of [.95,2.05])card('screen'+(i+(y>1?2:0))%4,[7.95,y,z],[7.95,y,z+2],[7.95,y+1,z+2],[7.95,y+1,z]);
  box('car1',5.9,6.9,0,.85,-21.5,-14.5);box('steel',5,5.6,0,.5,-18.4,-17.6);plate('sign23',2.45,-12.6,1,1.8,2.45,3.05);torches.push([5.5,2.6,-18],[7,2,-15]);
  floorMess(-2,2,-40,0,26,41);plate('sign24',0,-42.93,0,1.8,2.55,3.2);lampsAt(0,-43,3,H);door=null;}
function makeGarden(){area(-9,9,-48,3);ground('pave',-9,9,-48,3);up('asphalt',-1.6,1.6,-48,3,.008,3);
  const fence=(x0,z0,x1,z1)=>{for(let i=0,n=Math.ceil(Math.hypot(x1-x0,z1-z0)/2.4);i<n;i++){const a=i/n,b=(i+1)/n,P=(k,y)=>[x0+(x1-x0)*k,y,z0+(z1-z0)*k];card('fence',P(a,0),P(b,0),P(b,2.2),P(a,2.2));}};
  fence(-9,3,-9,-34);fence(9,-34,9,3);fence(-9,-34,-1.3,-34);fence(1.3,-34,9,-34);for(const x of [-1.3,1.3])box('steel',x-.09,x+.09,0,2.5,-34.1,-33.9);plate('sign1',0,-34,0,1.8,2.5,3.2);
  /* arkada hastane */
  hospital(3,11,-1);ambulance(-5.5,-9);ambulance(5.6,-22);
  for(const [x,z] of [[5,-7],[-4.2,-17],[-6,-28],[6.4,-31]]){box('army',x-.9,x+.9,0,.9,z-.55,z+.55);box('iron',x-.95,x+.95,.9,1,z-.6,z+.6);}
  for(const [x,z,k] of [[-7.5,-5,-1],[7.5,-16,1],[-7.5,-27,-1]])streetLamp(x,z,k);fires.push([-6,1.3,-17],[6,1,-31]);
  /* yan kapının ötesi: şehir */
  for(let i=0;i<7;i++){const x=-14+i*4,h=6+hash(i,2)*7;wl('brick',x,-48,x+4,-48,0,h,3);for(let y=1;y<h-1;y+=2.4)card(hash(i,y)>.6?'windowlit':'glass',[x+1,y,-47.95],[x+2.4,y,-47.95],[x+2.4,y+1.3,-47.95],[x+1,y+1.3,-47.95]);}
  fires.push([-3,.8,-45],[5,.6,-42]);door=null;}
function hospitalMaterials(flat){const M=c=>({c,n:flat});mat.blood=M(panel(128,128,g=>{g.fillStyle='#4e0608';for(let i=0;i<22;i++){const a=hash(i,1)*TAU,d=i<6?hash(i,2)*18:22+hash(i,2)*36,r=i<6?20+hash(i,3)*14:2+hash(i,4)*7;g.beginPath();g.arc(64+Math.cos(a)*d,64+Math.sin(a)*d,r,0,TAU);g.fill();}}));mat.paper=M(flatColor(190,186,172));mat.ice=M(flatColor(140,190,225));
  const plateM=(bg,a,b)=>M(sign(bg,g=>{g.font='900 34px system-ui';if(b){g.fillText(a,128,48);g.fillText(b,128,92);}else g.fillText(a,128,66);}));
  mat.sign16=plateM('#8a1c1c','ACİL SERVİS');mat.sign17=plateM('#17733a','ECZANE','✚');mat.sign18=plateM('#2a2d33','GÜVENLİK','ODASI');mat.sign19=plateM('#2a2d33','SERVİS','KAPISI');
  mat.sign20=plateM('#143c8c','SOĞUK HAVA','DEPOSU');mat.sign21=plateM('#17733a','YAN ÇIKIŞ','➜');mat.sign22=plateM('#143c8c','İDARİ','BÖLÜM');mat.sign23=plateM('#143c8c','GÜVENLİK','MERKEZİ');mat.sign24=plateM('#17733a','PERSONEL','ÇIKIŞI');mat.signE1=plateM('#143c8c','MERKEZ','➜');mat.signE2=plateM('#2a2d33','ARA SOKAK','➜');mat.signE3=plateM('#17733a','⬅ ŞEHİR','ÇIKIŞI');mat.signE4=plateM('#17733a','ŞEHİR ÇIKIŞI','⬆');mat.sign25=plateM('#8a1c1c','ACİL','ÇIKIŞ');
  ['ANA GİRİŞ','ARKA BAHÇE','KORİDOR 4','PERSONEL ÇIKIŞI'].forEach((t,k)=>mat['screen'+k]=M(panel(256,128,g=>{g.fillStyle=k===3?'#1d3a24':'#16242c';g.fillRect(0,0,256,128);
    g.strokeStyle='#3c5560';g.lineWidth=5;g.strokeRect(3,3,250,122);if(k<3)for(let i=0;i<14;i++){const x=20+hash(i,k)*215,y=45+hash(i,k+4)*45;g.fillStyle='#8fae9a';g.beginPath();g.arc(x,y,7,0,TAU);g.fill();g.fillRect(x-7,y+7,14,26);}
    else{g.strokeStyle='#8ee03c';g.lineWidth=6;g.strokeRect(95,38,60,80);}g.fillStyle='#fff';g.font='800 20px system-ui';g.fillText(t,10,28);})));}
for(const g of GATES)if(g.stops)g.waves=g.stops.map(()=>[]);
const PART=5,CHAPTERS=['TÜNEL','METRO','RAYLAR','VAGON','CADDE','HASTANE','KAÇIŞ'],chapter=()=>gate/PART|0,isMetro=()=>chapter()===1,isRail=()=>chapter()>=2;
/* büyük salon: koridorun bittiği yer, genişlik, derinlik, tavan */
const HALL={from:7,half:7,depth:16,h:6};
let LEGS=[],STOPS=[],gate=0;
const legs=[],cells=[],torches=[],fires=[];let END=0;
/* kapı ilerledikçe dalgalar büyür; patronlar (3) yalnız son kapının son dalgasındadır */
function crowd(count){GATES.forEach((g,i0)=>{if(g.fix){g.waves=g.fix.map(w=>w.slice());return;}const n=i0%PART+(i0/PART|0),size=w=>Math.round((5+n*1.5+w*.5)*count),
    mix=(len,w)=>Array.from({length:len},(_,i)=>(i+w)%4===2?1:(i+w+n)%6===4?2:0);
  g.waves=g.stops?g.stops.map((_,w)=>mix(size(Math.min(w,3)),w)):g.hall?[mix(Math.round(12*count),0)]:g.legs.map((_,w)=>mix(size(w),w)).slice(0,g.base);
  /* oyunun sonunda tek patron */
  if(i0===24)g.waves[g.waves.length-1].push(3);});}
for(const g of GATES)g.base=g.waves.length;
const BOSS_HP=[700,1000,1500,2100,3600],LANES=[0,-.85,.85,-.45,.45];
/* durulan yerler hep düz bölümün başı: köşeye yakın durulursa karakter yarım dönük kalır */
function setGate(n){gate=n;const G5=GATES[n];LEGS=G5.legs;legs.length=0;
  let x=0,z=0,y=0,s=0;for(const [d,len,rise] of LEGS){const [dx,dz]=DIR[d];legs.push({x,z,y,s,dx,dz,len,rise});
    x+=dx*len;z+=dz*len;y+=rise;s+=len;}END=s;
  STOPS=G5.stops?G5.stops.map((v,i)=>({s:v,z:G5.waves[i]})):G5.hall?[{s:HALL.from+1.5,z:G5.waves[0]}]:G5.waves.map((w,i)=>({s:i?legs[i].s:2.5,z:w}));}
const legAt=s=>legs.find(l=>s<l.s+l.len)||legs[legs.length-1];
function height(l,u){return l.y+l.rise*clamp((u-HALF)/(l.len-2*HALF),0,1);}
/* yol üzerindeki s metre ve yana kayma -> dünya noktası */
function point(s,off){const l=legAt(s),u=s-l.s;return[l.x+l.dx*u-l.dz*(off||0),height(l,u),l.z+l.dz*u+l.dx*(off||0)];}
const inside=(x,z)=>cells.some(c=>x>=c[0]&&x<=c[1]&&z>=c[2]&&z<=c[3]);
function canSee(a,b){for(let i=1;i<24;i++){const k=i/24;if(!inside(a[0]+(b[0]-a[0])*k,a[2]+(b[2]-a[2])*k))return false;}return true;}

/* ---------- dokular (yükseklik haritasından kabartma ile) ---------- */
function hash(x,y){const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n);}
function vnoise(x,y,p){const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi,h=(i,j)=>hash(((i%p)+p)%p,((j%p)+p)%p),
  ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy);return(h(xi,yi)*(1-ux)+h(xi+1,yi)*ux)*(1-uy)+(h(xi,yi+1)*(1-ux)+h(xi+1,yi+1)*ux)*uy;}
const fbm=(u,v,f)=>vnoise(u*f,v*f,f)*.55+vnoise(u*f*2,v*f*2,f*2)*.28+vnoise(u*f*4,v*f*4,f*4)*.17;
function texture(src,opt){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const w=opt&&opt.clamp?gl.CLAMP_TO_EDGE:gl.REPEAT;gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,w);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,w);return t;}
function canvasOf(S,data){const k=document.createElement('canvas');k.width=k.height=S;k.getContext('2d').putImageData(new ImageData(data,S,S),0,0);return k;}
function makeMaterial(fn,bump){const S=256,col=new Uint8ClampedArray(S*S*4),nor=new Uint8ClampedArray(S*S*4),hs=new Float32Array(S*S);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x,o=fn(x/S,y/S);hs[i]=o[3];col.set([o[0],o[1],o[2],255],i*4);}
  const H=(x,y)=>hs[((y+S)%S)*S+((x+S)%S)];
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){let nx=(H(x-1,y)-H(x+1,y))*bump,ny=(H(x,y-1)-H(x,y+1))*bump,nz=1;const n=Math.hypot(nx,ny,nz);
    nor.set([128+127*nx/n,128+127*ny/n,128+127*nz/n,255],(y*S+x)*4);}
  return{c:texture(canvasOf(S,col)),n:texture(canvasOf(S,nor))};}
/* taş örgü: rows sıra, her sırada cols blok, sıralar kaydırmalı */
function blocks(rows,cols,base,mortar){return(u,v)=>{const wob=(fbm(u,v,8)-.5)*.035,vv=v*rows+wob*rows*.6,r=Math.floor(vv),rr=((r%rows)+rows)%rows,
  uu=u*cols+hash(rr,3)*.8+(rr%2)*.5+wob*cols,cc=((Math.floor(uu)%cols)+cols)%cols,fu=uu-Math.floor(uu),fv=vv-r,
  edge=Math.min(Math.min(fu,1-fu)/cols,Math.min(fv,1-fv)/rows),gap=clamp((edge-.006)/.022,0,1),
  grain=fbm(u,v,32),big=fbm(u,v,6),tone=.72+hash(cc+rr*13,7)*.5+(grain-.5)*.55+(big-.5)*.45,
  moss=clamp((fbm(u,v,5)-.56)*5,0,1)*.7,crack=Math.abs(fbm(u,v,11)-.5)<.008?.55:1;
  const col=[0,1,2].map(i=>{const stone=base[i]*tone*crack,m=mortar[i]*(.7+grain*.6),c=m+(stone-m)*gap;return c+([52,66,34][i]-c)*moss*(1.1-gap*.6);});
  return[col[0],col[1],col[2],gap*(.75+grain*.5+big*.4)*crack];};}
function wood(u,v){const p=Math.floor(u*6),f=u*6-p,g=fbm(u,v*.25,48),gap=clamp(Math.min(f,1-f)/.05,0,1),
  iron=(Math.abs(v-.2)<.035||Math.abs(v-.76)<.035),rivet=iron&&Math.hypot((u*12%1)-.5,((v<.5?v-.2:v-.76)*12))<.18,
  k=(.6+g*.8)*(.85+hash(p,1)*.3)*(.4+gap*.6);
  if(iron){const m=(rivet?120:55)*(.8+fbm(u,v,20)*.5);return[m,m*.95,m*.92,rivet?2:1.3];}
  return[112*k,72*k,40*k,gap*.6+g*.4];}

/* metro: beyaz fayans, granit zemin, beton tavan, çelik, demir kapı */
function tiles(cols,rows,base,grout,shift,grime){return(u,v)=>{const r=Math.floor(v*rows),uu=u*cols+(shift&&r%2?.5:0),fu=uu-Math.floor(uu),fv=v*rows-r,
  gap=clamp((Math.min(Math.min(fu,1-fu)/cols,Math.min(fv,1-fv)/rows)-.003)/.006,0,1),g=fbm(u,v,32),dirt=clamp((fbm(u,v,5)-.48)*3,0,1)*grime,
  tone=.9+hash((Math.floor(uu)%cols)+r*17,5)*.16+(g-.5)*.22;
  const col=[0,1,2].map(i=>{const c=grout[i]+(base[i]*tone-grout[i])*gap;return c+([74,62,44][i]-c)*dirt;});return[col[0],col[1],col[2],gap*(.9+g*.1)];};}
function iron(u,v){const g=fbm(u,v,24),rust=clamp((fbm(u,v,7)-.52)*4,0,1),band=Math.abs(v-.12)<.05||Math.abs(v-.5)<.05||Math.abs(v-.88)<.05,
  edge=Math.min(u*2%1,1-u*2%1)<.05,rivet=(band||edge)&&Math.hypot((u*16%1)-.5,(v*16%1)-.5)<.24,k=(band||edge?.82:1)*(.75+g*.5),
  base=rivet?[150,150,156]:[88*k,92*k,100*k];
  return[base[0]+(128-base[0])*rust,base[1]+(62-base[1])*rust,base[2]+(28-base[2])*rust,rivet?2:band||edge?1.4:.8+g*.3];}
function panel(w,h,draw){const k=document.createElement('canvas');k.width=w;k.height=h;draw(k.getContext('2d'),w,h);return texture(k,{clamp:true});}
function sign(bg,draw){return panel(256,128,(g,w,h)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.strokeStyle='#e8ecf0';g.lineWidth=6;g.strokeRect(5,5,w-10,h-10);
  g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';draw(g);
  g.fillStyle='rgba(120,0,0,.75)';for(let i=0;i<26;i++){g.beginPath();g.arc(200+hash(i,3)*56,70+hash(i,9)*58,2+hash(i,4)*7,0,TAU);g.fill();}});}
const flatColor=(r,g,b)=>panel(4,4,x=>{x.fillStyle=`rgb(${r},${g},${b})`;x.fillRect(0,0,4,4);});
function metroMaterials(flat){const M=(c)=>({c,n:flat});
  mat.mwall=makeMaterial(tiles(8,16,[216,218,208],[112,112,104],true,.75),2);mat.mfloor=makeMaterial(tiles(4,4,[126,124,120],[52,50,48],false,.6),2);
  mat.mceil=makeMaterial(tiles(3,3,[112,116,120],[60,62,66],false,.5),2);mat.mrib=makeMaterial(tiles(6,4,[52,92,132],[30,48,68],false,.6),2);
  mat.iron=makeMaterial(iron,3.5);
  mat.stripe=M(flatColor(176,32,36));mat.yellow=M(flatColor(232,188,24));mat.steel=M(flatColor(96,100,108));mat.pit=M(flatColor(38,34,30));
  mat.train=M(flatColor(178,184,192));mat.trim=M(flatColor(28,66,140));mat.lamp=M(flatColor(236,246,255));mat.window=M(panel(128,64,(g)=>{g.fillStyle='#1b2430';g.fillRect(0,0,128,64);
    g.fillStyle='#7f9ab0';g.fillRect(8,6,50,52);g.fillRect(70,6,50,52);g.fillStyle='#10151c';g.beginPath();g.arc(34,34,11,0,TAU);g.fill();g.fillRect(20,42,28,16);}));
  mat.sign0=M(sign('#143c8c',g=>{g.beginPath();g.arc(62,64,38,0,TAU);g.fillStyle='#d81f26';g.fill();g.fillStyle='#fff';g.font='900 52px system-ui';g.fillText('M',62,67);g.font='900 40px system-ui';g.fillText('METRO',174,66);}));
  mat.sign1=M(sign('#17733a',g=>{g.font='900 48px system-ui';g.fillText('ÇIKIŞ ➜',128,66);}));
  mat.sign2=M(sign('#e9e6da',g=>{g.lineWidth=9;for(const [c,y] of [['#d81f26',38],['#1563c0',66],['#17933a',94]]){g.strokeStyle=c;g.beginPath();g.moveTo(20,y);g.lineTo(96,y);g.lineTo(150,128-y);g.lineTo(236,128-y);g.stroke();
      g.fillStyle='#fff';g.strokeStyle='#222';g.lineWidth=3;for(const x of [30,80,170,220]){g.beginPath();g.arc(x,x<100?y:128-y,7,0,TAU);g.fill();g.stroke();}g.lineWidth=9;}}));
  mat.sign3=M(sign('#2a2d33',g=>{g.fillStyle='#ffcf2e';g.font='900 36px system-ui';g.fillText('PERON 2',128,46);g.fillStyle='#fff';g.font='700 24px system-ui';g.fillText('SON SEFER 00:00',128,90);}));}
/* raylar: çakıl zemin, ıslak beton, tel örgü, bariyer */
function gravel(u,v){const a=fbm(u,v,40),b=fbm(u,v,14),k=.35+a*a*2+(b-.5)*.5;return[82*k,76*k,68*k,a*1.6];}
function railMaterials(flat){const M=c=>({c,n:flat});
  mat.rwall=makeMaterial(tiles(2,3,[92,90,86],[44,42,40],true,.9),3);mat.rceil=makeMaterial(tiles(2,2,[70,70,72],[34,34,36],false,.8),3);
  mat.rfloor=makeMaterial(gravel,3);mat.sleeper=M(flatColor(58,40,28));mat.rail=M(flatColor(150,150,158));
  mat.fence=M(panel(256,256,(g,w,h)=>{g.strokeStyle='#aab2ba';g.lineWidth=7;for(let i=-w;i<w*2;i+=42){g.beginPath();g.moveTo(i,0);g.lineTo(i+h,h);g.stroke();g.beginPath();g.moveTo(i,0);g.lineTo(i-h,h);g.stroke();}
    g.strokeStyle='#8b939c';g.lineWidth=22;g.strokeRect(6,6,w-12,h-12);g.fillStyle='#17733a';g.fillRect(48,98,160,54);g.fillStyle='#fff';g.font='900 30px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText('ACİL ÇIKIŞ',128,126);}));
  mat.barrier=M(panel(256,64,(g,w,h)=>{g.fillStyle='#f2f2f2';g.fillRect(0,0,w,h);g.fillStyle='#d42a24';for(let i=-h;i<w;i+=56){g.beginPath();g.moveTo(i,h);g.lineTo(i+28,h);g.lineTo(i+28+h,0);g.lineTo(i+h,0);g.fill();}}));
  mat.redlamp=M(flatColor(255,48,32));
  mat.sign6=M(sign('#8a1c1c',g=>{g.font='900 48px system-ui';g.fillText('KAPALI',128,66);}));
  mat.wfloor=makeMaterial(tiles(3,3,[92,96,104],[44,46,50],false,.9),2);mat.wwall=makeMaterial(tiles(2,2,[198,200,196],[128,130,128],false,.8),1.5);
  mat.wceil=makeMaterial(tiles(2,4,[176,178,180],[110,112,114],false,.4),1.5);mat.seat=M(flatColor(34,62,128));mat.pole=M(flatColor(222,178,30));
  mat.wdoor=M(panel(128,256,(g)=>{g.fillStyle='#9aa2ac';g.fillRect(0,0,128,256);g.fillStyle='#1b2430';g.fillRect(22,30,84,100);g.strokeStyle='#3a404a';g.lineWidth=8;g.strokeRect(4,4,120,248);g.fillStyle='#d8a81c';g.fillRect(8,150,112,10);}));
  mat.sign4=M(sign('#143c8c',g=>{g.font='900 40px system-ui';g.fillText('İSTASYON',128,48);g.font='700 26px system-ui';g.fillText('⬅ SOLDAN',128,92);}));
  mat.sign5=M(sign('#2a2d33',g=>{g.fillStyle='#ffcf2e';g.font='900 36px system-ui';g.fillText('TURNİKELER',128,48);g.fillStyle='#fff';g.font='700 28px system-ui';g.fillText('ÇIKIŞ ⬆',128,92);}));}
/* yatay ya da dikey dörtgen (her yüzü aydınlansın diye köşe sırası verilir) */
function track(P){ /* P(k,off,y): yol boyunca k (0..1), yana off, yükseklik y */
  return(k0,k1)=>{for(const o of [-.72,.72]){const q=(m,a,b,c,d)=>quad(m,a,b,c,d,1.2);
    q('rail',P(k0,o-.05,.14),P(k0,o+.05,.14),P(k1,o+.05,.14),P(k1,o-.05,.14));
    for(const w of [-.05,.05])q('steel',P(k0,o+w,0),P(k1,o+w,0),P(k1,o+w,.14),P(k0,o+w,.14));}};}
/* at(u,off) düzlemsel nokta; u0..u1 arasında düz ray ve traversler */
function straight(at,y,u0,u1){const P=(k,o,h)=>{const a=at(u0+(u1-u0)*k,o);return[a[0],y+h,a[1]];};track(P)(0,1);
  for(let u=u0+.3;u<u1;u+=.7){const q=(uu,o)=>{const a=at(uu,o);return[a[0],y+.03,a[1]];};quad('sleeper',q(u-.13,-1.05),q(u-.13,1.05),q(u+.13,1.05),q(u+.13,-1.05),1.2);}}
/* köşede çeyrek daire ray: din yönünde gelip dout yönüne döner */
function curve(x,z,y,din,dout){const [ix,iz]=DIR[din],[ox,oz]=DIR[dout],cx=x-ix*HALF+ox*HALF,cz=z-iz*HALF+oz*HALF,
  pt=(th,r,h)=>[cx+(-ox*Math.cos(th)+ix*Math.sin(th))*r,y+h,cz+(-oz*Math.cos(th)+iz*Math.sin(th))*r],
  P=(k,o,h)=>pt(k*Math.PI/2,HALF+o,h),seg=track(P);for(let i=0;i<8;i++)seg(i/8,(i+1)/8);
  for(let i=0;i<4;i++){const t=(i+.5)*Math.PI/8;quad('sleeper',pt(t-.06,.45,.03),pt(t-.06,2.55,.03),pt(t+.06,2.55,.03),pt(t+.06,.45,.03),1.2);}}
/* dokusu tam oturan levha: a sol alt, b sağ alt, c sağ üst, d sol üst */
function card(m,a,b,c,d){const out=buf[m]||(buf[m]=[]),s=buf;buf={};quad('q',a,b,c,d,1);const v=buf.q;buf=s;
  const U=[[0,1],[1,1],[1,0],[0,0]];[0,1,2,0,2,3].forEach((k,i)=>{v[i*11+9]=U[k][0];v[i*11+10]=U[k][1];});out.push(...v);}
/* duvarın yürüyene bakan yüzünde, k0..k1 aralığında, y0..y1 yüksekliğinde şerit ya da tabela */
function onWall(m,a,b,ya,yb,k0,k1,y0,y1,lift){const dx=b[0]-a[0],dz=b[1]-a[1],n=Math.hypot(dx,dz),ox=-dz/n*lift,oz=dx/n*lift,
  P=(k,y)=>[a[0]+dx*k+ox,ya+(yb-ya)*k+y,a[1]+dz*k+oz];card(m,P(k0,y0),P(k1,y0),P(k1,y1),P(k0,y1));}

/* ---------- geometri: her köşe 11 sayı (konum, normal, teğet, uv) ---------- */
let buf={};
function quad(m,a,b,c,d,ua){const sub=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]],norm=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n);};
  const e1=sub(b,a),e2=sub(d,a),n=norm([e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]]),t=norm(e1),
    lu=Math.hypot(...e1),lv=Math.hypot(...e2),S=ua||2.4;
  const P=[a,b,c,d],U=[[0,lv/S],[lu/S,lv/S],[lu/S,0],[0,0]],out=buf[m]||(buf[m]=[]);
  for(const i of [0,1,2,0,2,3])out.push(...P[i],...n,...t,...U[i]);}
/* kutu benzeri taş kaburga */
function box(m,x0,x1,y0,y1,z0,z1){const q=(a,b,c,d)=>quad(m,a,b,c,d,1.6);
  q([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]);q([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]);
  q([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]);q([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]);
  q([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]);}
/* a->b duvarı; yürüyen tarafa bakar (a solda, b sağda) */
const tex=name=>isMetro()?'m'+name:name;
function wall(a,b,ya,yb){quad(tex('wall'),[a[0],ya-.3,a[1]],[b[0],yb-.3,b[1]],[b[0],yb+CEIL,b[1]],[a[0],ya+CEIL,a[1]]);
  if(isMetro()){onWall('stripe',a,b,ya,yb,0,1,1.22,1.42,.015);onWall('mrib',a,b,ya,yb,0,1,-.02,.22,.015);}}
function pad(x,z,y,open){const h=HALF,c=[[x-h,z-h],[x+h,z-h],[x+h,z+h],[x-h,z+h]];cells.push([x-h-.01,x+h+.01,z-h-.01,z+h+.01]);
  quad(tex('floor'),[c[3][0],y,c[3][1]],[c[2][0],y,c[2][1]],[c[1][0],y,c[1][1]],[c[0][0],y,c[0][1]]);
  quad(tex('ceil'),[c[0][0],y+CEIL,c[0][1]],[c[1][0],y+CEIL,c[1][1]],[c[2][0],y+CEIL,c[2][1]],[c[3][0],y+CEIL,c[3][1]]);
  for(let d=0;d<4;d++)if(!open.includes(d))wall(c[d],c[(d+1)%4],y,y);}
let heliMesh=[];
function build(){for(const m of [...meshes,...heliMesh])gl.deleteBuffer(m.b);heliMesh=[];buf={};cells.length=0;torches.length=0;fires.length=0;
  for(const k of cars)for(const m of [...k.ok,...k.dead])gl.deleteBuffer(m.b);cars.length=0;if(S)S.props=[];
  if(GATES[gate].make){GATES[gate].make();if(GATES[gate].link)attach(GATES[gate+1].make);return upload();}
  if(GATES[gate].hall){buildHall();return upload();}
  legs.forEach((l,i)=>{const prev=legs[i-1],open=[LEGS[i][0]];if(prev)open.push((LEGS[i-1][0]+2)%4);
    pad(l.x,l.z,l.y,open);
    const rx=-l.dz,rz=l.dx,at=(u,off)=>[l.x+l.dx*u+rx*off,l.z+l.dz*u+rz*off],u0=HALF,u1=l.len-HALF,y0=l.y,y1=l.y+l.rise;
    const a=at(u0,-HALF),b=at(u1,-HALF),c=at(u1,HALF),d=at(u0,HALF);
    cells.push([Math.min(a[0],c[0])-.01,Math.max(a[0],c[0])+.01,Math.min(a[1],c[1])-.01,Math.max(a[1],c[1])+.01]);
    wall(a,b,y0,y1);wall(c,d,y1,y0);
    quad(tex('ceil'),[a[0],y0+CEIL,a[1]],[b[0],y1+CEIL,b[1]],[c[0],y1+CEIL,c[1]],[d[0],y0+CEIL,d[1]]);
    const steps=l.rise?Math.round(Math.abs(l.rise)/.2):1,du=(u1-u0)/steps,dy=l.rise/steps;
    for(let k=0;k<steps;k++){const p=at(u0+du*k,-HALF),q=at(u0+du*k,HALF),r=at(u0+du*(k+1),HALF),s=at(u0+du*(k+1),-HALF),h=y0+dy*(k+1);
      if(l.rise)quad(tex('floor'),[p[0],h-dy,p[1]],[q[0],h-dy,q[1]],[q[0],h,q[1]],[p[0],h,p[1]],1.4);
      quad(tex('floor'),[p[0],h,p[1]],[q[0],h,q[1]],[r[0],h,r[1]],[s[0],h,s[1]],l.rise?1.4:2.4);
      if(isMetro())for(const o of [-1.22,1.08]){const e=at(u0+du*k,o),f=at(u0+du*k,o+.14),g=at(u0+du*(k+1),o+.14),j=at(u0+du*(k+1),o);
        card('yellow',[e[0],h+.012,e[1]],[f[0],h+.012,f[1]],[g[0],h+.012,g[1]],[j[0],h+.012,j[1]]);}}
    /* kaburgalar ve meşaleler */
    if(isMetro()){let n=0;for(let u=HALF+.3;u<=l.len-HALF;u+=3.2,n++){const h=height(l,u+.6),Y=h+CEIL-.04,
        p=at(u,-.18),q=at(u,.18),r=at(u+1.3,.18),s=at(u+1.3,-.18);
        card('lamp',[p[0],Y,p[1]],[q[0],Y,q[1]],[r[0],Y,r[1]],[s[0],Y,s[1]]);const m=at(u+.65,0);torches.push([m[0],Y-.35,m[1]]);
        /* sağ ve sol duvara sırayla tabela */
        const side=n%2?1:-1,A=at(u+(side<0?0:1.3),side*HALF),B=at(u+(side<0?1.3:0),side*HALF),k='sign'+((n+i+gate)%4),
          ha=height(l,u+(side<0?0:1.3)),hb=height(l,u+(side<0?1.3:0));
        if(u+1.3<=l.len-HALF)onWall(k,A,B,ha,hb,0,1,1.62,2.3,.04);}
      return;}
    let n=0;for(let u=HALF+.1;u<=l.len-HALF;u+=3.4,n++){const h=height(l,u);
      for(const side of [-1,1]){const p=at(u-.2,side*(HALF-.16)),q=at(u+.2,side*(HALF+.05));box('rib',Math.min(p[0],q[0]),Math.max(p[0],q[0]),h-.3,h+CEIL,Math.min(p[1],q[1]),Math.max(p[1],q[1]));}
      const p=at(u-.2,-HALF),q=at(u+.2,HALF);box('rib',Math.min(p[0],q[0]),Math.max(p[0],q[0]),h+CEIL-.25,h+CEIL+.1,Math.min(p[1],q[1]),Math.max(p[1],q[1]));
      const side=n%2?1:-1,f=at(u+1.5,side*(HALF-.22));if(u+1.5<l.len-HALF+.5)torches.push([f[0],height(l,u+1.5)+2.05,f[1]]);}});
  /* sondaki duvar ve ahşap kapı */
  const l=legs[legs.length-1],ex=l.x+l.dx*l.len,ez=l.z+l.dz*l.len,y=l.y+l.rise;pad(ex,ez,y,[(LEGS[LEGS.length-1][0]+2)%4,LEGS[LEGS.length-1][0]]);
  const rx=-l.dz,rz=l.dx,at=off=>[ex+l.dx*HALF+rx*off,ez+l.dz*HALF+rz*off],w=(o0,o1,h0,h1,m,S)=>{const a=at(o0),b=at(o1);quad(m,[a[0],y+h0,a[1]],[b[0],y+h0,b[1]],[b[0],y+h1,b[1]],[a[0],y+h1,a[1]],S);};
  const em=tex('wall');w(-HALF,-.9,0,CEIL,em);w(.9,HALF,0,CEIL,em);w(-.9,.9,2.6,CEIL,em);
  const L=at(-.9),R=at(.9);door={L,R,y,dx:l.dx,dz:l.dz};
  for(const o of [-1.7,1.7]){const p=at(o*.7);const far=chapter()>0;torches.push([p[0]-l.dx*(far?.8:.25),y+(far?2.7:2.05),p[1]-l.dz*(far?.8:.25)]);}
  upload();}
/* bir sonraki mekânı yolun sonuna (s=END noktasına) döndürüp ekler; onun s=0'ı tam buraya denk gelir */
function attach(make){const [px,,pz]=point(END,0),[fx,fz]=DIR[LEGS[LEGS.length-1][0]],rx=-fz,rz=fx,
    turn=(x,z)=>[rx*x-fx*z,rz*x-fz*z],move=(x,z)=>{const t=turn(x,z);return[px+t[0],pz+t[1]];},
    keep=buf,nc=cells.length,nt=torches.length,nf=fires.length,np=S.props.length;buf={};make();const add=buf;buf=keep;
  for(const m in add){const v=add[m];for(let i=0;i<v.length;i+=11){const a=move(v[i],v[i+2]),n=turn(v[i+3],v[i+5]),t=turn(v[i+6],v[i+8]);v[i]=a[0];v[i+2]=a[1];v[i+3]=n[0];v[i+5]=n[1];v[i+6]=t[0];v[i+8]=t[1];}
    const o=keep[m]||(keep[m]=[]);for(const q of v)o.push(q);}
  for(let i=nc;i<cells.length;i++){const c=cells[i],a=move(c[0],c[2]),b=move(c[1],c[3]);cells[i]=[Math.min(a[0],b[0]),Math.max(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[1],b[1])];}
  for(const l of [torches.slice(nt),fires.slice(nf)])for(const t of l){const a=move(t[0],t[2]);t[0]=a[0];t[2]=a[1];}
  for(const q of S.props.slice(np)){const a=move(q.x,q.z);q.x=a[0];q.z=a[1];}}
function toMeshes(o){return Object.entries(o).map(([m,v])=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW);return{m,b,n:v.length/11};});}
function upload(){meshes=toMeshes(buf);solids();mapLines();}
let door=null,dyn=null;

/* ---------- serbest hareket: sol çubuk yürütür, sağ çubuk baktırır ---------- */
const STICK=55,sticks={move:null,look:null};let userPitch=0,walls=[];
function down(id,x,y){const k=x<innerWidth/2?'move':'look';if(!sticks[k])sticks[k]={id,x0:x,y0:y,x:0,y:0};}
function drag(id,x,y){for(const t of Object.values(sticks))if(t&&t.id===id){let dx=(x-t.x0)/STICK,dy=(y-t.y0)/STICK;const n=Math.hypot(dx,dy);if(n>1){dx/=n;dy/=n;}t.x=dx;t.y=dy;}}
function release(id){for(const k in sticks)if(sticks[k]&&sticks[k].id===id)sticks[k]=null;}
const loose=()=>{sticks.move=sticks.look=null;};
/* mekândaki dik yüzeyler: yürürken içlerinden geçilmez */
function solids(){walls=[];for(const m in buf){if(/lamp|sign|yellow|blood|stripe|window|rain|screen/.test(m))continue;const v=buf[m];
  for(let i=0;i<v.length;i+=33){if(Math.abs(v[i+4])>.35)continue;const P=[0,11,22].map(o=>[v[i+o],v[i+o+1],v[i+o+2]]);let a=P[0],b=P[1],len=-1;
    for(const [q,r] of [[0,1],[1,2],[0,2]]){const d=Math.hypot(P[q][0]-P[r][0],P[q][2]-P[r][2]);if(d>len){len=d;a=P[q];b=P[r];}}
    const ys=P.map(q=>q[1]);walls.push([a[0],a[2],b[0],b[2],Math.min(...ys),Math.max(...ys)]);}}}
/* dünya noktasının yoldaki karşılığı (yalnız bulunduğun yerin yakınında aranır) */
function project(x,z){let best=null,near=null;for(const l of legs){const lo=Math.max(0,S.s-3-l.s),hi=Math.min(l.len,S.s+3-l.s);if(hi<lo)continue;
    const u=clamp((x-l.x)*l.dx+(z-l.z)*l.dz,lo,hi),px=l.x+l.dx*u,pz=l.z+l.dz*u,d=Math.hypot(x-px,z-pz);
    /* köşede iki kol eşit uzaklıktayken ileri geri sıçramasın */
    const k=d+Math.abs(l.s+u-S.s)*.08,c={k,d,s:l.s+u,off:-(x-px)*l.dz+(z-pz)*l.dx,px,pz,l};if(!best||k<best.k)best=c;if(!near||d<near.d)near=c;}best.near=near;return best;}
function collide(x,z,y){const R=.28;for(let k=0;k<2;k++){
    for(const w of walls){if(w[5]<y+.35||w[4]>y+1.5)continue;const dx=w[2]-w[0],dz=w[3]-w[1],L=dx*dx+dz*dz||1,t=clamp(((x-w[0])*dx+(z-w[1])*dz)/L,0,1),
        ex=x-w[0]-dx*t,ez=z-w[1]-dz*t,d=Math.hypot(ex,ez);if(d<R&&d>1e-4){x+=ex/d*(R-d);z+=ez/d*(R-d);}}
    for(const c of cars){const ex=x-c.x,ez=z-c.z,ox=c.hw+R-Math.abs(ex),oz=c.hd+R-Math.abs(ez);if(ox>0&&oz>0){if(ox<oz)x+=Math.sign(ex)*ox;else z+=Math.sign(ez)*oz;}}}
  return[x,z];}
const endS=()=>{const g=GATES[gate];return g.link?END:g.hall?END-3.2:END-.4;};
/* s, en fazla max olabilir */
function walk(dt,max){const t=sticks.move;if(!t||Math.hypot(t.x,t.y)<.12)return;const sp=3.2*dt,f=-t.y,r=t.x,cy=Math.cos(camY),sy=Math.sin(camY);
  let x=S.x+(sy*f+cy*r)*sp,z=S.z0+(-cy*f+sy*r)*sp,q=project(x,z);
  if(q.d>.35){[x,z]=collide(x,z,point(S.s,0)[1]);q=project(x,z);}
  const leash=chapter()===2||chapter()===3?1.3:3.5;{const n=q.near;if(n.d>leash){x=n.px+(x-n.px)*leash/n.d;z=n.pz+(z-n.pz)*leash/n.d;q=project(x,z);}}
  const lim=clamp(q.s,.2,Math.max(max,S.s));if(lim!==q.s){x+=q.l.dx*(lim-q.s);z+=q.l.dz*(lim-q.s);}
  S.x=x;S.z0=z;S.s=lim;S.off=q.off;S.step+=dt*8*Math.min(1,Math.hypot(t.x,t.y));S.moving=.15;}
/* kendiliğinden yürünen anlar (kapıdan geçiş): ortaya doğru toplanır */
function follow(dt){S.off-=S.off*Math.min(1,dt*3);const p=point(S.s,S.off);S.x=p[0];S.z0=p[2];}
const headingAt=s=>{const a=point(s,0),b=point(Math.min(END+HALF,s+2.4),0);return s>END-3?Math.atan2(legs[legs.length-1].dx,-legs[legs.length-1].dz):Math.atan2(b[0]-a[0],-(b[2]-a[2]));};

/* giriş koridoru ve tek kapılı büyük salon (ileri yönde) */
/* metro peronu: sağda ray çukuru ve bekleyen tren, solda sütunlar ve banklar */
function buildStation(){const h=HALF,W=HALL.half,T=HALL.h,a=-HALL.from,b=a-HALL.depth,E=2.6,D=-1.1;
  const flat=(m,x0,x1,z0,z1,y)=>card(m,[x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0]);
  const floor=(m,x0,x1,z0,z1,y,down)=>quad(m,[x0,y,down?z0:z1],[x1,y,down?z0:z1],[x1,y,down?z1:z0],[x0,y,down?z1:z0]);
  const w=(x0,z0,x1,z1,y0,y1,m)=>quad(m||'mwall',[x0,y0,z0],[x1,y0,z1],[x1,y1,z1],[x0,y1,z0]);
  cells.push([-h-.01,h+.01,a-.01,h+.01],[-W,W,b,a+.01]);
  floor('mfloor',-h,h,a,h,0);floor('mceil',-h,h,a,h,CEIL,true);wall([-h,h],[-h,a],0,0);wall([h,a],[h,h],0,0);w(h,h,-h,h,-.1,CEIL);
  floor('mfloor',-W,E,b,a,0);floor('pit',E,W,b,a,D);floor('mceil',-W,W,b,a,T,true);w(E,a,E,b,D,0,'mrib');
  wall([-W,a],[-W,b],0,0);w(-W,a,-W,b,CEIL,T);w(W,b,W,a,D,T);w(W,a,h,a,D,T);w(-h,a,-W,a,0,T);w(h,a,-h,a,CEIL,T);
  w(-W,b,-.9,b,0,T);w(.9,b,W,b,D,T);w(-.9,b,.9,b,2.6,T);
  flat('yellow',E-.35,E-.12,b,a,.012);
  for(const x of [3.55,5.05])box('steel',x,x+.1,D,D+.14,b,a);
  for(let z=a-.6;z>b+.4;z-=1)box('steel',3.3,5.4,D,D+.05,z-.12,z+.12);
  /* tren */
  const X=3.1,z0=a-1,z1=b+1.2;box('train',X,6.2,D+.35,2.55,z1,z0);box('trim',X-.02,6.22,.5,.85,z1-.02,z0+.02);box('steel',X+.15,6.05,2.55,2.75,z1+.3,z0-.3);
  for(let z=z0-.4;z-1.9>z1;z-=2.4)card('window',[X-.04,1.05,z],[X-.04,1.05,z-1.9],[X-.04,2.15,z-1.9],[X-.04,2.15,z]);
  for(let z=a-2.5;z>b+1;z-=4.5){box('mrib',-4.55,-3.85,0,T,z-.35,z+.35);box('mrib',1.75,2.15,0,T,z-.2,z+.2);
    box('steel',-6.9,-6.3,.42,.52,z-2.9,z-1.5);box('steel',-6.9,-6.78,.52,1.05,z-2.9,z-1.5);
    for(const x of [-2,3]){card('lamp',[x-.2,T-.05,z+1.2],[x+.2,T-.05,z+1.2],[x+.2,T-.05,z-1.2],[x-.2,T-.05,z-1.2]);torches.push([x*.9,3.4,z]);}
    card('sign'+(Math.round(-z)%4),[-W+.05,1.8,z+.4],[-W+.05,1.8,z-1.4],[-W+.05,2.9,z-1.4],[-W+.05,2.9,z+.4]);}
  card('sign3',[-1.1,2.85,b+.05],[1.1,2.85,b+.05],[1.1,3.85,b+.05],[-1.1,3.85,b+.05]);
  door={L:[-.9,b],R:[.9,b],y:0,dx:0,dz:-1};
  for(const x of [-1.7,1.7])torches.push([x,2.7,b+.8]);}

function buildHall(){if(isMetro())return buildStation();const h=HALF,W=HALL.half,T=HALL.h,a=-HALL.from,b=a-HALL.depth;
  const flat=(m,x0,x1,z0,z1,y,down)=>down?quad(m,[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]):quad(m,[x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0]);
  const w=(x0,z0,x1,z1,y0,y1,m)=>quad(m||'wall',[x0,y0,z0],[x1,y0,z1],[x1,y1,z1],[x0,y1,z0]);
  cells.push([-h-.01,h+.01,a-.01,h+.01],[-W,W,b,a+.01]);
  flat('floor',-h,h,a,h,0);flat('ceil',-h,h,a,h,CEIL,true);w(-h,h,-h,a,-.1,CEIL);w(h,a,h,h,-.1,CEIL);w(h,h,-h,h,-.1,CEIL);
  flat('floor',-W,W,b,a,0);flat('ceil',-W,W,b,a,T,true);
  w(-W,a,-W,b,0,T);w(W,b,W,a,0,T);                       /* yan duvarlar */
  w(W,a,h,a,0,T);w(-h,a,-W,a,0,T);w(h,a,-h,a,CEIL,T);     /* giriş duvarı */
  w(-W,b,-.9,b,0,T);w(.9,b,W,b,0,T);w(-.9,b,.9,b,2.6,T); /* kapılı duvar */
  for(let z=a-2.5;z>b+1;z-=4.5)for(const x of [-4.2,4.2]){box('rib',x-.55,x+.55,0,T,z-.55,z+.55);box('rib',x-.8,x+.8,0,.45,z-.8,z+.8);box('rib',x-.8,x+.8,T-.45,T,z-.8,z+.8);
    torches.push([x-Math.sign(x)*.75,2.3,z]);}
  door={L:[-.9,b],R:[.9,b],y:0,dx:0,dz:-1};
  for(const x of [-1.7,1.7])torches.push([x,2.05,b+.3]);}

/* ---------- 3. bölüm: istasyondan istasyona raylar ---------- */
const PX=1.6,PIT=-1.2;
const wl=(m,x0,z0,x1,z1,y0,y1,S)=>quad(m,[x0,y0,z0],[x1,y0,z1],[x1,y1,z1],[x0,y1,z0],S);
const up=(m,x0,x1,z0,z1,y,S)=>quad(m,[x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0],S);
const dn=(m,x0,x1,z0,z1,y,S)=>quad(m,[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],S);
const area=(x0,x1,z0,z1)=>cells.push([x0-.02,x1+.02,z0-.02,z1+.02]);
/* yan duvar lambası: side +1 ışık +x yönüne, -1 ise -x yönüne bakar */
function lampX(x,z,y,side){const X=x+side*.04,a=side>0?z+.45:z-.45,b=side>0?z-.45:z+.45;card('lamp',[X,y,a],[X,y,b],[X,y+.22,b],[X,y+.22,a]);torches.push([x+side*.6,y,z]);}
function lampZ(x,z,y,side){const Z=z+side*.04,a=side>0?x-.45:x+.45,b=side>0?x+.45:x-.45;card('lamp',[a,y,Z],[b,y,Z],[b,y+.22,Z],[a,y+.22,Z]);torches.push([x,y,z+side*.6]);}
function signX(k,x,z,y,side,w){const X=x+side*.05,h=(w||1.4)/2,a=side>0?z+h:z-h,b=side>0?z-h:z+h;card(k,[X,y,a],[X,y,b],[X,y+h,b],[X,y+h,a]);}
function railsZ(x,zFrom,zTo){straight((u,o)=>[x+o,zFrom-u],PIT,0,zFrom-zTo);}
/* yol boyunca giden basamaklar (merdiven/yürüyen merdiven), x0..x1 genişlik */
function stairsZ(x0,x1,z0,z1,y0,y1,m){const n=Math.max(2,Math.round(Math.abs(y1-y0)/.2)),dz=(z1-z0)/n,dy=(y1-y0)/n;
  for(let k=0;k<n;k++){const a=z0+dz*k,b=a+dz,h=y0+dy*(k+1);wl(m,x0,a,x1,a,Math.min(h-dy,h),Math.max(h-dy,h),1.4);up(m,x0,x1,b,a,h,1.4);
    card('yellow',[x0,h+.012,a],[x1,h+.012,a],[x1,h+.012,a-.07],[x0,h+.012,a-.07]);}}
function stairsX(x0,x1,z0,z1,y0,y1,m){const n=6,dx=(x1-x0)/n,dy=(y1-y0)/n;
  for(let k=0;k<n;k++){const a=x0+dx*k,b=a+dx,h=y0+dy*(k+1),lo=Math.min(h,h-dy),hi=Math.max(h,h-dy);
    if(dx>0)wl(m,a,z0,a,z1,lo,hi,1.4);else wl(m,a,z1,a,z0,lo,hi,1.4);
    up(m,Math.min(a,b),Math.max(a,b),z0,z1,h,1.4);}}
/* istasyon: solda peron (x=px yürünen hat), sağda ray çukuru; z0 > z1 */
function station(px,z0,z1,k){const L=px-3,E=px+PX,R=px+6.8,H=5.2;
  area(L,R,z1,z0);
  up('mfloor',L,E,z1,z0,0);up('rfloor',E,R,z1,z0,PIT);dn('mceil',L,R,z1,z0,H);
  wl('mrib',E,z1,E,z0,PIT,0);                       /* peron kenarı */
  wl('mwall',L,z0,L,z1,0,H);wl('mwall',R,z1,R,z0,PIT,H);
  onWall('stripe',[L,z0],[L,z1],0,0,0,1,1.3,1.55,.02);onWall('stripe',[R,z1],[R,z0],0,0,0,1,1.3,1.55,.02);
  card('yellow',[E-.36,.012,z0],[E-.14,.012,z0],[E-.14,.012,z1],[E-.36,.012,z1]);
  for(let z=z0-2,n=0;z>z1+1;z-=3.4,n++){lampX(L,z,3.1,1);lampX(R,z-1.6,3.1,-1);signX('sign'+[4,0,2,1][(n+k)%4],n%2?R:L,z-1.7,1.75,n%2?-1:1);
    card('lamp',[px-.7,H-.04,z+.9],[px-.3,H-.04,z+.9],[px-.3,H-.04,z-.9],[px-.7,H-.04,z-.9]);}}
/* yukarı çıkan merdivenler, peronun sol duvarı boyunca */
function exitStairs(px,z){const x0=px-3,x1=px-1.35;stairsZ(x0,x1,z,z-5,0,2.6,'mfloor');
  wl('mrib',x1,z-5,x1,z,0,.45);wl('pit',x0,z-5,x1,z-5,2.6,4.6);
  for(let i=0;i<=5;i++){const a=z-i,h=i*.52;box('steel',x1-.04,x1+.04,h,h+1,a-.04,a+.04);}
  signX('sign1',x0,z+1,2.2,1);}
/* raylara inen küçük kapı */
function smallGate(x,z){for(const d of [-1.05,1.05])box('steel',x-.06,x+.06,0,2.1,z+d-.06,z+d+.06);
  card('fence',[x,0,z-1.05],[x+1.15,0,z-1.5],[x+1.15,1.9,z-1.5],[x,1.9,z-1.05]);
  for(const d of [1,-1]){const a=z+d*1.1,b=z+d*2.6;card('fence',[x-.02,0,d>0?b:a],[x-.02,0,d>0?a:b],[x-.02,1.1,d>0?a:b],[x-.02,1.1,d>0?b:a]);}}
function barrierAt(x,z){const b=(y0,y1)=>card('barrier',[x-1.6,y0,z],[x+1.6,y0,z],[x+1.6,y1,z],[x-1.6,y1,z]);b(PIT+.85,PIT+1.2);b(PIT+.35,PIT+.6);
  for(const o of [-1.4,0,1.4]){box('steel',x+o-.05,x+o+.05,PIT,PIT+1.4,z-.08,z-.02);card('redlamp',[x+o-.09,PIT+1.4,z+.02],[x+o+.09,PIT+1.4,z+.02],[x+o+.09,PIT+1.58,z+.02],[x+o-.09,PIT+1.58,z+.02]);}
  card('sign4',[x-.8,PIT+1.6,z+.01],[x+.8,PIT+1.6,z+.01],[x+.8,PIT+2.5,z+.01],[x-.8,PIT+2.5,z+.01]);}
/* ön tarafı parçalanmış tren: x ray ortası, z burnu */
function wreck(x,z,len){const X0=x-1.55,X1=x+1.55,y0=PIT+.45,y1=2.7,end=z-len,door=z-len*.0;
  /* gövde: peron tarafında binilen kapı boşluğu bırakılır */
  const dz=wreck.door;
  for(const [a,b] of [[z-1.4,dz+.95],[dz-.95,end]]){wl('train',X0,a,X0,b,y0,y1);for(let w=a-.5;w-1.3>b;w-=1.9)card('window',[X0-.03,1,w],[X0-.03,1,w-1.3],[X0-.03,2.1,w-1.3],[X0-.03,2.1,w]);}
  wl('train',X0,dz+.95,X0,dz-.95,2.25,y1);wl('wwall',X0+1.9,dz+.95,X0+1.9,dz-.95,0,2.25);dn('wceil',X0,X0+1.9,dz-.95,dz+.95,2.25);wl('wwall',X0+1.9,dz+.95,X0,dz+.95,0,2.25);wl('wwall',X0,dz-.95,X0+1.9,dz-.95,0,2.25);
  card('window',[X0+1.87,1,dz+.6],[X0+1.87,1,dz-.6],[X0+1.87,1.9,dz-.6],[X0+1.87,1.9,dz+.6]);torches.push([X0+.8,2,dz]);up('steel',X0-1.85,X0+1.7,dz-.95,dz+.95,0);
  wl('trim',X0-.02,z-1.4,X0-.02,dz+.95,.45,.8);wl('trim',X0-.02,dz-.95,X0-.02,end,.45,.8);
  wl('train',X1,end,X1,z-1.4,y0,y1);up('steel',X0,X1,end,z-1.4,y1);
  /* ezilmiş burun */
  const q=(m,a,b,c,d)=>quad(m,a,b,c,d,1.2);
  q('train',[X0,y0,z-1.4],[x-.2,y0+.1,z-.2],[x-.5,1.2,z-.9],[X0,1.5,z-1.4]);
  q('trim',[x-.2,y0+.1,z-.2],[X1,y0,z-1],[X1+.1,1.1,z-.7],[x-.5,1.2,z-.9]);
  q('train',[x+.3,1.5,z-1.1],[X1+.2,1.3,z-.6],[X1-.1,2.3,z-1.5],[x+.6,2.5,z-1.9]);
  q('pit',[X0,y0,z-1.45],[X1,y0,z-1.45],[X1,y1,z-1.45],[X0,y1,z-1.45]);
  q('window',[X0+.15,1.6,z-1.3],[x-.3,1.35,z-1],[x-.1,2.3,z-1.35],[X0+.15,2.6,z-1.4]);
  q('steel',[x-.1,2.5,z-1.4],[x+.05,2.5,z-1.35],[x+.9,.9,z+.1],[x+.75,.9,z+.1]);
  q('train',[x-1.3,y1,z-1.4],[x-.2,y1+.5,z-.7],[x+.2,y1+.35,z-1],[x-.6,y1,z-1.6]);
  for(let i=0;i<22;i++){const bx=x+(hash(i,1)-.5)*3.2,bz=z+.2+hash(i,2)*2.6,s=.08+hash(i,3)*.22;box(['steel','train','pit','trim'][i%4],bx-s,bx+s,PIT,PIT+s*(1+hash(i,4)),bz-s,bz+s);}
  fires.push([x-.8,PIT+.15,z+.5],[x+1.1,PIT+.15,z-.1],[x+.2,1.35,z-.75]);torches.push([x,1,z+1]);}
function lineLegs(A,B,last){const l=[[0,12,0],[1,5,-1.2],[0,A,0],[3,8,0],[0,B,0],[3,5,1.2],[0,12,0]];if(last)l.push([1,4.6,0]);return l;}
function lineStops(A,B){return[2.5,17,25+A,30+A+B];}
function makeLine(){const G=GATES[gate],A=LEGS[2][1],B=LEGS[4][1],last=!!G.last,k=gate%PART,tx=5,zf=-12-A,zc=zf-B,H=6,
  /* tünel duvarı: yüksek ve karanlık, ışıklar duvarda */
  side=(x,z0,z1)=>{wl('rwall',x[0],z0,x[0],z1,PIT,H);wl('rwall',x[1],z1,x[1],z0,PIT,H);
    onWall('steel',[x[0],z0],[x[0],z1],0,0,0,1,2.5,2.6,.06);onWall('steel',[x[1],z1],[x[1],z0],0,0,0,1,2.5,2.6,.06);
    for(let z=z0-1.5,n=0;z>z1+1;z-=4.5,n++)lampX(x[n%2],z,1.7,n%2?-1:1);};
  /* 1. istasyon */
  station(0,3,-15,k);wl('mwall',PX+5.2,3,-3,3,PIT,5.2);wl('mwall',-3,-15,PX,-15,0,5.2);wl('rwall',PX,-15,tx-1.8,-15,PIT,5.2);
  exitStairs(0,-10);smallGate(PX,-12);stairsX(1.5,3.5,-13.2,-10.8,0,PIT,'mrib');up('rfloor',3.5,3.6,-13.2,-10.8,PIT);
  railsZ(tx,3,-15);
  /* tünel, birinci kesim */
  area(tx-1.8,tx+1.8,zf-1.8,-15);up('rfloor',tx-1.8,tx+1.8,zf+1.8,-15,PIT);dn('pit',tx-1.8,tx+1.8,zf+1.8,-15,H);side([tx-1.8,tx+1.8],-15,zf+1.8);
  railsZ(tx,-15,zf+1.5);
  /* köşe: düz giden kol bariyerli, yol soldan */
  area(-4.8,tx+1.8,zf-1.8,zf+1.8);up('rfloor',-4.8,tx+1.8,zf-1.8,zf+1.8,PIT);dn('pit',-4.8,tx+1.8,zf-1.8,zf+1.8,H);
  wl('rwall',tx+1.8,zf-1.8,tx+1.8,zf+1.8,PIT,H);wl('rwall',tx-1.8,zf+1.8,-4.8,zf+1.8,PIT,H);wl('rwall',-1.2,zf-1.8,tx-1.8,zf-1.8,PIT,H);
  curve(tx,zf,PIT,0,3);straight((u,o)=>[tx-1.5-u,zf-o],PIT,0,5);curve(-3,zf,PIT,3,0);
  wl('rwall',-4.8,zf+1.8,-4.8,zf-1.8,PIT,H);
  lampZ(1,zf-1.8,1.7,1);
  area(tx-1.8,tx+1.8,zf-9,zf-1.8);up('rfloor',tx-1.8,tx+1.8,zf-9,zf-1.8,PIT);dn('pit',tx-1.8,tx+1.8,zf-9,zf-1.8,H);
  side([tx-1.8,tx+1.8],zf-1.8,zf-9);wl('pit',tx-1.8,zf-9,tx+1.8,zf-9,PIT,H);railsZ(tx,zf-1.5,zf-9);barrierAt(tx,zf-2.6);
  /* ikinci kesim */
  area(-4.8,-1.2,zc+4,zf-1.8);up('rfloor',-4.8,-1.2,zc+4,zf-1.8,PIT);dn('pit',-4.8,-1.2,zc+4,zf-1.8,H);side([-4.8,-1.2],zf-1.8,zc+4);
  railsZ(-3,zf-1.5,zc+4);
  /* varış istasyonu */
  const z1=zc-(last?30:19);
  station(-8,zc+4,z1,k+1);wl('mwall',-11,zc+4,-4.8,zc+4,0,5.2);wl('rwall',-6.4,zc+4,-4.8,zc+4,PIT,5.2);wl('pit',-4.8,zc+4,-1.2,zc+4,5.2,H);
  wl('mwall',-11,z1,-6.4,z1,0,5.2);wl('pit',-6.4,z1,-1.2,z1,PIT,5.2); /* ray tarafı açık, karanlık */
  stairsX(-4.5,-6.5,zc-1.2,zc+1.2,PIT,0,'mrib');wl('mrib',-6.5,zc+1.2,-4.5,zc+1.2,PIT,0);
  for(const d of [-1.3,1.3])box('steel',-6.5,-6.38,0,1.1,zc+d-.05,zc+d+.05);
  if(last){railsZ(-3,zc+4,zc-4);wreck.door=zc-12;wreck(-3,zc-4,z1*-1+zc-5);}
  else{railsZ(-3,zc+4,z1);exitStairs(-8,zc-13);}}

/* ---------- 4. bölüm: vagonlar ---------- */
function makeWagon(){const W=1.6,end=-(END+HALF),H=2.9,k=gate%PART;area(-W,W,end,2);
  up('wfloor',-W,W,end,2,0,1.6);dn('wceil',-W,W,end,2,H,1.6);
  wl('wwall',-W,2,-W,end,0,H);wl('wwall',W,end,W,2,0,H);wl('wwall',W,2,-W,2,0,H);
  wl('wwall',-W,end,-.9,end,0,H);wl('wwall',.9,end,W,end,0,H);wl('wwall',-.9,end,.9,end,2.6,H);
  for(const s of [-1,1]){const x=s*W,face=(m,za,zb,y0,y1,lift)=>{const X=x-s*lift,a=s<0?za:zb,b=s<0?zb:za;card(m,[X,y0,a],[X,y0,b],[X,y1,b],[X,y1,a]);};
    face('stripe',1.9,end+.05,.9,1.02,.01);
    for(let z=0,n=0;z-4>end;z-=6,n++){
      face('window',z,z-1.6,1.15,2.15,.02);face('window',z-1.8,z-3.4,1.15,2.15,.02);      /* camlar */
      face('window',z-3.9,z-4.5,.3,2.3,.025);face('window',z-4.6,z-5.2,.3,2.3,.025);       /* kapılar */
      face('sign'+[0,2,4,1][(n+k+(s>0?1:0))%4],z-.9,z-2.5,2.3,2.72,.03);
      const X0=Math.min(x,x-s*.45),X1=Math.max(x,x-s*.45);box('seat',X0,X1,.32,.52,z-3.4,z);box('seat',Math.min(x,x-s*.14),Math.max(x,x-s*.14),.52,1.08,z-3.4,z);
      for(const zz of [z+.05,z-3.55])box('pole',x-s*.52-.025,x-s*.52+.025,0,H,zz-.025,zz+.025);}
    box('pole',s*.75-.02,s*.75+.02,2.42,2.47,end+.5,1.5);}
  for(let z=-1,n=0;z>end+1;z-=3.2,n++){card('lamp',[-.22,H-.03,z+.8],[.22,H-.03,z+.8],[.22,H-.03,z-.8],[-.22,H-.03,z-.8]);torches.push([0,H-.5,z]);}
  door={L:[-.9,end],R:[.9,end],y:0,dx:0,dz:-1};}

/* ---------- 4. bölüm sonu: peron, yürüyen merdivenler, turnikeler, karanlık koridor ---------- */
function makeExit(){const Y=3.6,T=Y+4.6,C=Y+3.2;
  /* alt peron */
  area(-6,6,-9.5,2);up('mfloor',-6,6,-9.5,2,0);dn('mceil',-6,6,-9.5,2,5);
  wl('mwall',-6,2,-6,-9.5,0,5);wl('mwall',6,-9.5,6,2,0,5);wl('train',6,2,-6,2,0,5);wl('pit',.9,1.98,-.9,1.98,0,2.5);
  wl('mwall',-6,-9.5,-4.6,-9.5,0,5);wl('mwall',-1.9,-9.5,-1.6,-9.5,0,5);wl('mwall',1.6,-9.5,6,-9.5,0,5);
  for(const z of [-1,-5]){lampX(-6,z,3,1);lampX(6,z,3,-1);signX('sign4',-6,z-2,1.8,1);signX('sign1',6,z-2,1.8,-1);}
  /* yukarı giden yürüyen merdiven (yürünen) */
  area(-1.6,1.6,-19.5,-9.5);stairsZ(-1.6,1.6,-9.5,-19.5,0,Y,'mrib');
  wl('mwall',-1.6,-9.5,-1.6,-19.5,0,C+1.4);wl('mwall',1.6,-19.5,1.6,-9.5,0,C+1.4);quad('mceil',[-1.6,3.4,-9.5],[1.6,3.4,-9.5],[1.6,C+1,-19.5],[-1.6,C+1,-19.5]);
  for(const s of [-1,1]){const X=s*1.55;quad('pit',[X,1,-9.5],[X,Y+1,-19.5],[X,Y+1.14,-19.5],[X,1.14,-9.5]);}
  for(let z=-11,y=.6;z>-19;z-=3,y+=1.08){lampX(-1.6,z,y+2,1);lampX(1.6,z-1.5,y+2.5,-1);}
  /* yandaki aşağı inen merdiven */
  stairsZ(-4.6,-1.9,-9.5,-17,0,-2.6,'mrib');wl('rwall',-4.6,-9.5,-4.6,-17,-2.6,5);wl('rwall',-1.9,-17,-1.9,-9.5,-2.6,5);wl('pit',-4.6,-17,-1.9,-17,-2.6,5);
  signX('sign1',-4.6,-10.8,1.9,1);
  /* turnike salonu */
  area(-6,6,-37.5,-19.5);up('mfloor',-6,6,-37.5,-19.5,Y);dn('mceil',-6,6,-37.5,-19.5,T);
  wl('mwall',-6,-19.5,-6,-37.5,Y,T);wl('mwall',6,-37.5,6,-19.5,Y,T);wl('mwall',-1.6,-19.5,-6,-19.5,Y,T);wl('mwall',6,-19.5,1.6,-19.5,Y,T);wl('mwall',1.6,-19.5,-1.6,-19.5,C+1,T);
  wl('mwall',-6,-37.5,-1.5,-37.5,Y,T);wl('mwall',1.5,-37.5,6,-37.5,Y,T);wl('mwall',-1.5,-37.5,1.5,-37.5,C,T);
  const Z=-30;for(const x of [1.45,2.85,4.25,5.65])for(const s of [-1,1]){const X=x*s;box('train',X-.16,X+.16,Y,Y+1.02,Z-.6,Z+.6);box('trim',X-.18,X+.18,Y+1.02,Y+1.1,Z-.62,Z+.62);
    card(x<2?'redlamp':'lamp',[X-.09,Y+.72,Z+.61],[X+.09,Y+.72,Z+.61],[X+.09,Y+.9,Z+.61],[X-.09,Y+.9,Z+.61]);
    if(x>2)box('rail',Math.min(X-s*.16,X-s),Math.max(X-s*.16,X-s),Y+.82,Y+.88,Z-.03,Z+.03);}
  for(let z=-22;z>-37;z-=4.5){lampX(-6,z,Y+2.8,1);lampX(6,z,Y+2.8,-1);signX('sign'+(Math.round(-z)%2?0:2),-6,z-2,Y+1.6,1);signX('sign5',6,z-2,Y+1.6,-1);
    for(const x of [-2.5,2.5]){card('lamp',[x-.2,T-.05,z+1],[x+.2,T-.05,z+1],[x+.2,T-.05,z-1],[x-.2,T-.05,z-1]);torches.push([x,T-1,z]);}}
  card('sign5',[-1.3,C+.1,-37.45],[1.3,C+.1,-37.45],[1.3,C+1.4,-37.45],[-1.3,C+1.4,-37.45]);
  /* kapı yok: sola ve sağa dönen koridor; sol kapalı, sağ karanlık */
  area(-7,14,-40.5,-37.5);up('mfloor',-7,1.5,-40.5,-37.5,Y);up('rfloor',1.5,14,-40.5,-37.5,Y);dn('mceil',-7,1.5,-40.5,-37.5,C);dn('pit',1.5,14,-40.5,-37.5,C);
  wl('mwall',-7,-40.5,1.5,-40.5,Y,C);wl('rwall',1.5,-40.5,14,-40.5,Y,C);wl('mwall',-1.5,-37.5,-7,-37.5,Y,C);wl('rwall',14,-37.5,1.5,-37.5,Y,C);
  wl('pit',14,-40.5,14,-37.5,Y,C);wl('mwall',-7,-37.5,-7,-40.5,Y,C);
  /* sol taraf: kapalı kepenk ve bariyer */
  for(let y=Y;y<C-.1;y+=.24)box('steel',-4.75,-4.65,y,y+.18,-40.5,-37.5);
  card('barrier',[-4.2,Y+.7,-37.6],[-4.2,Y+.7,-40.4],[-4.2,Y+1.15,-40.4],[-4.2,Y+1.15,-37.6]);
  lampZ(-2.8,-40.5,Y+2.4,1);signX('sign6',-4.6,-39,Y+1.6,1);
  door=null;}

/* ---------- 5. bölüm: cadde (istasyon çıkışı, ana cadde, ara sokak, market, meydan) ---------- */
const SKY=[.04,.052,.095];
const cars=[];
function brickTex(u,v){const r=Math.floor(v*12),uu=u*6+(r%2?.5:0),fu=uu-Math.floor(uu),fv=v*12-r,gap=clamp((Math.min(Math.min(fu,1-fu)/6,Math.min(fv,1-fv)/12)-.004)/.006,0,1),
  g=fbm(u,v,32),t=.65+hash(Math.floor(uu)%6+r*7,3)*.6+(g-.5)*.4;return[70+(132*t-70)*gap,66+(62*t-66)*gap,62+(48*t-62)*gap,gap*(.8+g*.4)];}
function asphalt(u,v){const a=fbm(u,v,48),b=fbm(u,v,7),crack=Math.abs(fbm(u,v,9)-.5)<.006?.45:1,k=(.6+a*a*1.2+(b-.5)*.35)*crack;return[58*k,60*k,66*k,a*crack];}
function streetMaterials(flat){const M=c=>({c,n:flat});
  mat.asphalt=makeMaterial(asphalt,2);mat.brick=makeMaterial(brickTex,3);mat.pave=makeMaterial(tiles(4,4,[112,110,104],[50,48,46],false,.7),2);
  mat.conc=makeMaterial(tiles(2,3,[118,120,124],[70,70,74],true,.9),2);
  [[150,34,30],[36,66,120],[196,196,190],[190,150,30]].forEach((c,i)=>mat['car'+i]=M(flatColor(...c)));
  mat.burnt=M(flatColor(26,22,20));mat.tire=M(flatColor(14,14,16));mat.glass=M(flatColor(24,34,48));mat.army=M(flatColor(70,82,48));
  mat.windowlit=M(panel(64,64,g=>{g.fillStyle='#e9c170';g.fillRect(0,0,64,64);g.fillStyle='#4a3520';g.fillRect(30,0,4,64);g.fillRect(0,30,64,4);g.fillStyle='rgba(60,30,10,.6)';g.fillRect(4,34,22,30);}));
  mat.sandbag=makeMaterial(tiles(5,8,[150,128,88],[64,52,34],true,.8),3.5);
  mat.goods=M(panel(256,128,g=>{g.fillStyle='#2a2622';g.fillRect(0,0,256,128);for(let r=0;r<3;r++){g.fillStyle='#8c8f94';g.fillRect(0,38+r*43,256,5);
    for(let x=3,i=0;x<250;i++){const w=10+hash(i,r)*16,h=16+hash(i,r+5)*20;if(hash(i,r+9)>.22){g.fillStyle=`hsl(${hash(i,r+2)*360},55%,${30+hash(i,r+3)*30}%)`;g.fillRect(x,38+r*43-h,w,h);g.fillStyle='#eee';g.fillRect(x+2,38+r*43-h*.6,w-4,5);}x+=w+3;}}}));
  mat.sign7=M(sign('#0d5c63',g=>{g.font='900 46px system-ui';g.fillText('HASTANE',128,52);g.font='900 30px system-ui';g.fillText('ACİL ⬆',128,98);}));
  mat.sign8=M(sign('#a8431a',g=>{g.font='900 52px system-ui';g.fillText('MARKET',128,64);}));
  const plate=(c,a,b)=>M(sign(c,g=>{g.font='900 29px system-ui';g.fillText(a,128,48);g.fillText(b,128,92);}));
  mat.sign10=plate('#143c8c','LALE CADDESİ','HASTANE ➜');mat.sign11=plate('#143c8c','⬅ MARKET','ÇINAR SOKAK');mat.sign12=plate('#143c8c','⬅ GÜL SOKAK','DAR GEÇİT');
  mat.sign13=M(sign('#6a2a6e',g=>{g.font='900 44px system-ui';g.fillText('GİYİM',128,50);g.font='900 30px system-ui';g.fillText('MAĞAZASI',128,96);}));mat.sign14=plate('#143c8c','⬅ GİYİM','HASTANE ⬆');mat.sign15=plate('#143c8c','GÜL CADDESİ','➜');}
/* caddeye bakan bina cephesi: side -1 solda (x sabit), 1 sağda */
function facade(x,side,z0,z1,h,seed){const s=side;
  if(s<0)wl('brick',x,z0,x,z1,0,h,3);else wl('brick',x,z1,x,z0,0,h,3);
  box('conc',x-.12,x+.12,h,h+.25,z1,z0);box('conc',x-.1,x+.1,3.1,3.3,z1,z0);
  for(let y=1,f=0;y+1.3<h;y+=2.5,f++)for(let z=z0-.8,n=0;z-1.1>z1;z-=2.2,n++){const X=x-s*.03,lit=f>0&&hash(n+seed,f*3+1)>.8,a=s<0?z:z-1.1,b=s<0?z-1.1:z;
    card(lit?'windowlit':'glass',[X,y,a],[X,y,b],[X,y+1.35,b],[X,y+1.35,a]);box('conc',x-.1,x+.1,y-.12,y,z-1.2,z+.1);}}
function ground(m,x0,x1,z0,z1){up(m,x0,x1,z0,z1,0,3);}
function streetLamp(x,z,s){box('steel',x-.07,x+.07,0,4.4,z-.07,z+.07);box('steel',Math.min(x,x-s*1.1),Math.max(x,x-s*1.1),4.3,4.42,z-.05,z+.05);
  const X=x-s*1.1;dn('lamp',X-.22,X+.22,z-.16,z+.16,4.28);torches.push([X,3.9,z]);}
/* araba: uzun kenarı z ya da x boyunca; flip ters dönmüş */
function carShape(m,x,z,alongX,flip){const B=(mm,a0,a1,y0,y1,b0,b1)=>alongX?box(mm,x+b0,x+b1,y0,y1,z+a0,z+a1):box(mm,x+a0,x+a1,y0,y1,z+b0,z+b1);
  const Y=(a,b)=>flip?[1.55-b,1.55-a]:[a,b];
  B(m,-.85,.85,...Y(.35,.95),-1.9,1.9);B(m,-.78,.78,...Y(1.42,1.52),-.9,.7);B('glass',-.76,.76,...Y(.95,1.42),-1,.85);
  for(const a of [-.87,.63])for(const b of [-1.5,.9])B('tire',a,a+.24,...Y(0,.62),b,b+.6);
  B('lamp',-.65,-.35,...Y(.65,.8),1.9,1.93);B('redlamp',.35,.65,...Y(.65,.8),-1.93,-1.9);}
/* boom: vurulunca patlayan araba */
function car(x,z,n,o){o=o||{};if(!o.boom){carShape('car'+n,x,z,o.x,o.flip);return;}
  const keep=buf;buf={};carShape('car'+n,x,z,o.x,o.flip);box('redlamp',x-.12,x+.12,1.56,1.72,z-.12,z+.12);const ok=toMeshes(buf);
  buf={};carShape('burnt',x,z,o.x,o.flip);const dead=toMeshes(buf);buf=keep;
  const hw=o.x?1.9:.87,hd=o.x?.87:1.9;cars.push({x,z,n,flip:!!o.flip,y:0,hw,hd,hp:3,ok,dead});}
function busShape(x,z,len){box('car3',x-1.25,x+1.25,.5,3,z-len,z);for(let w=z-.5;w-1.2>z-len;w-=1.6)for(const s of [-1,1]){const X=x+s*1.27,a=s>0?w:w-1.2,b=s>0?w-1.2:w;card('glass',[X,1.5,a],[X,1.5,b],[X,2.6,b],[X,2.6,a]);}
  for(const zz of [z-1,z-len+1])for(const s of [-1,1])box('tire',x+s*1.05-.22,x+s*1.05+.22,0,.9,zz-.45,zz+.45);
  fires.push([x,3,z-1.2],[x+.6,3,z-2.6],[x-.5,2.4,z-.1]);torches.push([x,3.2,z+.6]);}
/* yürünebilir alan dikdörtgenlerden oluşur [x0,x1,z0,z1]; zemin ve bina cepheleri kenarlardan kendiliğinden çıkar.
   Böylece köşelerde yolun önünü kesen duvar kalmaz. holes: cephe konmayacak aralıklar [nx,nz,sabit,alt,üst] */
function city(rects,holes){const uniq=k=>[...new Set(rects.flatMap(r=>[r[k],r[k+1]]))].sort((a,b)=>a-b),X=uniq(0),Z=uniq(2),
    has=(x,z)=>rects.some(r=>x>r[0]&&x<r[1]&&z>r[2]&&z<r[3]),edges={};
  for(const r of rects)area(...r);
  for(let i=0;i+1<X.length;i++)for(let j=0;j+1<Z.length;j++){const x0=X[i],x1=X[i+1],z0=Z[j],z1=Z[j+1],mx=(x0+x1)/2,mz=(z0+z1)/2;if(!has(mx,mz))continue;
    up('asphalt',x0,x1,z0,z1,0,3);
    const add=(nx,nz,at,a,b)=>{const k=nx+','+nz+','+at;(edges[k]||(edges[k]=[])).push([a,b]);};
    if(!has(X[i]-.1,mz))add(-1,0,x0,z0,z1);if(!has(x1+.1,mz))add(1,0,x1,z0,z1);if(!has(mx,z0-.1))add(0,-1,z0,x0,x1);if(!has(mx,z1+.1))add(0,1,z1,x0,x1);}
  let seed=1;for(const k in edges){const [nx,nz,at]=k.split(',').map(Number);let runs=[];
    for(const [a,b] of edges[k].sort((p,q)=>p[0]-q[0])){const l=runs[runs.length-1];if(l&&a<=l[1]+.01)l[1]=b;else runs.push([a,b]);}
    for(const [hx,hz,ha,h0,h1] of holes||[])if(hx===nx&&hz===nz&&ha===at)runs=runs.flatMap(([a,b])=>[[a,Math.min(b,h0)],[Math.max(a,h1),b]]).filter(([a,b])=>b-a>.05);
    for(const [a,b] of runs){for(let u=a;u<b-.05;){const v=b-u<14?b:u+11;front(nx,nz,at,u,v,7+hash(seed,2)*5,seed++);u=v;}}}}
/* (nx,nz) yönüne bakınca görülen bina yüzü */
function front(nx,nz,at,u0,u1,h,seed){const rx=-nz,rz=nx,P=(u,y,out)=>nx?[at-nx*(out||0),y,u]:[u,y,at-nz*(out||0)],
    flip=(nx?rz:rx)<0,a=flip?u1:u0,b=flip?u0:u1,d=flip?-1:1,len=u1-u0,
    ledge=(c0,c1,y0,y1,t)=>{const p=P(c0,0,t),q=P(c1,0,-t);box('conc',Math.min(p[0],q[0]),Math.max(p[0],q[0]),y0,y1,Math.min(p[2],q[2]),Math.max(p[2],q[2]));};
  quad('brick',P(a,0),P(b,0),P(b,h),P(a,h),3);ledge(u0,u1,h,h+.25,.12);ledge(u0,u1,3.1,3.3,.1);
  for(let y=1,f=0;y+1.3<h;y+=2.5,f++)for(let t=.8,n=0;t+1.1<len;t+=2.2,n++){const c0=a+d*t,c1=a+d*(t+1.1),lit=f>0&&hash(n+seed,f*3+1)>.8;
    card(lit?'windowlit':'glass',P(c0,y,.03),P(c1,y,.03),P(c1,y+1.35,.03),P(c0,y+1.35,.03));ledge(Math.min(c0,c1)-.1,Math.max(c0,c1)+.1,y-.12,y,.1);}}
/* direkli sokak tabelası; yaw: 0 kuzeye yürüyene, 1 doğuya, 3 batıya bakar */
function streetSign(m,x,z,yaw){const [rx,rz]=DIR[(yaw+1)%4],[fx,fz]=DIR[yaw],P=(u,y)=>[x+rx*u-fx*.08,y,z+rz*u-fz*.08];
  box('steel',x-.06,x+.06,0,3.2,z-.06,z+.06);card(m,P(-1.1,2.2),P(1.1,2.2),P(1.1,3.3),P(-1.1,3.3));}
/* devrilmiş, yanan araçlarla kapatılmış yol */
function blockX(x0,x1,z){for(let x=x0+2,i=0;x<x1;x+=3.6,i++){car(x,z+(i%2?.5:-.3),i%4,{x:true,flip:i%3===1});if(i%2===0)fires.push([x,1.5,z+.4],[x+.5,1.1,z+.8]);torches.push([x,2,z+1.2]);}}
function blockZ(x,z0,z1){for(let z=z0+2,i=0;z<z1;z+=3.9,i++){car(x+(i%2?.4:-.3),z,(i+1)%4,{flip:i%2===0});if(i%2===0)fires.push([x-.3,1.6,z],[x,1.2,z+.6]);torches.push([x-1.2,2,z]);}}
/* mağaza içi: duvar, zemin, tavan */
function room(x0,x1,z0,z1,H,skip){area(x0,x1,z0,z1);up('mfloor',x0,x1,z0,z1,.004,1.6);dn('mceil',x0,x1,z0,z1,H,1.6);
  const no=skip||'';if(!no.includes('w'))wl('wwall',x0,z1,x0,z0,0,H);if(!no.includes('e'))wl('wwall',x1,z0,x1,z1,0,H);if(!no.includes('n'))wl('wwall',x0,z0,x1,z0,0,H);if(!no.includes('s'))wl('wwall',x1,z1,x0,z1,0,H);}
function ceilLamps(x,z0,z1,H){for(let z=z1-2;z>z0+1;z-=4){card('lamp',[x-.15,H-.02,z+.8],[x+.15,H-.02,z+.8],[x+.15,H-.02,z-.8],[x-.15,H-.02,z-.8]);torches.push([x,H-.5,z]);}}
/* açık kapı boşluğu olan vitrin; yaw yönünde yürüyen karşıdan görür. Kapı 2 m genişliğinde, w yarım genişlik */
function shopFront(x,z,yaw,w,name){const [rx,rz]=DIR[(yaw+1)%4],[fx,fz]=DIR[yaw],P=(u,y,o)=>[x+rx*u-fx*(o||0),y,z+rz*u-fz*(o||0)],
    face=(m,u0,u1,y0,y1,o,S)=>quad(m,P(u0,y0,o),P(u1,y0,o),P(u1,y1,o),P(u0,y1,o),S);
  for(const s of [-1,1]){face('wwall',s<0?-w:1,s<0?-1:w,0,.7,.02);face('wwall',s<0?-w:1,s<0?-1:w,2.5,3.6,.02);
    card('goods',P(s<0?-w:1.2,.7,.04),P(s<0?-1.2:w,.7,.04),P(s<0?-1.2:w,2.5,.04),P(s<0?-w:1.2,2.5,.04));
    for(const u of [1,w]){const p=P(s*u,0,.06);box('steel',p[0]-.07,p[0]+.07,0,2.6,p[2]-.07,p[2]+.07);}}
  face('wwall',-1,1,2.5,3.6,.02);card(name,P(-1.6,2.65,.12),P(1.6,2.65,.12),P(1.6,3.75,.12),P(-1.6,3.75,.12));
  torches.push(P(0,2.6,1.4));}
function shelves(xs,z0,z1){for(const x of xs)for(let z=z1;z-3.6>z0;z-=5){box('steel',x-.35,x+.35,0,.12,z-3.6,z);box('steel',x-.35,x+.35,1.75,1.85,z-3.6,z);
    for(const s of [-1,1]){const X=x+s*.36,a=s>0?z:z-3.6,b=s>0?z-3.6:z;card('goods',[X,.12,a],[X,.12,b],[X,1.75,b],[X,1.75,a]);}
    card('goods',[x-.36,.12,z+.01],[x+.36,.12,z+.01],[x+.36,1.75,z+.01],[x-.36,1.75,z+.01]);}}
/* askıda elbiseler ve vitrin mankenleri */
function racks(xs,z0,z1){for(const x of xs)for(let z=z1,n=0;z-3>z0;z-=4.4,n++){box('steel',x-.03,x+.03,1.62,1.68,z-3,z);for(const e of [z,z-3])box('steel',x-.04,x+.04,0,1.68,e-.04,e+.04);
    for(let u=.25,i=0;u<2.8;u+=.34,i++){const m='car'+(Math.abs(Math.round(x))+n+i)%4,len=.75+hash(i,n)*.35;box(m,x-.3,x+.3,1.55-len,1.55,z-u-.09,z-u+.09);}}}
function mannequin(x,z,m){box('steel',x-.03,x+.03,0,.8,z-.03,z+.03);box(m,x-.24,x+.24,.8,1.55,z-.13,z+.13);box('conc',x-.12,x+.12,1.62,1.9,z-.12,z+.12);box('steel',x-.25,x+.25,0,.04,z-.25,z+.25);}

function backWall(cx,B){wl('wwall',cx-6,B,cx-.9,B,0,3.6);wl('wwall',cx+.9,B,cx+6,B,0,3.6);wl('wwall',cx-.9,B,cx+.9,B,2.6,3.6);
  card('sign1',[cx-.8,2.7,B+.05],[cx+.8,2.7,B+.05],[cx+.8,3.5,B+.05],[cx-.8,3.5,B+.05]);for(const x of [-.98,.98])box('steel',cx+x-.08,cx+x+.08,0,2.6,B-.1,B+.1);}
function marketInside(cx,F){const B=F-22;room(cx-6,cx+6,B,F,3.6,'ns');backWall(cx,B);shelves([cx-4.6,cx-2.5,cx+2.5,cx+4.6],B,F-4);for(const x of [-3.5,0,3.5])ceilLamps(cx+x,B,F,3.6);}
function clothesInside(cx,F){const B=F-20;room(cx-6,cx+6,B,F,3.6,'ns');backWall(cx,B);racks([cx-4.4,cx-2.6,cx+2.6,cx+4.4],B,F-5);
  for(const x of [-5.3,5.3])for(let i=0;i<3;i++)mannequin(cx+x,F-7-i*5,'car'+i);for(const x of [-3.5,0,3.5])ceilLamps(cx+x,B,F,3.6);}
/* 1) metro çıkışı, geniş cadde, sağa dönüş, kapalı yol, markete giriş */
function makeStreet1(){const Y=3.6;
  area(-1.5,1.5,-18,2);up('mfloor',-1.5,1.5,-8,2,0);dn('mceil',-1.5,1.5,-8,2,3);wl('mwall',-1.5,2,-1.5,-8,0,3);wl('mwall',1.5,-8,1.5,2,0,3);wl('pit',1.5,2,-1.5,2,0,3);
  for(const z of [0,-5]){lampX(-1.5,z,2.4,1);lampX(1.5,z-2.5,2.4,-1);}
  stairsZ(-1.5,1.5,-8,-18,0,Y,'mrib');wl('mwall',-1.5,-8,-1.5,-18,0,Y+1.1);wl('mwall',1.5,-18,1.5,-8,0,Y+1.1);dn('mceil',-1.5,1.5,-11,-8,3);
  signX('sign1',-1.5,-7,1.8,1);
  const first=buf,t0=torches.length,f0=fires.length,c0=cells.length;buf={};
  city([[-7,7,-51,-18],[-7,29,-51,-37]],[[0,1,-18,-1.5,1.5],[0,-1,-51,14,26]]);
  for(let z=-20;z>-36;z-=4)card('yellow',[-.08,.012,z],[.08,.012,z],[.08,.012,z-2],[-.08,.012,z-2]);
  for(let x=6;x<17;x+=4)card('yellow',[x,.012,-43.92],[x+2,.012,-43.92],[x+2,.012,-44.08],[x,.012,-44.08]);
  for(const [x,z,k] of [[-5.4,-24,-1],[5.4,-32,1],[-5.4,-42,-1]])streetLamp(x,z,k);
  car(-4.2,-27,0,{boom:true});car(4.3,-25,2,{flip:true});busShape(-5,-31,7);car(4.4,-35,1,{boom:true});car(12,-39,3,{boom:true,x:true});
  streetSign('sign10',3.5,-49.5,0);streetSign('sign11',17,-39.5,1);
  blockZ(25.5,-51,-37);shopFront(20,-51,0,6,'sign8');
  marketInside(20,-51);
  /* cadde merdivenin tepesine kaldırılır */
  for(const k in buf){const v=buf[k];for(let i=1;i<v.length;i+=11)v[i]+=Y;(first[k]||(first[k]=[])).push(...v);}buf=first;
  for(const t of torches.slice(t0))t[1]+=Y;for(const t of fires.slice(f0))t[1]+=Y;
  for(const k of cars){for(const m of [...k.ok,...k.dead])gl.deleteBuffer(m.b);}const list=cars.splice(0);
  for(const k of list)raise(k,Y);door=null;}
/* patlayan arabayı yukarı taşır */
function raise(k,Y){const keep=buf,o={x:k.hw>k.hd,flip:k.flip};const lift=()=>{for(const m in buf){const v=buf[m];for(let i=1;i<v.length;i+=11)v[i]+=Y;}return toMeshes(buf);};
  buf={};carShape('car'+k.n,k.x,k.z,o.x,o.flip);box('redlamp',k.x-.12,k.x+.12,1.56,1.72,k.z-.12,k.z+.12);const ok=lift();
  buf={};carShape('burnt',k.x,k.z,o.x,o.flip);const dead=lift();buf=keep;cars.push({...k,y:Y,ok,dead});}

/* 2) market, arka kapı, balkonlu dar sokak, sola dönüş */
function makeStreet2(){marketInside(0,4);wl('wwall',6,4,-6,4,0,3.6);
  city([[-2,2,-38,-18],[-11,2,-38,-34],[-25,-11,-101,-33],[-38,-11,-101,-87]],[[0,1,-18,-2,2],[0,-1,-101,-34,-22]]);
  const balcony=(x0,x1,z0,z1,y,rail)=>{box('steel',x0,x1,y,y+.08,z0,z1);const [a,b,c,d]=rail;box('steel',a,b,y+.9,y+.96,c,d);box('steel',a,b,y+.45,y+.49,c,d);};
  for(let z=-22,n=0;z>-33;z-=3.6,n++)for(const y of [2.7,5.2]){const s=n%2?1:-1;balcony(Math.min(s*2,s*1.35),Math.max(s*2,s*1.35),z-.9,z+.9,y,[Math.min(s*1.35,s*1.4),Math.max(s*1.35,s*1.4),z-.9,z+.9]);}
  for(let x=-4,n=0;x>-9;x-=3.6,n++)for(const y of [2.7,5.2]){const z=n%2?-38:-34,e=n%2?-37.35:-34.65;balcony(x-.9,x+.9,Math.min(z,e),Math.max(z,e),y,[x-.9,x+.9,e-.03,e+.02]);}
  for(const [x,z] of [[-1.7,-24],[1.7,-31],[-6,-37.7],[-9,-34.3]]){box('army',x-.3,x+.3,0,1.05,z-.6,z+.6);torches.push([x*.8,2.6,z]);card('lamp',[x-.15,2.9,z],[x+.15,2.9,z],[x+.15,3.05,z],[x-.15,3.05,z]);}
  torches.push([0,2.6,-20],[0,2.8,-35.5],[-6,2.8,-36]);streetSign('sign12',.9,-37.4,0);streetSign('sign15',-23,-37,3);wideStreet(-18,-48);door=null;}

/* 3) geniş cadde, düz; sonu kapalı, kıyafet mağazasına giriş */
function wideStreet(cx,F){for(let z=F;z>F-42;z-=4)card('yellow',[cx-.08,.012,z],[cx+.08,.012,z],[cx+.08,.012,z-2],[cx-.08,.012,z-2]);
  for(let z=F-5,i=0;z>F-42;z-=9,i++)streetLamp(cx+(i%2?-5.4:5.4),z,i%2?-1:1);
  for(const [x,z,n,o] of [[-4,-9,0,{boom:true}],[4.2,-14,2,{boom:true}],[-4.3,-22,3],[3.9,-27,1,{flip:true}],[-3.9,-34,2,{boom:true}],[4.4,-44,0,{boom:true}]])car(cx+x,F+z,n,o);
  busShape(cx+5,F-30,8);blockX(cx-3,cx+7,F-50.5);blockZ(cx-18,F-53,F-39);shopFront(cx-10,F-53,0,6,'sign13');streetSign('sign14',cx+4,F-42,0);clothesInside(cx-10,F-53);}
function makeStreet3(){city([[-7,7,-53,3],[-20,7,-53,-39]],[[0,-1,-53,-16,-4]]);wideStreet(0,0);door=null;}

/* 4) mağaza, arka kapı, düz yol, hastanenin araç giriş bariyeri */
function makeStreet4(){clothesInside(0,4);wl('wwall',6,4,-6,4,0,3.6);
  city([[-7,7,-52,-16],[-11,11,-90,-52]],[[0,1,-16,-7,7],[0,-1,-90,-11,11]]);wl('brick',-7,-16,-6,-16,0,8,3);wl('brick',6,-16,7,-16,0,8,3);
  for(let z=-18;z>-48;z-=4)card('yellow',[-.08,.012,z],[.08,.012,z],[.08,.012,z-2],[-.08,.012,z-2]);
  for(let z=-22,i=0;z>-52;z-=8,i++)streetLamp(i%2?-5.4:5.4,z,i%2?-1:1);
  car(-4,-24,1,{boom:true});car(4.2,-33,0,{boom:true});car(-4.2,-40,3,{flip:true});
  /* araç giriş bariyeri: kulübe, kalkmış kol */
  const B=-49;for(const s of [-1,1]){box('conc',Math.min(s*3.2,s*7),Math.max(s*3.2,s*7),0,.9,B-.3,B+.3);box('steel',s*3-.15,s*3+.15,0,1.3,B-.15,B+.15);}
  box('car2',3.6,5.4,.9,2.5,B-1,B+1);card('windowlit',[3.9,1.3,B+1.02],[5.1,1.3,B+1.02],[5.1,2.2,B+1.02],[3.9,2.2,B+1.02]);
  card('barrier',[-3,1.1,B],[-1.2,3.6,B],[-1.45,3.8,B],[-3.2,1.3,B]);card('redlamp',[-3.1,1.35,B+.17],[-2.9,1.35,B+.17],[-2.9,1.55,B+.17],[-3.1,1.55,B+.17]);streetSign('sign7',-4.6,-46,0);torches.push([0,3,B+1]);
  forecourt(-58);door=null;}
function hospital(Z,W,f){f=f||1;wl('conc',-W,Z,-1.4,Z,0,12,3);wl('conc',1.4,Z,W,Z,0,12,3);wl('conc',-1.4,Z,1.4,Z,2.7,12,3);
  for(let y=3.4;y<11;y+=2)for(let x=-W+.5;x<W-1;x+=1.6)card(hash(x*3,y)>.35?'windowlit':'glass',[x,y,Z+.05],[x+1,y,Z+.05],[x+1,y+1.2,Z+.05],[x,y+1.2,Z+.05]);
  const F=Z+.9*f,sx=2.2*f;card('sign7',[-sx,2.8,F],[sx,2.8,F],[sx,4.6,F],[-sx,4.6,F]);if(f>0)card('windowlit',[-1.4,0,Z-.3],[1.4,0,Z-.3],[1.4,2.7,Z-.3],[-1.4,2.7,Z-.3]);
  for(const x of [-1.5,1.5])box('steel',x-.1,x+.1,0,2.7,Math.min(Z-.1*f,F),Math.max(Z-.1*f,F));torches.push([-3,3,Z+4*f],[3,3,Z+4*f],[0,2.4,Z+1.5*f]);}
function ambulance(x,z){box('car2',x-1.1,x+1.1,.5,2.4,z-2.2,z+1);box('car2',x-1,x+1,.5,1.7,z+1,z+2.2);card('glass',[x-.85,1.15,z+2.22],[x+.85,1.15,z+2.22],[x+.85,1.65,z+2.22],[x-.85,1.65,z+2.22]);
  const X=x>0?x-1.12:x+1.12,s=x>0?-1:1;card('redlamp',[X,1.2,z+s],[X,1.2,z-s],[X,1.45,z-s],[X,1.45,z+s]);box('redlamp',x-.5,x+.5,2.4,2.55,z+.6,z+.9);
  for(const a of [-1.05,.85])for(const b of [-1.6,1.1])box('tire',x+a,x+a+.2,0,.65,z+b,z+b+.65);torches.push([x,2.8,z+1]);}

/* 5) hastanenin önü: otopark, ambulanslar, tek büyük patron. İçeri girilmeden oyun biter. F başlangıç çizgisi */
function forecourt(F){hospital(F-32,11);
  for(let z=F;z>F-28;z-=4)card('yellow',[-.08,.012,z],[.08,.012,z],[.08,.012,z-2],[-.08,.012,z-2]);
  ambulance(-5.5,F-12);ambulance(5.8,F-20);
  for(const [x,z,n,o] of [[6,-6,1,{boom:true}],[-6,-22,3,{boom:true}],[-7.5,-3,0],[7.5,-13,2,{flip:true}]])car(x,F+z,n,o);
  for(const [x,z,k] of [[-8.5,-8,-1],[8.5,-8,1],[-8.5,-24,-1],[8.5,-24,1]])streetLamp(x,F+z,k);
  for(const x of [-4,4])box('conc',x-1.6,x+1.6,0,.6,F-26.3,F-25.7);fires.push([-6,1.6,F-22],[6,1.6,F-6]);}
function makeHospital(){city([[-11,11,-32,4]],[[0,-1,-32,-11,11]]);forecourt(0);door=null;}

/* ---------- gölgelendirici ---------- */
const VS=`attribute vec3 p,n,t;attribute vec2 uv;uniform mat4 VP;varying vec3 P,N,T;varying vec2 U;void main(){P=p;N=n;T=t;U=uv;gl_Position=VP*vec4(p,1.);}`;
const FS=`precision highp float;varying vec3 P,N,T;varying vec2 U;uniform sampler2D C,M;uniform vec3 eye,L[8],LC,AMB,FOG;uniform float dens;uniform float emit,F[8],glow,flashA,white,alpha,muzzle;uniform vec3 TINT;
void main(){vec4 c=texture2D(C,U);
 if(glow>.5){vec2 q=U-.5;q.x*=1.6+.3*sin(U.y*9.+F[0]*20.);float d=length(q),a=smoothstep(.5,0.,d);gl_FragColor=vec4(vec3(1.,.5+a*.4,.12+a*a*.6)*a*1.5,a);return;}
 if(c.a<.5)discard;
 vec3 n=normalize(N),t=normalize(T),b=cross(n,t),m=texture2D(M,U).xyz*2.-1.;vec3 nn=normalize(t*m.x-b*m.y+n*m.z);
 if(emit>.5){float q=length(eye-P);gl_FragColor=vec4(mix(FOG,c.rgb,clamp(exp(-(q-6.)*dens*.6),0.,1.)),alpha);return;}
 vec3 lit=AMB;
 for(int i=0;i<8;i++){vec3 d=L[i]-P;float r=length(d);lit+=LC*F[i]*max(dot(nn,d/r),0.)*2.2/(1.+.22*r+.28*r*r);}
 vec3 e=eye-P;float r=length(e);lit+=(vec3(.55,.58,.66)+vec3(1.3,.9,.4)*muzzle*.35)*max(dot(nn,e/r),0.)*1.5/(1.+.12*r+.09*r*r);
 vec3 col=c.rgb*lit*TINT;col=mix(col,vec3(1.,.35,.3),white*.22);col=col/(1.+col*.35)*1.3;
 col=mix(FOG,col,clamp(exp(-(r-4.)*dens),0.,1.));gl_FragColor=vec4(col,alpha);}`;
function init(){if(gl)return true;gl=glc.getContext('webgl',{antialias:true,alpha:false});if(!gl)return false;
  const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(s));return s;};
  prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,VS));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){console.error(gl.getProgramInfoLog(prog));gl=null;return false;}
  gl.useProgram(prog);for(const a of ['p','n','t','uv']){loc[a]=gl.getAttribLocation(prog,a);gl.enableVertexAttribArray(loc[a]);}
  for(const u of ['VP','C','M','eye','L','F','LC','AMB','FOG','dens','emit','glow','white','alpha','muzzle','TINT'])loc[u]=gl.getUniformLocation(prog,u);
  gl.uniform1i(loc.C,0);gl.uniform1i(loc.M,1);
  mat.wall=makeMaterial(blocks(6,4,[112,106,96],[38,34,30]),3.2);mat.floor=makeMaterial(blocks(4,3,[88,82,74],[24,22,20]),3);
  mat.ceil=makeMaterial(blocks(8,6,[82,78,74],[30,28,26]),2.5);mat.rib=makeMaterial(blocks(5,2,[138,128,112],[40,36,30]),3);mat.door=makeMaterial(wood,3);
  const flat=canvasOf(2,new Uint8ClampedArray([128,128,255,255,128,128,255,255,128,128,255,255,128,128,255,255]));mat.flat=texture(flat);
  metroMaterials(mat.flat);railMaterials(mat.flat);streetMaterials(mat.flat);hospitalMaterials(mat.flat);dyn=gl.createBuffer();return true;}
function sprite(a){let t=sprites.get(a);if(t)return t;if(!a.im.complete||!a.im.naturalWidth)return null;const k=document.createElement('canvas');k.width=2048;k.height=1024;k.getContext('2d').drawImage(a.im,0,0,2048,1024);t=texture(k,{clamp:true});sprites.set(a,t);return t;}
function draw(buffer,count,col,nor){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.vertexAttribPointer(loc.p,3,gl.FLOAT,false,44,0);gl.vertexAttribPointer(loc.n,3,gl.FLOAT,false,44,12);gl.vertexAttribPointer(loc.t,3,gl.FLOAT,false,44,24);gl.vertexAttribPointer(loc.uv,2,gl.FLOAT,false,44,36);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,nor);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,col);gl.drawArrays(gl.TRIANGLES,0,count);}
function drawQuad(a,b,c,d,col,nor,uv){const sv=buf;buf={};quad('q',a,b,c,d,1);const v=buf.q;buf=sv;
  const U=uv||[[0,1],[1,1],[1,0],[0,0]];[0,1,2,0,2,3].forEach((k,i)=>{v[i*11+9]=U[k][0];v[i*11+10]=U[k][1];});
  gl.bindBuffer(gl.ARRAY_BUFFER,dyn);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.DYNAMIC_DRAW);draw(dyn,6,col,nor);}

/* ---------- oyun ---------- */
let ambNow=null,on=false,S=null,eye=[0,1.6,0],camY=0,yawC=0,pitch=0,VP=null,W2=0,H2=0;
/* ---------- online (2-4 kişi) ----------
   Dünya (bölüm, zombiler, kutular) oyunu kuranda hesaplanır. Herkes kendi karakterini, canını ve mermisini kendi telefonunda tutar;
   katılanlar yerini ve vuruşlarını gönderir, kuran olanları herkese dağıtır. */
let NET=null,caps=[];
const guest=()=>!!NET&&NET.role==='guest';
const others=()=>NET?NET.p.map((q,i)=>({q,i})).filter(o=>o.i!==NET.me&&o.q.used&&o.q.on):[];
const meP=()=>NET.p[NET.me];
const alive=i=>{const q=NET.p[i];return q.used&&q.on&&(i===NET.me?S.hp:q.hp)>0;};
const living=()=>[0,1,2,3].filter(alive);
/* en öndeki oyuncunun yolu: duraklar ve kapılar ona göre açılır */
const lead=()=>NET?Math.max(0,...living().map(i=>i===NET.me?S.s:NET.p[i].s)):S.s;
/* zombinin kovaladığı oyuncu */
function target(z){if(!NET)return{i:0,s:S.s,off:S.off};const L=living();if(!L.includes(z.tg))z.tg=L.length?L[z.id%L.length]:NET.me;
  return z.tg===NET.me?{i:z.tg,s:S.s,off:S.off}:{i:z.tg,s:NET.p[z.tg].s,off:NET.p[z.tg].off};}
function send(to,k,v){NET.ev.push({n:++NET.en,to,k,v});if(NET.ev.length>24)NET.ev.shift();}
/* oyuncuya zarar: kendimse hemen, değilse onun telefonuna yolla */
function damageTo(i,n){if(!NET||i===NET.me){if(S.hp>0)hurt(n);}else send(i,'hurt',n);}
/* herkese can; revive: ölen de geri döner */
function healAll(n,revive){if(!NET){S.hp=Math.min(100,S.hp+n);return;}heal(n,revive);send(-1,revive?'revive':'heal',n);}
function heal(n,revive){if(S.hp>0)S.hp=Math.min(100,S.hp+n);else if(revive)S.hp=50;}
/* sahne online oyunda oyunu durdurmaz: yazılar altta akar */
function runEv(i){const e=(GATES[gate].ev||[])[i];if(!e)return;for(const l of e.lines){const o=l[2]||{};caps.push({who:l[0],text:l[1],t:3});if(o.sfx)SFX[o.sfx]();
    if(o.do==='heal')heal(100,true);if(o.do==='giant')giant();}}
function giant(){const p=point(END-9.5,0);S.props.push({t:3,bi:4,x:p[0],z:p[2],h:4.8,walk:-.7,tint:[.8,.62,.62]});torches.push([p[0],3.5,p[2]-2.5]);}
const act=(...a)=>{NET.acts.push(a);if(NET.acts.length>40)NET.acts.shift();};
/* kuran: katılanın yerini ve yaptıklarını uygular */
function input(i,d){if(!NET||!S||guest())return;const q=NET.p[i];if(!q||!q.used)return;q.on=true;
  if(Array.isArray(d.p))[q.s,q.off,q.x,q.z,q.hp]=d.p.map(Number);if(d.gate!==gate)return;
  for(const [k,a,b,h] of d.acts||[]){
    if(k==='hit'){const z=S.z.find(z=>z.id===a);if(!z||z.dead)continue;z.hp-=+b||0;z.flash=.12;if(z.ice>.3)z.ice=.3;if(z.arm>0&&!z.back){z.arm=0;z.atk=1.6;}
      if(z.hp<=0){kill(z,i);if(h&&NET.p[i])NET.p[i].heads++;}}
    else if(k==='take'){const n=S.items.findIndex(m=>m.id===a);if(n<0)continue;if(S.items[n].type==='bomba')bomb(q.s,i);S.items.splice(n,1);}
    else if(k==='car'){if(cars[a]&&cars[a].hp>0)explode(cars[a]);}}}
/* kuran: herkese gönderilen durum */
function snapshot(){if(!NET||!S)return null;const me=meP();Object.assign(me,{s:S.s,off:S.off,x:S.x,z:S.z0,hp:S.hp});const r=v=>+(+v).toFixed(2);
  return{gate,stop:S.stop,fight:S.fight?1:0,door:r(S.door),part:S.part,fly:S.fly!=null?1:0,over:S.over?1:0,won:S.won?1:0,kills:S.kills,total:S.total,
    p:NET.p.map(q=>[q.used?1:0,q.on?1:0,q.hp,q.score,q.kills,r(q.s),r(q.off),r(q.x),r(q.z)]),ev:NET.ev,
    z:S.z.map(z=>[z.id,z.t,z.sp||0,z.boss?1:0,z.bi,r(z.s),r(z.off),Math.round(z.hp),z.max,z.dead?1:0,r(z.dy||0),r(z.arm),r(z.crouch),r(z.ice),z.name||0]),
    items:S.items.map(m=>[m.id,m.type,r(m.s),r(m.off),r(m.t)]),cars:cars.map((k,i)=>k.hp<=0?i:-1).filter(i=>i>=0)};}
/* katılan: kurandan gelen durum */
function apply(d){if(!guest()||!S)return;
  d.p.forEach(([used,on,hp,score,kills,ps,off,x,z],i)=>{const q=NET.p[i];Object.assign(q,{used:!!used,on:!!on,score,kills});if(i!==NET.me)Object.assign(q,{hp,s:ps,off,x,z});});
  if(S.over)return;S.kills=d.kills;S.total=d.total;S.score=meP().score;
  if(d.gate!==gate){load3(d.gate);S.fade=GATES[d.gate-1]&&GATES[d.gate-1].link?0:1;}
  S.stop=d.stop;S.fight=!!d.fight;S.door=d.door;S.part=d.part;
  for(const e of d.ev){if(e.n<=NET.seen)continue;NET.seen=e.n;if(e.to>=0&&e.to!==NET.me)continue;
    if(e.k==='hurt'){if(S.hp>0)hurt(e.v);}else if(e.k==='spit'){const z=S.z.find(z=>z.id===e.v[0]);if(S.hp>0)if(!z||!spit(z,e.v[1]))hurt(e.v[1]);}
    else if(e.k==='heal')heal(e.v);else if(e.k==='revive')heal(e.v,true);else if(e.k==='ev')runEv(e.v);}
  const old=new Map(S.z.map(z=>[z.id,z]));
  S.z=d.z.map(([id,t,sp,boss,bi,zs,off,hp,max,dead,dy,arm,crouch,ice,name])=>{const z=old.get(id)||{id,t,sp,boss:!!boss,bi,s:zs,off,ph:id,dead:0,flash:0};old.delete(id);
    Object.assign(z,{ts:zs,toff:off,hp,max,dy,arm,crouch,ice,name:name||null});if(dead&&!z.dead){z.dead=.001;}return z;});
  for(const z of old.values())if(z.dead&&z.dead<1.4)S.z.push(z);
  S.items=d.items.filter(m=>!NET.taken.has(m[0])).map(([id,type,ms,off,t])=>({id,type,s:ms,off,t}));
  for(const i of d.cars)if(cars[i]&&cars[i].hp>0)explode(cars[i]);
  if(d.fly&&S.fly==null)board();
  if(d.over)end(!!d.won);}
function guestUpdate(dt){if(S.fade>0)S.fade-=dt*1.4;S.peek=0;const st=STOPS[S.stop];
  if(S.door>0){S.s=Math.min(END+1.2,S.s+dt*1.4);follow(dt);if(GATES[gate].open)S.fade=Math.min(1,S.door);}
  else walk(dt,st?st.s:GATES[gate].link||GATES[gate].heli?END:endS());
  for(const z of S.z){z.flash=Math.max(0,z.flash-dt);if(z.dead){z.dead+=dt;continue;}z.ph+=dt*(2+TYPES[z.t].speed*3);const k=Math.min(1,dt*10);z.s+=(z.ts-z.s)*k;z.off+=(z.toff-z.off)*k;}
  for(let i=S.shots.length-1;i>=0;i--){const q=S.shots[i];q.t+=dt;if(q.t>=q.dur){S.shots.splice(i,1);if(S.hp>0)hurt(q.dmg);}}
  for(const q of S.props)if(q.walk)q.z+=q.walk*dt;
  S.items=S.items.filter(m=>{m.t+=dt;return !(S.hp>0&&take(m));});
  zombieVoices(S.z,dt);S.z=S.z.filter(z=>z.dead<1.4);}
/* gönderilecek bilgi (katılan) */
function report(){if(!guest()||!S)return null;const r=v=>+(+v).toFixed(2),a=NET.acts;NET.acts=[];return{gate,p:[r(S.s),r(S.off),r(S.x),r(S.z0),S.hp],acts:a};}
/* online oyunu başlat: role, sıra numaram, oyuncu listesi, başlangıç kısmı */
function coop(role,me,slots,n){NET={role,me,p:[0,1,2,3].map(i=>({used:slots.includes(i),on:slots.includes(i),hp:100,score:0,kills:0,heads:0,s:0,off:0,x:0,z:0})),ev:[],en:0,seen:0,acts:[],taken:new Set()};caps=[];start(n,null,true);}
function presence(i,on){if(NET&&NET.p[i])NET.p[i].on=on;}
/* takım arkadaşları: gördüğün yerde kendi renginde */
function drawMates(){for(const {q,i} of others()){const base=[q.x,point(q.s,0)[1],q.z],f=screenOf(base),h=screenOf([base[0],base[1]+1.75,base[2]]);if(!f||!h||!canSee(eye,base))continue;
    const H=f[1]-h[1];if(H<8||H>innerHeight*1.5)continue;const x=f[0];c.save();c.globalAlpha=q.hp>0?.85:.35;c.fillStyle=PCOL[i];
    c.beginPath();c.arc(x,h[1]+H*.1,H*.09,0,TAU);c.fill();c.fillRect(x-H*.14,h[1]+H*.21,H*.28,H*.4);c.fillRect(x-H*.12,h[1]+H*.61,H*.09,H*.39);c.fillRect(x+H*.03,h[1]+H*.61,H*.09,H*.39);
    c.globalAlpha=1;c.textAlign='center';c.font='900 13px system-ui';c.strokeStyle='#000';c.lineWidth=3;const t='O'+(i+1)+(q.hp>0?' ❤'+q.hp:' öldü');c.strokeText(t,x,h[1]-6);c.fillText(t,x,h[1]-6);c.restore();}}
/* ---------- haritacık: yukarısı baktığın yön ---------- */
let mapWalls=[];
function mapLines(){const seen=new Set();mapWalls=[];for(const w of walls){if(Math.hypot(w[2]-w[0],w[3]-w[1])<.5)continue;const k=w.slice(0,4).map(v=>Math.round(v*2)).join();if(seen.has(k))continue;seen.add(k);mapWalls.push(w);}}
function minimap(W){const R=58,X=W-R-8,Y=68+R,K=R/17,fx=Math.sin(camY),fz=-Math.cos(camY),floor=point(S.s,0)[1];
  const P=(x,z)=>{const dx=x-S.x,dz=z-S.z0;return[X+(-fz*dx+fx*dz)*K,Y-(fx*dx+fz*dz)*K];};
  c.save();c.beginPath();c.arc(X,Y,R,0,TAU);c.fillStyle='rgba(6,10,16,.72)';c.fill();c.clip();
  c.strokeStyle='rgba(170,190,215,.75)';c.lineWidth=1.5;c.beginPath();
  for(const w of mapWalls){if(w[5]<floor+.5||w[4]>floor+1.5||Math.abs((w[0]+w[2])/2-S.x)>28||Math.abs((w[1]+w[3])/2-S.z0)>28)continue;const a=P(w[0],w[1]),b=P(w[2],w[3]);c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);}c.stroke();
  /* gidilecek yol */
  c.strokeStyle='#8ee03c';c.lineWidth=3;c.setLineDash([5,4]);c.beginPath();let first=true;for(let u=S.s;u<=END+.01;u+=1){const q=point(Math.min(u,END),0),a=P(q[0],q[2]);first?c.moveTo(a[0],a[1]):c.lineTo(a[0],a[1]);first=false;}c.stroke();c.setLineDash([]);
  const dot=(x,z,col,r,edge)=>{let [a,b]=P(x,z);const dx=a-X,dy=b-Y,d=Math.hypot(dx,dy);if(d>R-5){if(!edge)return;a=X+dx/d*(R-5);b=Y+dy/d*(R-5);}c.fillStyle=col;c.beginPath();c.arc(a,b,r,0,TAU);c.fill();};
  {const q=point(END,0);dot(q[0],q[2],'#ffd21f',4.5,true);}
  for(const m of S.items){const q=point(m.s,m.off);dot(q[0],q[2],m.type==='can'?'#fff':'#ffb02e',3);}
  for(const z of S.z){if(z.dead)continue;const q=point(z.s,z.off);dot(q[0],q[2],'#ff3b2f',z.boss?6:3.4,true);}
  for(const {q,i} of others())dot(q.x,q.z,PCOL[i],4.2,true);
  c.fillStyle=NET?PCOL[NET.me]:'#fff';c.strokeStyle='#000';c.lineWidth=1.5;c.beginPath();c.moveTo(X,Y-8);c.lineTo(X+6,Y+6);c.lineTo(X,Y+3);c.lineTo(X-6,Y+6);c.closePath();c.fill();c.stroke();
  c.restore();c.strokeStyle='rgba(255,255,255,.5)';c.lineWidth=2;c.beginPath();c.arc(X,Y,R,0,TAU);c.stroke();}

/* kaldığın yer: her kısmın başında telefona yazılır */
const SAVE='zombiex-devam';
const saved=()=>{const k=load(SAVE,null);return k&&k.gate>=0&&k.gate<GATES.length?k:null;};
/* yeni kapının mekânını kur */
function checkpoint(){if(NET)return;save(SAVE,{gate,at:S.part,from:S.from,diff:prefs.diff,score:S.score,kills:S.kills,heads:S.heads});}
function load3(n){endCine&&endCine();
  /* kapıdan yürüyerek geçişte duruş ve bakış korunur */
  const seam=S.x!=null&&n===gate+1&&GATES[gate].link,off=seam?S.off:0,turn=seam?wrap(yawC-headingAt(END)):0;
  setGate(n);build();Object.assign(S,{cine:null,ev:0,peek:0,s:0,stop:0,fight:false,z:[],queue:[],shots:[],items:[],bossN:0,door:0,look:0,looked:false,fade:1,banner:'',bannerT:0,off,moving:0,part:0,fly:null});{const p=point(0,off);S.x=p[0];S.z0=p[2];}yawC=headingAt(0)+turn;if(!seam){pitch=0;userPitch=0;}lock=null;parts=[];floats=[];
  if(NET){NET.taken.clear();return;}
  save(SAVE,{gate:n,from:S.from,diff:prefs.diff,score:S.score,kills:S.kills,heads:S.heads});}
function start(from,keep,online){if(!online)NET=null;const n=from>0?from:0;const ok=init();if(!ok){$('note').textContent='';alert('Bu cihazda 3 boyutlu çizim (WebGL) açılamadı.');return;}
  if(online){stop0();stopCamera();}else menu();audio();on=true;glc.hidden=false;if(keep&&DIFF[keep.diff])prefs.diff=keep.diff;syncDiff();crowd(DIFF[prefs.diff].count);
  const first=keep?keep.from|0:n;
  S={spawnT:0,hp:100,from:first,score:keep?keep.score|0:0,kills:keep?keep.kills|0:0,heads:keep?keep.heads|0:0,total:GATES.slice(first).reduce((t,g)=>t+g.waves.flat().length,0),paused:false,over:false,step:0,id:1,nth:0};
  load3(n);reloadT=0;cool=.3;hurtA=0;for(const k in WEAPONS)if(WEAPONS[k].mag)ammo[k]=WEAPONS[k].mag;
  if(GATES[n].parts&&keep&&keep.at>0){const at=keep.at,s0=GATES[n].parts[at],p=point(s0,0);S.s=s0;S.part=at;S.x=p[0];S.z0=p[2];yawC=headingAt(s0);
    S.stop=STOPS.findIndex(q=>q.s>=s0);S.ev=(GATES[n].ev||[]).filter(e=>e.s<s0).length;checkpoint();}
  loose();show(null);$('hud').hidden=false;$('team').innerHTML=$('team')._h='';$('note').textContent='';setWeapon(prefs.weapon);keepAwake();resize3();}
function resume(){const k=saved();if(k)start(k.gate,k);}
function stop0(){if(S)S.fly=null;}
function stop(){NET=null;caps=[];$('team').style.right='';loose();try{speechSynthesis.cancel()}catch(e){}on=false;S=null;glc.hidden=true;$('hud').classList.remove('cine');}
function resize3(){const r=Math.min(1.5,devicePixelRatio||1);W2=Math.round(innerWidth*r);H2=Math.round(innerHeight*r);glc.width=W2;glc.height=H2;}
addEventListener('resize',()=>{if(on)resize3();});
/* bakış: küçük itişte ince ayar, sona doğru hızlanır; nişan zombiye yakınken yavaşlar ve ona doğru kayar */
const SENS={dusuk:.65,orta:1,yuksek:1.6};
function steer(dt,t){let x=0,y=0;if(t){const m=Math.hypot(t.x,t.y);if(m>.12){const u=Math.min(1,(m-.12)/.88),k=(.25*u+.75*u*u*u)/m;x=t.x*k;y=t.y*k;}}
  const W=innerWidth,H=innerHeight,asp=W/H,fov=clamp(2*Math.atan(Math.tan(27*Math.PI/180)/asp),58*Math.PI/180,84*Math.PI/180),focal=H/2/Math.tan(fov/2);
  let near=null,best=1e9;if(VP)for(const o of visibleZ()){const dx=o.p.x-W/2,ty=o.p.feet-o.p.h*.65,dy=ty-H/2;
    if(Math.abs(dx)<Math.max(48,o.p.w*.4+28)&&Math.abs(dy)<o.p.h*.5+50&&Math.abs(dx)<best){best=Math.abs(dx);near={dx,dy,w:o.p.w,h:o.p.h};}}
  const sens=SENS[prefs.sens]||1,slow=near?.55:1;
  yawC+=x*1.7*sens*slow*dt;userPitch-=y*.85*sens*slow*dt;
  /* yapışma: çubuk sonuna kadar itilirse bırakır */
  if(near&&(!t||Math.hypot(t.x,t.y)<.8)){const k=Math.min(1,dt*(t?3:5));
    if(Math.abs(near.dx)>near.w*.1)yawC+=Math.atan(near.dx/focal)*k;
    if(Math.abs(near.dy)>near.h*.18)userPitch-=Math.atan(near.dy/focal)*k*.7;}
  yawC=wrap(yawC);userPitch=clamp(userPitch,-.55,.5);}
function camera(dt){const ahead=point(Math.min(END+HALF,S.s+2.4),0),base=point(S.s,0),auto=S.cine||S.door>0,t=sticks.look;
  if(auto)yawC+=wrap(headingAt(S.s)-yawC)*Math.min(1,dt*4.5);
  else if(!S.over&&dt>0)steer(dt,t);
  if(auto)userPitch-=userPitch*Math.min(1,dt*3);
  pitch+=((ahead[1]-base[1])*.16-.04+userPitch-pitch)*Math.min(1,dt*10);
  S.moving=Math.max(0,S.moving-dt);const bob=S.moving>0||S.door>0?Math.abs(Math.sin(S.step*.9))*.05:0;
  eye=[S.x+(shake>0?rand(-.05,.05)*shake:0),base[1]+1.62+bob,S.z0];
  const flying=S.fly>.8;if(flying){const u=clamp((S.fly-.8)/(FLY-.8),0,1),k=u*u*(3-2*u);eye=[70+12*k,3+40*k,-95-22*k];yawC=Math.PI+.15+.45*k;pitch=-.08-.5*k;}
  const asp=innerWidth/innerHeight,fov=clamp(2*Math.atan(Math.tan(27*Math.PI/180)/asp),58*Math.PI/180,84*Math.PI/180),f=1/Math.tan(fov/2),n=flying?.6:.08,far=flying?300:80;
  camY=yawC+S.peek;const cy=Math.cos(camY),sy=Math.sin(camY),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const R=[cy,0,sy],F3=[sy*cp,sp,-cy*cp],U=[R[1]*F3[2]-R[2]*F3[1],R[2]*F3[0]-R[0]*F3[2],R[0]*F3[1]-R[1]*F3[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const A=(far+n)/(n-far),B=2*far*n/(n-far),row=[[R[0]*f/asp,R[1]*f/asp,R[2]*f/asp,-dot(R,eye)*f/asp],[U[0]*f,U[1]*f,U[2]*f,-dot(U,eye)*f],
    [-F3[0]*A,-F3[1]*A,-F3[2]*A,dot(F3,eye)*A+B],[F3[0],F3[1],F3[2],-dot(F3,eye)]];
  VP=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++)VP[j*4+i]=row[i][j];}
function screenOf(p){const m=VP,w=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];if(w<.1)return null;
  return[(1+(m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/w)/2*innerWidth,(1-(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/w)/2*innerHeight];}
const sizeOf=z=>{const a=artOf(z);return z.t===3?a.tall||3:1.78*Math.min(1.45,TYPES[z.t].size)*(a.size||1);};
/* zombinin ekrandaki yeri; duvar arkasındaysa null */
function place(z){const a=artOf(z),h=sizeOf(z),base=point(z.s,z.off);base[1]+=z.dy||0;const feet=screenOf(base),top=screenOf([base[0],base[1]+h,base[2]]);if(!feet||!top)return null;
  const px=feet[1]-top[1];if(px<=0)return null;const wd=px*a.k*a.ar,x=feet[0];
  const [hx,up]=a.head[frameOf(z,a,z.s-S.s<(z.boss?3:2))],head={x:x+(hx-.5)*wd,y:feet[1]-px*up,r:px*a.hr},body=x+(a.bx-.5)*wd;
  if(!canSee(eye,[base[0],base[1],base[2]])||x<-wd*.3||x>innerWidth+wd*.3)return null;return{x,feet:feet[1],h:px,w:wd,a,head,body};}
const visibleZ=()=>S.z.filter(z=>!z.dead).map(z=>({z,p:place(z),d:Math.abs(z.s-S.s)})).filter(o=>o.p).sort((a,b)=>a.d-b.d);
function hit(o,dmg,head){const z=o.z,x=head?o.p.head.x:o.p.body,y=head?o.p.head.y:o.p.feet-o.p.h*.55;
  if(guest()){act('hit',z.id,dmg,head?1:0);z.flash=.12;blood(x,y,head?14:7);floats.push({x:x+rand(-12,12),y:y-10,s:(head?'KAFA! ':'')+dmg,c:head?'#ffd21f':'#fff',t:.6});head?SND.head():SND.hit();return;}
  z.hp-=dmg;z.flash=.12;if(z.ice>.3)z.ice=.3;if(z.arm>0&&!z.back){z.arm=0;z.atk=1.6;}blood(x,y,head?14:7);floats.push({x:x+rand(-12,12),y:y-10,s:(head?'KAFA! ':'')+dmg,c:head?'#ffd21f':'#fff',t:.6});head?SND.head():SND.hit();
  if(z.hp<=0){kill(z);if(head){S.heads++;if(NET)meP().heads++;}}else if(!z.boss&&!z.sp&&z.s-S.s<10)z.s+=z.t>=2?.01:.04;}
/* nişanın üstündeki patlayabilir araba */
function aimCar(){let best=null,bd=18;for(const k of cars){if(k.hp<=0)continue;const d=Math.hypot(k.x-eye[0],k.z-eye[2]);if(d>=bd)continue;
    const P=[];for(const x of [-k.hw,k.hw])for(const y of [k.y,k.y+1.6])for(const z of [-k.hd,k.hd]){const q=screenOf([k.x+x,y,k.z+z]);if(q)P.push(q);}
    if(P.length<8)continue;const X=P.map(p=>p[0]),Y=P.map(p=>p[1]);if(aim.x>=Math.min(...X)&&aim.x<=Math.max(...X)&&aim.y>=Math.min(...Y)&&aim.y<=Math.max(...Y)){best=k;bd=d;}}return best;}
function explode(k){k.hp=0;shake=1;S.boom=.6;SND.pompali();SND.stage();fires.push([k.x,k.y+1.1,k.z],[k.x-.5,k.y+.7,k.z+.6],[k.x+.5,k.y+.8,k.z-.5]);torches.push([k.x,k.y+1.8,k.z]);
  const q=screenOf([k.x,k.y+1,k.z]);if(q)for(let i=0;i<50;i++)parts.push({x:q[0],y:q[1],vx:rand(-320,320),vy:rand(-560,90),r:rand(2,7),c:['#ffb02e','#ff5a1f','#ffe27a','#555'][i%4],t:rand(.4,1)});
  if(guest())return;
  for(const z of S.z){if(z.dead)continue;const p=point(z.s,z.off);if(Math.hypot(p[0]-k.x,p[2]-k.z)>6)continue;z.hp-=500;z.flash=.2;if(z.hp<=0)kill(z);}}
function shootCar(k){lock={car:k};const w=WEAPONS[prefs.weapon];if(w.melee||cool>0||reloadT>0)return;
  if(ammo[prefs.weapon]<=0){SND.empty();reload();return;}ammo[prefs.weapon]--;cool=w.cd;SND[prefs.weapon]();recoil=.6;flash=.07;SND.hit();
  for(let i=0;i<8;i++)parts.push({x:aim.x,y:aim.y,vx:rand(-140,140),vy:rand(-220,40),r:rand(1.5,3),c:'#ffd27a',t:.35});
  k.hp-=prefs.weapon==='pompali'?2:1;if(k.hp<=0){if(guest())act('car',cars.indexOf(k));explode(k);}if(ammo[prefs.weapon]<=0)reload();}
/* ---------- can, bomba, uzaktan saldıran zombiler ---------- */
const SPECIAL=[null,{tint:[.5,1.5,.4],hold:5.6},{tint:[1.7,.55,.45],hold:5.4},{tint:[1.15,.55,1.7],hold:4.2},{tint:[.6,1,1.8]}];
function kill(z,by){if(z.dead)return;z.dead=.001;z.arm=0;z.crouch=0;S.kills++;
  if(!NET)S.score+=TYPES[z.t].pts;else{const q=NET.p[by==null?NET.me:by];q.kills++;q.score+=TYPES[z.t].pts;S.score=meP().score;}
  if(S.items.length>=2)return;const r=Math.random(),need=S.hp<50?.22:S.hp<90?.11:.03,type=r<need?'can':r<need+.035?'bomba':null;
  if(type)S.items.push({id:S.id++,type,s:Math.min(END+.4,Math.max(NET?lead()+1.5:S.s+3.6,z.s)),off:clamp(z.off,-.8,.8),t:0});}
function hurt(n){S.hp=Math.max(0,S.hp-Math.round(n*DIFF[prefs.diff].dmg));hurtA=1;shake=.6;SND.hurt();try{navigator.vibrate&&navigator.vibrate(90)}catch(e){}}
function spitAt(z,dmg,i){if(!NET||i===NET.me)return S.hp>0&&spit(z,dmg);send(i,'spit',[z.id,dmg]);return true;}
function spit(z,dmg){const p=place(z);if(!p)return false;S.shots.push({x0:p.head.x,y0:p.head.y,x1:innerWidth*.5+rand(-14,14),y1:innerHeight*.5+rand(-14,14),t:0,dur:1.35,dmg});SND.bicak();return true;}
const shotAt=q=>{const k=Math.min(1,q.t/q.dur);return{x:q.x0+(q.x1-q.x0)*k,y:q.y0+(q.y1-q.y0)*k-Math.sin(k*Math.PI)*50,r:9+k*k*30};};
/* tükürük vurularak havada patlatılır */
function shootShot(){const i=S.shots.findIndex(q=>{const p=shotAt(q);return Math.hypot(p.x-aim.x,p.y-aim.y)<p.r+16;});if(i<0)return false;
  const q=S.shots[i],w=WEAPONS[prefs.weapon];lock={shot:true};if(w.melee&&q.t<q.dur*.55||cool>0||reloadT>0)return true;
  if(w.mag){if(ammo[prefs.weapon]<=0){SND.empty();reload();return true;}ammo[prefs.weapon]--;}
  cool=w.cd;SND[prefs.weapon]();if(w.melee)swing=1;else{recoil=.5;flash=.07;}
  const p=shotAt(q);for(let k=0;k<12;k++)parts.push({x:p.x,y:p.y,vx:rand(-170,170),vy:rand(-220,80),r:rand(2,5),c:'#8ee03c',t:.4});
  S.shots.splice(i,1);S.score+=5;if(w.mag&&ammo[prefs.weapon]<=0)reload();return true;}
/* eşyanın ekrandaki yeri; nişan üstüne gelince alınır */
function itemAt(m){const p=point(m.s,m.off);p[1]+=.55+Math.sin(m.t*4)*.08;const q=screenOf(p);return q&&{x:clamp(q[0],30,innerWidth-30),y:clamp(q[1],130,innerHeight-150)};}
function take(m){const w=point(m.s,m.off),near=Math.hypot(w[0]-S.x,w[2]-S.z0)<1.1,p=itemAt(m)||(near&&{x:innerWidth/2,y:innerHeight*.6});if(!p)return false;if(m.t<.35||!near&&Math.hypot(p.x-aim.x,p.y-aim.y)>36)return false;
  if(m.type==='can'){S.hp=Math.min(100,S.hp+25);floats.push({x:p.x,y:p.y,s:'+25 CAN',c:'#8ee03c',t:1});SND.reload();}
  else{shake=1;S.boom=.7;SND.pompali();floats.push({x:p.x,y:p.y,s:'BOMBA!',c:'#ffb02e',t:1});S.shots=[];if(!guest())bomb(S.s,NET?NET.me:0);}
  if(guest()){NET.taken.add(m.id);act('take',m.id);}
  return true;}
function bomb(at,by){for(const z of [...S.z]){if(z.dead||z.s-at>12)continue;z.hp-=z.boss?350:500;z.flash=.2;if(z.hp<=0)kill(z,by);}}
function fire(){lock=null;if(S.hp<=0)return;if(shootShot())return;const list=visibleZ(),a=aimAt(list);if(!a){const k=aimCar();if(k)shootCar(k);return;}const t=a.o;lock={id:t.z.id,head:a.head};
  const k=prefs.weapon,w=WEAPONS[k];if(w.melee&&t.d>w.melee||cool>0||reloadT>0)return;
  if(w.mag){if(ammo[k]<=0){SND.empty();reload();return;}ammo[k]--;}
  cool=w.cd;SND[k]();if(w.melee)swing=1;else{recoil=k==='pompali'?1:k==='tufek'?.35:.6;flash=.07;}
  const head=lock.head;
  if(w.wide){for(const o of list)if(o.d<=w.melee&&Math.abs(o.p.x-t.p.x)<innerWidth*w.wide+o.p.h*.2)hit(o,Math.round(w.dmg*(o===t&&head?1.6:1)),o===t&&head);}
  else if(w.spread){hit(t,Math.round(w.dmg*clamp(1.25-t.d/11,.25,1)*(head?1.4:1)),head);
    let n=1;for(const o of list){if(n>=4)break;if(o!==t&&hitTest(o.p,aim.x,aim.y,innerWidth*w.spread*.6)){hit(o,Math.round(w.dmg*clamp(1.1-o.d/11,.2,.8)),false);n++;}}}
  else hit(t,Math.round(w.dmg*(head?2.5:1)),head);
  if(w.mag&&ammo[k]<=0)reload();}
function end(won){S.over=true;S.won=won;lock=null;$('hud').hidden=true;
  if(NET){$('overH').textContent=won?'KAZANDINIZ':'TAKIM ÖLDÜ';$('overT').textContent=NET.p.map((q,i)=>({q,i})).filter(o=>o.q.used).sort((a,b)=>b.q.score-a.q.score).map(({q,i},n)=>`${n+1}. ${i===NET.me?'Sen':'Oyuncu '+(i+1)}: ${q.kills} zombi · ${q.score} puan`).join('\n');
    $('overT').style.whiteSpace='pre-line';$('bAgain').textContent='Tekrar oyna';$('bAgain').hidden=guest();show('sOver');return;}
  $('bAgain').hidden=false;$('overH').textContent=won?(GATES[gate].heli?'KURTULDUN':'BÖLÜM TAMAM'):'ÖLDÜN';$('bAgain').textContent=won?'Tekrar oyna':`${CHAPTERS[chapter()]} ${stage()}'den devam et`;if(won)save(SAVE,null);$('overT').textContent=`Zombi: ${S.kills}/${S.total}\nKafadan vuruş: ${S.heads}\nSkor: ${S.score}${won?'\nŞehirden helikopterle kaçtın.':''}`;$('overT').style.whiteSpace='pre-line';$('bAgain').hidden=false;show('sOver');}
function update(dt){if(guest())return guestUpdate(dt);const d=DIFF[prefs.diff];
  if(NET)for(const q of S.props)if(q.walk)q.z+=q.walk*dt;
  if(S.fade>0)S.fade-=dt*1.4;
  /* sahne oynarken oyun bekler, kamera anlatılan yere bakar */
  if(S.cine){const C=S.cine;C.t+=dt;S.peek+=((C.o.look||0)-S.peek)*Math.min(1,dt*3);for(const q of S.props)if(q.walk)q.z+=q.walk*dt;if(C.t>=C.dur)nextLine();return;}
  {const e=GATES[gate].ev;if(e&&!S.fight&&S.ev<e.length&&lead()>=e[S.ev].s-.01){if(!NET){play(e[S.ev++].lines);return;}send(-1,'ev',S.ev);runEv(S.ev++);}}
  if(S.bannerT>0){S.bannerT-=dt;if(S.bannerT<=0)S.banner='';}
  const st=STOPS[S.stop];
  /* aşama geçişi: can tazelenir, kaldığın yer yazılır */
  {const P=GATES[gate].parts;if(P&&!S.fight&&S.part<P.length-1&&lead()>=P[S.part+1]){S.part++;healAll(25,true);floats.push({x:innerWidth/2,y:innerHeight*.4,s:'KAYDEDİLDİ  +25 CAN',c:'#8ee03c',t:1.4});checkpoint();}}
  /* sahneden sonra bakış ileriye döner */
  S.peek-=S.peek*Math.min(1,dt*4);
  if(S.fight){S.spawnT-=dt;const count=S.z.filter(z=>!z.dead).length;
      /* patronlar teker teker gelir: önceki ölmeden sıradaki çıkmaz */
      if(S.queue.length&&S.spawnT<=0&&count<(S.queue[0]===3?1:NET?14:12)){const n=Math.min(S.queue.length,3+Math.min(gate%PART,3));
        for(let i=0;i<n;i++){if(i&&S.queue[0]===3)break;let t=S.queue.shift();const word={don:4,tuk:1,kol:3}[t];if(word)t=0;const G5=GATES[gate],boss=t===3,bi=boss?(G5.boss?G5.boss.bi:BOSSES.length-1):null,id=boss?1000:S.id++;
          /* her 5 zombiden biri özel: tüküren, zıplayan, kolu uzayan (ilk dalgada yok) */
          const nth=boss?0:++S.nth,sp=word||(!boss&&!G5.fix&&(gate||S.stop)&&nth%5===0?1+(nth/5-1)%3:0),
            hp=boss?(G5.boss?G5.boss.hp:BOSS_HP[bi]):sp===4?110:sp?80:TYPES[t].hp;
          S.z.push({id,t:sp?0:t,sp,boss,bi,ice:sp===4?4:0,name:boss&&G5.boss?G5.boss.name:null,s:Math.min(GATES[gate].link?END-3.4:END+.6,Math.max(lead(),STOPS[S.stop].s)+(boss?9:rand(6,7.2)+(i%3)*.9)),base:boss?0:(LANES[i%5]+rand(-.12,.12))*(GATES[gate].sp||1),dy:!boss&&!sp&&GATES[gate].drop&&lead()>=GATES[gate].drop&&i%2?rand(2.8,4):0,off:0,hp,max:hp,ph:rand(0,TAU),dead:0,atk:boss?2.5:sp?1.2:.7,flash:0,arm:0,back:0,crouch:0,leap:0,leapt:false});
          }
        S.spawnT=2.8/d.count;}
    walk(dt,st?st.s:endS());
    if(!S.queue.length&&!S.z.some(z=>!z.dead)&&!S.items.length){S.fight=false;S.stop++;healAll(5);lock=null;S.shots=[];}}
  else if(st){walk(dt,st.s);if(lead()>=st.s-.15){S.fight=true;S.queue=st.z.slice();S.spawnT=.4;st.z.slice(0,14).forEach((t,i)=>artOf({t:typeof t==='number'?t:0,bi:0,id:S.id+i}).im);if(st.z.includes(3))artOf({t:3,bi:GATES[gate].boss?GATES[gate].boss.bi:BOSSES.length-1}).im;}}
  else if(GATES[gate].heli){walk(dt,END);if(lead()>=END-4)board();}
  else if(GATES[gate].link){walk(dt,END);if(lead()>=END-.05){healAll(10,true);load3(gate+1);S.fade=0;}}
  else if(!S.door){walk(dt,endS());if(lead()>=endS()-.05){if(S.s<endS()-.05){S.s=endS();follow(1);}if(!GATES[gate].open)SND.stage();S.door=.001;}}
  else if(GATES[gate].open){S.s=Math.min(END,S.s+dt*2.4);follow(dt);S.door+=dt*.7;S.fade=Math.min(1,S.door);
    if(S.door>=1){if(gate<GATES.length-1){healAll(10,true);load3(gate+1);}else end(true);}}
  else if(S.door<1){follow(dt);S.door=Math.min(1,S.door+dt*.55);}
  else{S.s+=dt*1.4;follow(dt);if(S.s>END+1.2){if(gate<GATES.length-1){healAll(10,true);load3(gate+1);}else end(true);}}
  let biting=0;
  for(const z of S.z){z.flash=Math.max(0,z.flash-dt);if(z.dead){z.dead+=dt;continue;}const T=TYPES[z.t];if(z.ice>0){z.ice-=dt;if(z.ice<=0)z.sp=0;continue;}z.ph+=dt*(2+T.speed*3);
    if(z.dy>0){z.dy=Math.max(0,z.dy-dt*(1.5+(4-z.dy)*3));continue;}
    const T0=target(z),ts=T0.s,dist=z.s-ts,reach=z.boss?2.7:1.25+(z.id%3)*.25,pace=T.speed*d.speed*(z.boss?1.1:1.4)*dt;const side=Math.max(.35,dist*.36);{const near=clamp(1-(Math.abs(dist)-1.3)/4,0,1),lane=clamp(z.base*clamp((dist-1.3)/3.5,.6,1),-side,side);z.off=lane*(1-near)+(T0.off+clamp(z.base*.5,-.4,.4))*near;}z.near=dist<2.2;
    if(dist<-reach&&!(z.leap>0)){z.s=Math.min(ts-reach,z.s+pace);continue;}
    /* zıplayan: çömelir, üstüne atlar, sonra ısırır */
    if(z.leap>0){z.leap+=dt/.65;const k=Math.min(1,z.leap);z.s=ts+z.from+(1.4-z.from)*k;z.dy=Math.sin(k*Math.PI)*1.3;if(k>=1){z.leap=0;z.leapt=true;z.dy=0;z.atk=1.3;damageTo(T0.i,14);}continue;}
    if(z.sp===2&&!z.leapt&&dist<=SPECIAL[2].hold){z.crouch+=dt;if(z.crouch>.8){z.crouch=0;z.from=dist;z.leap=.001;SND.bicak();}continue;}
    /* kolu uzayan: uzaktan durur, kolunu uzatır; vurulursa geri çeker */
    if(z.sp===3){if(dist>SPECIAL[3].hold){z.s=Math.max(ts+SPECIAL[3].hold,z.s-pace);continue;}
      if(z.arm>0){if(z.back){z.arm-=dt*3;if(z.arm<=0){z.arm=0;z.back=0;z.atk=2;}}else{z.arm+=dt/1.1;if(z.arm>=1){z.arm=1;z.back=1;if(NET||place(z))damageTo(T0.i,12);}}}
      else if((z.atk-=dt)<=0){z.arm=.001;z.back=0;}continue;}
    if(z.sp===1){if(dist>SPECIAL[1].hold)z.s=Math.max(ts+SPECIAL[1].hold,z.s-pace);else if((z.atk-=dt)<=0)z.atk=spitAt(z,10,T0.i)?2.6:.4;continue;}
    /* patron yaklaşırken de tükürür */
    if(z.boss&&dist>reach+.4&&(z.atk-=dt)<=0)z.atk=spitAt(z,14,T0.i)?3:.4;
    /* +.01: ondalık hatası yüzünden zombi menzilde sayılmayıp hiç vuramıyordu */
    if(dist>reach+.01)z.s=Math.max(ts+reach,z.s-pace);
    else if(biting++<3){z.atk-=dt;if(z.atk<=0){z.atk=1.3;damageTo(T0.i,z.boss?22:z.t===2?15:8);}}}
  for(let i=S.shots.length-1;i>=0;i--){const q=S.shots[i];q.t+=dt;if(q.t>=q.dur){S.shots.splice(i,1);hurt(q.dmg);}}
  S.items=S.items.filter(m=>{m.t+=dt;return !(S.hp>0&&take(m))&&m.t<9;});
  zombieVoices(S.z,dt);
  S.z=S.z.filter(z=>z.dead<1.4);if((NET?!living().length:S.hp<=0)&&!S.over)end(false);}
/* istasyon çıkışının merdiven altı kapalı: orada yağmur ve sokak ışığı yok */
const indoor=()=>{const g=GATES[gate];return g.in!=null&&eye[2]>g.in||g.inFar!=null&&eye[2]<g.inFar||g.inX!=null&&eye[0]<g.inX;};
function render3(t){const out=GATES[gate].out,sky=out?SKY:[.008,.01,.016];gl.viewport(0,0,W2,H2);gl.clearColor(...sky,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  const near=torches.map((p,i)=>({p,i,d:(p[0]-eye[0])**2+(p[2]-eye[2])**2})).sort((a,b)=>a.d-b.d).slice(0,8),L=new Float32Array(24),F=new Float32Array(8);
  const metro=isMetro(),rails=isRail();
  /* metroda lambalar beyaz; arada biri titrer */
  near.forEach((o,k)=>{L.set(o.p,k*3);F[k]=(GATES[gate].hall?1.7:1)*(metro?(o.i%5===3&&Math.sin(t/45)*Math.sin(t/130)>.3?.35:1):.85+.1*Math.sin(t/90+o.i*7)+.08*Math.sin(t/37+o.i*3));});
  gl.uniform3fv(loc.LC,metro?[.8,.9,1]:rails?[1,.86,.66]:[1,.66,.4]);gl.uniform3fv(loc.AMB,metro?[.2,.22,.25]:rails?(gate>=15?[.19,.2,.23]:[.13,.13,.15]):[.075,.085,.12]);gl.uniform1f(loc.emit,0);
  if(out){gl.uniform3fv(loc.LC,[1,.8,.52]);gl.uniform3fv(loc.AMB,[.26,.3,.42]);F.forEach((v,k)=>F[k]=indoor()?.7:near[k]&&near[k].i%3===1&&Math.sin(t/60+near[k].i)*Math.sin(t/170)>.25?.15:1.25);if(indoor())gl.uniform3fv(loc.AMB,[.24,.25,.28]);}
  const want=GATES[gate].amb;if(want){ambNow=ambNow?ambNow.map((v,k)=>v+(want[k]-v)*.05):want.slice();gl.uniform3fv(loc.AMB,ambNow);gl.uniform3fv(loc.LC,[.85,.93,1]);F.forEach((v,k)=>F[k]=near[k]&&near[k].i%7===3&&Math.sin(t/55+near[k].i)*Math.sin(t/190)>.3?.2:1.1);}
  if(S.fly>.8){gl.uniform3fv(loc.AMB,[.5,.52,.68]);}
  gl.uniform3fv(loc.FOG,sky);gl.uniform1f(loc.dens,S.fly>.8?.009:out?.045:GATES[gate].amb?.06:.085);
  gl.uniformMatrix4fv(loc.VP,false,VP);gl.uniform3fv(loc.eye,eye);gl.uniform3fv(loc.L,L);gl.uniform1fv(loc.F,F);gl.uniform1f(loc.glow,0);gl.uniform1f(loc.white,0);gl.uniform1f(loc.alpha,1);gl.uniform1f(loc.muzzle,Math.max(0,flash)*14);gl.uniform3f(loc.TINT,1,1,1);
  for(const m of meshes){const x=mat[m.m];gl.uniform1f(loc.emit,/^(lamp|window|sign|redlamp|screen|ice)/.test(m.m)?1:0);draw(m.b,m.n,x.c,x.n);}
  if(!(S.fly>.8))for(const m of heliMesh){const x=mat[m.m];gl.uniform1f(loc.emit,/^(lamp|redlamp)/.test(m.m)?1:0);draw(m.b,m.n,x.c,x.n);}
  for(const k of cars)for(const m of k.hp>0?k.ok:k.dead){const x=mat[m.m];gl.uniform1f(loc.emit,/^(lamp|redlamp)/.test(m.m)?1:0);draw(m.b,m.n,x.c,x.n);}
  gl.uniform1f(loc.emit,0);
  /* tünelin sonundaki büyük oda ve metro kapıları demirden */
  const dm=gate>=15?mat.wdoor:chapter()||GATES[gate].hall?mat.iron:mat.door;
  /* çift kanatlı kapı: menteşelerinden ileri açılır */
  if(door){const {L:a,R:b,y,dx,dz}=door,o=S.door*1.55,ux=(b[0]-a[0])/2,uz=(b[1]-a[1])/2;
    const panel=(h,sx,sz,u0,u1)=>{const e=[h[0]+sx*Math.cos(o)+dx*.9*Math.sin(o),h[1]+sz*Math.cos(o)+dz*.9*Math.sin(o)];
      const l=u0<u1?h:e,r=u0<u1?e:h;drawQuad([l[0],y,l[1]],[r[0],y,r[1]],[r[0],y+2.6,r[1]],[l[0],y+2.6,l[1]],dm.c,dm.n,[[Math.min(u0,u1),1],[Math.max(u0,u1),1],[Math.max(u0,u1),0],[Math.min(u0,u1),0]]);};
    panel(a,ux,uz,0,.5);panel(b,-ux,-uz,1,.5);}
  /* dönen pervane */
  if(GATES[gate].heli&&!(S.fly>.8))for(const a of [t/70,t/70+Math.PI/2]){const dx=Math.cos(a)*4.2,dz=Math.sin(a)*4.2,wx=-Math.sin(a)*.16,wz=Math.cos(a)*.16;
    drawQuad([70-dx-wx,3.1,-95-dz-wz],[70+dx-wx,3.1,-95+dz-wz],[70+dx+wx,3.1,-95+dz+wz],[70-dx+wx,3.1,-95-dz+wz],mat.conc.c,mat.conc.n);}
  const cy=Math.cos(camY),sy=Math.sin(camY);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  for(const z of [...S.z].sort((a,b)=>b.s-a.s)){const a=artOf(z),tx=sprite(a);if(!tx)continue;
    const k=Math.min(1,z.dead*2.2),h=sizeOf(z)*a.k,wd=h*a.ar,f=frameOf(z,a,z.s-S.s<(z.boss?3:2)),u=f%8/8,v=(f>>3)/2,q=point(z.s,z.off),p=[q[0],q[1]+(z.dy||0),q[2]],sway=z.dead?0:Math.sin(z.ph)*.035,bob=z.dead?0:Math.abs(Math.sin(z.ph))*.035;
    /* ölen zombi geriye devrilip solar */
    const hh=h*(1-k*.8)*(z.crouch>0?.74:1),fx=cy*wd/2,fz=sy*wd/2,bx=Math.sin(yawC)*k*h*.5,bz=-Math.cos(yawC)*k*h*.5,y=p[1]+bob;
    gl.uniform1f(loc.white,z.flash>0?1:0);gl.uniform3fv(loc.TINT,z.sp?SPECIAL[z.sp].tint:[1,1,1]);gl.uniform1f(loc.alpha,z.dead?clamp((1.4-z.dead)*1.6,0,1):1);
    drawQuad([p[0]-fx,y,p[2]-fz],[p[0]+fx,y,p[2]+fz],[p[0]+fx+cy*sway+bx,y+hh,p[2]+fz+sy*sway+bz],[p[0]-fx+cy*sway+bx,y+hh,p[2]-fz+sy*sway+bz],tx,mat.flat,[[u,v+.5],[u+.125,v+.5],[u+.125,v],[u,v]]);}
  gl.uniform1f(loc.white,0);gl.uniform1f(loc.alpha,1);
  for(const q of S.props||[]){const a=artOf(q),tx=sprite(a);if(!tx)continue;const h=q.h*a.k,wd=h*a.ar,f=q.lie?0:Math.floor(t/(q.walk?300:420)+(q.id||0))%8,u=f%8/8,v=(f>>3)/2,fx=cy*wd/2,fz=sy*wd/2,x=q.x+(q.sway?Math.sin(t/700+q.id)*.25:0);
    gl.uniform3fv(loc.TINT,q.tint||[1,1,1]);const L=q.lie?[[x-h/2,.05,q.z+wd/2],[x-h/2,.05,q.z-wd/2],[x+h/2,.05,q.z-wd/2],[x+h/2,.05,q.z+wd/2]]:[[x-fx,0,q.z-fz],[x+fx,0,q.z+fz],[x+fx,h,q.z+fz],[x-fx,h,q.z-fz]];
    drawQuad(...L,tx,mat.flat,[[u,v+.5],[u+.125,v+.5],[u+.125,v],[u,v]]);}
  gl.uniform3f(loc.TINT,1,1,1);gl.uniform1f(loc.glow,1);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
  for(const p of chapter()?fires:torches){const s=(S.fly>.8?2.8:.2)+.03*Math.sin(t/60+p[0]*5);drawQuad([p[0]-cy*s,p[1]-.12,p[2]-sy*s],[p[0]+cy*s,p[1]-.12,p[2]+sy*s],[p[0]+cy*s,p[1]+.45,p[2]+sy*s],[p[0]-cy*s,p[1]+.45,p[2]-sy*s],mat.flat,mat.flat);}
  gl.depthMask(true);}
function overlay(dt){const W=innerWidth,H=innerHeight;c.clearRect(0,0,W,H);
  for(const q of parts){q.t-=dt;q.vy+=900*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;c.fillStyle=q.c;c.globalAlpha=clamp(q.t*3,0,1);c.beginPath();c.arc(q.x,q.y,q.r,0,TAU);c.fill();}
  c.textAlign='center';c.font='800 18px system-ui';for(const f of floats){f.t-=dt;f.y-=40*dt;c.fillStyle=f.c;c.globalAlpha=clamp(f.t*2,0,1);c.fillText(f.s,f.x,f.y);}c.globalAlpha=1;parts=parts.filter(q=>q.t>0);floats=floats.filter(f=>f.t>0);
  if(GATES[gate].rain&&!indoor()){c.strokeStyle='rgba(170,200,255,.28)';c.lineWidth=1;c.beginPath();const t=performance.now()/1000;
    for(let i=0;i<110;i++){const x=(hash(i,1)*(W+80)-t*90)%(W+80),y=(hash(i,2)*H+t*(900+hash(i,3)*500))%H,X=x<0?x+W+80:x;c.moveTo(X,y);c.lineTo(X-3,y+18+hash(i,4)*10);}c.stroke();}
  if(S.boom>0){S.boom-=dt*1.6;c.fillStyle=`rgba(255,140,40,${Math.max(0,S.boom)*.7})`;c.fillRect(0,0,W,H);}
  if(S.fade>0){c.fillStyle=`rgba(0,0,0,${S.fade})`;c.fillRect(0,0,W,H);}
  if(S.over)return;
  if(S.fly!=null){outroDraw(W,H);return;}
  if(S.cine){cineDraw(W,H);return;}
  if(NET)drawMates();minimap(W);
  if(caps.length){const q=caps[0];c.textAlign='center';c.font='600 14px system-ui';const words=q.text.split(' '),rows=[''];for(const w of words){const a=rows[rows.length-1]?rows[rows.length-1]+' '+w:w;if(c.measureText(a).width>W-40&&rows[rows.length-1])rows.push(w);else rows[rows.length-1]=a;}
    const y=H*.66-rows.length*20;c.fillStyle='rgba(0,0,0,.65)';c.fillRect(10,y-22,W-20,rows.length*20+30);c.fillStyle='#ffd21f';c.fillText(q.who,W/2,y-6);c.fillStyle='#fff';rows.forEach((r,k)=>c.fillText(r,W/2,y+14+k*20));}
  if(NET&&S.hp<=0){c.textAlign='center';c.font='900 20px system-ui';c.fillStyle='#ff6a5c';c.fillText('ÖLDÜN',W/2,H*.4);c.font='600 13px system-ui';c.fillStyle='#fff';c.fillText('yeni kısımda geri dönersin',W/2,H*.4+22);}
  /* ekran dışındaki zombi için ok */
  const off=[0,0];for(const z of S.z){if(z.dead)continue;const q=point(z.s,z.off),rel=wrap(Math.atan2(q[0]-eye[0],-(q[2]-eye[2]))-camY);if(Math.abs(rel)>.5)off[rel<0?0:1]++;}
  off.forEach((n,i)=>{if(!n)return;const d=i?1:-1,x=i?W-26:26,y=H*.45,k=1+Math.sin(performance.now()/150)*.15;c.fillStyle='#ff3b2f';c.beginPath();c.moveTo(x+d*18*k,y);c.lineTo(x-d*10,y-20*k);c.lineTo(x-d*10,y+20*k);c.fill();});
  /* uzayan kollar */
  for(const z of S.z){if(z.dead||!(z.arm>0))continue;const p=place(z);if(!p)continue;c.lineCap='round';
    for(const side of [-1,1]){const x0=p.body+side*p.w*.16,y0=p.feet-p.h*.68,x1=W/2+side*W*.14,y1=H*.66,k=z.arm,x=x0+(x1-x0)*k,y=y0+(y1-y0)*k,mx=(x0+x)/2+side*30*k,my=(y0+y)/2+34*k,wd=p.h*.045+k*13;
      for(const [col,lw] of [['#241a2c',wd+5],['#8b6f9c',wd]]){c.strokeStyle=col;c.lineWidth=lw;c.beginPath();c.moveTo(x0,y0);c.quadraticCurveTo(mx,my,x,y);c.stroke();}
      c.fillStyle='#8b6f9c';c.beginPath();c.arc(x,y,wd*.75,0,TAU);c.fill();c.strokeStyle='#efe6d0';c.lineWidth=2+k*2;for(let f=-1;f<=1;f++){c.beginPath();c.moveTo(x+f*wd*.4,y+wd*.4);c.lineTo(x+f*wd*.85,y+wd*1.35);c.stroke();}}}
  for(const q of S.shots){const p=shotAt(q),g=c.createRadialGradient(p.x,p.y,1,p.x,p.y,p.r);g.addColorStop(0,'#f1ffb0');g.addColorStop(.55,'#6fd12a');g.addColorStop(1,'rgba(40,120,0,0)');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,p.r,0,TAU);c.fill();}
  for(const m of S.items){const p=itemAt(m);if(!p||m.t>6&&Math.sin(m.t*18)<0)continue;c.save();c.translate(p.x,p.y);c.shadowBlur=18;
    if(m.type==='can'){c.shadowColor='#8ee03c';c.fillStyle='#f4f4f4';c.fillRect(-19,-15,38,30);c.fillRect(-7,-21,14,6);c.shadowBlur=0;c.fillStyle='#1f9d3a';c.fillRect(-4,-11,8,22);c.fillRect(-11,-4,22,8);}
    else{c.shadowColor='#ffb02e';c.fillStyle='#23262b';c.beginPath();c.arc(0,3,17,0,TAU);c.fill();c.shadowBlur=0;c.fillRect(-6,-19,12,8);c.strokeStyle='#ffb02e';c.lineWidth=3;c.beginPath();c.moveTo(0,-19);c.quadraticCurveTo(9,-28,15,-21);c.stroke();}
    c.shadowBlur=0;c.font='900 12px system-ui';c.fillStyle='#fff';c.fillText(m.type==='can'?'CAN':'BOMBA',0,33);c.restore();}
  const B=S.z.find(z=>z.boss&&!z.dead);if(B){const w=W-60,y=H*.27;c.fillStyle='rgba(0,0,0,.65)';c.fillRect(30,y,w,14);c.fillStyle='#e2493d';c.fillRect(30,y,w*Math.max(0,B.hp/B.max),14);c.fillStyle='#fff';c.font='800 13px system-ui';c.fillText(B.name||bossName(B),W/2,y-6);}
  drawControls(W,H);drawAim();}
function drawControls(W,H){c.save();
  for(const [k,x] of [['move',74],['look',W-74]]){const t=sticks[k],X=t?t.x0:x,Y=t?t.y0:H-178;
    c.globalAlpha=t?.75:.3;c.strokeStyle='#fff';c.lineWidth=2;c.fillStyle='rgba(0,0,0,.35)';c.beginPath();c.arc(X,Y,STICK*.8,0,TAU);c.fill();c.stroke();
    c.fillStyle='#fff';c.beginPath();c.arc(X+(t?t.x*STICK*.8:0),Y+(t?t.y*STICK*.8:0),19,0,TAU);c.fill();}
  /* çatışma yokken gidilecek yön */
  if(!S.fight&&!S.door){const q=point(Math.min(END,S.s+3),0),d=Math.hypot(q[0]-S.x,q[2]-S.z0);if(d>.4){const rel=wrap(Math.atan2(q[0]-S.x,-(q[2]-S.z0))-camY);
      c.globalAlpha=.85;c.translate(W/2,H*.2);c.rotate(rel);c.fillStyle='#8ee03c';c.beginPath();c.moveTo(0,-20);c.lineTo(15,12);c.lineTo(0,4);c.lineTo(-15,12);c.fill();}}
  c.restore();}
const stage=()=>GATES[gate].parts?S.part+1:gate%PART+1;
function hudStory(){const k=prefs.weapon,w=WEAPONS[k];$('stageT').textContent=`${CHAPTERS[chapter()]} ${stage()}/${PART}`;const i=$('hp').firstChild;i.style.width=S.hp+'%';i.style.background=S.hp<30?'#e2493d':'#8ee03c';
  $('leftT').textContent=`Zombi: ${S.kills}/${S.total}`;$('scoreT').textContent='Skor: '+S.score;
  $('ammoT').textContent=w.mag?(reloadT>0?'…':ammo[k]+'/'+w.mag):'∞';$('reload').hidden=!w.mag;$('banner').textContent=S.banner;
  const t=others().map(({q,i})=>`<span style="border-color:${PCOL[i]}">O${i+1} ${q.hp>0?'❤ '+q.hp:'öldü'} · ${q.score}</span>`).join('');$('team').style.right='140px';if($('team')._h!==t){$('team')._h=t;$('team').innerHTML=t;}}
function frame(dt,t){
  if(!S.paused&&!S.over){cool=Math.max(0,cool-dt);if(reloadT>0){reloadT-=dt;if(reloadT<=0)ammo[prefs.weapon]=WEAPONS[prefs.weapon].mag;}if(S.fly!=null)flyStep(dt);else update(dt);for(const q of caps.slice(0,1)){q.t-=dt;if(q.t<=0)caps.shift();}}
  camera(S.paused?0:dt);aim.x=innerWidth/2;aim.y=innerHeight/2;if(!S.paused&&!S.over&&!S.cine&&S.fly==null)fire();render3(t);overlay(S.paused?0:dt);hudStory();}
function forget(a){const t=sprites.get(a);if(t&&gl){gl.deleteTexture(t);sprites.delete(a);}}
return{coop,input,snapshot,apply,report,presence,get gate(){return gate},get over(){return !!(S&&S.over)},tap,down,drag,release,start,stop,frame,forget,saved,resume,again(){if(S&&!S.won&&saved())resume();else start(0);},get on(){return on},pause(v){loose();if(S&&!NET)S.paused=v;},get state(){return S}};
})();
