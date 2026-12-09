// 저장 상태, 추천 코디 계산, 옷 따뜻함·기분 판단
import {BANDS,IT,ORDER,WARM} from './data.js';

// 여러 파일이 같이 바꾸는 실행 중 값 (ES 모듈은 import 한 변수에 다시 대입할 수 없어서 객체로 묶음)
export const RT={blState:'loading',P:null,sig:'',ready:false,G3:null,walkIn:false};
/* ---------- state ---------- */
export const S={temp:15,season:'spring',weather:'sun',loc:null,live:false,wx:null,
  me:{name:'',age:'adult',style:'f',skin:0,hair:0,wear:null,colors:{}},
  saved:[],cmp:[],tab:'top',scr:'home',group:null,sel:null,alt:0};
export const KEY='ootd3d-v2',MAXSAVE=3;
try{const v=JSON.parse(localStorage.getItem(KEY)||'null');
  if(v){for(const k of ['temp','season','weather','loc','live','me','saved','cmp','tab'])if(v[k]!=null)S[k]=v[k]}
  else{const o=JSON.parse(localStorage.getItem('ootd3d-v1')||'{}');for(const k of ['temp','season','weather','loc','live'])if(o[k]!=null)S[k]=o[k];for(const k of ['age','style','skin','hair','colors'])if(o[k]!=null)S.me[k]=o[k]}
}catch(e){}
const okP=p=>p&&typeof p==='object'&&p.wear&&typeof p.wear==='object';
const fixP=p=>{p.style='f';p.name=String(p.name||'').slice(0,12);p.colors=p.colors||{};for(const [s,k] of Object.entries(p.wear))if(!IT[k]||IT[k].s!==s)delete p.wear[s];return p};
if(S.me)S.me.style='f';
S.saved=(Array.isArray(S.saved)?S.saved:[]).slice(0,MAXSAVE).map(p=>okP(p)?fixP(p):null);while(S.saved.length<MAXSAVE)S.saved.push(null);
S.cmp=(Array.isArray(S.cmp)?S.cmp:[]).filter(i=>i>=0&&i<MAXSAVE&&S.saved[i]);
export const save=()=>{try{const {temp,season,weather,loc,live,me,saved,cmp,tab}=S;localStorage.setItem(KEY,JSON.stringify({temp,season,weather,loc,live,me,saved,cmp,tab}))}catch(e){}};
export const band=t=>BANDS.find(b=>t>=b.min);

export const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;

export function styleList(list,t,style){
  const pants=style!=='f',warm=t>=26;
  return list.flatMap(k=>{if(pants){if(k==='blouse')return['tee'];if(k==='leggings')return[];if(k==='dress')return['tee',warm?'shorts':'pants'];if(k==='skirt')return[warm?'shorts':'pants']}return[k]});
}
/* 날씨에 맞는 추천 코디 */
export const fitsOf=b=>[b.A,b.B,b.C,b.D,b.E].filter(Boolean);
const LIGHT_OUT=['jacket','windbreaker','hoodzip','leather','shorttrench','cardigan'];
export function recFit(t=S.temp,w=S.weather,style=S.me.style,alt=S.alt){
  const b=band(t),m=new Map(),g=s=>m.get(s);
  styleList(fitsOf(b)[(alt||0)%fitsOf(b).length],t,style).forEach(k=>m.set(IT[k].s,k));
  if(w==='rain'||w==='storm'){m.set('shoes','rainboots');m.set('held','umbrella');m.delete('eyes');if(g('hat')!=='beanie')m.delete('hat');
    // 비 오는 날 겉옷: 더우면 얇은 바람막이, 선선하면 자켓·후드집업, 쌀쌀하면 짧은 트렌치·레더, 폭우면 레인코트
    const o=g('outer'),k=(alt||0)%2;
    if(w==='storm'&&t>=9)m.set('outer','raincoat');
    else if(t>=23){if(t<28)m.set('outer','windbreaker')}
    else if(t>=17){if(!o&&g('mid')!=='cardigan')m.set('outer',k?'jacket':'windbreaker')}
    else if(t>=12){if(!o&&!g('mid'))m.set('outer',k?'hoodzip':'jacket')}
    else if(t>=9){if(!o||!LIGHT_OUT.includes(o)&&o!=='trench')m.set('outer',k?'leather':'shorttrench')}}
  if(w==='sun'&&t>=28&&!g('held'))m.set('held','parasol');
  if(w==='wind'){const o=g('outer');if(t>=9&&t<23&&(!o||o==='jacket'||o==='trench'))m.set('outer','windbreaker');if(g('hat')==='bucket'||g('hat')==='cap')m.delete('hat');if(t<9){m.set('neck','scarf');if(!g('hat'))m.set('ear','earmuff')}}
  if(w==='snow'){if(g('shoes')!=='ugg')m.set('shoes','boots');m.set('hands','gloves');m.set('neck','scarf');if(!g('ear'))m.set('hat','beanie');m.delete('eyes');m.set('socks',t<5?'thicksocks':(g('socks')||'socks'))}
  if(w==='cloud')m.delete('eyes');
  if(w==='dust')m.set('mouth','mask');
  if(g('outer')==='raincoat')m.delete('hat');
  if(g('top')==='dress')m.delete('bottom');
  m.delete('socks');  // 양말은 꼭 추천하지 않음
  return m;
}
export const fitOf=p=>new Map(ORDER.filter(s=>p.wear&&p.wear[s]).map(s=>[s,p.wear[s]]));
if(!okP(S.me))S.me={name:'',age:'adult',style:'f',skin:0,hair:0,wear:null,colors:{}};
if(!S.me.wear)S.me.wear=Object.fromEntries(recFit(S.temp,S.weather,S.me.style,0));
fixP(S.me);RT.P=S.me;
export const col=(k,p=RT.P)=>(p&&p.colors&&p.colors[k])||IT[k].c;

/* 옷의 따뜻함(대략) → 기분 */
const warmth=f=>Math.round([...f.values()].reduce((a,k)=>a+(WARM[k]||0),0)*2)/2;
export function moodOf(f,style){
  const need=warmth(recFit(S.temp,S.weather,style,0)),have=warmth(f),tol=Math.max(3,need*.3),w=S.weather;
  let k='good';
  if((w==='rain'||w==='storm')&&!f.has('held')&&f.get('outer')!=='raincoat')k='wet';
  else if(have<need-tol&&S.temp<23)k='cold';else if(have>need+tol&&S.temp>-5)k='hot';  // 더운 날 얇게 입었다고 춥다고 하지 않음
  else if(w==='dust'&&!f.has('mouth'))k='dust';
  return{k,have,lo:Math.max(0,Math.round(need-tol)),hi:Math.round(need+tol)};
}
export const shown=()=>S.peek!=null&&S.saved[S.peek]?[S.saved[S.peek]]:S.scr==='out'&&S.group?S.group.map(i=>S.saved[i]).filter(Boolean):[S.me];
