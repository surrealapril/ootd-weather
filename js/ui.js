// 화면(집·외출 패널) 그리기와 버튼 이벤트
import {$,FEEL,MENT,chars,clone,cutMent,esc} from './util.js';
import {BANDS,BLMAP,BLUSH,FACES,FONLY,HAIR,HBANG,HLEN,HSTYLE,IT,ITEMS,MOOD,MSTYLE,PAL,SEASONS,SKIN,WTIP,WX,ico} from './data.js';
import {MAXSAVE,RM,RT,S,band,col,curRec,feelOf,fitOf,moodOf,randomRec,save,setStyle,shown,styleList,wearRec} from './state.js';
import {photo} from './photo.js';
import {el,loadWeather,renderLoc} from './weather.js';
import {refresh} from './scene.js';

/* ---------- UI ---------- */
const segs=(el,opts,cur,fn)=>{el.innerHTML=opts.map(([v,l])=>`<button type="button" data-v="${v}" aria-pressed="${v===cur}">${l}</button>`).join('');el.onclick=e=>{const b=e.target.closest('button');if(b)fn(b.dataset.v)}};
const sws=(el,list,cur,fn)=>{el.innerHTML=list.map(([c,l],i)=>`<button type="button" class="sw" style="background:${c}" aria-label="${l}" title="${l}" data-i="${i}" aria-pressed="${i===cur}"></button>`).join('');el.onclick=e=>{const b=e.target.closest('button');if(b)fn(+b.dataset.i)}};
const GROUPS=[['hat','머리',['hat','ear']],['face','얼굴',['eyes','mouth']],['neck','목·손·소품',['neck','hands','bag','held']],['top','상의',['top','mid']],['outer','겉옷',['outer']],['bottom','하의',['bottom','leg']],['shoes','양말·신발',['socks','shoes']]];
const dots=(f,p)=>[...f.values()].map(k=>`<span class="dot" style="background:${col(k,p)}" title="${IT[k].n}"></span>`).join('');
export const names=f=>[...f.values()].map(k=>IT[k].n).join(', ');

export function renderUI(){
  const home=S.scr==='home',b=band(S.temp),sn=SEASONS.find(s=>s[0]===S.season),wn=WX.find(w=>w[0]===S.weather);
  $('#homeP').hidden=!home;$('#outP').hidden=home;
  $('#nav3d').textContent=home?'외출하기':'집으로';
  if(home){$('#bT').textContent='우리 집';$('#bW').textContent=`밖은 ${S.temp}° · ${wn[1]}`}
  else{$('#bT').textContent=S.temp+'°';$('#bW').textContent=(S.live&&S.loc?S.loc.n+' · ':'')+`${sn[1]} · ${wn[1]}`}
  $('#tbl tbody').innerHTML=BANDS.map(x=>`<tr data-t="${x.rep}" class="${x===b?'cur':''}" tabindex="0"><td data-l="기온">${x.r}</td><td data-l="이런 날">${x.n}</td><td data-l="코디 A">${styleList(x.A,x.rep,S.me.style).map(k=>IT[k].n).join(', ')}</td><td data-l="코디 B">${styleList(x.B,x.rep,S.me.style).map(k=>IT[k].n).join(', ')}</td></tr>`).join('');
  home?renderHome():renderOut();
}
function renderHome(){
  const me=S.me,f=fitOf(me);
  if(document.activeElement!==$('#nm'))$('#nm').value=me.name;
  if(document.activeElement!==$('#mt'))$('#mt').value=me.ment;$('#mtN').textContent=`${chars(me.ment).length}/${MENT}`;
  const man=me.style==='m',hk=man?'mst':'hst';
  segs($('#sex'),[['f','여성'],['m','남성']],me.style,v=>{setStyle(me,v);refresh(false)});
  segs($('#face'),FACES,me.face,v=>{me.face=v;refresh(false)});
  segs($('#hst'),man?MSTYLE:HSTYLE,me[hk],v=>{me[hk]=v;refresh(false)});
  $('#hlenR').hidden=man||!['down','bow'].includes(me.hst);$('#bangR').hidden=$('#blushR').hidden=man;
  sws($('#skin'),SKIN,me.skin,i=>{me.skin=i;refresh(false)});
  sws($('#hair'),HAIR,me.hair,i=>{me.hair=i;refresh(false)});
  segs($('#hlen'),HLEN,me.hlen,v=>{me.hlen=v;refresh(false)});
  segs($('#bang'),HBANG,me.bang,v=>{me.bang=v;refresh(false)});
  segs($('#blush'),BLUSH.map(([k,n,c])=>[k,`<span class="dot" style="background:${c};display:inline-block;width:14px;height:14px;vertical-align:-2px;margin-right:6px"></span>${n}`]),me.blush,v=>{me.blush=v;refresh(false)});
  const gr=GROUPS.find(g=>g[0]===S.tab)||GROUPS[3];
  segs($('#wtabs'),GROUPS.map(g=>[g[0],g[1]]),gr[0],v=>{S.tab=v;renderUI();save()});
  $('#cat').innerHTML=ITEMS.filter(i=>gr[2].includes(i.s)&&!(man&&FONLY.includes(i.k))).map(i=>`<button type="button" class="it" data-k="${i.k}" aria-pressed="${f.get(i.s)===i.k}"><span class="dot" style="background:${col(i.k)}"></span><b>${i.n}</b><small>${i.t}</small></button>`).join('');
  const worn=[...f.values()];
  if(!worn.includes(S.sel))S.sel=worn[0]||null;
  $('#worn').innerHTML=worn.map(k=>`<button type="button" class="chip" data-k="${k}" aria-pressed="${k===S.sel}"><span class="dot" style="background:${col(k)}"></span>${IT[k].n}</button>`).join('')||'<p>입은 옷이 없어요. 옷장에서 골라 주세요.</p>';
  const miss=worn.filter(k=>!BLMAP[k]).map(k=>IT[k].n);
  $('#mnote').textContent=RT.blState==='fail'?'블렌더 캐릭터 파일을 불러오지 못해 기본 캐릭터로 보여요.':RT.blState==='loading'?'캐릭터를 불러오는 중…':miss.length?`${miss.join(', ')}은(는) 아직 3D 모양이 없어서 캐릭터에는 안 보여요. 따뜻함 계산에는 들어가요.`:'';
  const it=S.sel&&IT[S.sel];
  $('#pal').innerHTML=it?`<p><b>${it.n}</b> 색 고르기 <small>· ${it.w}</small></p><div class="sws">${PAL.map(([c,l])=>`<button type="button" class="sw" style="background:${c}" aria-label="${l}" title="${l}" data-c="${c}" aria-pressed="${col(it.k)===c}"></button>`).join('')}</div>`:'';
  $('#scount').textContent=`${S.saved.filter(Boolean).length}/${MAXSAVE}칸`;
  const h=S.saved.map((p,i)=>{
    if(!p)return`<li class="sv empty"><span class="slot">칸 ${i+1}</span><span>비어 있어요</span><button type="button" class="btn sm pri" data-a="put" data-i="${i}">지금 옷 넣기</button></li>`;
    const pf=fitOf(p);return`<li class="sv"><input type="checkbox" data-i="${i}" ${S.cmp.includes(i)?'checked':''} aria-label="칸 ${i+1} ${esc(p.name)} 비교에 넣기"><b><span class="slot">칸 ${i+1}</span> ${esc(p.name)}</b><span class="dots">${dots(pf,p)}</span><small>${names(pf)}</small><span class="sact"><button type="button" class="btn sm" data-a="wear" data-i="${i}">꺼내 입기</button><button type="button" class="btn sm" data-a="photo" data-i="${i}">캡쳐</button><button type="button" class="btn sm" data-a="put" data-i="${i}">지금 옷으로 바꾸기</button><button type="button" class="btn sm" data-a="del" data-i="${i}">비우기</button></span></li>`}).join('');
  $('#saves').innerHTML=h;
  const n=S.cmp.length;$('#cmpB').disabled=n<2;$('#cmpB').textContent=n>=2?`고른 ${n}명 같이 나가서 비교하기`:'두 개 이상 체크하면 같이 나가서 비교해요';
}
function renderOut(){
  const b=band(S.temp);
  $('#tNum').innerHTML=`${S.temp}<small>℃</small>`;$('#bName').textContent=b.n;$('#bRange').textContent=b.r;
  $('#tR').value=S.temp;$('#tip').textContent=b.tip+(WTIP[S.weather]?' '+WTIP[S.weather]:'');
  renderLoc();
  segs($('#seasons'),SEASONS.map(s=>[s[0],s[1]]),S.season,v=>{const s=SEASONS.find(x=>x[0]===v);set({season:v,temp:s[2],weather:s[3],live:false},true)});
  $('#wx').innerHTML=WX.map(([k,l])=>`<button type="button" data-v="${k}" aria-pressed="${k===S.weather}">${ico(k)}<span>${l}</span></button>`).join('');
  const list=shown(),grp=!!(S.group&&list.length>1);
  $('#moodH').textContent=grp?'누가 잘 입었을까?':'기분 어때?';
  $('#moods').innerHTML=list.map(p=>{const f=fitOf(p),m=moodOf(f,p.style);return`<div class="md md-${m.k}">${grp||p.name?`<b>${esc(p.name||'나')}</b>`:''}<span>${MOOD[m.k][0]}</span><small>${MOOD[m.k][1]}</small><small>옷 따뜻함 ${m.have}점 · 오늘 알맞은 정도 ${m.lo}~${m.hi}점</small>${grp?`<small>${names(f)}</small>`:''}</div>`}).join('')+(grp&&!GLok()?'<p class="note">여러 명 비교는 블렌더 캐릭터를 불러와야 화면에 함께 보여요.</p>':'');
  $('#flL').hidden=$('#flH').hidden=grp;
  if(!grp){const i=$('#fl');if(document.activeElement!==i)i.value=S.me.feel||'';i.placeholder=feelOf({...S.me,feel:''})||'하고 싶은 말 (9글자까지)';$('#flN').textContent=`${chars(S.me.feel||'').length}/${FEEL}`}
  const r=curRec();
  $('#rec').innerHTML=[...fitOf(r).values()].map(k=>`<span class="chip"><span class="dot" style="background:${col(k,r)}"></span>${IT[k].n}</span>`).join('');
  $('#wearRec').hidden=grp;
}
const GLok=()=>RT.blState==='ok';
export function set(p,world){Object.assign(S,p);refresh(!!world)}
let smsgT=0;const smsg=t=>{$('#smsg').textContent=t;clearTimeout(smsgT);smsgT=setTimeout(()=>$('#smsg').textContent='',5000)};

$('#nm').oninput=e=>{S.me.name=e.target.value.slice(0,12);save();if(RT.ready)RT.G3.buildChar()};
/* 한글은 글자를 조합하는 중에 자르면 입력이 깨져서, 조합이 끝난 뒤에 넘친 글자를 지움 */
const textIn=(id,key,max)=>{const i=$(id),f=e=>{const v=cutMent(i.value,max);if(!e.isComposing&&i.value!==v)i.value=v;S.me[key]=v;$(id+'N').textContent=`${chars(v).length}/${max}`;save();if(RT.ready)RT.G3.buildChar()};
  i.oninput=f;i.addEventListener('compositionend',()=>f({}));i.onblur=()=>f({})};
textIn('#mt','ment',MENT);textIn('#fl','feel',FEEL);
$('#cat').onclick=e=>{const b=e.target.closest('.it');if(!b)return;const it=IT[b.dataset.k],w=S.me.wear;
  if(w[it.s]===it.k)delete w[it.s];
  else{w[it.s]=it.k;S.sel=it.k;if(it.k==='dress')delete w.bottom;if(it.s==='bottom'&&w.top==='dress')w.top='tee'}
  refresh(false)};
$('#worn').onclick=e=>{const b=e.target.closest('.chip');if(b){S.sel=b.dataset.k;renderUI()}};
$('#pal').onclick=e=>{const b=e.target.closest('[data-c]');if(b&&S.sel){S.me.colors[S.sel]=b.dataset.c;refresh(false)}};
$('#rnd').onclick=()=>{for(const k of Object.values(S.me.wear))S.me.colors[k]=PAL[Math.floor(Math.random()*PAL.length)][0];refresh(false)};
$('#reset').onclick=()=>{S.me.colors={};refresh(false)};
/* 누를 때마다 날씨에 맞는 새 조합 */
$('#recB').onclick=()=>{wearRec(randomRec());refresh(false)};
$('#saves').onclick=e=>{const b=e.target.closest('button[data-a]');if(!b)return;const i=+b.dataset.i,p=S.saved[i],act=b.dataset.a;
  if(act==='put'){const q=clone(S.me);q.name=q.name.trim()||`친구 ${i+1}`;S.saved[i]=q;S.me.name=q.name;smsg(`칸 ${i+1}에 '${q.name}' 코디를 넣었어요.`);refresh(true);return}
  if(!p)return;
  if(act==='photo'){photo(i);return}
  if(act==='wear'){S.me=clone(p);S.sel=null;smsg(`칸 ${i+1}의 '${p.name}' 코디로 갈아입었어요.`);refresh(false);return}
  S.saved[i]=null;S.cmp=S.cmp.filter(x=>x!==i);smsg(`칸 ${i+1}을 비웠어요.`);refresh(true)};
$('#saves').onchange=e=>{const c=e.target.closest('input[type=checkbox]');if(!c)return;const i=+c.dataset.i;S.cmp=c.checked?[...new Set([...S.cmp,i])]:S.cmp.filter(x=>x!==i);refresh(false)};
function goOut(group){S.scr='out';S.group=group||null;S.sel=null;RT.walkIn=true;refresh(true);
  if(S.live&&S.loc)loadWeather(S.loc,true);
  if(matchMedia('(max-width:860px)').matches)window.scrollTo({top:0,behavior:RM?'auto':'smooth'})}
function goHome(){S.scr='home';S.group=null;RT.walkIn=true;refresh(true)}
$('#cmpB').onclick=()=>{if(S.cmp.length>=2)goOut([...S.cmp].sort((a,b)=>a-b))};
$('#nav3d').onclick=()=>S.scr==='home'?goOut():goHome();
$('#wx').onclick=e=>{const b=e.target.closest('button');if(b)set({weather:b.dataset.v,live:false},true)};
$('#tbl').onclick=e=>{const r=e.target.closest('tr[data-t]');if(r){set({temp:+r.dataset.t,live:false});$('#stage').scrollIntoView({behavior:RM?'auto':'smooth',block:'nearest'})}};
$('#tbl').onkeydown=e=>{if(e.key==='Enter'){const r=e.target.closest('tr[data-t]');if(r)set({temp:+r.dataset.t,live:false})}};
$('#tR').oninput=e=>{S.temp=+e.target.value;S.live=false;refresh(false)};
$('#alt').onclick=()=>{randomRec();renderUI()};
/* 보이는 추천을 입고, 이미 입고 있으면 새로 뽑아 입음 */
$('#wearRec').onclick=()=>{const r=curRec(),on=Object.keys({...r.wear,...S.me.wear}).every(s=>r.wear[s]===S.me.wear[s]&&col(r.wear[s],S.me)===col(r.wear[s],r));wearRec(on?randomRec():r);refresh(false)};
