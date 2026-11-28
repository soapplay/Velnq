'use strict';
/* Velnq — local music player. Audio blobs: IndexedDB. Playlists/favourites/prefs: localStorage. */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic=n=>`<svg class="ic i-${n}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const fmt=s=>{s=isFinite(s)&&s>0?Math.floor(s):0;const h=s/3600|0,m=s%3600/60|0,x=String(s%60).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`};
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);
const ls=(k,d)=>{try{const v=localStorage.getItem('velnq.'+k);return v==null?d:JSON.parse(v)}catch{return d}};
const put=(k,v)=>{try{localStorage.setItem('velnq.'+k,JSON.stringify(v))}catch{toast('Preferences couldn’t be saved in this browser.')}};
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),5500)}

const audio=new Audio();audio.preload='metadata';
const PS=window.VelnqPlayState||null;
const DH=window.VelnqDiscoverHelpers||null;
const TP=window.VelnqTrendProvider||null;
const S={tracks:[],remote:new Map(),on:new Map(),onr:[],onq:'',ost:'idle',otok:0,user:null,pub:null,mine:null,shared:undefined,busy:false,cols:null,pubc:null,col:undefined,ed:null,retry:null,blobs:new Map(),favs:new Set([].concat(ls('favs',[]))),pls:ls('pls',[]),pref:PS?PS.normalizePrefs(ls('pref',{})):{vol:.8,muted:false,shuffle:false,repeat:'off',sideCollapsed:false,...ls('pref',{})},view:'library',q:'',queue:[],cur:null,resumeTime:0,preloading:null,hist:[],bad:new Set(),wait:false,tok:0,url:null,fresh:true,lt:'songs',lsub:null,sort:'added',saved:ls('saved',[]),recent:ls('recent',[]),omode:'song',oa:[],ob:[],d:{sec:{},view:null,lists:{},tok:0,scroll:0,from:null,colArt:new Map(),albumIds:new Map()}};
if(!Array.isArray(S.pls))S.pls=[];if(!Array.isArray(S.saved))S.saved=[];if(!Array.isArray(S.recent))S.recent=[];S.view='discover';
audio.volume=S.pref.vol;audio.muted=S.pref.muted;

/* ---------- sidebar (240px / 72px collapsible rail, mobile drawer) & unified tooltips ---------- */
const isMobile=()=>window.matchMedia&&window.matchMedia('(max-width: 760px)').matches;
const uiTip=$('#uiTip'),TIP_DELAY=400;
let tipEl=null,tipPend=null,tipTimer=0,tipViaFocus=false;
const tipTextOf=el=>{if(!el||el.disabled)return'';if(el.dataset.tip)return el.dataset.tip;if(el.dataset.tipCol&&document.body.classList.contains('side-collapsed')&&!isMobile())return el.dataset.tipCol;return''};
function hideTip(){clearTimeout(tipTimer);tipTimer=0;tipPend=null;tipViaFocus=false;if(!uiTip)return;uiTip.classList.remove('show');uiTip.hidden=true;tipEl=null}
function positionTip(el){
 if(!uiTip||!el||!el.isConnected)return;
 const r=el.getBoundingClientRect(),vw=window.innerWidth,vh=window.innerHeight;
 if(!r.width&&!r.height)return;
 uiTip.hidden=false;
 const w=uiTip.offsetWidth,h=uiTip.offsetHeight;
 const sideCol=document.body.classList.contains('side-collapsed')&&!isMobile()&&$('#side')?.contains(el);
 let pos='above',left,top;
 if(sideCol){
  pos='right';
  left=Math.max(8,Math.min(vw-w-8,r.right+12));
  top=Math.max(8,Math.min(vh-h-8,r.top+r.height/2-h/2));
 }else{
  left=Math.max(8,Math.min(vw-w-8,r.left+r.width/2-w/2));
  if(r.top-h-8>=8){pos='above';top=r.top-h-8}
  else{pos='below';top=Math.max(8,Math.min(vh-h-8,r.bottom+8))}
 }
 uiTip.dataset.pos=pos;
 uiTip.style.left=Math.round(left)+'px';
 uiTip.style.top=Math.round(top)+'px';
}
function showTip(el,viaFocus=false){
 if(!uiTip||!el||!el.isConnected)return;
 if(typeof popState!=='undefined'&&popState)return;
 const txt=tipTextOf(el);if(!txt){hideTip();return}
 clearTimeout(tipTimer);tipTimer=0;tipPend=null;
 tipEl=el;tipViaFocus=viaFocus;
 uiTip.textContent=txt;
 uiTip.classList.remove('show');
 positionTip(el);
 requestAnimationFrame(()=>{if(tipEl===el&&!uiTip.hidden)uiTip.classList.add('show')});
}
function setTip(el,txt){
 if(!el)return;
 el.dataset.tip=txt;
 if(tipEl===el&&uiTip&&!uiTip.hidden){
  if(!txt){hideTip();return}
  uiTip.textContent=txt;
  positionTip(el);
 }
}
function applySidePref(){
 const col=!!S.pref.sideCollapsed;
 document.body.classList.toggle('side-collapsed',col);
 const b=$('#bSideToggle');
 if(b){
  const lbl=col?'Expand sidebar':'Collapse sidebar';
  b.setAttribute('aria-expanded',String(!col));
  b.setAttribute('aria-label',lbl);
  setTip(b,lbl);
  if(tipEl===b&&uiTip&&!uiTip.hidden)setTimeout(()=>{if(tipEl===b&&!uiTip.hidden)positionTip(b)},300);
 }
 if(tipEl&&tipEl!==b&&$('#side')?.contains(tipEl))hideTip();
}
function toggleSide(){
 S.pref.sideCollapsed=!S.pref.sideCollapsed;
 put('pref',S.pref);
 applySidePref();
}
function setDrawer(open){
 const on=!!open&&isMobile();
 document.body.classList.toggle('side-open',on);
 const bo=$('#bSideOpen');
 if(bo)bo.setAttribute('aria-expanded',String(on));
 hideTip();
 if(on){const bc=$('#bSideClose');if(bc)bc.focus({preventScroll:true})}
 else if(bo&&document.activeElement&&$('#side')?.contains(document.activeElement))bo.focus({preventScroll:true});
}
applySidePref();
$('#bSideToggle')?.addEventListener('click',toggleSide);
$('#bSideOpen')?.addEventListener('click',()=>setDrawer(true));
$('#bSideClose')?.addEventListener('click',()=>setDrawer(false));
$('#sideBackdrop')?.addEventListener('click',()=>setDrawer(false));
document.addEventListener('pointerover',e=>{
 if(e.pointerType==='touch')return;
 const t=e.target.closest?.('[data-tip],[data-tip-col]');
 if(!t||!tipTextOf(t)){if(!e.target.closest?.('#uiTip')){clearTimeout(tipTimer);tipTimer=0;tipPend=null;if(tipEl&&!tipViaFocus)hideTip()}return}
 if(t===tipPend||t===tipEl)return;
 clearTimeout(tipTimer);if(tipEl&&tipEl!==t)hideTip();
 tipPend=t;
 tipTimer=setTimeout(()=>{if(tipPend===t)showTip(t,false)},TIP_DELAY);
});
document.addEventListener('pointerout',e=>{
 const t=e.target.closest?.('[data-tip],[data-tip-col]');if(!t)return;
 if(e.relatedTarget&&t.contains(e.relatedTarget))return;
 if(tipPend===t){clearTimeout(tipTimer);tipTimer=0;tipPend=null}
 if(tipEl===t&&!tipViaFocus)hideTip();
});
document.addEventListener('pointerdown',e=>{clearTimeout(tipTimer);tipTimer=0;tipPend=null;if(tipEl)hideTip();if(typeof popState!=='undefined'&&popState&&!e.target.closest?.('#plPop,[data-a="addpl"]'))closePlPop(false);if(typeof moreState!=='undefined'&&moreState&&!e.target.closest?.('#morePop,[data-a="dmore"]'))closeMorePop(false)});
document.addEventListener('focusin',e=>{
 const t=e.target.closest?.('[data-tip],[data-tip-col]');
 if(t&&t.matches(':focus-visible')&&tipTextOf(t))showTip(t,true);
 else if(tipEl&&!t)hideTip();
});
document.addEventListener('focusout',e=>{
 const t=e.target.closest?.('[data-tip],[data-tip-col]');
 if(!e.relatedTarget||(t&&t!==e.relatedTarget?.closest?.('[data-tip],[data-tip-col]')))hideTip();
});
$('#side')?.addEventListener('scroll',hideTip,{passive:true});
$('#np')?.addEventListener('scroll',hideTip,{passive:true});
$('#main')?.addEventListener('scroll',()=>{hideTip();if(typeof closePlPop==='function')closePlPop(false);if(typeof closeMorePop==='function')closeMorePop(false)},{passive:true});
window.addEventListener('resize',()=>{hideTip();if(typeof closePlPop==='function')closePlPop(false);if(typeof closeMorePop==='function')closeMorePop(false);if(!isMobile()&&document.body.classList.contains('side-open'))setDrawer(false)});

/* ---------- storage (IndexedDB) ---------- */
const dbp=new Promise(r=>{try{const q=indexedDB.open('velnq',1);q.onupgradeneeded=()=>q.result.createObjectStore('tracks',{keyPath:'id'});q.onsuccess=()=>r(q.result);q.onerror=q.onblocked=()=>r(null)}catch{r(null)}setTimeout(()=>r(null),4000)});
const store=async(mode,fn)=>{const d=await dbp;if(!d)throw Error('storage unavailable');return new Promise((res,rej)=>{const t=d.transaction('tracks',mode),q=fn(t.objectStore('tracks'));t.oncomplete=()=>res(q&&q.result);t.onerror=t.onabort=()=>rej(t.error||Error('storage error'))})};
async function blobOf(id){let b;try{b=(await store('readonly',s=>s.get(id)))?.blob}catch{}return b||S.blobs.get(id)}

/* ---------- helpers ---------- */
const trk=id=>S.tracks.find(t=>t.id===id)||S.remote.get(id)||S.on.get(id),pl=id=>S.pls.find(p=>p.id===id);
const tag=t=>t.on?`<b class="tag t-pre">${esc(t.label||'30s preview')}</b>`:'<b class="tag t-loc">Local file</b>',title=t=>t.title||t.name.replace(/\.[^.]+$/,''),ext=t=>t.on||t.artist?esc(t.artist||''):((t.name.match(/\.([^.]+)$/)||[])[1]||'audio').toUpperCase(),size=t=>t.on?esc(t.label):(t.size/1048576).toFixed(1)+' MB';
const HUES=[338,214,350,222,326,206],artv=s=>{let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))>>>0;return`--h:${HUES[h%HUES.length]}`},ini=s=>esc((String(s||'').trim().match(/[\p{L}\p{N}]/u)||['♪'])[0].toUpperCase());
const artst=t=>artv(t.name)+(t.art?`;background-image:url('${esc(t.art)}');background-size:cover;background-position:center`:''),n=k=>`${k} track${k===1?'':'s'}`;
const stat=id=>S.bad.has(id)?'Can’t play':id!==S.cur?'':S.wait?'Loading…':audio.paused?'Paused':'Playing';
const libIds=()=>S.tracks.map(t=>t.id).concat(S.saved.map(t=>t.id)),libTracks=()=>libIds().map(trk).filter(Boolean),isSaved=id=>S.saved.some(t=>t.id===id);
const SORTS={added:['Date added',null],newest:['Newest first',(a,b)=>(b.added||0)-(a.added||0)],title:['Title A–Z',(a,b)=>title(a).localeCompare(title(b))],artist:['Artist A–Z',(a,b)=>(a.artist||'~').localeCompare(b.artist||'~')||title(a).localeCompare(title(b))],dur:['Longest first',(a,b)=>(b.dur||0)-(a.dur||0)]};
const groupBy=key=>{const m=new Map();libTracks().forEach(t=>{const k=(key==='album'?t.album:t.artist)||'';const g=m.get(k)||{k,items:[]};g.items.push(t);m.set(k,g)});return[...m.values()].sort((a,b)=>(!a.k)-(!b.k)||a.k.localeCompare(b.k))};
const libAll=()=>{const lt=S.lt,f=SORTS[S.sort][1];let l=libTracks();
 if(lt==='favs')return l.filter(t=>S.favs.has(t.id)).map(t=>t.id);
 if(lt==='recent')return S.recent.filter(trk);
 if(S.lsub&&(lt==='albums'||lt==='artists'))return l.filter(t=>((lt==='albums'?t.album:t.artist)||'')===S.lsub.v).map(t=>t.id);
 if(lt!=='songs')return[];
 if(f)l=l.slice().sort(f);return l.map(t=>t.id)};
const lst=()=>{const v=S.view,p=v.startsWith('pl:')?pl(v.slice(3)):null,q=S.q.trim().toLowerCase(),
 all=(p?p.ids:v==='library'?libAll():v==='queue'?S.queue:v==='online'?S.onr.map(t=>t.id):v==='discover'?(S.d.view?S.d.view.ids:(S.pub||[]).map(t=>t.id)):v==='mine'?(S.mine||[]).map(t=>t.id):v==='col'?(S.col?S.col.ids:[]):[]).filter(trk);
 return{p,all,shown:q&&v!=='col'&&v!=='online'?all.filter(id=>{const t=trk(id);return(title(t)+' '+(t.artist||'')+' '+(t.album||'')).toLowerCase().includes(q)}):all}};

/* ---------- import ---------- */
const probe=f=>new Promise((res,rej)=>{const a=new Audio(),u=URL.createObjectURL(f);let t;const done=(fn,v)=>{clearTimeout(t);a.onloadedmetadata=a.onerror=null;a.removeAttribute('src');a.load();URL.revokeObjectURL(u);fn(v)};t=setTimeout(()=>done(rej),8000);a.preload='metadata';a.onloadedmetadata=()=>done(res,isFinite(a.duration)?a.duration:0);a.onerror=()=>done(rej);a.src=u});
const TD=(b,e)=>{try{let x=b,le=false;if(e===1||e===2){if(e===1&&x[0]===0xFF&&x[1]===0xFE){le=true;x=x.subarray(2)}else if(e===1&&x[0]===0xFE&&x[1]===0xFF)x=x.subarray(2);return new TextDecoder(le?'utf-16le':'utf-16be').decode(x).replace(/\0/g,'').trim()}
 return new TextDecoder(e===3?'utf-8':'iso-8859-1').decode(x).replace(/\0/g,'').trim()}catch{return''}};
async function readTags(f){const o={};
 try{if(!f||!f.slice||!f.arrayBuffer)return o;
  const h=new Uint8Array(await f.slice(0,10).arrayBuffer());
  if(h[0]!==0x49||h[1]!==0x44||h[2]!==0x33)return o;
  const ver=h[3],ss=(a,i)=>((a[i]&127)<<21)|((a[i+1]&127)<<14)|((a[i+2]&127)<<7)|(a[i+3]&127),sz=ss(h,6),b=new Uint8Array(await f.slice(10,10+Math.min(sz,8*1048576)).arrayBuffer()),v2=ver===2,hl=v2?6:10;let p=0;
  while(p+hl<=b.length){
   const id=String.fromCharCode(...b.subarray(p,p+(v2?3:4)));if(!/^[A-Z0-9]+$/.test(id))break;
   const len=v2?(b[p+3]<<16|b[p+4]<<8|b[p+5]):ver===4?ss(b,p+4):(b[p+4]*16777216+(b[p+5]<<16)+(b[p+6]<<8)+b[p+7]);
   if(len<=0||p+hl+len>b.length)break;
   const d=b.subarray(p+hl,p+hl+len);p+=hl+len;
   const k={TIT2:'title',TT2:'title',TPE1:'artist',TP1:'artist',TALB:'album',TAL:'album'}[id];
   if(k&&!o[k])o[k]=TD(d.subarray(1),d[0]).slice(0,160);
   else if((id==='APIC'||id==='PIC')&&!o.cov){const e=d[0];let i=1,mime='image/jpeg';
    if(v2){mime=String.fromCharCode(d[1],d[2],d[3]).toLowerCase()==='png'?'image/png':'image/jpeg';i=4}else{let j=i;while(j<d.length&&d[j])j++;const m=String.fromCharCode(...d.subarray(i,j));if(/^image\//.test(m))mime=m;i=j+1}
    i++;if(e===1||e===2){while(i+1<d.length&&!(d[i]===0&&d[i+1]===0))i+=2;i+=2}else{while(i<d.length&&d[i])i++;i++}
    if(d.length-i>200&&d.length-i<6*1048576)o.cov=new Blob([d.subarray(i)],{type:mime})}
  }
 }catch{}
 return o}
async function metaOf(f,name){
 const o=await readTags(f),m=String(name||'').replace(/\.[^.]+$/,'').match(/^(.{1,80}?)\s+[-–]\s+(.{1,120})$/);
 if(m&&!/^\d+$/.test(m[1].trim())){if(!o.artist)o.artist=m[1].trim();if(!o.title)o.title=m[2].trim()}
 else if(m&&!o.title)o.title=m[2].trim();
 o.tagged=1;return o}
const recOf=(t,b)=>{const{art,...r}=t;return{...r,blob:b}};
const setArt=t=>{if(t.cov){try{t.art=URL.createObjectURL(t.cov)}catch{}}};
async function importFiles(fl){
 fl=[...fl];if(!fl.length)return;toast(`Reading ${fl.length} file${fl.length>1?'s':''}…`);
 let ok=0,mem=0,dup=0;const bad=[];
 for(const f of fl){
  if(!/^audio\//.test(f.type)&&!/\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba)$/i.test(f.name)){bad.push(f.name);continue}
  if(S.tracks.some(t=>t.name===f.name&&t.size===f.size)){dup++;continue}
  let dur;try{dur=await probe(f)}catch{bad.push(f.name);continue}
  const t={id:uid(),name:f.name,size:f.size,type:f.type,dur,added:Date.now()+ok,...await metaOf(f,f.name)};setArt(t);
  S.blobs.set(t.id,f);S.tracks.push(t);ok++;
  try{await store('readwrite',s=>s.put(recOf(t,f)))}catch{mem++}
 }
 if(ok&&(S.view!=='library'||S.lt!=='songs'||S.lsub)){setView('library')}else render();
 let m=ok?`Added ${n(ok)}.`:'';
 if(dup)m+=` ${dup} already in your library.`;
 if(mem)m+=' Browser storage is unavailable, so these will be gone after a refresh.';
 if(bad.length)m+=` Couldn’t add ${bad.slice(0,2).join(', ')}${bad.length>2?` and ${bad.length-2} more`:''}: not a playable audio file.`;
 toast(m.trim()||'Nothing was added.')
}

/* ---------- playback ---------- */
let lastPlaySave=0;
function savePlayState(overrideTime){
 if(!PS)return;
 const d=isFinite(audio.duration)&&audio.duration>0?audio.duration:0;
 const t=typeof overrideTime==='number'?overrideTime:(audio.currentTime>0?audio.currentTime:(S.resumeTime||0));
 put('play',PS.buildPlaybackSnapshot({cur:S.cur,time:t,duration:d,queue:S.queue,trk}));
 lastPlaySave=Date.now();
}
function savePlayStateThrottled(force){
 if(!PS||!S.cur)return;
 const now=Date.now();
 if(force||now-lastPlaySave>=1000)savePlayState();
}
function applyPendingResume(){
 if(!S.cur)return;
 if(S.resumeTime>0&&audio.readyState>=1){
  const d=isFinite(audio.duration)&&audio.duration>0?audio.duration:0;
  const clamped=d>0?Math.min(S.resumeTime,Math.max(0,d-0.25)):S.resumeTime;
  S.resumeTime=0;
  try{audio.currentTime=clamped}catch{}
 }
 if(audio.readyState>=1&&S.preloading===S.cur)S.preloading=null;
 tick();
}
async function preloadRestoredTrack(id,resumeTime){
 const t0=trk(id);if(!t0)return;
 const tok=++S.tok;
 S.cur=id;S.resumeTime=resumeTime>0?resumeTime:0;S.preloading=id;S.bad.delete(id);S.wait=false;
 let src='';
 try{
  if(t0.on)src=t0.stream;
  else if(t0.path&&sb){
   const r=await sb.storage.from('audio').createSignedUrl(t0.path,21600);
   if(tok!==S.tok||!r.data){S.preloading=null;return}
   src=r.data.signedUrl;
  }else{
   const b=await blobOf(id);
   if(tok!==S.tok||!b){S.preloading=null;return}
   src=URL.createObjectURL(b);
  }
 }catch{if(tok===S.tok)S.preloading=null;return}
 if(tok!==S.tok||!src){if(tok===S.tok)S.preloading=null;return}
 if(S.url){URL.revokeObjectURL(S.url);S.url=null}
 audio.src=S.url=src;
 applyPendingResume();
 sync();
}
function restorePlayState(){
 if(!PS||S.cur)return;
 const raw=ls('play',null);
 if(!raw)return;
 const res=PS.restorePlaybackSnapshot(raw,{
  trk,
  registerTrack:snap=>{if(snap&&snap.id&&snap.on)S.on.set(snap.id,snap)}
 });
 if(res.queue.length)S.queue=res.queue;
 if(res.cur){
  S.cur=res.cur;
  S.resumeTime=res.time||0;
  preloadRestoredTrack(res.cur,S.resumeTime);
 }
}
async function play(id,list){
 const sameTrack=id===S.cur;
 if(!sameTrack||list)S.resumeTime=0;
 if(list){S.queue=list.slice();S.hist=[]}
 if(!S.queue.includes(id))S.queue.push(id);
 noteRecent(id);const tok=++S.tok;S.retry=null;S.preloading=null;S.cur=id;S.bad.delete(id);S.wait=true;renderNav();sync();savePlayState(sameTrack?S.resumeTime:0);
 if(S.view==='discover'&&!S.d.view&&typeof paintPersonal==='function')paintPersonal(false);
 let src;const t0=trk(id);
 if(t0&&t0.on)src=t0.stream;
 else if(t0&&t0.path){const r=await sb.storage.from('audio').createSignedUrl(t0.path,21600);if(tok!==S.tok)return;if(r.error||!r.data)return fail(id,'This track isn’t available online any more. It may have been unpublished or deleted.');src=r.data.signedUrl}
 else{const b=await blobOf(id);if(tok!==S.tok)return;if(!b)return fail(id,'This file is no longer in browser storage. Remove it and add it again.');src=URL.createObjectURL(b)}
 if(S.url)URL.revokeObjectURL(S.url);
 audio.src=S.url=src;
 applyPendingResume();
 try{await audio.play()}catch(e){if(tok===S.tok&&e.name!=='AbortError')fail(id,'Your browser couldn’t play this file.')}
}
function noteRecent(id){if(!S.tracks.some(t=>t.id===id)&&!isSaved(id))return;S.recent=[id,...S.recent.filter(x=>x!==id)].slice(0,50);put('recent',S.recent)}
function addQueue(id){if(!trk(id))return;if(S.queue.includes(id))toast('Already in the queue.');else{S.queue.push(id);savePlayState();renderNav();renderPlayer();toast('Added to queue.')}}
function fail(id,msg){if(S.bad.has(id))return;S.bad.add(id);S.wait=false;S.preloading=null;const t=trk(id);toast(msg+(t?` (${title(t)})`:''));sync()}
function togglePlay(){
 if(!S.cur){const{shown}=lst();if(!shown.length)return toast('Add some music to start listening.');return play(shown[0],shown)}
 if(!audio.paused)return audio.pause();
 S.preloading=null;
 if(!audio.src||S.bad.has(S.cur))return play(S.cur);
 audio.play().catch(e=>{if(e.name!=='AbortError')fail(S.cur,'Your browser couldn’t play this file.')})
}
function step(dir,auto){
 const q=S.queue;if(!q.length)return;let m;
 if(auto&&S.pref.repeat==='one'){S.resumeTime=0;audio.currentTime=0;savePlayState(0);audio.play().catch(()=>{});return}
 if(S.pref.shuffle){
  if(dir<0&&S.hist.length)m=S.hist.pop();
  else{const pool=q.filter(x=>x!==S.cur);if(dir>0&&S.cur)S.hist.push(S.cur);m=pool.length?pool[Math.random()*pool.length|0]:S.pref.repeat==='all'?S.cur:null}
 }else{const i=q.indexOf(S.cur);m=q[i+dir]??(S.pref.repeat==='all'?q[(i+dir+q.length)%q.length]:null)}
 if(m==null){if(auto){audio.pause();audio.currentTime=0;S.resumeTime=0;savePlayState(0)}else if(dir>0)toast('That’s the end of the queue.');else{audio.currentTime=0;S.resumeTime=0;savePlayState(0)}return}
 play(m)
}
const prev=()=>{if(audio.currentTime>3){audio.currentTime=0;S.resumeTime=0;savePlayState(0)}else step(-1)};
const skip=d=>{if(S.cur&&isFinite(audio.duration)){audio.currentTime=Math.max(0,Math.min(audio.duration,audio.currentTime+d));S.resumeTime=0;savePlayStateThrottled(true)}};
function setVol(v){v=Math.min(1,Math.max(0,v));audio.volume=v;if(v>0)audio.muted=false;S.pref.vol=v;S.pref.muted=audio.muted;put('pref',S.pref)}
function toggleMute(){if(audio.muted||!audio.volume){audio.muted=false;if(!audio.volume)audio.volume=.5}else audio.muted=true;S.pref.muted=audio.muted;S.pref.vol=audio.volume;put('pref',S.pref)}
function toggleShuf(){S.pref.shuffle=!S.pref.shuffle;put('pref',S.pref);renderPlayer();renderMain()}
function cycleRep(){S.pref.repeat={off:'all',all:'one',one:'off'}[S.pref.repeat];put('pref',S.pref);renderPlayer();toast('Repeat: '+S.pref.repeat)}
function toggleFav(id){
 if(!S.tracks.some(t=>t.id===id)&&!isSaved(id))return toast('Favourites are for tracks in your own library. Add this one with the + button first.');
 S.favs.has(id)?S.favs.delete(id):S.favs.add(id);put('favs',[...S.favs]);
 if(S.view==='discover'&&!S.d.view){renderNav();renderPlayer();mark();if(typeof paintPersonal==='function')paintPersonal(true)}else render();
}
async function removeTracks(ids){
 const s=new Set(ids);
 if(s.has(S.cur)){S.tok++;S.cur=null;S.resumeTime=0;S.preloading=null;audio.pause();audio.removeAttribute('src');audio.load();if(S.url){URL.revokeObjectURL(S.url);S.url=null}}
 S.tracks=S.tracks.filter(t=>!s.has(t.id));S.recent=S.recent.filter(x=>!s.has(x));put('recent',S.recent);S.queue=S.queue.filter(x=>!s.has(x));S.hist=S.hist.filter(x=>!s.has(x));
 ids.forEach(id=>{S.favs.delete(id);S.blobs.delete(id);S.bad.delete(id)});S.pls.forEach(p=>p.ids=p.ids.filter(x=>!s.has(x)));
 put('favs',[...S.favs]);put('pls',S.pls);savePlayState();render();
 try{await store('readwrite',st=>{ids.forEach(id=>st.delete(id))})}catch{toast('Removed from view, but browser storage couldn’t be updated.')}
}

/* ---------- rendering ---------- */
const empty=(h,t,b='')=>`<div class="empty"><h2>${h}</h2><p>${t}</p>${b}</div>`;
const row=id=>{const t=trk(id),f=S.favs.has(id),v=S.view,tt=esc(title(t));
 const mid=v==='queue'?`<button type="button" class="ib" data-a="unq" data-tip="Remove from queue" aria-label="Remove from queue">${ic('minus')}</button>`:v.startsWith('pl:')?`<button type="button" class="ib" data-a="unpl" data-tip="Remove from playlist" aria-label="Remove from playlist">${ic('minus')}</button>`:
  `<button type="button" class="ib" data-a="queue" data-tip="Add to queue" aria-label="Add to queue">${ic('queue')}</button><button type="button" class="ib" data-a="addpl" data-tip="Add to playlist" aria-label="Add to playlist" aria-haspopup="dialog" aria-expanded="false">${ic('plus')}</button>`;
 return`<li class="row" data-id="${id}" data-t="${tt}"><button type="button" class="rp" data-a="play" data-tip="Play song" aria-label="Play ${tt}"><span class="th"><span class="art" style="${artst(t)}"></span><span class="ov">${ic('play')}${ic('pause')}</span></span><span class="ti"><strong>${tt}</strong><span class="meta">${ext(t)}${t.album?' · '+esc(t.album):''}${t.on?'':' · '+size(t)}<span class="st"></span></span></span></button><span class="du">${tag(t)}${t.dur?fmt(t.dur):'–'}</span><div class="ac"><button type="button" class="ib${f?' on':''}" data-a="fav" aria-pressed="${f}" data-tip="${f?'Remove from':'Add to'} favourites" aria-label="${f?'Remove from':'Add to'} favourites">${ic('heart')}</button>${mid}${v==='library'&&S.lt!=='playlists'?`${isSaved(id)?'':`<button type="button" class="ib" data-a="pub" data-tip="Share online" aria-label="Upload to share online">${ic('share')}</button>`}<button type="button" class="ib" data-a="del" data-tip="Remove from library" aria-label="Remove from library">${ic('trash')}</button>`:''}</div></li>`};
const guide=()=>`<section class="view prose ${S.fresh?'in':''}"><h1>Guide</h1><h2>Keyboard shortcuts</h2><dl class="keys">${[['Space','Play / pause'],['← →','Seek 5 seconds'],['N · P','Next · previous'],['↑ ↓','Volume'],['M','Mute'],['S','Shuffle'],['R','Repeat: off, all, one'],['F','Favourite current track'],['Ctrl / ⌘ + B','Toggle sidebar'],['/','Search'],['?','Open this guide']].map(([k,d])=>`<div><dt><kbd>${k}</kbd></dt><dd>${d}</dd></div>`).join('')}</dl><p class="muted">Shortcuts pause while you type in a field.</p><h2>Storage &amp; privacy</h2><p>Your audio never leaves this device. Files are copied into this browser’s own storage (IndexedDB) so your library survives a refresh; playlists, favourites and settings use localStorage.</p><p>Search online sends the words you type to Apple’s iTunes Search service and plays 30-second previews from Apple’s servers. Nothing from your library is sent.</p><p>Clearing site data, private browsing, or switching browser or device will erase the library. Keep your original files.</p><p>${n(S.tracks.length)} stored · ${(S.tracks.reduce((a,t)=>a+t.size,0)/1048576).toFixed(1)} MB</p><button class="btn ghost danger" data-a="clear"${S.tracks.length?'':' disabled'}>Clear local library</button></section>`;
const plistsBody=()=>`<form class="mk" data-form="new"><label class="sr" for="npl">New playlist name</label><input id="npl" maxlength="60" placeholder="Name a new playlist" required><button class="btn">Create</button></form>${S.pls.length?`<ul class="cards">${S.pls.map(p=>`<li><button class="card" data-open="${p.id}"><span class="art" style="${artst({name:p.name,art:(p.ids.map(trk).find(t=>t&&t.art)||{}).art})}"></span><strong>${esc(p.name)}</strong><span>${n(p.ids.filter(trk).length)}</span></button></li>`).join('')}</ul>`:empty('No playlists yet','Name one above, then use the + on any track to fill it.')}`;
const pageHead=(h,sub='',right='')=>`<header class="pg"><div><h1>${h}</h1>${sub?`<p class="sub">${sub}</p>`:''}</div>${right?`<div class="pg-act">${right}</div>`:''}</header>`;
const addBtn=(c='btn')=>`<button class="${c}" data-a="add">${ic('plus')}Add music</button>`;
const LTABS=[['songs','All Songs'],['albums','Albums'],['artists','Artists'],['playlists','Playlists'],['favs','Favourites'],['recent','Recently Played']];
const emptyLib=()=>`<div class="empty lib-empty"><div><p class="eyebrow">Get started</p><h2>Your library is waiting</h2><p>Add audio files you own — MP3, M4A, WAV, OGG or FLAC — or save previews from Discover with the + button. Files stay on this device; nothing is uploaded.</p><div class="acts"><button class="btn" data-a="add">${ic('plus')}Choose audio files</button><button class="btn ghost" data-view="discover">Browse Discover</button></div><p class="hint">or drop them anywhere on this page</p></div><ol class="le-steps"><li><b>01</b><span><strong>Import files you own</strong>Pick several at once, or drag them onto the window.</span></li><li><b>02</b><span><strong>Albums and artists fill in</strong>Read from MP3 tags, or from “Artist - Title” file names.</span></li><li><b>03</b><span><strong>Kept in this browser</strong>Stored with IndexedDB, so your library is here after a refresh.</span></li></ol></div>`;
const libStats=()=>{const l=libTracks(),al=new Set(l.map(t=>t.album).filter(Boolean)).size,ar=new Set(l.map(t=>t.artist).filter(Boolean)).size,d=l.reduce((a,t)=>a+(t.dur||0),0);return[n(l.length),al?al+' album'+(al===1?'':'s'):'',ar?ar+' artist'+(ar===1?'':'s'):'',d?fmt(d):''].filter(Boolean).join(' · ')};
const tabCount=k=>{const l=libTracks();return k==='songs'?l.length:k==='albums'?new Set(l.map(t=>t.album).filter(Boolean)).size:k==='artists'?new Set(l.map(t=>t.artist).filter(Boolean)).size:k==='playlists'?S.pls.length:k==='favs'?l.filter(t=>S.favs.has(t.id)).length:S.recent.filter(trk).length};
function libTools(){const lt=S.lt,list=S.lsub||lt==='songs'||lt==='favs'||lt==='recent';
 if(!list||!libAllRaw().length)return'';
 return`<div class="tools"><label class="sr" for="libq">Filter this list</label><input id="libq" type="search" placeholder="Filter by title, artist or album" value="${esc(S.q)}" autocomplete="off">${lt==='songs'&&!S.lsub?`<label class="sr" for="lsort">Sort songs</label><select id="lsort">${Object.entries(SORTS).map(([k,[l]])=>`<option value="${k}"${S.sort===k?' selected':''}>${l}</option>`).join('')}</select>`:''}</div>`}
const libAllRaw=()=>{const q=S.q;S.q='';const r=lst().all;S.q=q;return r};
function libBody(){
 const lt=S.lt,{all,shown}=lst();
 if(lt==='playlists')return plistsBody();
 if((lt==='albums'||lt==='artists')&&!S.lsub){
  if(!libIds().length)return emptyLib();
  const g=S.lg=groupBy(lt==='albums'?'album':'artist');
  return(g.length===1&&!g[0].k?`<p class="dnote">Albums and artists come from the tags inside your files (MP3 ID3) or from “Artist - Title” file names. None were found yet.</p>`:'')+`<ul class="cards">${g.map((x,i)=>{const t=x.items.find(y=>y.art)||x.items[0],nm=x.k||(lt==='albums'?'Unknown album':'Unknown artist');return`<li><button class="card" data-a="lopen" data-i="${i}" aria-label="Open ${esc(nm)}"><span class="art${lt==='artists'?' round':''}" style="${artst({name:nm+x.items[0].id,art:t.art})}">${lt==='artists'?`<i>${ini(nm)}</i>`:''}</span><strong>${esc(nm)}</strong><span>${n(x.items.length)}</span></button></li>`}).join('')}</ul>`}
 if(!libIds().length&&lt==='songs'&&!S.lsub)return emptyLib();
 const sub=S.lsub?`<div class="drill"><button class="btn ghost sm" data-a="lback">← ${lt==='albums'?'Albums':'Artists'}</button><h2>${esc(S.lsub.v||(lt==='albums'?'Unknown album':'Unknown artist'))}</h2></div>`:'';
 if(!all.length)return sub+({favs:empty('No favourites yet','Tap the heart on any track to keep it close.'),recent:empty('Nothing played yet','Tracks from your library show up here after you play them.')}[lt]||empty('Nothing here','This list is empty.'));
 if(!shown.length)return sub+empty('No matches',`Nothing here matches “${esc(S.q)}”.`);
 return sub+`<div class="acts"><button class="btn" data-a="playall">${ic('play')}Play${S.pref.shuffle?' shuffled':''}</button>${lt==='songs'&&!S.lsub?'<button class="btn ghost danger" data-a="clear">Clear local library</button>':''}</div><ol class="list num">${shown.map(row).join('')}</ol>`}
function libraryView(){
 const f=S.fresh?' in':'',tot=libIds().length;
 return`<section class="view${f}">${pageHead('Library',tot?libStats():'Your music, kept on this device.',addBtn())}<div class="tabs" role="tablist" aria-label="Library sections">${LTABS.map(([k,l])=>{const c=tot?tabCount(k):0;return`<button role="tab" class="tab" data-a="ltab" data-t="${k}" aria-selected="${S.lt===k}"${c?` data-c="${c}"`:''}>${l}</button>`}).join('')}</div><div id="libtools">${libTools()}</div><div id="libbody">${libBody()}</div></section>`}
function renderMain(){
 const v=S.view,m=$('#main');
 if(v==='guide'){m.innerHTML=guide();S.fresh=false;return}
 if(v==='online'){/* keep what the person is typing (and focus/caret) when results arrive and re-render the page */
  const q=$('#oq'),keep=q&&(q.value!==q.defaultValue||document.activeElement===q)?{v:q.value,f:document.activeElement===q,a:q.selectionStart,b:q.selectionEnd}:null;
  m.innerHTML=onlineView();S.fresh=false;mark();markSaves();
  if(keep){const n=$('#oq');if(n){n.value=keep.v;if(keep.f){n.focus({preventScroll:true});try{n.setSelectionRange(keep.a,keep.b)}catch(_){}}}}
  return}
 if(v==='discover'){m.innerHTML=discoverView();S.fresh=false;mark();markSaves();dStart();return}
 if(v==='library'){m.innerHTML=libraryView();S.fresh=false;mark();return}
 if(/^(mine|track|col|edit)$/.test(v)){m.innerHTML=remoteView(v);S.fresh=false;mark();return}
 if(v.startsWith('pl:')&&!pl(v.slice(3)))return setView('playlists');
 if(v!=='queue'&&!v.startsWith('pl:'))return setView('library');
 const{p,all,shown}=lst();
 const head=p?`<div class="pg"><button class="btn ghost sm" data-a="lplays">← Playlists</button></div><form class="ph" data-form="rename"><label class="sr" for="plname">Playlist name</label><input id="plname" value="${esc(p.name)}" maxlength="60" required><button class="btn ghost">Rename</button><button type="button" class="btn ghost danger" data-a="delpl">Delete</button></form><p class="sub">${n(all.length)}</p>`:pageHead('Queue',`What plays next. ${n(all.length)}.`);
 const acts=all.length?`<div class="acts"><button class="btn" data-a="playall"${shown.length?'':' disabled'}>${ic('play')}Play${S.pref.shuffle?' shuffled':''}</button></div>`:'';
 const body=!all.length?(v==='queue'?empty('The queue is empty','Play a track, or add tracks with the queue button.'):empty('This playlist is empty','Use the + on any track in your library to add it here.')):!shown.length?empty('No matches',`Nothing here matches “${esc(S.q)}”.`):`<ol class="list num">${shown.map(row).join('')}</ol>`;
 m.innerHTML=`<section class="view ${S.fresh?'in':''}">${head}${acts}${body}</section>`;S.fresh=false;mark()
}
const navKey=()=>{const v=S.view;if(v==='library')return S.lt==='favs'?'favs':'library';if(v.startsWith('pl:'))return'pl';if(v==='discover'&&S.d.from)return S.d.from;if(v==='edit')return'mine';return v};
function renderNav(){
 const k=navKey();$$('[data-view]').forEach(b=>b.setAttribute('aria-current',b.dataset.view===k?'page':'false'));
 $('#nLib').textContent=libIds().length||'';$('#nFav').textContent=S.favs.size||'';$('#nQ').textContent=S.queue.length||'';
 const sp=$('#sPls');if(sp){const h=S.pls.length?S.pls.map(p=>`<button data-open="${p.id}" data-tip-col="${esc(p.name)}" aria-label="${esc(p.name)}" aria-current="${S.view==='pl:'+p.id?'page':'false'}"><span class="nav-in">${ic('list')}<span class="nav-lbl">${esc(p.name)}</span></span><b>${p.ids.filter(trk).length||''}</b></button>`).join(''):'<p class="nav-empty">No playlists yet</p>';if(sp.dataset.h!==h){sp.innerHTML=h;sp.dataset.h=h}}
}
function mark(){$$('.row').forEach(r=>{const id=r.dataset.id,on=id===S.cur,p=on&&!audio.paused&&!S.bad.has(id),s=stat(id),st=$('.st',r);
 r.classList.toggle('on',on);r.classList.toggle('playing',p);r.classList.toggle('bad',S.bad.has(id));
 if(st)st.textContent=s?' · '+s:'';const pb=$('[data-a=play],[data-a=dplay],[data-a=rplay]',r);if(pb&&!pb.disabled){pb.setAttribute('aria-label',(p?'Pause ':'Play ')+r.dataset.t);setTip(pb,p?'Pause playback':'Play song')}});dmark();if(typeof dSyncHero==='function')dSyncHero()}
function tick(){
 const d=audio.duration,t=trk(S.cur);
 const dur=S.cur?(isFinite(d)&&d>0?d:(t&&t.dur>0?t.dur:0)):0;
 const c=S.cur?(audio.currentTime>0?audio.currentTime:(S.resumeTime||0)):0;
 const seek=$('#seek');
 $('#tCur').textContent=fmt(c);$('#tDur').textContent=dur>0?fmt(dur):'0:00';
 if(!seek.matches(':active')){const p=dur>0?Math.min(1000,Math.max(0,c/dur*1000)):0;seek.value=p;seek.style.setProperty('--p',p/10+'%')}
 seek.setAttribute('aria-valuetext',fmt(c)+' of '+$('#tDur').textContent)
}
function renderPlayer(){
 const t=trk(S.cur),on=!!t&&!audio.paused&&!S.bad.has(t.id),f=!!t&&S.favs.has(t.id),r=S.pref.repeat;
 $('#player').classList.toggle('playing',on);
 $('#pTitle').textContent=t?title(t):'Nothing playing';$('#pSub').textContent=t?stat(t.id)||'Ready':'Add music to begin';
 $('#pArt').setAttribute('style',t?artst(t):'');$('#pArt').classList.toggle('blank',!t);
 const pBg=$('#pBg');if(pBg){const u=t&&t.art?(upg600(t.art)||t.art):'';if(pBg.dataset.u!==u){pBg.dataset.u=u;pBg.style.backgroundImage=u?`url('${u.replace(/['\\]/g,'\\$&')}')`:'none';pBg.classList.toggle('has',!!u)}}
 const bgArt=$('#bgArt');if(bgArt){const u=t&&t.art?(upg600(t.art)||t.art):'';if(bgArt.dataset.u!==u){bgArt.dataset.u=u;bgArt.style.backgroundImage=u?`url('${u.replace(/['\\]/g,'\\$&')}')`:'none';bgArt.classList.toggle('has',!!u)}}
 const bp=$('#bPlay');bp.setAttribute('aria-label',on?'Pause playback':'Play song');setTip(bp,on?'Pause playback':'Play song');
 const bf=$('#bFav');bf.disabled=!t;bf.classList.toggle('on',f);bf.setAttribute('aria-pressed',f);const fl=f?'Remove from favourites':'Add to favourites';bf.setAttribute('aria-label',fl);setTip(bf,fl);
 const bs=$('#bShuf');bs.classList.toggle('on',S.pref.shuffle);bs.setAttribute('aria-pressed',S.pref.shuffle);setTip(bs,'Toggle shuffle');
 const br=$('#bRep');br.classList.toggle('on',r!=='off');br.dataset.r=r;const rl='Repeat: '+r;br.setAttribute('aria-label',rl);setTip(br,rl);
 $('#seek').disabled=!t;document.title=on?`${title(t)} · Velnq`:'Velnq — a quiet place for your music';
 if(t&&'mediaSession'in navigator&&window.MediaMetadata)navigator.mediaSession.metadata=new MediaMetadata({title:title(t),artist:t.on?t.artist:'Velnq'});
 const i=t?S.queue.indexOf(t.id):-1;
 const nx=i>=0?S.queue.slice(i+1,i+5).map(trk).filter(Boolean):[];
 $('#np').innerHTML=t?`<p class="eyebrow">${stat(t.id)||'Ready'}</p><div class="art big" style="${artst(t)}"></div><h2>${esc(title(t))}</h2><p class="muted">${t.artist?esc(t.artist)+(t.album?' · '+esc(t.album):''):ext(t)+' · '+size(t)}${t.dur?' · '+fmt(t.dur):''}</p>${i>=0?`<p class="muted">Track ${i+1} of ${S.queue.length} in queue</p>`:''}${nx.length?`<div class="upn"><p class="eyebrow">Up next</p><ol>${nx.map(x=>`<li><button data-a="qplay" data-id="${esc(x.id)}" aria-label="Play ${esc(title(x))}"><span class="art" style="${artst(x)}"></span><span class="ti"><strong>${esc(title(x))}</strong><span class="meta">${x.artist?esc(x.artist):ext(x)}</span></span></button></li>`).join('')}</ol></div>`:''}`:`<p class="eyebrow">Now playing</p><div class="art big blank" aria-hidden="true"></div><h2>Nothing yet</h2><p class="muted">Choose a track and it will appear here, with what plays next.</p>`;
 tick()
}
function sync(){mark();renderPlayer()}
function render(){renderNav();renderMain();renderPlayer()}
function setView(v){if(v==='favs'){S.lt='favs';S.lsub=null;v='library'}else if(v==='playlists'){S.lt='playlists';S.lsub=null;v='library'}else if(v==='library'){S.lt='songs';S.lsub=null}
 S.view=v;S.d.view=null;S.d.from=null;S.d.tok++;S.q='';S.fresh=true;$('#main').scrollTop=0;if(v!=='track'&&v!=='col'&&/[?&][tc]=/.test(location.search))history.replaceState(null,'',location.pathname);if(isMobile()&&document.body.classList.contains('side-open'))setDrawer(false);hideTip();closePlPop(false);if(typeof closeMorePop==='function')closeMorePop(false);render();if(sb&&v==='discover')loadDiscover();if(sb&&v==='mine'&&S.user)loadMine()}

/* ---------- add-to-playlist & more-options popovers ---------- */
const plPop=$('#plPop'),morePop=$('#morePop');
let popState=null,moreState=null;
function closePlPop(restoreFocus=false){
 if(!popState)return;
 const prev=popState;
 popState=null;
 prev.btn?.setAttribute('aria-expanded','false');
 prev.row?.classList.remove('pop-open');
 if(plPop){plPop.classList.remove('show');plPop.hidden=true;plPop.innerHTML=''}
 if(restoreFocus&&prev.btn&&prev.btn.isConnected)prev.btn.focus({preventScroll:true});
}
function closeMorePop(restoreFocus=false){
 if(!moreState)return;
 const prev=moreState;
 moreState=null;
 prev.btn?.setAttribute('aria-expanded','false');
 if(!popState||popState.row!==prev.row)prev.row?.classList.remove('pop-open');
 if(morePop){morePop.classList.remove('show');morePop.hidden=true;morePop.innerHTML=''}
 if(restoreFocus&&prev.btn&&prev.btn.isConnected)prev.btn.focus({preventScroll:true});
}
function positionFloatingPop(el,btn){
 if(!el||!btn||!btn.isConnected)return;
 const r=btn.getBoundingClientRect(),vw=window.innerWidth,vh=window.innerHeight;
 el.hidden=false;
 const w=el.offsetWidth,h=el.offsetHeight;
 const maxBottom=vh-(isMobile()?126:86);
 const left=Math.max(8,Math.min(vw-w-8,r.right-w));
 const top=(r.bottom+6+h<=maxBottom)?r.bottom+6:Math.max(8,Math.min(vh-h-8,r.top-h-6));
 el.style.left=Math.round(left)+'px';
 el.style.top=Math.round(top)+'px';
}
const positionPlPop=()=>{if(popState)positionFloatingPop(plPop,popState.btn)};
function renderPlPop(){
 if(!plPop||!popState)return;
 const t=trk(popState.id),id=popState.id;
 if(!t)return closePlPop(false);
 const list=S.pls.length?`<div class="pl-pop-list" role="group" aria-label="Playlists">${S.pls.map(p=>{const has=p.ids.includes(id),cnt=p.ids.filter(trk).length;return`<button type="button" class="pl-opt${has?' added':''}" data-pl-pick="${esc(p.id)}" aria-pressed="${has}"><span class="pl-opt-n">${esc(p.name)}</span><span class="pl-opt-m">${cnt}${has?ic('check'):''}</span></button>`}).join('')}</div>`:'<p class="pl-pop-empty">No playlists yet.</p>';
 const foot=popState.showNew?`<form class="pl-new-form" data-pl-new><label class="sr" for="plPopNew">New playlist name</label><input id="plPopNew" type="text" maxlength="60" placeholder="New playlist name" required><button class="btn sm" type="submit">Create</button></form>`:`<button type="button" class="pl-new-btn" data-pl-toggle>${ic('plus')}<span>New playlist</span></button>`;
 plPop.innerHTML=`<div class="pl-pop-h"><p class="eyebrow">Add to playlist</p><p class="pl-pop-s">${esc(title(t))}</p></div>${list}<div class="pl-pop-foot">${foot}</div>`;
}
function ensureSavedForPlaylist(id){
 const t=trk(id);if(!t||!t.on||isSaved(id)||S.saved.length>=300)return false;
 S.saved.push({...t});if(id===S.cur)noteRecent(id);put('saved',S.saved);renderNav();markSaves();return true;
}
function openPlPop(id,btn){
 const t=trk(id);if(!t||!plPop)return;
 hideTip();
 closeMorePop(false);
 closePlPop(false);
 popState={id,btn,row:btn.closest('.row,.dcard,.cont-card'),showNew:S.pls.length===0};
 btn.setAttribute('aria-expanded','true');
 popState.row?.classList.add('pop-open');
 renderPlPop();
 plPop.classList.remove('show');
 positionPlPop();
 requestAnimationFrame(()=>{
  if(!popState)return;
  plPop.classList.add('show');
  const focusTarget=$('#plPopNew',plPop)||$('.pl-opt',plPop)||$('.pl-new-btn',plPop);
  if(focusTarget)focusTarget.focus({preventScroll:true});
 });
}
function openMorePop(id,btn,sec){
 const t=trk(id);if(!t||!morePop)return;
 hideTip();
 closePlPop(false);
 closeMorePop(false);
 const playing=id===S.cur&&!audio.paused&&!S.bad.has(id),saved=isSaved(id);
 moreState={id,btn,sec,row:btn.closest('.row,.dcard,.cont-card')};
 btn.setAttribute('aria-expanded','true');
 moreState.row?.classList.add('pop-open');
 morePop.innerHTML=`
  <button type="button" class="more-opt" role="menuitem" data-more-act="play">${ic(playing?'pause':'play')}<span>${playing?'Pause playback':'Play song'}</span></button>
  <button type="button" class="more-opt" role="menuitem" data-more-act="queue">${ic('queue')}<span>Add to queue</span></button>
  <button type="button" class="more-opt" role="menuitem" data-more-act="addpl">${ic('list')}<span>Add to playlist</span></button>
  ${t.on?`<button type="button" class="more-opt" role="menuitem" data-more-act="save">${ic(saved?'check':'plus')}<span>${saved?'Remove from library':'Add to library'}</span></button>`:''}
  ${t.artist&&!/^unknown/i.test(t.artist)?`<div class="more-sep" role="separator"></div><button type="button" class="more-opt" role="menuitem" data-more-act="artist">${ic('compass')}<span>Explore ${esc(t.artist)}</span></button>`:''}
  ${t.link?`<a class="more-opt" role="menuitem" href="${esc(t.link)}" target="_blank" rel="noopener noreferrer">${ic('link')}<span>Open on Apple Music</span></a>`:''}`;
 morePop.classList.remove('show');
 positionFloatingPop(morePop,btn);
 requestAnimationFrame(()=>{
  if(!moreState)return;
  morePop.classList.add('show');
  $('.more-opt',morePop)?.focus({preventScroll:true});
 });
}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
 const mact=e.target.closest?.('[data-more-act]');
 if(mact&&moreState){
  const{id,sec,btn,row}=moreState,act=mact.dataset.moreAct,t=trk(id);
  if(act==='addpl'){const target=row?.querySelector('[data-a="addpl"]')||btn;closeMorePop(false);openPlPop(id,target);return}
  closeMorePop(false);
  if(act==='play'){sec?dPlayCard(id,sec):(id===S.cur&&!S.bad.has(id)?togglePlay():play(id,[id]))}
  else if(act==='queue')addQueue(id);
  else if(act==='save')toggleSave(id);
  else if(act==='artist'&&t&&t.artist)dOpen('Artist',t.artist,'Previews found for this artist through Apple’s search.',()=>dArtist(t.aid||'',t.artist));
  return;
 }
 const pick=e.target.closest?.('[data-pl-pick]');
 if(pick&&popState){
  const p=pl(pick.dataset.plPick),id=popState.id;
  if(!p)return;
  if(p.ids.includes(id)){toast(`Already in “${p.name}”.`);return}
  const savedNow=ensureSavedForPlaylist(id);
  p.ids.push(id);put('pls',S.pls);renderNav();
  if(S.view==='discover'&&!S.d.view&&typeof paintPersonal==='function')paintPersonal(false);
  toast(savedNow?`Added to “${p.name}” and saved preview to library.`:`Added to “${p.name}”.`);
  closePlPop(true);
  return;
 }
 const tog=e.target.closest?.('[data-pl-toggle]');
 if(tog&&popState){popState.showNew=true;renderPlPop();positionPlPop();$('#plPopNew',plPop)?.focus();return}
 const o=e.target.closest('[data-view],[data-open],[data-a]');if(!o)return;
 if(o.dataset.view)return setView(o.dataset.view);
 if(o.dataset.open)return setView('pl:'+o.dataset.open);
 const a=o.dataset.a,r=o.closest('[data-id]'),id=o.dataset.id||(r&&r.dataset.id),{p,shown}=lst();
 if(a==='addpl'){if(popState&&popState.btn===o)closePlPop(false);else if(id)openPlPop(id,o);return}
 if(a==='dmore'){if(moreState&&moreState.btn===o)closeMorePop(false);else if(id)openMorePop(id,o,o.dataset.sec||'');return}
 if(a==='add')$('#file').click();
 else if(a==='play'){id===S.cur&&!S.bad.has(id)?togglePlay():play(id,S.view==='queue'?null:shown)}
 else if(a==='qplay'){const q=o.dataset.id;if(trk(q))play(q)}
 else if(a==='playall'){if(shown.length)play(S.pref.shuffle?shown[Math.random()*shown.length|0]:shown[0],shown)}
 else if(a==='fav')toggleFav(id);
 else if(a==='queue')addQueue(id);
 else if(a==='unq'){S.queue=S.queue.filter(x=>x!==id);savePlayState();render()}
 else if(a==='unpl'){p.ids=p.ids.filter(x=>x!==id);put('pls',S.pls);render()}
 else if(a==='del'){if(isSaved(id))toggleSave(id);else if(confirm(`Remove “${r.dataset.t}” from your library? Your original file isn’t touched.`))removeTracks([id])}
 else if(a==='delpl'){if(confirm(`Delete the playlist “${p.name}”? The tracks stay in your library.`)){S.pls=S.pls.filter(x=>x.id!==p.id);put('pls',S.pls);setView('playlists')}}
 else if(a==='clear'){if(S.tracks.length&&confirm(`Remove all ${n(S.tracks.length)} from this browser? Playlists keep their names but are emptied. Your original files aren’t touched.`))removeTracks(S.tracks.map(t=>t.id))}
 if(id&&!o.isConnected)$(`[data-id="${id}"] [data-a="${a}"]`)?.focus()
});
document.addEventListener('change',e=>{const t=e.target;
 if(t.id==='file'){importFiles(t.files);t.value=''}
 else if(t.id==='lsort'){S.sort=t.value;const b=$('#libbody');if(b){b.innerHTML=libBody();mark()}}
});
document.addEventListener('submit',e=>{
 if(e.target.matches&&e.target.matches('[data-pl-new]')&&popState){
  e.preventDefault();
  const inp=$('#plPopNew',e.target),v=inp?inp.value.trim():'';
  if(!v)return;
  const dup=S.pls.find(x=>x.name.toLowerCase()===v.toLowerCase());
  if(dup){
   if(dup.ids.includes(popState.id)){toast(`Already in “${dup.name}”.`);closePlPop(true);return}
   const savedNow=ensureSavedForPlaylist(popState.id);
   dup.ids.push(popState.id);put('pls',S.pls);renderNav();
   if(S.view==='discover'&&!S.d.view&&typeof paintPersonal==='function')paintPersonal(false);
   toast(savedNow?`Added to “${dup.name}” and saved preview to library.`:`Added to existing playlist “${dup.name}”.`);
   closePlPop(true);
   return;
  }
  const savedNow=ensureSavedForPlaylist(popState.id);
  const p={id:uid(),name:v,ids:[popState.id]};
  S.pls.push(p);put('pls',S.pls);renderNav();
  if(S.view==='discover'&&!S.d.view&&typeof paintPersonal==='function')paintPersonal(false);
  toast(savedNow?`Created “${p.name}” and saved preview to library.`:`Created “${p.name}” and added track.`);
  closePlPop(true);
  return;
 }
 const f=e.target.dataset.form;if(!f)return;e.preventDefault();const v=$('input',e.target).value.trim();if(!v)return;
 if(f==='new'){const p={id:uid(),name:v,ids:[]};S.pls.push(p);put('pls',S.pls);setView('pl:'+p.id)}
 else{pl(S.view.slice(3)).name=v;put('pls',S.pls);toast('Playlist renamed.')}
});
document.addEventListener('input',e=>{if(e.target.id==='libq'){S.q=e.target.value;const b=$('#libbody');if(b){b.innerHTML=libBody();mark()}}});
$('#bPlay').onclick=togglePlay;$('#bNext').onclick=()=>step(1);$('#bPrev').onclick=prev;$('#bShuf').onclick=toggleShuf;$('#bRep').onclick=cycleRep;$('#bMute').onclick=toggleMute;$('#bFav').onclick=()=>S.cur&&toggleFav(S.cur);
const seek=$('#seek'),vol=$('#vol'),paint=(r,p)=>r.style.setProperty('--p',p+'%');
seek.addEventListener('input',()=>{
 const t=trk(S.cur),dur=isFinite(audio.duration)&&audio.duration>0?audio.duration:(t&&t.dur>0?t.dur:0);
 if(dur>0){
  const target=seek.value/1000*dur;
  if(isFinite(audio.duration)&&audio.duration>0){audio.currentTime=target;S.resumeTime=0}
  else{S.resumeTime=target}
  paint(seek,seek.value/10);$('#tCur').textContent=fmt(target);
  savePlayStateThrottled(true);
 }
});
vol.addEventListener('input',()=>setVol(vol.value/100));
audio.addEventListener('volumechange',()=>{const m=audio.muted||!audio.volume;vol.value=m?0:audio.volume*100;paint(vol,vol.value);$('#player').classList.toggle('muted',m);const bm=$('#bMute');bm.setAttribute('aria-pressed',String(audio.muted));const ml=m?'Unmute':'Mute';bm.setAttribute('aria-label',ml);setTip(bm,ml)});
audio.addEventListener('playing',()=>{S.wait=false;S.preloading=null;sync()});
['play','pause'].forEach(ev=>audio.addEventListener(ev,()=>{sync();savePlayStateThrottled(true)}));
audio.addEventListener('timeupdate',()=>{tick();savePlayStateThrottled(false)});
audio.addEventListener('durationchange',tick);
audio.addEventListener('loadedmetadata',applyPendingResume);
audio.addEventListener('ended',()=>step(1,true));
audio.addEventListener('error',async()=>{
 if(!S.cur||!audio.getAttribute('src'))return;
 const id=S.cur,t=trk(id);
 if(S.preloading===id){S.preloading=null;return}
 if(t&&t.path&&sb&&S.retry!==id){S.retry=id;const pos=audio.currentTime,tok=S.tok,r=await sb.storage.from('audio').createSignedUrl(t.path,21600);
  if(tok!==S.tok)return;if(r.data){audio.src=S.url=r.data.signedUrl;audio.currentTime=pos;audio.play().catch(()=>{});return}}
 fail(id,'Your browser couldn’t play this file. Check your connection and try again.')});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&S.cur)savePlayState()});
window.addEventListener('pagehide',()=>{if(S.cur)savePlayState()});
window.addEventListener('beforeunload',()=>{if(S.cur)savePlayState()});
document.addEventListener('keydown',e=>{
 const t=e.target,k=e.key,ed=/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)||t.isContentEditable;
 if(k==='Escape'){
  if(moreState){e.preventDefault();closeMorePop(true);return}
  if(popState){e.preventDefault();closePlPop(true);return}
  if(document.body.classList.contains('side-open')){e.preventDefault();setDrawer(false);return}
 }
 if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&k.toLowerCase()==='b'){
  if(ed)return;
  e.preventDefault();
  if(isMobile())setDrawer(!document.body.classList.contains('side-open'));
  else toggleSide();
  return;
 }
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(ed){if(k==='Escape'&&/^(libq|oq)$/.test(t.id))t.blur();return}
 if(k===' '&&/^(BUTTON|A|SUMMARY)$/.test(t.tagName))return;
 const h={' ':togglePlay,ArrowRight:()=>skip(5),ArrowLeft:()=>skip(-5),ArrowUp:()=>setVol(audio.volume+.05),ArrowDown:()=>setVol(audio.volume-.05),n:()=>step(1),p:prev,m:toggleMute,s:toggleShuf,r:cycleRep,f:()=>S.cur&&toggleFav(S.cur),'/':()=>{const i=$('#libq')||$('#oq');if(i)i.focus();else toast('Open Library or Search online to use search.')},'?':()=>setView('guide')}[k.length>1?k:k.toLowerCase()];
 if(h){e.preventDefault();h()}
});
let dc=0;const hasFiles=e=>e.dataTransfer&&[...e.dataTransfer.types].includes('Files');
addEventListener('dragenter',e=>{if(hasFiles(e)){dc++;$('#drop').hidden=false}});
addEventListener('dragleave',e=>{if(hasFiles(e)&&--dc<=0){dc=0;$('#drop').hidden=true}});
addEventListener('dragover',e=>{if(hasFiles(e))e.preventDefault()});
addEventListener('drop',e=>{if(!hasFiles(e))return;e.preventDefault();dc=0;$('#drop').hidden=true;importFiles(e.dataTransfer.files)});
if('mediaSession'in navigator)[['play',()=>audio.paused&&togglePlay()],['pause',()=>audio.pause()],['previoustrack',prev],['nexttrack',()=>step(1)]].forEach(([a,f])=>{try{navigator.mediaSession.setActionHandler(a,f)}catch{}});

/* ---------- online sharing (Supabase) ---------- */
const MIME={mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',wav:'audio/wav',ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/ogg',flac:'audio/flac',weba:'audio/webm'},MAX=52428800;
let sb=null;try{if(window.VELNQ&&VELNQ.url&&VELNQ.anonKey&&window.supabase)sb=supabase.createClient(VELNQ.url,VELNQ.anonKey)}catch{}
const reg=r=>{const t={id:r.id,name:r.file_name,title:r.title,description:r.description||'',size:r.size_bytes,dur:r.duration_s,path:r.audio_path,pub:r.is_published,owner:r.owner_id};S.remote.set(t.id,t);return t};
const linkOf=(id,k='t')=>`${location.origin}${location.pathname}?${k}=${id}`;
async function copyLink(id,k){if(location.protocol==='file:')return toast('Open the deployed site (not a local file) to get a link others can use.');const u=linkOf(id,k);try{await navigator.clipboard.writeText(u);toast('Link copied: '+u)}catch{prompt('Copy this link:',u)}}
const upMsg=e=>{const m=String(e.message||e);return/maximum allowed size|too large/i.test(m)?'That file is larger than the 50 MB per-file limit.':/mime|not supported/i.test(m)?'That audio format isn’t accepted for upload. Try MP3, M4A, WAV, OGG or FLAC.':/bucket not found/i.test(m)?'The “audio” storage bucket is missing. Run the SQL migration (see README).':/row-level security|unauthorized|jwt/i.test(m)?'You’re not allowed to upload. Sign in again and retry.':/quota|exceed/i.test(m)?'Your free storage looks full. Delete something or upgrade the plan.':'Upload failed: '+m};
const ensureMine=async()=>{if(!S.mine||!S.cols)await loadMine()};
async function xhrUpload(path,blob,type,onp){
 const{data}=await sb.auth.getSession(),ss=data.session;if(!ss)throw Error('You’re signed out. Sign in again and retry.');
 return new Promise((res,rej)=>{const x=new XMLHttpRequest();x.open('POST',`${VELNQ.url.replace(/\/+$/,'')}/storage/v1/object/audio/${path}`);
  x.setRequestHeader('Authorization','Bearer '+ss.access_token);x.setRequestHeader('apikey',VELNQ.anonKey);x.setRequestHeader('Content-Type',type);x.setRequestHeader('x-upsert','false');x.setRequestHeader('cache-control','max-age=3600');
  x.upload.onprogress=e=>{if(e.lengthComputable)onp(e.loaded/e.total)};
  x.onload=()=>{if(x.status<300)return res();let m=x.statusText||'HTTP '+x.status;try{m=JSON.parse(x.responseText).message||m}catch{}rej(Error(m))};
  x.onerror=()=>rej(Error('Network error during upload. Check your connection and try again.'));x.onabort=()=>rej(Error('Upload cancelled.'));x.send(blob)})}
async function uploadFiles(fl){
 fl=[...fl];if(!fl.length)return;
 if(!sb||!S.user)return toast('Sign in on the Published page to upload.');
 if(S.busy)return toast('An upload or save is already in progress. Please wait.');
 S.busy=true;let ok=0;const errs=[];
 try{await ensureMine();
  for(const[i,f]of fl.entries()){
   const e=((f.name.match(/\.([a-z0-9]+)$/i)||[])[1]||'').toLowerCase(),type=MIME[e]||(/^audio\//.test(f.type)?f.type:'');
   if(!type){errs.push(f.name+': unsupported format');continue}
   if(f.size>MAX){errs.push(f.name+': over 50 MB');continue}
   if(S.mine.some(t=>t.name===f.name&&t.size===f.size)){errs.push(f.name+': already uploaded');continue}
   const lab=`Uploading ${i+1}/${fl.length}: ${f.name}`;toast(lab+' 0%');
   let dur;try{dur=f.dur!==undefined?f.dur:await probe(f)}catch{errs.push(f.name+': your browser can’t decode it');continue}
   const path=`${S.user.id}/${uid()}.${e||'mp3'}`;let last=0;
   try{await xhrUpload(path,f,type,p=>{const k=Math.round(p*20)*5;if(k!==last){last=k;toast(lab+' '+k+'%')}})}catch(x){errs.push(f.name+': '+upMsg(x));continue}
   const r=await sb.from('tracks').insert({title:f.name.replace(/\.[^.]+$/,'').slice(0,120),file_name:f.name,audio_path:path,mime_type:type,size_bytes:f.size,duration_s:dur||null}).select().single();
   if(r.error){await sb.storage.from('audio').remove([path]);errs.push(f.name+': couldn’t save details ('+r.error.message+')');continue}
   S.mine.unshift(reg(r.data));ok++
  }
 }catch(x){errs.push(x.message)}finally{S.busy=false}
 toast((ok?`Uploaded ${ok} track${ok>1?'s':''}. `:'')+(errs.length?'Skipped — '+errs.join('; '):'')||'Nothing uploaded.');
 if(S.view==='mine'||S.view==='edit')renderMain()
}
async function shareLocal(id){
 if(!sb)return toast('Sharing isn’t set up yet. Add your Supabase details to config.js (see README).');
 if(!S.user){toast('Sign in to upload music.');return setView('mine')}
 const t=trk(id),b=t&&await blobOf(id);
 if(!b)return toast('The local copy of this file is missing, so it can’t be uploaded.');
 const f=new File([b],t.name,{type:b.type||''});f.dur=t.dur;uploadFiles([f])
}
async function loadDiscover(){const[a,b]=await Promise.all([sb.from('tracks').select('*').eq('is_published',true).order('published_at',{ascending:false}).limit(100),sb.from('collections').select('*, collection_tracks(track_id, position)').eq('is_published',true).order('published_at',{ascending:false}).limit(100)]);
 if(a.error||b.error)toast('Couldn’t load Discover: '+(a.error||b.error).message);S.pub=a.error?[]:a.data.map(reg);S.pubc=b.error?[]:b.data.map(regC);if(S.view==='discover')paintCommunity()}
async function loadMine(){const[a,b]=await Promise.all([sb.from('tracks').select('*').eq('owner_id',S.user.id).order('created_at',{ascending:false}),sb.from('collections').select('*, collection_tracks(track_id, position)').eq('owner_id',S.user.id).order('created_at',{ascending:false})]);
 if(a.error||b.error)toast('Couldn’t load your music: '+(a.error||b.error).message);S.mine=a.error?[]:a.data.map(reg);S.cols=b.error?[]:b.data.map(regC);if(S.view==='mine')renderMain()}
async function loadShared(id){let t=null;if(/^[0-9a-f-]{36}$/i.test(id)){const r=await sb.from('tracks').select('*').eq('id',id).maybeSingle();if(r.error)toast('Couldn’t load this track: '+r.error.message);else if(r.data)t=reg(r.data)}S.shared=t;if(S.view==='track')renderMain()}
function route(){const p=new URLSearchParams(location.search),c=p.get('c'),id=p.get('t');if(c){S.view='col';S.col=undefined;render();if(sb)loadCol(c)}else if(id){S.view='track';S.shared=undefined;render();if(sb)loadShared(id)}}
async function setPub(t,on){const{error}=await sb.from('tracks').update({is_published:on,published_at:on?new Date().toISOString():null}).eq('id',t.id);
 if(error)return toast('Couldn’t update: '+error.message);t.pub=on;S.pub=null;renderMain();if(on)copyLink(t.id);else toast('Unpublished. The link no longer works.')}
async function ownerAct(a,t){
 if(a==='toggle')return setPub(t,!t.pub);
 if(a==='edit'){const ti=prompt('Title',title(t));if(ti===null||!ti.trim())return;const d=prompt('Description (optional)',t.description);if(d===null)return;
  const v={title:ti.trim().slice(0,120),description:d.trim().slice(0,500)},{error}=await sb.from('tracks').update(v).eq('id',t.id);
  if(error)return toast('Couldn’t save: '+error.message);Object.assign(t,v);return renderMain()}
 if(a==='rdel'&&confirm(`Delete “${title(t)}” from online storage? Its link will stop working.${(S.cols||[]).some(c=>c.ids.includes(t.id))?' It will also be removed from your playlists and albums.':''} Your local library isn’t affected.`)){
  const r=await sb.storage.from('audio').remove([t.path]);if(r.error)return toast('Couldn’t delete the audio file: '+r.error.message);
  const{error}=await sb.from('tracks').delete().eq('id',t.id);if(error)return toast('Couldn’t delete: '+error.message);
  S.mine=S.mine.filter(x=>x.id!==t.id);(S.cols||[]).forEach(c=>c.ids=c.ids.filter(x=>x!==t.id));S.pub=S.pubc=null;S.remote.delete(t.id);renderMain()}
}
async function auth(up){const em=$('#em')?.value.trim(),pw=$('#pw')?.value||'';if(!em||pw.length<6)return toast('Enter your email and a password of at least 6 characters.');
 const{data,error}=await(up?sb.auth.signUp({email:em,password:pw}):sb.auth.signInWithPassword({email:em,password:pw}));
 if(error)return toast(error.message);if(up&&!data.session)toast('Account created. Check your email to confirm it, then sign in.')}
if(sb)sb.auth.onAuthStateChange((_e,s)=>{const u=s?s.user:null;if((u&&u.id)===(S.user&&S.user.id)){S.user=u;return}S.user=u;S.mine=S.cols=null;setTimeout(()=>{if(S.view==='mine'){renderMain();if(S.user)loadMine()}},0)});
const rrow=t=>{const tt=esc(title(t)),own=S.view==='mine',sh=S.view==='col';
 return`<li class="row" data-id="${t.id}" data-t="${tt}"><button type="button" class="rp" data-a="play" data-tip="Play song" aria-label="Play ${tt}"><span class="th"><span class="art" style="${artv(t.name)}"></span><span class="ov">${ic('play')}${ic('pause')}</span></span><span class="ti"><strong>${tt}</strong><span class="meta">${own?(t.pub?'Published':'Private draft')+' · ':''}${ext(t)} · ${size(t)}<span class="st"></span></span></span></button><span class="du">${t.dur?fmt(t.dur):'–'}</span><div class="ac">${!sh&&(t.pub||!own)?`<button type="button" class="ib" data-a="copy" data-tip="Copy share link" aria-label="Copy share link">${ic('link')}</button>`:''}${own?`<button type="button" class="btn ghost sm" data-a="toggle">${t.pub?'Unpublish':'Publish'}</button><button type="button" class="btn ghost sm" data-a="edit">Edit</button><button type="button" class="ib" data-a="rdel" data-tip="Delete from online storage" aria-label="Delete from online storage">${ic('trash')}</button>`:''}</div></li>`};
const regC=r=>{const ct=[...(r.collection_tracks||[])].sort((a,b)=>a.position-b.position);ct.forEach(x=>x.tracks&&reg(x.tracks));return{id:r.id,kind:r.kind,title:r.title,description:r.description||'',year:r.release_year,pub:r.is_published,ids:ct.map(x=>x.track_id)}};
const ckind=c=>c.kind==='album'?'Album'+(c.year?' · '+c.year:''):'Playlist';
const ctitle=c=>`${ckind(c)} · ${n(c.ids.length)}`;
const crow=c=>`<li class="erow" data-cid="${c.id}"><span class="th"><span class="art" style="${artv(c.id)}"></span></span><span class="ti"><strong>${esc(c.title)}</strong><span class="meta">${ctitle(c)} · ${c.pub?'Published':'Private draft'}</span></span><span class="ac">${c.pub?`<button type="button" class="ib" data-a="ccopy" data-tip="Copy share link" aria-label="Copy share link">${ic('link')}</button>`:''}<button type="button" class="btn ghost sm" data-a="cpub">${c.pub?'Unpublish':'Publish'}</button><button type="button" class="btn ghost sm" data-a="cedit">Edit</button><button type="button" class="ib" data-a="cdel" data-tip="Delete ${c.kind}" aria-label="Delete ${esc(c.title)}">${ic('trash')}</button></span></li>`;
const er=(t,b)=>`<li class="erow"><span class="ti"><strong>${esc(title(t))}</strong><span class="meta">${ext(t)} · ${t.dur?fmt(t.dur):'–'}</span></span>${b}</li>`;
const openCol=id=>{S.col=undefined;setView('col');history.replaceState(null,'','?c='+id);loadCol(id)};
async function loadCol(id){let c=null,bad=false;if(/^[0-9a-f-]{36}$/i.test(id||'')){const r=await sb.from('collections').select('*, collection_tracks(track_id, position, tracks(*))').eq('id',id).maybeSingle();if(r.error){bad=true;toast('Couldn’t load this page: '+r.error.message)}else if(r.data)c=regC(r.data)}S.col=bad?false:c;if(S.view==='col')renderMain()}
async function openEd(kind,id){await ensureMine();const c=id&&S.cols.find(x=>x.id===id);S.ed=c?{id,kind:c.kind,title:c.title,description:c.description,year:c.year??'',ids:[...c.ids]}:{id:null,kind,title:'',description:'',year:'',ids:[]};setView('edit')}
async function saveEd(){
 if(S.busy)return toast('Already saving. Please wait.');
 const d=S.ed,ti=d.title.trim();if(!ti)return toast('Give it a title.');
 const yr=d.kind==='album'&&String(d.year).trim()!==''?Number(d.year):null;
 if(yr!==null&&!(Number.isInteger(yr)&&yr>=1900&&yr<=2100))return toast('Release year must be between 1900 and 2100.');
 S.busy=true;
 try{
  const v={kind:d.kind,title:ti.slice(0,120),description:d.description.trim().slice(0,500),release_year:yr};
  if(d.id){const r=await sb.from('collections').update(v).eq('id',d.id);if(r.error)throw r.error}
  else{const r=await sb.from('collections').insert(v).select('id').single();if(r.error)throw r.error;d.id=r.data.id}
  const t=await sb.rpc('set_collection_tracks',{p_collection:d.id,p_tracks:[...new Set(d.ids)]});if(t.error)throw t.error;
  S.cols=null;S.pubc=null;S.ed=null;toast('Saved. New items stay private until you publish them.');setView('mine')
 }catch(x){toast('Couldn’t save: '+x.message)}finally{S.busy=false}
}
async function setColPub(c,on){
 if(S.busy)return;if(on&&!c.ids.length)return toast('Add at least one track before publishing.');
 S.busy=true;const{error}=await sb.from('collections').update({is_published:on,published_at:on?new Date().toISOString():null}).eq('id',c.id);S.busy=false;
 if(error)return toast('Couldn’t update: '+error.message);c.pub=on;S.pubc=null;renderMain();if(on)copyLink(c.id,'c');else toast('Unpublished. The link no longer works.')}
async function delCol(c){if(!confirm(`Delete the ${c.kind} “${c.title}”? Its link will stop working. Your uploaded tracks aren’t deleted.`))return;
 const{error}=await sb.from('collections').delete().eq('id',c.id);if(error)return toast('Couldn’t delete: '+error.message);S.cols=S.cols.filter(x=>x.id!==c.id);S.pubc=null;renderMain()}
function remoteView(v){
 const f=S.fresh?' in':'',head=(h,s)=>`<h1>${h}</h1><p class="sub">${s}</p>`,load=`<section class="view${f}"><p class="sub">Loading…</p></section>`,
  q=S.q.trim().toLowerCase(),m=x=>!q||((x.title||'')+' '+(x.description||'')).toLowerCase().includes(q);
 if(!sb)return`<section class="view prose${f}"><h1>Sharing isn’t set up</h1><p>Add your Supabase URL and anon key to <code>config.js</code> and run the SQL files in <code>supabase/migrations</code>. The README has the exact steps. Local playback works without it.</p></section>`;
 if(v==='track'){const t=S.shared;
  if(t===undefined)return load;
  if(!t)return`<section class="view${f}">${empty('Track not found','This link may be wrong, or the owner has unpublished it.','<a class="btn" href="./">Open Velnq</a>')}</section>`;
  return`<section class="view share${f}"><p class="eyebrow">Shared on Velnq</p><span class="art" style="${artv(t.name)}"></span><h1>${esc(title(t))}</h1>${t.description?`<p class="sub">${esc(t.description)}</p>`:''}<div class="acts"><button class="btn" data-a="playshared">Play</button><button class="btn ghost" data-a="copy" data-id="${t.id}">Copy link</button><a class="btn ghost" href="./">Open Velnq</a></div><p class="muted">${ext(t)} · ${size(t)}${t.dur?' · '+fmt(t.dur):''}</p></section>`}
 if(v==='col'){const c=S.col;
  if(c===undefined)return load;
  if(c===false)return`<section class="view${f}">${empty('Couldn’t load this page','Check your connection and try again.','<button class="btn" data-a="reload">Try again</button>')}</section>`;
  if(!c)return`<section class="view${f}">${empty('Not available','This link may be wrong, or the owner has unpublished it.','<a class="btn" href="./">Open Velnq</a>')}</section>`;
  const ids=c.ids.filter(trk);let tot=0;ids.forEach(i=>tot+=trk(i).dur||0);
  return`<section class="view share${f}"><p class="eyebrow">${ckind(c)}</p><span class="art" style="${artv(c.id)}"></span><h1>${esc(c.title)}</h1>${c.description?`<p class="sub">${esc(c.description)}</p>`:''}<p class="muted">${n(ids.length)}${tot?' · '+fmt(tot):''}</p><div class="acts"><button class="btn" data-a="playcol"${ids.length?'':' disabled'}>Play all</button><button class="btn ghost" data-a="ccopy" data-id="${c.id}">Copy link</button><a class="btn ghost" href="./">Open Velnq</a></div>${ids.length?`<ol class="list">${ids.map(i=>rrow(trk(i))).join('')}</ol>`:empty('Nothing here yet','The owner hasn’t added any tracks.')}</section>`}
 if(v==='edit'){const d=S.ed;if(!S.user||!d)return`<section class="view"><p class="sub">Nothing to edit.</p></section>`;
  const av=(S.mine||[]).filter(t=>!d.ids.includes(t.id)),b=(c,i,l,x)=>`<button type="button" class="ib" data-a="${c}" data-i="${i}" data-tip="${l}" aria-label="${l}">${x}</button>`;
  return`<section class="view${f}">${head((d.id?'Edit ':'New ')+d.kind,d.id?'Changes to a published '+d.kind+' go live when you save.':'Saved as a private draft until you publish it.')}<form class="ed" data-ed-form><label>Title<input data-ed="title" maxlength="120" required value="${esc(d.title)}"></label><label>Description<textarea data-ed="description" maxlength="500" rows="3">${esc(d.description)}</textarea></label>${d.kind==='album'?`<label>Release year (optional)<input data-ed="year" type="number" min="1900" max="2100" value="${esc(d.year)}"></label>`:''}<h2 class="hd">Tracks (${d.ids.length})</h2>${d.ids.length?`<ol class="list">${d.ids.map((id,i)=>{const t=trk(id);return t?er(t,`<span class="ac">${b('eup',i,'Move up','↑')}${b('edown',i,'Move down','↓')}${b('edel',i,'Remove from '+d.kind,ic('minus'))}</span>`):''}).join('')}</ol>`:'<p class="sub">No tracks yet. A draft can stay empty.</p>'}<h2 class="hd">Add from your uploads</h2>${av.length?`<ul class="list">${av.map(t=>er(t,`<button type="button" class="btn ghost sm" data-a="eadd" data-id="${t.id}">Add</button>`)).join('')}</ul>`:'<p class="sub">'+((S.mine||[]).length?'All your uploaded tracks are already here.':'You haven’t uploaded any tracks yet. Cancel and use “Upload tracks”.')+'</p>'}<div class="acts"><button class="btn"${S.busy?' disabled':''}>Save</button><button type="button" class="btn ghost" data-a="ecancel">Cancel</button></div></form></section>`}
 if(v==='discover'){if(!S.pub||!S.pubc)return load;const cs=S.pubc.filter(m),ts=S.pub.filter(m);
  return`<section class="view${f}">${head('Discover','Playlists, albums and tracks shared on Velnq.')}${cs.length?`<ul class="cards">${cs.map(c=>`<li><button class="card" data-col="${c.id}"><span class="art" style="${artv(c.id)}"></span><strong>${esc(c.title)}</strong><span>${ctitle(c)}</span></button></li>`).join('')}</ul>`:''}${ts.length?`<h2 class="hd">Tracks</h2><ol class="list">${ts.map(rrow).join('')}</ol>`:''}${cs.length||ts.length?'':empty(q?'No matches':'Nothing published yet',q?`Nothing here matches “${esc(S.q)}”.`:'Nothing has been published yet.')}</section>`}
 if(!S.user)return`<section class="view${f}">${head('My published music','Sign in to upload and manage what you share.')}<form class="mk" data-auth><label class="sr" for="em">Email</label><input id="em" type="email" placeholder="Email" autocomplete="email" required><label class="sr" for="pw">Password</label><input id="pw" type="password" placeholder="Password (6+ characters)" minlength="6" autocomplete="current-password" required><button class="btn">Sign in</button><button type="button" class="btn ghost" data-a="signup">Create account</button></form></section>`;
 const ok=S.mine&&S.cols,cs=(S.cols||[]).filter(m),ts=(S.mine||[]).filter(m);
 return`<section class="view${f}">${head('My published music',`Signed in as ${esc(S.user.email)}. <button class="btn ghost sm" data-a="signout">Sign out</button>`)}<div class="acts"><button class="btn" data-a="newpl">New playlist</button><button class="btn" data-a="newal">New album</button><button class="btn ghost" data-a="upl">Upload tracks</button><input id="upf" type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac" multiple hidden></div>${!ok?'<p class="sub">Loading…</p>':`<h2 class="hd">Playlists &amp; albums</h2>${cs.length?`<ul class="list">${cs.map(crow).join('')}</ul>`:'<p class="sub">Nothing yet. Upload some tracks, then create a playlist or album.</p>'}<h2 class="hd">Uploaded tracks</h2>${ts.length?`<ol class="list">${ts.map(rrow).join('')}</ol>`:'<p class="sub">No uploads yet. Use “Upload tracks”, or the upload icon on a Library track.</p>'}`}</section>`
}
document.addEventListener('click',async e=>{
 const o=e.target.closest('[data-a],[data-col]');if(!o)return;
 if(o.dataset.col)return openCol(o.dataset.col);
 const a=o.dataset.a;
 if(!/^(pub|copy|toggle|edit|rdel|signup|signout|playshared|newpl|newal|upl|ccopy|cpub|cedit|cdel|playcol|eadd|eup|edown|edel|ecancel|reload)$/.test(a))return;
 const row=o.closest('.row'),cid=(o.closest('[data-cid]')||{dataset:{}}).dataset.cid,id=o.dataset.id||(row&&row.dataset.id),t=id&&trk(id),c=cid&&S.cols&&S.cols.find(x=>x.id===cid),i=+o.dataset.i;
 switch(a){
  case'pub':return shareLocal(id);
  case'copy':return copyLink(id);
  case'ccopy':return copyLink(o.dataset.id||cid,'c');
  case'playshared':return S.shared&&play(S.shared.id,[S.shared.id]);
  case'playcol':{const ids=S.col.ids.filter(trk);return ids.length&&play(ids[0],ids)}
  case'signup':return auth(true);
  case'signout':return sb.auth.signOut();
  case'upl':return $('#upf').click();
  case'newpl':return openEd('playlist');
  case'newal':return openEd('album');
  case'cedit':return openEd(c.kind,cid);
  case'cpub':return setColPub(c,!c.pub);
  case'cdel':return delCol(c);
  case'eadd':if(!S.ed.ids.includes(id))S.ed.ids.push(id);return renderMain();
  case'eup':case'edown':{const j=a==='eup'?i-1:i+1,x=S.ed.ids;if(j>=0&&j<x.length)[x[i],x[j]]=[x[j],x[i]];return renderMain()}
  case'edel':S.ed.ids.splice(i,1);return renderMain();
  case'ecancel':S.ed=null;return setView('mine');
  case'reload':S.col=undefined;renderMain();return loadCol(new URLSearchParams(location.search).get('c'));
  default:if(t&&S.user&&t.owner===S.user.id)ownerAct(a,t)
 }
});
document.addEventListener('submit',e=>{const t=e.target;if(t.matches('[data-auth]')){e.preventDefault();auth(false)}else if(t.matches('[data-ed-form]')){e.preventDefault();saveEd()}});
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.ed;if(k&&S.ed)S.ed[k]=e.target.value});
document.addEventListener('change',e=>{if(e.target.id==='upf'){const fl=[...e.target.files];e.target.value='';uploadFiles(fl)}});

/* ---------- init ---------- */
$$('[data-ic]').forEach(b=>b.insertAdjacentHTML('afterbegin',b.dataset.ic.split(' ').map(ic).join('')));
audio.dispatchEvent(new Event('volumechange'));
S.saved.forEach(t=>S.on.set(t.id,t));
route();
(async()=>{
 try{
  S.tracks=((await store('readonly',s=>s.getAll()))||[]).sort((a,b)=>a.added-b.added).map(({blob,...t})=>{setArt(t);return t});
  const ok=new Set(S.tracks.map(t=>t.id).concat(S.saved.map(t=>t.id)));S.recent=S.recent.filter(x=>ok.has(x));
  S.favs=new Set([...S.favs].filter(x=>ok.has(x)));S.pls.forEach(p=>p.ids=(p.ids||[]).filter(x=>ok.has(x)));
 }catch{toast('Saved music couldn’t be loaded. Browser storage may be blocked (private mode?). You can still add files for this session.')}
 restorePlayState();
 render();backfillTags()
})();

/* ---------- online search (Apple iTunes Search API: no key needed, 30-second previews) ---------- */
const okUrl=u=>typeof u==='string'&&/^https:\/\/[^\s"'()<>\\]+$/.test(u)?u:'';
function jsonp(url,ms=8000){return new Promise((res,rej)=>{const cb='_vq'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),sc=document.createElement('script');let t;const done=(f,v)=>{clearTimeout(t);delete window[cb];sc.remove();f(v)};t=setTimeout(()=>done(rej,Error('timeout')),ms);window[cb]=d=>done(res,d);sc.onerror=()=>done(rej,Error('network'));sc.src=url+'&callback='+cb;document.head.appendChild(sc)})}
async function ifetch(u){let d;
 try{const r=await fetch(u);if(!r.ok){const e=Error('http '+r.status);e.http=r.status;throw e}d=await r.json()}
 catch(e){if(e.http)throw e;d=await jsonp(u)}
 return d}
const iMap=x=>({id:'on:itunes:'+x.trackId,on:'itunes',name:(x.artistName||'')+' - '+(x.trackName||''),title:x.trackName||'Untitled',artist:x.artistName||'Unknown artist',album:x.collectionName||'',dur:30,size:0,label:'30s preview',stream:okUrl(x.previewUrl),art:okUrl(String(x.artworkUrl100||'').replace('100x100bb','300x300bb')),link:okUrl(x.trackViewUrl),genre:x.primaryGenreName||'',rel:x.releaseDate||'',aid:x.artistId||0});
const iList=d=>(d&&d.results||[]).filter(x=>x&&x.trackId&&okUrl(x.previewUrl)).map(iMap);
async function itunes(term,o={}){
 return iList(await ifetch('https://itunes.apple.com/search?media=music&entity=song&limit='+(o.limit||25)+'&term='+encodeURIComponent(term)))
}
const itunesLookup=async(aid,limit=40)=>iList(await ifetch('https://itunes.apple.com/lookup?id='+encodeURIComponent(aid)+'&entity=song&limit='+limit));
const IT='https://itunes.apple.com/';
const uniqBy=(a,f)=>{const s=new Set();return a.filter(x=>{const k=f(x);if(s.has(k))return false;s.add(k);return true})};
const upg=u=>okUrl(String(u||'').replace(/\d+x\d+(bb)?\.(jpg|png)/,'300x300bb.$2'));
const upg600=u=>okUrl(String(u||'').replace(/\d+x\d+(bb)?\.(jpg|png)/,'600x600bb.$2'));
const dErr=e=>e&&(e.http===403||e.http===429)?'Apple is limiting searches for a moment. Wait a minute and try again.':'Couldn’t reach Apple’s music service. Check your connection and try again.';
const reduceMotion=()=>!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
const iAlb=x=>({cid:x.collectionId,name:x.collectionName||'Untitled',artist:x.artistName||'',art:upg(x.artworkUrl100),artLg:upg600(x.artworkUrl100),year:String(x.releaseDate||'').slice(0,4),rel:x.releaseDate||'',genre:x.primaryGenreName||'',link:okUrl(x.collectionViewUrl),aid:x.artistId||0});
const iAlbums=d=>uniqBy((d&&d.results||[]).filter(x=>x&&x.collectionId&&okUrl(x.artworkUrl100)).map(iAlb),a=>a.cid);

/* ---------- save a preview to the library (metadata only; Apple's audio stays on Apple's servers) ---------- */
const saveBtn=()=>`<button type="button" class="ib sv" data-a="save" aria-pressed="false" data-tip="Add to library" aria-label="Add to library">${ic('plus')}${ic('check')}</button>`;
function markSaves(){$$('[data-a=save]').forEach(b=>{const h=b.closest('[data-id]'),on=!!h&&isSaved(h.dataset.id),lbl=on?'Remove from library':'Add to library';b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',lbl);setTip(b,lbl)})}
function toggleSave(id){
 const t=trk(id);if(!t||!t.on)return;
 if(isSaved(id)){S.saved=S.saved.filter(x=>x.id!==id);S.favs.delete(id);S.recent=S.recent.filter(x=>x!==id);S.pls.forEach(p=>p.ids=p.ids.filter(x=>x!==id));put('favs',[...S.favs]);put('pls',S.pls);put('recent',S.recent);toast('Removed from your library.')}
 else{if(S.saved.length>=300)return toast('Your saved previews are full (300). Remove some first.');S.saved.push({...t});if(id===S.cur)noteRecent(id);toast('Added to your library as a 30-second preview.')}
 put('saved',S.saved);renderNav();renderPlayer();markSaves();if(S.view==='library')renderMain();else if(S.view==='discover'&&!S.d.view&&typeof paintPersonal==='function')paintPersonal(true)}
async function backfillTags(){
 const todo=S.tracks.filter(t=>!t.tagged);if(!todo.length)return;
 for(const t of todo){try{const b=await blobOf(t.id);if(!b){t.tagged=1;continue}Object.assign(t,await metaOf(b,t.name));setArt(t);await store('readwrite',s=>s.put(recOf(t,b)))}catch{t.tagged=1}}
 renderNav();if(S.view==='library')renderMain()}
const LA=new Set(['ltab','lopen','lback','lplays','save']);
document.addEventListener('click',e=>{
 const o=e.target.closest&&e.target.closest('[data-a]');if(!o||!LA.has(o.dataset.a))return;const a=o.dataset.a;
 if(a==='ltab'){S.lt=o.dataset.t;S.lsub=null;S.q='';renderMain();renderNav();const t=$('.tab[aria-selected=true]');if(t)t.focus()}
 else if(a==='lopen'){const g=(S.lg||[])[+o.dataset.i];if(g){S.lsub={v:g.k};S.q='';renderMain()}}
 else if(a==='lback'){S.lsub=null;S.q='';renderMain()}
 else if(a==='lplays')setView('playlists');
 else if(a==='save'){const h=o.closest('[data-id]');if(h)toggleSave(h.dataset.id)}});

/* ---------- Search online ---------- */
async function runOnline(term){
 term=String(term||'').trim();if(!term)return;
 S.onq=term;S.ost='loading';S.onr=[];S.oa=[];S.ob=[];const tok=++S.otok,mode=S.omode;if(S.view==='online')renderMain();
 try{
  if(mode==='artist'){const d=await ifetch(IT+'search?media=music&entity=musicArtist&limit=24&term='+encodeURIComponent(term));if(tok!==S.otok)return;S.oa=uniqBy((d.results||[]).filter(x=>x&&x.artistId&&x.artistName),x=>x.artistId).map(x=>({aid:x.artistId,name:x.artistName,genre:x.primaryGenreName||''}))}
  else if(mode==='album'){const d=await ifetch(IT+'search?media=music&entity=album&limit=30&term='+encodeURIComponent(term));if(tok!==S.otok)return;S.ob=iAlbums(d)}
  else{const rs=await itunes(term);if(tok!==S.otok)return;rs.forEach(t=>S.on.set(t.id,t));S.onr=rs}
  S.ost='ok'}
 catch(e){if(tok!==S.otok)return;S.onr=[];S.oa=[];S.ob=[];S.ost='error';toast(dErr(e))}
 if(S.view==='online')renderMain()
}
const orow=t=>{const tt=esc(title(t));
 return`<li class="row" data-id="${esc(t.id)}" data-t="${tt}"><button type="button" class="rp" data-a="play" data-tip="Play song" aria-label="Play ${tt}"><span class="th"><span class="art" style="${artst(t)}"></span><span class="ov">${ic('play')}${ic('pause')}</span></span><span class="ti"><strong>${tt}</strong><span class="meta">${ext(t)}${t.album?' · '+esc(t.album):''}<span class="st"></span></span></span></button><span class="du">${tag(t)}${fmt(t.dur)}</span><div class="ac">${saveBtn()}<button type="button" class="ib" data-a="queue" data-tip="Add to queue" aria-label="Add to queue">${ic('queue')}</button><button type="button" class="ib" data-a="addpl" data-tip="Add to playlist" aria-label="Add to playlist" aria-haspopup="dialog" aria-expanded="false">${ic('list')}</button>${t.link?`<a class="ib" href="${esc(t.link)}" target="_blank" rel="noopener noreferrer" data-tip="Open on Apple Music" aria-label="Open this song on Apple Music">${ic('link')}</a>`:''}</div></li>`};
const acard=a=>`<li><button type="button" class="acard" data-a="dalbum" data-cid="${a.cid}" data-name="${esc(a.name)}" data-artist="${esc(a.artist)}" data-meta="${esc([a.year,a.genre].filter(Boolean).join(' · '))}" aria-label="Open album ${esc(a.name)} by ${esc(a.artist)}"><span class="art" style="${artst({name:a.name+a.artist,art:a.art})}"></span><strong>${esc(a.name)}</strong><span class="meta">${esc(a.artist)}${a.year?' · '+esc(a.year):''}</span></button></li>`;
const pcard=a=>`<li><button type="button" class="pcard" data-a="dartist" data-aid="${a.aid||''}" data-name="${esc(a.name)}" aria-label="Explore ${esc(a.name)}"><span class="art round" style="${artst({name:a.name,art:a.art})}"><i>${ini(a.name)}</i></span><strong>${esc(a.name)}</strong><span class="meta">${esc(a.genre||'Explore')}</span></button></li>`;
const onlineView=()=>{const f=S.fresh?' in':'',st=S.ost,m=S.omode,what={song:'songs',artist:'artists',album:'albums'}[m];
 const form=`<form class="mk" data-online role="search"><label class="sr" for="oq">Search ${what} online</label><input id="oq" type="search" maxlength="100" placeholder="${m==='song'?'Song, artist or album':m==='artist'?'Artist name':'Album title'}" value="${esc(S.onq)}" autocomplete="off"><button class="btn">Search</button></form><div class="seg" role="tablist" aria-label="Search for">${[['song','Songs'],['artist','Artists'],['album','Albums']].map(([k,l])=>`<button type="button" role="tab" class="tab" data-a="omode" data-m="${k}" aria-selected="${m===k}">${l}</button>`).join('')}</div>`;
 const res=m==='artist'?S.oa:m==='album'?S.ob:S.onr;
 const body=st==='loading'?'<p class="sub" role="status">Searching…</p>'
  :st==='error'?empty('Couldn’t reach the music service','Check your connection and try again.','<button class="btn" data-a="onretry">Try again</button>')
  :st==='idle'?empty(m==='song'?'Find a song':m==='artist'?'Find an artist':'Find an album','Search Apple’s music catalogue. Songs play a 30-second preview, not the full track.')
  :!res.length?empty('No results',`Nothing found for “${esc(S.onq)}”.`)
  :m==='artist'?`<ul class="rail wrap">${S.oa.map(pcard).join('')}</ul>`:m==='album'?`<ul class="rail wrap">${S.ob.map(acard).join('')}</ul>`:`<div class="acts"><button class="btn" data-a="playall">${ic('play')}Play all previews</button></div><ol class="list num">${S.onr.map(orow).join('')}</ol><p class="muted">Previews and artwork come from Apple through the iTunes Search API and last 30 seconds. Use the link icon to open a song on Apple Music.</p>`;
 return`<section class="view${f}">${pageHead('Search online','Find songs, artists and albums, and hear a 30-second preview.')}${form}${body}</section>`};
document.addEventListener('submit',e=>{if(e.target.matches&&e.target.matches('[data-online]')){e.preventDefault();const i=$('#oq'),v=i.value;if(v.trim())i.blur();runOnline(v)}});
document.addEventListener('click',e=>{const o=e.target.closest&&e.target.closest('[data-a=onretry],[data-a=omode]');if(!o)return;
 if(o.dataset.a==='onretry')runOnline(S.onq);
 else{S.omode=o.dataset.m;S.ost='idle';if(S.onq)runOnline(S.onq);else renderMain()}});

/* ---------- Discover (Viral + Indie Editorial) ---------- */
const D_AFTER_HOURS_ARTISTS=[
 {name:'Arctic Monkeys',album:'AM'},
 {name:'TV Girl',album:'French Exit'},
 {name:'The Strokes',album:'The New Abnormal'},
 {name:'The Neighbourhood',album:'I Love You.'},
 {name:'Tame Impala',album:'Currents'},
 {name:'Radiohead',album:'In Rainbows'}
];
const D_ROSTERS={
 dreampop:['Beach House','Cocteau Twins','Slowdive','Men I Trust','Mazzy Star','Hatchie','Alvvays','Wild Nothing'],
 latenight:['Chromatics','The Neighbourhood','Kavinsky','Cigarettes After Sex','Blood Orange','Weeknd','M83','Pastel Ghost'],
 indiesleaze:['Crystal Castles','The Strokes','LCD Soundsystem','Yeah Yeah Yeahs','MGMT','Justice','Metric','Peaches'],
 nostalgic:['Arctic Monkeys','Tame Impala','TV Girl','Mac DeMarco','The Smiths','Phoenix','Vampire Weekend','Daft Punk'],
 altrock:['Radiohead','Fontaines D.C.','Wolf Alice','Blur','Interpol','Pixies','Big Thief','Wednesday'],
 bedroompop:['Clairo','beabadoobee','Men I Trust','faye webster','Rex Orange County','Cuco','Girl in Red','Boy Pablo'],
 elecu:['Four Tet','Floating Points','Jamie xx','Bicep','Overmono','Caribou','Jon Hopkins','Aphex Twin']
};
const D_SPOTLIGHT_ARTISTS=['Arctic Monkeys','Radiohead','Tame Impala','TV Girl','Slowdive','Beach House','Japanese Breakfast','The Strokes'];
const dday=()=>Math.floor(Date.now()/864e5);
const pickRoster=(list,count=6)=>{const off=dday()%list.length;return Array.from({length:Math.min(count,list.length)},(_,i)=>list[(off+i)%list.length])};
const dcc=()=>{const l=(navigator.languages&&navigator.languages[0])||navigator.language||'en-US',m=String(l).match(/[-_]([A-Za-z]{2})\b/);return(m?m[1]:'us').toLowerCase()};
/* polite search concurrency gate so Apple Search API never gets burst 429s */
let dActiveReq=0;const dReqQueue=[];
function dPace(fn){
 return new Promise((res,rej)=>{
  const run=()=>{
   dActiveReq++;
   Promise.resolve().then(fn).then(v=>{setTimeout(()=>{dActiveReq--;if(dReqQueue.length)dReqQueue.shift()();res(v)},80)},e=>{setTimeout(()=>{dActiveReq--;if(dReqQueue.length)dReqQueue.shift()();rej(e)},80)});
  };
  if(dActiveReq<2)run();else dReqQueue.push(run);
 });
}
/* request cache: one request per query, in-flight requests shared, failures never cached */
const dcache=new Map();
function dget(key,fn,ttl=6e5){
 const c=dcache.get(key);if(c&&(c.p||Date.now()-c.t<ttl))return c.p||Promise.resolve(c.v);
 const p=fn().then(v=>{dcache.set(key,{t:Date.now(),v});return v},e=>{dcache.delete(key);throw e});
 dcache.set(key,{p,t:Date.now()});return p}
const dreg=l=>{l.forEach(t=>S.on.set(t.id,t));return l};
const dSearch=(term,limit=40)=>dget('s:'+limit+':'+term.toLowerCase(),async()=>dreg(await dPace(()=>itunes(term,{limit}))));
const dSearchArtist=(artist,limit=6)=>dget('sa:'+limit+':'+artist.toLowerCase(),async()=>dreg(iList(await dPace(()=>ifetch(IT+'search?media=music&entity=song&attribute=artistTerm&limit='+limit+'&term='+encodeURIComponent(artist))))));
const dAlbum=cid=>dget('c:'+cid,async()=>dreg(uniqBy(iList(await dPace(()=>ifetch(IT+'lookup?id='+encodeURIComponent(cid)+'&entity=song&limit=200'))),x=>x.id)));
const dArtist=(aid,name)=>dget('a:'+(aid||name),async()=>{
 let r=[];
 if(aid){try{r=await dPace(()=>itunesLookup(aid,40))}catch(e){if(e.http)throw e}}
 if(!r.length){r=await dSearchArtist(name,30);const same=r.filter(x=>x.artist.toLowerCase()===String(name||'').toLowerCase());if(same.length)r=same}
 if(!r.length)r=await dPace(()=>itunes(name,{limit:40}));
 return dreg(uniqBy(r,x=>x.id))});
async function dArtistPool(artists){
 const buckets=await Promise.all(artists.map(a=>dSearchArtist(a,6).then(l=>{const low=a.toLowerCase(),exact=l.filter(t=>t.artist.toLowerCase()===low);return exact.length?exact:l.filter(t=>t.artist.toLowerCase().includes(low))}).catch(()=>[])));
 const out=[];
 for(let round=0;round<4;round++){
  for(const b of buckets){if(b[round])out.push(b[round])}
 }
 return dreg(uniqBy(out,x=>x.id));
}
/* Live Apple iTunes Storefront RSS Top Charts (CORS-enabled JSON feeds with 30s audio previews) */
const rssAid=href=>{const m=String(href||'').match(/\/(\d+)(?:\?|$)/);return m?+m[1]:0};
const rssAlbumMap=e=>{
 const cid=e&&e.id&&e.id.attributes&&e.id.attributes['im:id'];if(!cid)return null;
 const imgs=e&&e['im:image'];const raw=Array.isArray(imgs)&&imgs.length?imgs[imgs.length-1].label:'';
 const rel=(e['im:releaseDate']&&e['im:releaseDate'].label)||'';
 const links=Array.isArray(e.link)?e.link:[e.link];
 const alt=links.find(l=>l&&l.attributes&&l.attributes.rel==='alternate');
 return{cid:+cid,name:(e['im:name']&&e['im:name'].label)||'Untitled',artist:(e['im:artist']&&e['im:artist'].label)||'',art:upg(raw),artLg:upg600(raw),year:String(rel).slice(0,4),rel,genre:(e.category&&e.category.attributes&&e.category.attributes.label)||'',link:okUrl(alt&&alt.attributes&&alt.attributes.href),aid:rssAid(e['im:artist']&&e['im:artist'].attributes&&e['im:artist'].attributes.href)};
};
const rssFeed=(cc,kind,limit)=>dget('rss2:'+cc+kind+limit,async()=>{
 const r=await fetch(`https://itunes.apple.com/${encodeURIComponent(cc)}/rss/top${kind}/limit=${limit}/json`);
 if(!r.ok){const e=Error('http '+r.status);e.http=r.status;throw e}
 const d=await r.json(),entries=d&&d.feed&&d.feed.entry;
 return Array.isArray(entries)?entries:entries?[entries]:[];
});

const D_MOODS=[
 {k:'dreampop',n:'Dream Pop',sub:'Velvet vocals, reverb haze & guitar shimmer',note:'Dream pop selections across classic and contemporary acts.',roster:D_ROSTERS.dreampop,load:()=>dArtistPool(pickRoster(D_ROSTERS.dreampop,6))},
 {k:'latenight',n:'Late Night Drives',sub:'Midnight synth, highway pulse & neon glow',note:'Nocturnal synth-pop, R&B and late-night driving tracks.',roster:D_ROSTERS.latenight,load:()=>dArtistPool(pickRoster(D_ROSTERS.latenight,6))},
 {k:'indiesleaze',n:'Indie Sleaze',sub:'Electroclash grit, dance-punk & club energy',note:'Dance-punk, electroclash and 2000s-inspired club indie.',roster:D_ROSTERS.indiesleaze,load:()=>dArtistPool(pickRoster(D_ROSTERS.indiesleaze,6))},
 {k:'nostalgic',n:'Nostalgic Sounds',sub:'Warm analog chords & timeless indie staples',note:'Wistful guitar pop, lo-fi tape warmth and enduring favorites.',roster:D_ROSTERS.nostalgic,load:()=>dArtistPool(pickRoster(D_ROSTERS.nostalgic,6))},
 {k:'altrock',n:'Alternative Rock',sub:'Post-punk tension, guitars & modern art rock',note:'Essential alternative rock from defining records to new voices.',roster:D_ROSTERS.altrock,load:()=>dArtistPool(pickRoster(D_ROSTERS.altrock,6))},
 {k:'bedroompop',n:'Bedroom Pop',sub:'Intimate synths, soft drums & lo-fi hooks',note:'DIY synth-pop and intimate bedroom recordings.',roster:D_ROSTERS.bedroompop,load:()=>dArtistPool(pickRoster(D_ROSTERS.bedroompop,6))},
 {k:'elecu',n:'Electronic Underground',sub:'Modular pulse, breaks & left-field club',note:'Underground electronic producers and club-leaning releases.',roster:D_ROSTERS.elecu,load:()=>dArtistPool(pickRoster(D_ROSTERS.elecu,6))}
];
const D_ALL_COLS=D_MOODS;

/* Cached cover artwork for Mood Discovery */
const COL_ART_KEY='velnq.dcart.v2';
let colArtLoaded=false,colArtBusy=false;
function loadColArtCache(){
 if(colArtLoaded)return;colArtLoaded=true;
 try{
  const raw=JSON.parse(sessionStorage.getItem(COL_ART_KEY)||'null');
  if(raw&&raw.t&&Date.now()-raw.t<216e5&&raw.m){
   Object.entries(raw.m).forEach(([k,u])=>{const ok=okUrl(u);if(ok)S.d.colArt.set(k,ok)});
  }
 }catch{}
}
function saveColArtCache(){
 try{
  const m={};S.d.colArt.forEach((v,k)=>{m[k]=v});
  sessionStorage.setItem(COL_ART_KEY,JSON.stringify({t:Date.now(),m}));
 }catch{}
}
function applyColArtToDom(k,url){
 const safe=url.replace(/['\\]/g,'\\$&');
 $$(`[data-col-art="${k}"]`).forEach(el=>{
  el.style.backgroundImage=`url('${safe}')`;
  el.style.backgroundSize='cover';
  el.style.backgroundPosition='center';
 });
}
async function dHydrateColArt(){
 loadColArtCache();
 D_ALL_COLS.forEach(c=>{const u=S.d.colArt.get(c.k);if(u)applyColArtToDom(c.k,u)});
 if(colArtBusy)return;
 const todo=D_ALL_COLS.filter(c=>!S.d.colArt.has(c.k)&&c.roster&&c.roster.length);
 if(!todo.length)return;
 colArtBusy=true;
 try{
  for(const c of todo){
   if(S.view!=='discover'||S.d.view)break;
   const artist=pickRoster(c.roster,1)[0];
   try{
    const d=await dPace(()=>ifetch(IT+'search?media=music&entity=album&limit=3&term='+encodeURIComponent(artist)));
    const albs=iAlbums(d);
    let url=(albs[0]&&(albs[0].artLg||albs[0].art))||'';
    if(!url){
     const songs=await dSearchArtist(artist,2);
     url=(songs[0]&&(upg600(songs[0].art)||songs[0].art))||'';
    }
    if(url){
     S.d.colArt.set(c.k,url);
     saveColArtCache();
     if(S.view==='discover'&&!S.d.view)applyColArtToDom(c.k,url);
    }
   }catch{}
  }
 }finally{colArtBusy=false}
}

const favSeed=()=>{
 const favs=[...S.favs].map(trk).filter(Boolean);
 if(!favs.length)return null;
 const counts=new Map(),genres=new Map();
 favs.forEach(t=>{
  if(t.artist&&!/^unknown/i.test(t.artist))counts.set(t.artist,(counts.get(t.artist)||0)+1);
  if(t.genre&&!/^music$/i.test(t.genre))genres.set(t.genre,(genres.get(t.genre)||0)+1);
 });
 const top=[...counts.entries()].sort((a,b)=>b[1]-a[1])[0];
 const topG=[...genres.entries()].sort((a,b)=>b[1]-a[1])[0];
 const first=favs[0];
 const titles=new Set(favs.map(t=>title(t).toLowerCase()));
 return top?{q:top[0],artist:top[0],genre:topG?topG[0]:'',favTitle:title(first),titles}:{q:title(first),artist:title(first),genre:topG?topG[0]:'',favTitle:title(first),titles};
};
const favKey=()=>[...S.favs].sort().join(',');

const DL={
 reels:async()=>{
  const endpoint=(window.VELNQ&&window.VELNQ.trendsEndpoint)||'';
  const cacheKey='velnq.dreels.v1';
  if(!endpoint){
   try{
    const raw=JSON.parse(sessionStorage.getItem(cacheKey)||'null');
    if(raw&&raw.t&&Date.now()-raw.t<216e5&&raw.val&&Array.isArray(raw.val.tracks)&&raw.val.tracks.length){
     dreg(raw.val.tracks);
     return raw.val;
    }
   }catch{}
  }
  const resolveSeed=async seed=>{
   const q=seed.query||`${seed.artist||''} ${seed.title||''}`.trim();
   const list=await dSearch(q,6);
   if(!list.length)return null;
   const alow=String(seed.artist||'').toLowerCase(),tlow=String(seed.title||'').toLowerCase();
   return list.find(t=>t.artist.toLowerCase().includes(alow)&&title(t).toLowerCase().includes(tlow))
    ||list.find(t=>t.artist.toLowerCase().includes(alow))
    ||list[0];
  };
  let val;
  if(TP){
   val=await TP.fetchTrendFeed({
    endpoint,
    limit:8,
    fetchJson:async u=>{const r=await fetch(u);if(!r.ok)throw Error('http '+r.status);return r.json()},
    resolveTrack:resolveSeed
   });
  }else{
   const tracks=[];
   for(const seed of D_AFTER_HOURS_ARTISTS.slice(0,6)){
    try{const t=await resolveSeed({artist:seed.name,query:seed.name});if(t)tracks.push(Object.assign({},t,{isVerifiedTrend:false,trendIndicator:'Editorial selection'}))}catch{}
   }
   val={source:'curated',isVerifiedFeed:false,kicker:'Editorial selection',heading:'Trending on Reels',note:'Editorial picks popular in short-form video culture · previews & artwork via Apple Music (not a live Instagram chart).',tracks};
  }
  dreg(val.tracks);
  if(!endpoint&&val.tracks.length){
   try{sessionStorage.setItem(cacheKey,JSON.stringify({t:Date.now(),val}))}catch{}
  }
  return val;
 },
 afterhours:async()=>{
  const cacheKey='velnq.dafterhours.v2';
  try{
   const raw=JSON.parse(sessionStorage.getItem(cacheKey)||'null');
   if(raw&&raw.t&&Date.now()-raw.t<216e5&&Array.isArray(raw.items)&&raw.items.length===D_AFTER_HOURS_ARTISTS.length){
    return raw.items;
   }
  }catch{}
  const norm=s=>String(s||'').toLowerCase().replace(/[^\w\s]/g,'').replace(/\s+/g,' ').trim();
  const items=[];
  for(const spec of D_AFTER_HOURS_ARTISTS){
   try{
    const d=await dPace(()=>ifetch(IT+'search?media=music&entity=album&limit=15&term='+encodeURIComponent(spec.name+' '+spec.album)));
    let albs=iAlbums(d);
    const low=norm(spec.name),albLow=norm(spec.album);
    const byArt=albs.filter(a=>norm(a.artist).includes(low));
    const score=a=>{
     const n=norm(a.name);
     let s=0;
     if(n===albLow)s+=100;
     else if(n.startsWith(albLow+' '))s+=60;
     else if(n.includes(albLow))s+=25;
     if(/\b(single|ep|remix|remixes|b sides|instrumental|karaoke)\b/.test(n))s-=40;
     return s;
    };
    let pick=byArt.slice().sort((a,b)=>score(b)-score(a))[0];
    if(!pick||score(pick)<20){
     const d2=await dPace(()=>ifetch(IT+'search?media=music&entity=album&attribute=artistTerm&limit=20&term='+encodeURIComponent(spec.name)));
     const more=iAlbums(d2).filter(a=>norm(a.artist).includes(low));
     const better=more.slice().sort((a,b)=>score(b)-score(a))[0];
     if(better&&(!pick||score(better)>score(pick)))pick=better;
    }
    if(pick&&pick.art){items.push(pick)}
   }catch{}
  }
  if(items.length){
   try{sessionStorage.setItem(cacheKey,JSON.stringify({t:Date.now(),items}))}catch{}
  }
  return items;
 },
 newrel:()=>dget('newrel2:'+dcc(),async()=>{
  let cc=dcc(),entries=[];
  try{entries=await rssFeed(cc,'albums',25);if(!entries.length&&cc!=='us')entries=await rssFeed('us','albums',25)}catch{}
  const albs=uniqBy(entries.map(rssAlbumMap).filter(a=>a&&a.art),a=>a.cid);
  if(albs.length>=4)return albs.sort((a,b)=>(b.rel||'').localeCompare(a.rel||'')).slice(0,14);
  const d=await dPace(()=>ifetch(IT+'search?media=music&entity=album&limit=30&term='+encodeURIComponent(pickRoster(D_ROSTERS.altrock,1)[0])));
  return iAlbums(d).sort((a,b)=>(b.rel||'').localeCompare(a.rel||'')).slice(0,14);
 }),
 spotlight:()=>dget('spot:'+dday(),async()=>{
  const pick=(DH&&DH.selectDailyItem(D_SPOTLIGHT_ARTISTS,dday()))||D_SPOTLIGHT_ARTISTS[0];
  let aid=0,artistName=pick,genre='';
  try{
   const ad=await dPace(()=>ifetch(IT+'search?media=music&entity=musicArtist&limit=3&term='+encodeURIComponent(pick)));
   const m=(ad&&ad.results||[]).find(x=>x&&x.artistId&&String(x.artistName||'').toLowerCase()===pick.toLowerCase())||(ad&&ad.results||[])[0];
   if(m){aid=m.artistId||0;artistName=m.artistName||pick;genre=m.primaryGenreName||''}
  }catch{}
  let releases=[],songs=[];
  if(aid){
   const [albsRes,songsRes]=await Promise.all([
    dPace(()=>ifetch(IT+'lookup?id='+encodeURIComponent(aid)+'&entity=album&limit=12')).then(iAlbums).catch(()=>[]),
    dPace(()=>itunesLookup(aid,12)).catch(()=>[])
   ]);
   releases=uniqBy(albsRes.filter(a=>a.art),a=>a.name.toLowerCase()).sort((a,b)=>(b.rel||'').localeCompare(a.rel||'')).slice(0,4);
   songs=dreg(songsRes);
  }
  if(!songs.length){
   songs=dreg(await dSearchArtist(artistName,10).catch(()=>[]));
  }
  if(!releases.length){
   const albsFallback=await dPace(()=>ifetch(IT+'search?media=music&entity=album&limit=8&term='+encodeURIComponent(artistName))).then(iAlbums).catch(()=>[]);
   const low=artistName.toLowerCase();
   releases=uniqBy(albsFallback.filter(a=>a.art&&a.artist.toLowerCase().includes(low)),a=>a.name.toLowerCase()).sort((a,b)=>(b.rel||'').localeCompare(a.rel||'')).slice(0,4);
  }
  if(!genre&&releases[0]&&releases[0].genre)genre=releases[0].genre;
  if(!genre&&songs[0]&&songs[0].genre)genre=songs[0].genre;
  const art=(releases[0]&&(releases[0].artLg||releases[0].art))||(songs[0]&&(upg600(songs[0].art)||songs[0].art))||'';
  const summary=DH?DH.buildSpotlightSummary({artistName,genre,releases}):`${genre?genre+' artist':'Catalogue spotlight'} available for 30-second preview via Apple Music.`;
  return{aid,name:artistName,genre,art,summary,releases,songs};
 }),
 favrec:async()=>{
  const seed=favSeed();
  if(!seed)return{empty:true,items:[]};
  const key=favKey();
  const isFresh=x=>!S.favs.has(x.id)&&!seed.titles.has(title(x).toLowerCase());
  const byArtist=uniqBy(await dSearch(seed.q,24),x=>x.id).filter(isFresh);
  let items=byArtist,usedGenre=false;
  if(items.length<6&&seed.genre){
   const byGenre=uniqBy(await dSearch(seed.genre,24),x=>x.id).filter(isFresh);
   if(byGenre.length){items=uniqBy(items.concat(byGenre),x=>x.id);usedGenre=true}
  }
  return{empty:false,key,artist:seed.artist,genre:usedGenre?seed.genre:'',favTitle:seed.favTitle,items:items.slice(0,12)};
 }
};

function dStart(){
 if(S.d.view)return;
 ['reels','afterhours','newrel','spotlight'].forEach(k=>{const x=S.d.sec[k];if(!x||x.st==='idle')dLoad(k)});
 const fx=S.d.sec.favrec,fk=favKey();
 if(!fx||fx.st==='idle'||(fx.st==='ok'&&fx.val&&fx.val.key!==fk&&(fk||!fx.val.empty)))dLoad('favrec');
 dHydrateColArt();
}
async function dLoad(k){
 const sec=S.d.sec[k]={st:'loading',val:null};dPaint(k);
 try{sec.val=await DL[k]();sec.st='ok'}catch(e){sec.st='error';sec.err=e}
 if(S.d.sec[k]!==sec)return;dPaint(k)}

/* html pieces */
const dsh=(h,p,ctl='',kicker='')=>`<div class="dh"><div>${kicker?`<p class="dh-kicker">${kicker}</p>`:''}<h2>${h}</h2>${p?`<p>${p}</p>`:''}</div>${ctl?`<div class="dctl">${ctl}</div>`:''}</div>`;
const rctl=k=>`<button type="button" class="ib" data-a="drail" data-t="${k}" data-d="-1" data-tip="Scroll left" aria-label="Scroll left">${ic('chevl')}</button><button type="button" class="ib" data-a="drail" data-t="${k}" data-d="1" data-tip="Scroll right" aria-label="Scroll right">${ic('chevr')}</button>`;
const skelRail=()=>`<ul class="rail" aria-hidden="true">${'<li><div class="skel"></div></li>'.repeat(6)}</ul>`;
const dmsg=(t,k)=>`<div class="dmsg"><p>${t}</p><button type="button" class="btn ghost sm" data-a="dretry" data-k="${k}">Try again</button></div>`;
function dcard(t,key,sub){
 const tt=esc(title(t));
 return`<li><div class="dcard" data-id="${esc(t.id)}" data-t="${tt}"><button type="button" class="pb" data-a="dplay" data-sec="${key}" data-tip="Play song" aria-label="Play preview of ${tt}"><span class="art" style="${artst(t)}"></span><span class="ov">${ic('play')}${ic('pause')}</span></button><strong title="${tt}">${tt}</strong><span class="meta">${esc(t.artist)}</span><span class="meta">${esc(sub)}<span class="st"></span></span><div class="dact">${saveBtn()}<button type="button" class="ib" data-a="dq" data-tip="Add to queue" aria-label="Add ${tt} to queue">${ic('queue')}</button><button type="button" class="ib" data-a="addpl" data-tip="Add to playlist" aria-label="Add ${tt} to playlist" aria-haspopup="dialog" aria-expanded="false">${ic('list')}</button><button type="button" class="ib" data-a="dmore" data-sec="${key}" data-tip="More options" aria-label="More options for ${tt}" aria-haspopup="menu" aria-expanded="false">${ic('more')}</button></div></div></li>`}
function reelCard(t){
 const tt=esc(title(t));
 const ind=t.trendIndicator||'Editorial selection';
 const verCls=t.isVerifiedTrend?' verified':'';
 return`<li><div class="dcard reel-card" data-id="${esc(t.id)}" data-t="${tt}">
  <button type="button" class="pb" data-a="dplay" data-sec="reels" data-tip="Play preview" aria-label="Play preview of ${tt} by ${esc(t.artist)}">
   <span class="art" style="${artst(t)}"></span>
   <span class="ov">${ic('play')}${ic('pause')}</span>
  </button>
  <span class="reel-ind${verCls}">${esc(ind)}</span>
  <strong title="${tt}">${tt}</strong>
  <span class="meta">${esc(t.artist)}<span class="st"></span></span>
  <div class="dact reel-acts">
   <button type="button" class="ib" data-a="dq" data-tip="Add to queue" aria-label="Add ${tt} to queue">${ic('queue')}</button>
   ${saveBtn()}
   <button type="button" class="ib" data-a="addpl" data-tip="Add to playlist" aria-label="Add ${tt} to playlist" aria-haspopup="dialog" aria-expanded="false">${ic('list')}</button>
   <button type="button" class="ib" data-a="dmore" data-sec="reels" data-tip="More options" aria-label="More options for ${tt}" aria-haspopup="menu" aria-expanded="false">${ic('more')}</button>
  </div>
 </div></li>`;
}
function afterHoursCard(a){
 const meta=[a.year,a.genre].filter(Boolean).join(' · ');
 const artUrl=a.artLg||a.art;
 const isPlaying=!!S.cur&&!audio.paused&&!S.bad.has(S.cur)&&(S.d.albumIds.get(String(a.cid))||[]).includes(S.cur);
 return`<li><article class="ah-card${isPlaying?' playing':''}" data-cid="${a.cid}">
  <div class="ah-cover">
   <button type="button" class="ah-open" data-a="dalbum" data-cid="${a.cid}" data-name="${esc(a.name)}" data-artist="${esc(a.artist)}" data-meta="${esc(meta)}" aria-label="Explore album ${esc(a.name)} by ${esc(a.artist)}">
    <span class="art" style="${artst({name:a.name+a.artist,art:artUrl})}"></span>
   </button>
   <button type="button" class="ov ah-play" data-a="dalbumplay" data-cid="${a.cid}" data-name="${esc(a.name)}" data-tip="${isPlaying?'Pause preview':'Play preview'}" aria-label="${isPlaying?'Pause':'Play'} preview of ${esc(a.name)}">${ic('play')}${ic('pause')}</button>
  </div>
  <div class="ah-body">
   <button type="button" class="ah-title" data-a="dalbum" data-cid="${a.cid}" data-name="${esc(a.name)}" data-artist="${esc(a.artist)}" data-meta="${esc(meta)}">
    <strong title="${esc(a.name)}">${esc(a.name)}</strong>
   </button>
   <p class="ah-meta">${esc(a.artist)}${a.year?` <span>· ${esc(a.year)}</span>`:''}</p>
   <div class="ah-acts">
    <button type="button" class="ah-link" data-a="dalbum" data-cid="${a.cid}" data-name="${esc(a.name)}" data-artist="${esc(a.artist)}" data-meta="${esc(meta)}">Explore album</button>
    <span aria-hidden="true">·</span>
    <button type="button" class="ah-link" data-a="dartist" data-aid="${a.aid||''}" data-name="${esc(a.artist)}">Explore artist</button>
   </div>
  </div>
 </article></li>`;
}
function recentRow(id){const t=trk(id),f=S.favs.has(id),tt=esc(title(t));
 return`<li class="row rcrow" data-id="${esc(id)}" data-t="${tt}"><button type="button" class="rp" data-a="rplay" data-tip="Play song" aria-label="Play ${tt}"><span class="th"><span class="art" style="${artst(t)}"></span><span class="ov">${ic('play')}${ic('pause')}</span></span><span class="ti"><strong>${tt}</strong><span class="meta">${ext(t)}<span class="st"></span></span></span></button><div class="ac">${tag(t)}<button type="button" class="ib${f?' on':''}" data-a="fav" aria-pressed="${f}" data-tip="${f?'Remove from':'Add to'} favourites" aria-label="${f?'Remove from':'Add to'} favourites">${ic('heart')}</button><button type="button" class="ib" data-a="queue" data-tip="Add to queue" aria-label="Add ${tt} to queue">${ic('queue')}</button><button type="button" class="ib" data-a="addpl" data-tip="Add to playlist" aria-label="Add ${tt} to playlist" aria-haspopup="dialog" aria-expanded="false">${ic('list')}</button></div></li>`}
const dstate=k=>S.d.sec[k]||{st:'loading'};
function dHeroData(){
 const nr=dstate('newrel'),rl=dstate('reels');
 if(nr.st==='ok'&&nr.val&&nr.val.length){
  const a=nr.val[0],dt=DH?DH.formatReleaseDate(a.rel):a.year;
  return{kind:'album',cid:a.cid,title:a.name,artist:a.artist,art:a.artLg||a.art,genre:a.genre,date:dt,meta:[dt||a.year,a.genre].filter(Boolean).join(' · ')};
 }
 const rTracks=rl.st==='ok'&&rl.val&&rl.val.tracks;
 if(rTracks&&rTracks.length){
  const s=rTracks[0],dt=DH?DH.formatReleaseDate(s.rel):'';
  return{kind:'song',id:s.id,title:s.album||title(s),artist:s.artist,art:upg600(s.art)||s.art,genre:s.genre,date:dt,meta:[dt,s.genre].filter(Boolean).join(' · ')};
 }
 return null;
}
function nwCard(a){
 const dt=DH?DH.formatReleaseDate(a.rel):(a.year||'');
 const meta=[a.year,a.genre].filter(Boolean).join(' · ');
 const artUrl=a.artLg||a.art;
 const isPlaying=!!S.cur&&!audio.paused&&!S.bad.has(S.cur)&&(S.d.albumIds.get(String(a.cid))||[]).includes(S.cur);
 const dateParts=[dt,a.genre].filter(Boolean);
 return`<li><div class="nw-card${isPlaying?' playing':''}" data-cid="${a.cid}">
  <div class="nw-cover">
   <button type="button" class="nw-open" data-a="dalbum" data-cid="${a.cid}" data-name="${esc(a.name)}" data-artist="${esc(a.artist)}" data-meta="${esc(meta)}" aria-label="Explore album ${esc(a.name)} by ${esc(a.artist)}"><span class="art" style="${artst({name:a.name+a.artist,art:artUrl})}"></span></button>
   <button type="button" class="ov nw-play" data-a="dalbumplay" data-cid="${a.cid}" data-name="${esc(a.name)}" data-tip="${isPlaying?'Pause preview':'Play preview'}" aria-label="${isPlaying?'Pause':'Play'} preview of ${esc(a.name)}">${ic('play')}${ic('pause')}</button>
  </div>
  <button type="button" class="nw-link" data-a="dalbum" data-cid="${a.cid}" data-name="${esc(a.name)}" data-artist="${esc(a.artist)}" data-meta="${esc(meta)}">
   <strong title="${esc(a.name)}">${esc(a.name)}</strong>
   <span class="nw-artist">${esc(a.artist)}</span>
   ${dateParts.length?`<span class="nw-date">${esc(dateParts.join(' · '))}</span>`:''}
  </button>
 </div></li>`;
}
function dSyncHero(){
 const btn=$('#dc-hero [data-a="dheroplay"]');
 if(btn){
  const ids=S.d.heroIds||[];
  const on=!!S.cur&&!audio.paused&&!S.bad.has(S.cur)&&ids.includes(S.cur);
  btn.innerHTML=`${ic(on?'pause':'play')}${on?'Pause':'Play'}`;
  btn.setAttribute('aria-label',on?'Pause featured release':'Play featured release');
 }
 $$('.nw-card, .ah-card').forEach(card=>{
  const cid=String(card.dataset.cid||''),ids=S.d.albumIds.get(cid)||[];
  const on=!!S.cur&&!audio.paused&&!S.bad.has(S.cur)&&ids.includes(S.cur);
  card.classList.toggle('playing',on);
  const b=$('[data-a="dalbumplay"]',card);
  if(b){b.setAttribute('aria-label',(on?'Pause':'Play')+' preview of '+(b.dataset.name||'album'));setTip(b,on?'Pause preview':'Play preview')}
 });
 const spBtn=$('#dc-spotlight [data-a="dplayall"]');
 if(spBtn){
  const ids=S.d.lists.spotlight||[];
  const on=!!S.cur&&!audio.paused&&!S.bad.has(S.cur)&&ids.includes(S.cur);
  spBtn.innerHTML=`${ic(on?'pause':'play')}${on?'Pause preview':'Play preview'}`;
 }
 const cbtn=$('#dc-continue [data-a="dcontplay"]');
 if(cbtn){
  const cid=cbtn.dataset.id,on=!!cid&&cid===S.cur&&!audio.paused&&!S.bad.has(cid);
  cbtn.innerHTML=`${ic(on?'pause':'play')}${on?'Pause':'Resume'}`;
  const st=$('#dc-continue .cont-status');
  if(st)st.textContent=on?'Playing now':cid===S.cur?'Paused':'Last played';
 }
}
const dParts={
 hero:()=>{
  const h=dHeroData(),nr=dstate('newrel'),rl=dstate('reels');
  if(!h&&(nr.st==='loading'||rl.st==='loading')){
   return`<div class="d-hero d-hero-skel"><div class="d-hero-ambient" aria-hidden="true"><div class="d-hero-smoke"></div></div><div class="d-hero-glass"><div class="d-hero-media skel" aria-hidden="true"></div><div class="d-hero-copy"><p class="d-hero-kicker">Featured release</p><h1 class="d-hero-title">Loading selection</h1><p class="d-hero-meta">Apple Music Catalog</p></div></div></div>`;
  }
  if(!h){
   return`<div class="d-hero d-hero-plain"><div class="d-hero-ambient" aria-hidden="true"><div class="d-hero-smoke"></div></div><div class="d-hero-glass"><div class="d-hero-copy"><p class="d-hero-kicker">Featured release</p><h1 class="d-hero-title">Velnq Archive</h1><p class="d-hero-meta">Local library &amp; Apple 30s previews</p><div class="d-hero-acts"><button type="button" class="btn" data-a="add">${ic('plus')}Import music</button><button type="button" class="btn ghost" data-view="online">Search online</button></div></div></div></div>`;
  }
  const bg=h.art?`<div class="d-hero-bg" style="background-image:url('${esc(h.art)}')"></div>`:'';
  const explore=h.kind==='album'
   ?`data-a="dalbum" data-cid="${h.cid}" data-name="${esc(h.title)}" data-artist="${esc(h.artist)}" data-meta="${esc(h.meta)}"`
   :`data-a="dartist" data-aid="" data-name="${esc(h.artist)}"`;
  const subParts=[h.genre,h.date].filter(Boolean);
  return`<div class="d-hero"><div class="d-hero-ambient" aria-hidden="true">${bg}<div class="d-hero-smoke"></div></div><div class="d-hero-glass"><button type="button" class="d-hero-media" ${explore} aria-label="Explore ${esc(h.title)} by ${esc(h.artist)}"><span class="art" style="${artst({name:h.title+h.artist,art:h.art})}"></span><span class="ov" aria-hidden="true">${ic('play')}</span></button><div class="d-hero-copy"><p class="d-hero-kicker">Featured release</p><h1 class="d-hero-title">${esc(h.title)}</h1><p class="d-hero-meta">${esc(h.artist)}${subParts.length?` <span>· ${esc(subParts.join(' · '))}</span>`:''}</p><div class="d-hero-acts"><button type="button" class="btn" data-a="dheroplay">${ic('play')}Play</button><button type="button" class="btn ghost" ${explore}>Explore</button></div></div></div></div>`;
 },
 reels:()=>{
  const x=dstate('reels');
  const feed=x.st==='ok'&&x.val?x.val:null;
  if(x.st==='loading')return`<ul class="reels-grid" aria-hidden="true">${'<li><div class="skel" style="height:230px"></div></li>'.repeat(4)}</ul>`;
  if(x.st==='error'||!feed||!feed.tracks.length)return dmsg(esc(dErr(x.err||'No tracks loaded.')),'reels');
  S.d.lists.reels=feed.tracks.map(t=>t.id);
  return`<ul class="reels-grid">${feed.tracks.map(reelCard).join('')}</ul>`;
 },
 afterhours:()=>{
  const x=dstate('afterhours');
  const h=dsh('Indie After Hours','Nocturnal indie icons, late-night synth-pop and alternative records','','02 · Night rotation');
  if(x.st==='loading')return h+`<ul class="ah-grid" aria-hidden="true">${'<li><div class="skel" style="height:240px"></div></li>'.repeat(6)}</ul>`;
  if(x.st==='error'||!x.val||!x.val.length)return h+dmsg(esc(dErr(x.err||'Could not load releases.')),'afterhours');
  return h+`<ul class="ah-grid">${x.val.map(afterHoursCard).join('')}</ul>`;
 },
 newrel:()=>{
  const x=dstate('newrel');
  const h=dsh('New & noteworthy','Recently released albums & catalog additions',x.st==='ok'&&x.val.length?rctl('newrel'):'','03 · Recent releases');
  if(x.st==='loading')return h+skelRail();
  if(x.st==='error')return h+dmsg(esc(dErr(x.err)),'newrel');
  return h+(x.val.length?`<ul class="rail nw-rail" id="rail-newrel" tabindex="0" role="region" aria-label="New and noteworthy">${x.val.map(nwCard).join('')}</ul>`:'<div class="d-empty"><p>No recent albums returned right now.</p></div>');
 },
 moods:()=>{
  loadColArtCache();
  const h=dsh('Mood discovery','Seven sonic worlds shaped by texture, nostalgia and late-night atmosphere','','04 · Mood & genre');
  const cards=D_MOODS.map((c,i)=>{
   const art=S.d.colArt.get(c.k)||'';
   const lead=i===0?' mood-lead':'';
   return`<button type="button" class="mood-card${lead}" data-k="${c.k}" data-a="dcol" aria-label="Open ${esc(c.n)} collection">
    <span class="art mood-art" data-col-art="${c.k}" style="${artst({name:c.n+c.sub,art})}"></span>
    <span class="mood-scrim" aria-hidden="true"></span>
    <span class="mood-copy">
     <span class="mood-num" aria-hidden="true">${String(i+1).padStart(2,'0')}</span>
     <strong class="mood-title">${esc(c.n)}</strong>
     <span class="mood-sub">${esc(c.sub)}</span>
    </span>
   </button>`;
  }).join('');
  return h+`<div class="mood-grid" role="group" aria-label="Mood discovery">${cards}</div>`;
 },
 spotlight:()=>{
  const x=dstate('spotlight');
  const h=dsh('Artist spotlight','','','05 · Editorial profile');
  if(x.st==='loading'){
   return h+`<div class="spot-card spot-skel" aria-hidden="true"><div class="skel" style="height:220px"></div></div>`;
  }
  if(x.st==='error'||!x.val){
   return h+dmsg(esc(dErr(x.err)),'spotlight');
  }
  const sp=x.val;
  S.d.lists.spotlight=(sp.songs||[]).map(t=>t.id);
  const rels=sp.releases||[];
  const hasPlay=S.d.lists.spotlight.length>0;
  const relHtml=rels.length
   ?`<div class="spot-rel"><p class="spot-rel-h">Selected releases</p><ul class="spot-rel-list">${rels.map(a=>{
     const meta=[a.year,a.genre].filter(Boolean).join(' · ');
     return`<li><button type="button" class="spot-rel-btn" data-a="dalbum" data-cid="${a.cid}" data-name="${esc(a.name)}" data-artist="${esc(sp.name)}" data-meta="${esc(meta)}" aria-label="Explore ${esc(a.name)}"><span class="art" style="${artst({name:a.name+sp.name,art:a.art})}"></span><span class="spot-rel-copy"><strong>${esc(a.name)}</strong><span>${esc(a.year||a.genre||'Release')}</span></span></button></li>`;
    }).join('')}</ul></div>`
   :'';
  return h+`<article class="spot-card">
   <div class="spot-main">
    <button type="button" class="spot-media" data-a="dartist" data-aid="${sp.aid||''}" data-name="${esc(sp.name)}" aria-label="Explore ${esc(sp.name)}"><span class="art" style="${artst({name:sp.name,art:sp.art})}"></span></button>
    <div class="spot-copy">
     <p class="spot-kicker">${esc(sp.genre||'Artist feature')}</p>
     <h3 class="spot-name">${esc(sp.name)}</h3>
     <p class="spot-bio">${esc(sp.summary)}</p>
     <div class="spot-acts">
      <button type="button" class="btn sm" data-a="dartist" data-aid="${sp.aid||''}" data-name="${esc(sp.name)}">Explore Artist</button>
      ${hasPlay?`<button type="button" class="btn ghost sm" data-a="dplayall" data-sec="spotlight">${ic('play')}Play preview</button>`:''}
     </div>
    </div>
   </div>
   ${relHtml}
  </article>`;
 },
 cont:()=>{
  const h=dsh('Continue listening','','','Your session');
  const cid=S.cur||(S.recent.filter(trk)[0]||null),t=cid?trk(cid):null;
  if(!t){
   return h+`<div class="d-empty"><p>Start a preview or import local music to resume here.</p><button type="button" class="btn ghost sm" data-a="add">${ic('plus')}Add music</button></div>`;
  }
  const on=cid===S.cur&&!audio.paused&&!S.bad.has(cid);
  const stLbl=on?'Playing now':cid===S.cur?'Paused':'Last played';
  const tt=esc(title(t));
  return h+`<div class="cont-card" data-id="${esc(t.id)}" data-t="${tt}"><span class="art cont-art" style="${artst(t)}"></span><div class="cont-info"><p class="cont-status">${stLbl}</p><strong class="cont-title">${tt}</strong><span class="cont-meta">${ext(t)}</span></div><div class="cont-acts"><button type="button" class="btn sm" data-a="dcontplay" data-id="${esc(t.id)}">${ic(on?'pause':'play')}${on?'Pause':'Resume'}</button><button type="button" class="ib" data-a="addpl" data-id="${esc(t.id)}" data-tip="Add to playlist" aria-label="Add ${tt} to playlist" aria-haspopup="dialog" aria-expanded="false">${ic('list')}</button></div></div>`;
 },
 yourpls:()=>{
  const h=dsh('Your playlists','',S.pls.length>2?rctl('yourpls'):'','Local library');
  if(!S.pls.length){
   return h+`<div class="d-empty"><p>No playlists yet.</p><button type="button" class="btn ghost sm" data-view="playlists">Create playlist</button></div>`;
  }
  return h+`<ul class="rail pl-rail" id="rail-yourpls" tabindex="0" role="region" aria-label="Your playlists">${S.pls.map(p=>{const cnt=p.ids.filter(trk).length,art=(p.ids.map(trk).find(x=>x&&x.art)||{}).art;return`<li><button type="button" class="acard" data-open="${esc(p.id)}" aria-label="Open playlist ${esc(p.name)}"><span class="art" style="${artst({name:p.name,art})}"></span><strong>${esc(p.name)}</strong><span class="meta">${n(cnt)}</span></button></li>`}).join('')}</ul>`;
 },
 recent:()=>{const ids=S.recent.filter(trk).slice(0,6),h=dsh('Recently played','','','History');
  return h+(ids.length?`<ol class="list rgrid" id="rail-recent">${ids.map(recentRow).join('')}</ol>`:`<div class="d-empty"><p>Tracks you play from your library appear here.</p><button type="button" class="btn ghost sm" data-view="online">Search online</button></div>`)},
 favrec:()=>{
  const x=dstate('favrec');
  if(!S.favs.size){
   return dsh('Based on your favourites','','','Personal mix')+`<div class="d-empty"><p>Heart a library track or saved preview to unlock matches.</p><button type="button" class="btn ghost sm" data-a="djump" data-t="dc-reels">Browse tracks</button></div>`;
  }
  const seed=favSeed();
  const sub=x.st==='ok'&&x.val&&x.val.genre
   ?`Inspired by ${esc(x.val.artist)} & ${esc(x.val.genre)}`
   :seed?`Because you favourited ${esc(seed.artist)}`:'';
  const h=dsh('Based on your favourites',sub,x.st==='ok'&&x.val&&x.val.items&&x.val.items.length?rctl('favrec'):'','Personal mix');
  if(x.st==='loading')return h+skelRail();
  if(x.st==='error')return h+dmsg(esc(dErr(x.err)),'favrec');
  const items=(x.val&&x.val.items)||[];
  S.d.lists.favrec=items.map(t=>t.id);
  return h+(items.length?`<ul class="rail" id="rail-favrec" tabindex="0" role="region" aria-label="Based on your favourites">${items.map(t=>dcard(t,'favrec',t.album||t.genre||'')).join('')}</ul>`:'<div class="d-empty"><p>No preview matches came back for your current favourites.</p></div>');
 }
};

function dPaint(k){
 if(S.view!=='discover'||S.d.view)return;
 const set=(id,h)=>{const el=$('#dc-'+id);if(el)el.innerHTML=h};
 if(k==='reels'){set('hero',dParts.hero());set('reels',dParts.reels())}
 else if(k==='newrel'){set('hero',dParts.hero());set('newrel',dParts.newrel())}
 else set(k,dParts[k]());
 mark();markSaves()}
function paintPersonal(refreshFavs=false){
 if(S.view!=='discover'||S.d.view)return;
 const set=(id,h)=>{const el=$('#dc-'+id);if(el)el.innerHTML=h};
 set('continue',dParts.cont());
 set('yourpls',dParts.yourpls());
 set('recent',dParts.recent());
 if(refreshFavs){
  const fk=favKey(),fx=S.d.sec.favrec;
  if(!fk){S.d.sec.favrec={st:'ok',val:{empty:true,items:[]}};set('favrec',dParts.favrec())}
  else if(!fx||!fx.val||fx.val.key!==fk)dLoad('favrec');
  else set('favrec',dParts.favrec());
 }
 mark();markSaves();
}

function communityInner(){
 if(!sb)return'';
 if(!S.pub||!S.pubc)return'<p class="sub">Loading…</p>';
 const q=S.q.trim().toLowerCase(),m=x=>!q||((x.title||'')+' '+(x.description||'')).toLowerCase().includes(q),cs=S.pubc.filter(m),ts=S.pub.filter(m);
 return(cs.length?`<ul class="cards">${cs.map(c=>`<li><button class="card" data-col="${c.id}"><span class="art" style="${artv(c.id)}"></span><strong>${esc(c.title)}</strong><span>${ctitle(c)}</span></button></li>`).join('')}</ul>`:'')+(ts.length?`<h3 class="hd">Tracks</h3><ol class="list">${ts.map(rrow).join('')}</ol>`:'')+(cs.length||ts.length?'':'<p class="sub">Nothing has been published yet.</p>')}
function paintCommunity(){const el=$('#dc-com');if(el){el.innerHTML=communityInner();mark()}}

function discoverView(){
 if(S.d.view)return dResultsView();
 const f=S.fresh?' in':'';
 return`<section class="view dv${f}">
<section aria-label="Featured release"><div id="dc-hero">${dParts.hero()}</div></section>
<section class="dsec" aria-label="Trending on Reels"><div id="dc-reels">${dParts.reels()}</div></section>
<section class="dsec" aria-label="Indie After Hours"><div id="dc-afterhours">${dParts.afterhours()}</div></section>
<section class="dsec" aria-label="New and noteworthy"><div id="dc-newrel">${dParts.newrel()}</div></section>
<section class="dsec" aria-label="Mood discovery"><div id="dc-moods">${dParts.moods()}</div></section>
<section class="dsec" aria-label="Artist spotlight"><div id="dc-spotlight">${dParts.spotlight()}</div></section>
<section class="dsec dsec-personal" aria-label="Your listening" id="dc-personal">
 <div class="d-personal-top">
  <div class="d-subblock" id="dc-continue">${dParts.cont()}</div>
  <div class="d-subblock" id="dc-yourpls">${dParts.yourpls()}</div>
 </div>
 <div class="d-subblock-full" id="dc-recent">${dParts.recent()}</div>
 <div class="d-subblock-full" id="dc-favrec">${dParts.favrec()}</div>
</section>
${sb?`<section class="dsec" aria-label="Shared on Velnq">${dsh('Shared on Velnq','Playlists, albums and tracks published by Velnq owners.','','Community')}<div id="dc-com">${communityInner()}</div></section>`:''}
<p class="muted fine">30-second previews, album metadata and release feeds come from Apple’s iTunes Search &amp; RSS APIs. Curated selections are editorial picks, not live social rankings.</p>
</section>`}

/* album / artist / collection results */
function dOpen(type,label,note,loader){
 S.d.scroll=$('#main').scrollTop;const tok=++S.d.tok;
 if(!S.d.view)S.d.from=S.view==='discover'?null:S.view;
 S.view='discover';S.q='';
 S.d.view={type,label,note,ids:[],st:'loading',retry:()=>dOpen(type,label,note,loader)};S.fresh=true;renderNav();renderMain();$('#main').scrollTop=0;
 loader().then(items=>{if(tok!==S.d.tok||!S.d.view)return;S.d.view.ids=items.map(t=>t.id);S.d.view.st='ok'}).catch(e=>{if(tok!==S.d.tok||!S.d.view)return;S.d.view.st='error';S.d.view.err=e;toast(dErr(e))}).finally(()=>{if(tok===S.d.tok&&S.view==='discover')renderMain()})}
function dResultsView(){
 const v=S.d.view,f=S.fresh?' in':'',{all,shown}=lst(),from=S.d.from==='online'?'Search online':'Discover';
 const body=v.st==='loading'?`<div class="list" aria-busy="true">${'<div class="skel" style="height:60px;margin-bottom:8px"></div>'.repeat(6)}</div>`
  :v.st==='error'?`<div class="dmsg"><p>${esc(dErr(v.err))}</p><button class="btn ghost" data-a="dvretry">Try again</button></div>`
  :!all.length?empty('No previews found',`Apple returned no previewable songs for ${esc(v.label)}. Try another search.`)
  :`<div class="acts"><button class="btn" data-a="playall">${ic('play')}Play${S.pref.shuffle?' shuffled':' all previews'}</button></div><ol class="list num">${shown.map(id=>orow(trk(id))).join('')}</ol>`;
 return`<section class="view dv${f}"><button class="btn ghost sm back" data-a="dback">← Back to ${from}</button><p class="eyebrow" style="margin-top:28px">${esc(v.type)}</p><h1>${esc(v.label)}</h1><p class="dnote">${v.note}</p>${body}<p class="muted fine">Previews and artwork come from Apple through the iTunes Search API and last 30 seconds.</p></section>`}

/* player/queue glue */
function dmark(){$$('.dcard').forEach(r=>{const id=r.dataset.id,on=id===S.cur,p=on&&!audio.paused&&!S.bad.has(id),s=stat(id),st=$('.st',r);
 r.classList.toggle('on',on);r.classList.toggle('playing',p);if(st)st.textContent=s?' · '+s:'';
 const b=$('[data-a=dplay]',r);if(b){b.setAttribute('aria-label',(p?'Pause ':'Play preview of ')+r.dataset.t);setTip(b,p?'Pause playback':'Play song')}})}
function dPlayCard(id,key){
 const t=trk(id);if(!t||!t.stream)return toast('No preview is available for this track.');
 if(id===S.cur&&!S.bad.has(id))return togglePlay();
 const ids=(S.d.lists[key]||[id]).filter(x=>{const y=trk(x);return y&&y.stream});play(id,ids.includes(id)?ids:[id])}
async function dPlayHero(){
 const h=dHeroData();if(!h)return;
 if(h.kind==='song'){
  const list=S.d.lists.reels||[h.id];
  if(S.cur===h.id&&!S.bad.has(h.id))return togglePlay();
  return play(h.id,list);
 }
 if(S.cur&&(S.d.heroIds||[]).includes(S.cur)&&!S.bad.has(S.cur))return togglePlay();
 try{
  const tracks=await dAlbum(h.cid);
  const ids=tracks.map(t=>t.id);
  if(ids.length){S.d.heroIds=ids;S.d.albumIds.set(String(h.cid),ids);return play(ids[0],ids)}
 }catch{}
 const fb=S.d.lists.reels||[];
 if(fb.length)return play(fb[0],fb);
 toast('No playable previews were found for this release.');
}
async function dPlayAlbum(cid){
 const key=String(cid||'');if(!key)return;
 const cached=S.d.albumIds.get(key)||[];
 if(S.cur&&cached.includes(S.cur)&&!S.bad.has(S.cur))return togglePlay();
 try{
  const tracks=await dAlbum(cid);
  const ids=tracks.map(t=>t.id);
  if(ids.length){S.d.albumIds.set(key,ids);return play(ids[0],ids)}
  toast('No playable previews were found for this album.');
 }catch(e){toast(dErr(e))}
}
const DA=new Set(['rplay','dplay','dplayall','dheroplay','dalbumplay','dcontplay','dq','dcol','dartist','dalbum','dback','dretry','dvretry','djump','drail']);
document.addEventListener('click',e=>{
 const o=e.target.closest&&e.target.closest('[data-a]');if(!o||!DA.has(o.dataset.a))return;
 const a=o.dataset.a,idOf=()=>o.dataset.id||((o.closest('[data-id]')||{dataset:{}}).dataset.id);
 switch(a){
  case'rplay':{const id=idOf();if(id===S.cur&&!S.bad.has(id))return togglePlay();return play(id,S.recent.filter(trk))}
  case'dplay':return dPlayCard(idOf(),o.dataset.sec);
  case'dplayall':{const ids=(S.d.lists[o.dataset.sec]||[]).filter(x=>trk(x)&&trk(x).stream);if(!ids.length)return toast('No previews to play yet.');if(S.cur&&ids.includes(S.cur)&&!S.bad.has(S.cur))return togglePlay();return play(S.pref.shuffle?ids[Math.random()*ids.length|0]:ids[0],ids)}
  case'dheroplay':return dPlayHero();
  case'dalbumplay':return dPlayAlbum(o.dataset.cid);
  case'dcontplay':{const id=idOf();if(!id||!trk(id))return;if(id===S.cur&&!S.bad.has(id))return togglePlay();return play(id,[id])}
  case'dq':return addQueue(idOf());
  case'dcol':{const c=D_ALL_COLS.find(x=>x.k===o.dataset.k);return c&&dOpen('Editorial collection',c.n,c.note,c.load)}
  case'dartist':{const aid=o.dataset.aid,nm=o.dataset.name;return dOpen('Artist',nm,'Previews found for this artist through Apple’s search.',()=>dArtist(aid,nm))}
  case'dalbum':{const cid=o.dataset.cid;return dOpen('Album',o.dataset.name,`${esc(o.dataset.artist)}${o.dataset.meta?' · '+esc(o.dataset.meta):''}. Only tracks with a 30-second preview are listed.`,()=>dAlbum(cid))}
  case'dback':{const f=S.d.from;S.d.view=null;S.d.tok++;S.d.from=null;if(f)S.view=f;S.fresh=false;renderNav();renderMain();$('#main').scrollTop=S.d.scroll||0;return}
  case'dvretry':return S.d.view&&S.d.view.retry();
  case'dretry':return dLoad(o.dataset.k);
  case'djump':{const el=document.getElementById(o.dataset.t);return el&&el.scrollIntoView({behavior:reduceMotion()?'auto':'smooth',block:'start'})}
  case'drail':{const r=document.getElementById('rail-'+o.dataset.t);return r&&r.scrollBy({left:(+o.dataset.d)*r.clientWidth*.85,behavior:reduceMotion()?'auto':'smooth'})}
 }
});
