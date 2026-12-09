// 사진 카드 만들기와 저장/공유
import {$} from './util.js';
import {MOOD,WX} from './data.js';
import {RT,S,fitOf,moodOf,shown} from './state.js';
import {names} from './ui.js';

/* ---------- 사진 저장: 컴퓨터는 폴더 골라 저장, 폰은 공유 메뉴로 갤러리에 ---------- */
let toastT=0;const toast=t=>{$('#toast').textContent=t;clearTimeout(toastT);toastT=setTimeout(()=>$('#toast').textContent='',4500)};
const two=n=>String(n).padStart(2,'0');
function card(img,list){
  const w=img.width,h=img.height,bar=Math.round(Math.max(150,w*.15)),c=document.createElement('canvas');c.width=w;c.height=h+bar;
  const g=c.getContext('2d'),pad=Math.round(bar*.22),f1=Math.round(bar*.25),f2=Math.round(bar*.15),out=S.scr==='out'&&S.peek==null;
  g.fillStyle='#fffaf5';g.fillRect(0,0,w,h+bar);g.drawImage(img,0,0);
  const d=new Date(),wn=WX.find(x=>x[0]===S.weather)[1],place=out?`${S.live&&S.loc?S.loc.n+' · ':''}${S.temp}℃ ${wn}`:'우리 집 옷장',date=`${d.getFullYear()}.${two(d.getMonth()+1)}.${two(d.getDate())}`;
  g.textAlign='right';g.fillStyle='#536271';g.font=`${f2}px 'Gowun Dodum', sans-serif`;g.fillText(place,w-pad,h+bar*.42);g.fillText(date+' · 오늘 뭐 입지?',w-pad,h+bar*.72);
  const rw=Math.max(g.measureText(place).width,g.measureText(date+' · 오늘 뭐 입지?').width)+pad*2;
  g.textAlign='left';g.fillStyle='#1f2a35';g.font=`${f1}px Jua, sans-serif`;
  g.fillText(list.map(p=>p.name||'나').join(' · '),pad,h+bar*.44,w-rw-pad);
  g.fillStyle='#536271';g.font=`${f2}px 'Gowun Dodum', sans-serif`;
  const l2=list.length>1?(out?list.map(p=>`${p.name||'나'} ${MOOD[moodOf(fitOf(p),p.style).k][0]}`).join('   '):''):(out?MOOD[moodOf(fitOf(list[0]),list[0].style).k][0]+' · ':'')+names(fitOf(list[0]));
  g.fillText(l2,pad,h+bar*.74,w-rw-pad);
  return c;
}
function dataBlob(u){const b=atob(u.split(',')[1]),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new Blob([a],{type:'image/png'})}
/* 클릭한 그 순간 안에서 캡처·저장을 시작해야 공유/저장 창이 막히지 않아요 (그래서 전부 동기로 만듦) */
export function photo(peek){
  if(!RT.ready||!RT.G3.shot){toast('3D 화면이 준비되면 다시 눌러 주세요.');return}
  if(peek!=null){S.peek=peek;RT.G3.buildChar()}
  const list=shown(),c=card(RT.G3.shot(),list);
  if(peek!=null){S.peek=null;RT.G3.buildChar()}
  const url=c.toDataURL('image/png'),d=new Date();
  const fname=`오늘뭐입지_${list.map(p=>p.name||'나').join('-')}_${d.getFullYear()}${two(d.getMonth()+1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.png`.replace(/[\\/:*?"<>|\s]+/g,'_');
  saveImage(dataBlob(url),fname,url);
}
/* claude.ai 화면 안에서는 일반 다운로드가 막혀 있어서 claude 저장 기능을 써요 (GitHub Pages·내 컴퓨터에서는 없음) */
let DL=null;if(window.claude&&claude.use)claude.use('downloads').then(d=>{DL=d}).catch(()=>{});
async function saveImage(blob,fname,url){
  const mobile=matchMedia('(pointer:coarse)').matches,file=new File([blob],fname,{type:'image/png'});
  if(DL){try{await DL.save({filename:fname,data:blob});toast('사진을 저장했어요.');return}catch(e){}}
  if(mobile&&navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file]});toast('사진을 보냈어요. 공유 메뉴에서 "이미지 저장"을 고르면 갤러리에 들어가요.');return}
    catch(e){if(e.name==='AbortError')return}}
  if(!mobile&&window.showSaveFilePicker){
    try{const h=await showSaveFilePicker({suggestedName:fname,types:[{description:'PNG 사진',accept:{'image/png':['.png']}}]});const w=await h.createWritable();await w.write(blob);await w.close();toast(`사진을 저장했어요: ${h.name}`);return}
    catch(e){if(e.name==='AbortError')return}}
  const a=$('#shotA');a.href=url;a.download=fname;$('#shotI').src=url;
  if(!mobile){a.click();$('#shotT').textContent='다운로드 폴더에 저장했어요. 저장할 폴더를 매번 고르려면 브라우저 설정에서 "다운로드 전에 저장 위치 묻기"를 켜 주세요. 사진에서 오른쪽 클릭으로 저장해도 돼요.'}
  else $('#shotT').textContent='사진을 길게 누르고 "사진 앱에 저장" 또는 "이미지 저장"을 고르면 갤러리에 들어가요.';
  const dg=$('#shotD');if(dg.showModal&&!dg.open)dg.showModal();
}
$('#shotX').onclick=()=>$('#shotD').close();
$('#snap3d').onclick=()=>photo();
