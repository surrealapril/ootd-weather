// 캡쳐 카드 만들기, 미리보기, 저장/공유
import {$} from './util.js';
import {WX} from './data.js';
import {RT,S,feelOf,fitOf,mentOf,shown} from './state.js';
import {names} from './ui.js';

/* ---------- 캡쳐 → 미리보기 → 저장·공유·다시찍기·나가기 ---------- */
let toastT=0;const toast=t=>{$('#toast').textContent=t;clearTimeout(toastT);toastT=setTimeout(()=>$('#toast').textContent='',4500)};
const two=n=>String(n).padStart(2,'0');
function card(img,list){
  const w=img.width,h=img.height,bar=Math.round(Math.max(Math.min(150,w*.2),w*.15)),c=document.createElement('canvas');c.width=w;c.height=h+bar;
  const g=c.getContext('2d'),pad=Math.round(bar*.22),f1=Math.round(bar*.25),f2=Math.round(bar*.15),out=S.scr==='out'&&S.peek==null;
  g.fillStyle='#fffaf5';g.fillRect(0,0,w,h+bar);g.drawImage(img,0,0);
  const d=new Date(),wn=WX.find(x=>x[0]===S.weather)[1],place=out?`${S.live&&S.loc?S.loc.n+' · ':''}${S.temp}℃ ${wn}`:'우리 집 옷장',date=`${d.getFullYear()}.${two(d.getMonth()+1)}.${two(d.getDate())}`;
  g.textAlign='right';g.fillStyle='#536271';g.font=`${f2}px 'Gowun Dodum', sans-serif`;g.fillText(place,w-pad,h+bar*.42);g.fillText(date+' · 오늘 뭐 입지?',w-pad,h+bar*.72);
  const rw=Math.max(g.measureText(place).width,g.measureText(date+' · 오늘 뭐 입지?').width)+pad*2;
  g.textAlign='left';g.fillStyle='#1f2a35';g.font=`${f1}px Jua, sans-serif`;
  g.fillText(list.map(p=>(p.name||'나')+(mentOf(p,out)?` “${mentOf(p,out)}”`:'')).join(' · '),pad,h+bar*.44,w-rw-pad);
  g.fillStyle='#536271';g.font=`${f2}px 'Gowun Dodum', sans-serif`;
  const l2=list.length>1?(out?list.map(p=>`${p.name||'나'} ${feelOf(p)}`).join('   '):''):(out?feelOf(list[0])&&feelOf(list[0])+' · ':'')+names(fitOf(list[0]));
  g.fillText(l2,pad,h+bar*.74,w-rw-pad);
  return c;
}
function dataBlob(u){const b=atob(u.split(',')[1]),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new Blob([a],{type:'image/png'})}
/* 촬영 화면: 포즈 3개를 작은 화면으로 보여 주고, 고른 포즈를 크게. 비·구름 같은 풍경은 계속 움직이고 저장·공유를 누른 순간이 사진이 됨 */
const POSES=[['PoseV','브이'],['PoseHip','허리에 손'],['PoseHeart','하트'],['PoseCheek','꽃받침'],['PoseCheer','만세'],['PoseThink','생각 중']];
let ses=null;  // {peek,list,set:[포즈],sel,big,ctx}
const say=t=>{$('#shotT').textContent=t};
function frame(src,pose){  // 3D 화면이 포즈별로 한 장 그릴 때마다 불림
  if(!ses)return;
  if(pose==null||pose===ses.set[ses.sel][0]){
    if(!ses.big||ses.sw!==src.width||ses.sh!==src.height){ses.sw=src.width;ses.sh=src.height;ses.big=card(src,ses.list);ses.big.setAttribute('role','img');ses.big.setAttribute('aria-label','고른 포즈 미리보기');ses.ctx=ses.big.getContext('2d');$('#shotB').replaceChildren(ses.big)}
    else ses.ctx.drawImage(src,0,0)}
  const i=ses.set.findIndex(p=>p[0]===pose),c=i>=0&&$('#shotP').querySelectorAll('canvas')[i];if(!c)return;
  const one=ses.list.length<2,w=Math.min(src.width,src.height*(one?.72:1.1)),h=Math.min(src.height,w/.9);c.getContext('2d').drawImage(src,(src.width-w)/2,(src.height-h)*.45,w,h,0,0,c.width,c.height)}
function pick(i){ses.sel=i;say('');$('#shotP').querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',j===i));RT.G3.photoSet(ses.set.map(p=>p[0]),i)}
function deal(first){  // 처음엔 브이·허리·하트, 다시찍기는 다른 3가지
  const old=ses.set||[];let L=POSES.slice(0,3);
  if(!first){const mix=a=>a.map(x=>[Math.random(),x]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);L=[...mix(POSES.filter(p=>!old.includes(p))),...mix(old)].slice(0,3)}
  ses.set=L;$('#shotP').innerHTML=L.map(([,n],i)=>`<button type="button" data-i="${i}" aria-pressed="false"><canvas width="270" height="300" aria-hidden="true"></canvas>${n}</button>`).join('');pick(0)}
export function photo(peek){
  if(!RT.ready||!RT.G3.photoStart){toast('3D 화면이 준비되면 다시 눌러 주세요.');return}
  if(RT.blState==='loading'){toast('캐릭터를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.');return}
  if(peek!=null){S.peek=peek;RT.G3.buildChar()}
  ses={peek,list:shown()};RT.G3.photoStart(frame);$('#shotP').hidden=RT.blState!=='ok';deal(true);
  const dg=$('#shotD');if(!dg.open)dg.showModal();
}
/* 지금 보이는 큰 미리보기를 사진 파일로 */
function snap(){
  if(!ses||!ses.big)return null;
  const url=ses.big.toDataURL('image/png'),d=new Date();
  return{url,blob:dataBlob(url),fname:`오늘뭐입지_${ses.list.map(p=>p.name||'나').join('-')}_${d.getFullYear()}${two(d.getMonth()+1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.png`.replace(/[\\/:*?"<>|\s]+/g,'_')}}
/* claude.ai 화면 안에서는 일반 다운로드가 막혀 있어서 claude 저장 기능을 써요 (GitHub Pages·내 컴퓨터에서는 없음) */
let DL=null;if(window.claude&&claude.use)claude.use('downloads').then(d=>{DL=d}).catch(()=>{});
const iOS=/iP(hone|ad|od)/.test(navigator.userAgent)||/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1;
const fileOf=p=>new File([p.blob],p.fname,{type:'image/png'}),canShare=f=>!!(navigator.canShare&&navigator.canShare({files:[f]}));
async function saveShot(){
  const p=snap();if(!p)return;const f=fileOf(p);
  if(DL){try{await DL.save({filename:p.fname,data:p.blob});say('저장했어요.');return}catch(e){}}
  // iPhone·iPad 는 공유 메뉴의 "이미지 저장"으로만 사진 앱에 들어감
  if(iOS){if(canShare(f)){say('메뉴에서 "이미지 저장"을 고르면 사진 앱에 들어가요.');try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}}
    say('이 브라우저에서는 바로 저장할 수 없어요. Safari 에서 열어 다시 눌러 주세요.');return}
  if(!matchMedia('(pointer:coarse)').matches&&window.showSaveFilePicker){
    try{const h=await showSaveFilePicker({suggestedName:p.fname,types:[{description:'PNG 사진',accept:{'image/png':['.png']}}]});const w=await h.createWritable();await w.write(p.blob);await w.close();say(`저장했어요: ${h.name}`);return}
    catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=p.url;a.download=p.fname;a.click();say('다운로드 폴더에 저장했어요.');
}
async function shareShot(){
  const p=snap();if(!p)return;const f=fileOf(p);
  if(canShare(f)){try{await navigator.share({files:[f],title:'오늘 뭐 입지?'});say('공유했어요.');return}catch(e){if(e.name==='AbortError')return}}
  // 공유 메뉴가 없는 브라우저: 사진을 복사해서 붙여 넣게
  try{await navigator.clipboard.write([new ClipboardItem({'image/png':p.blob})]);say('이 브라우저에는 공유 메뉴가 없어서 사진을 복사했어요. 메신저에 붙여 넣어 주세요.')}
  catch(e){say('이 브라우저에서는 바로 공유할 수 없어요. 저장한 뒤 보내 주세요.')}
}
$('#shotS').onclick=saveShot;$('#shotG').onclick=shareShot;
$('#shotR').onclick=()=>deal(false);
$('#shotP').onclick=e=>{const b=e.target.closest('button');if(b)pick(+b.dataset.i)};
$('#shotX').onclick=()=>$('#shotD').close();
$('#shotD').addEventListener('close',()=>{const pk=ses&&ses.peek;ses=null;RT.G3.photoEnd();if(pk!=null){S.peek=null;RT.G3.buildChar()}$('#shotB').replaceChildren();$('#shotP').innerHTML='';say('')});
$('#snap3d').onclick=()=>photo();
