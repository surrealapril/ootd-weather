// 저장 상태, 추천 코디 계산, 옷 따뜻함·기분 판단
import {BANDS,BLUSH,FACES,FONLY,HAIR,HBANG,HLEN,HSTYLE,IT,ITEMS,MOOD,MSTYLE,ORDER,PAL,RANGE,RCOL,WARM} from './data.js';
import {FEEL,cutMent} from './util.js';

// 여러 파일이 같이 바꾸는 실행 중 값 (ES 모듈은 import 한 변수에 다시 대입할 수 없어서 객체로 묶음)
export const RT={blState:'loading',P:null,sig:'',ready:false,G3:null,walkIn:false};
/* ---------- state ---------- */
export const S={temp:15,season:'spring',weather:'sun',loc:null,live:false,wx:null,
  me:{name:'',ment:'',feel:'',age:'adult',style:'f',skin:0,hair:0,wear:null,colors:{}},
  saved:[],cmp:[],tab:'top',scr:'home',group:null,sel:null,alt:0};
export const KEY='ootd3d-v2',MAXSAVE=3;
try{const v=JSON.parse(localStorage.getItem(KEY)||'null');
  if(v){for(const k of ['temp','season','weather','loc','live','me','saved','cmp','tab'])if(v[k]!=null)S[k]=v[k]}
  else{const o=JSON.parse(localStorage.getItem('ootd3d-v1')||'{}');for(const k of ['temp','season','weather','loc','live'])if(o[k]!=null)S[k]=o[k];for(const k of ['age','style','skin','hair','colors'])if(o[k]!=null)S.me[k]=o[k]}
}catch(e){}
const okP=p=>p&&typeof p==='object'&&p.wear&&typeof p.wear==='object';
const pick1=(L,v,d)=>L.some(x=>x[0]===v)?v:d;
const fixP=p=>{p.style=p.style==='m'?'m':'f';p.age='adult';p.hst=pick1(HSTYLE,p.hst,'down');p.mst=pick1(MSTYLE,p.mst,'basic');p.face=pick1(FACES,p.face,'smile');p.hlen=pick1(HLEN,p.hlen,'mid');p.bang=pick1(HBANG,p.bang,'full');p.blush=pick1(BLUSH,p.blush,'pink');if(!HAIR[p.hair])p.hair=0;p.name=String(p.name||'').slice(0,12);p.ment=cutMent(p.ment);p.feel=cutMent(p.feel,FEEL);p.colors=p.colors||{};for(const [s,k] of Object.entries(p.wear))if(!IT[k]||IT[k].s!==s)delete p.wear[s];if(p.style==='m')manWear(p.wear);return p};
/* 남성이 입지 않는 옷은 비슷한 옷으로 바꿈 */
function manWear(w){if(w.top==='dress'){w.top='tee';w.bottom=w.bottom||'pants'}if(w.top==='blouse')w.top='shirt';if(w.bottom==='skirt')w.bottom='pants'}
export function setStyle(p,v){p.style=v;if(v==='m')manWear(p.wear)}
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
if(!okP(S.me))S.me={name:'',ment:'',feel:'',age:'adult',style:'f',skin:0,hair:0,wear:null,colors:{}};
if(!S.me.wear)S.me.wear=Object.fromEntries(recFit(S.temp,S.weather,S.me.style,0));
fixP(S.me);RT.P=S.me;
export const col=(k,p=RT.P)=>(p&&p.colors&&p.colors[k])||IT[k].c;

/* 옷의 따뜻함(대략) → 기분 */
const warmth=f=>Math.round([...f.values()].reduce((a,k)=>a+(WARM[k]||0),0)*2)/2;
export function moodOf(f,style,t=S.temp,w=S.weather){
  const need=warmth(recFit(t,w,style,0)),have=warmth(f),tol=Math.max(3,need*.3);
  let k='good';
  if((w==='rain'||w==='storm')&&!f.has('held')&&f.get('outer')!=='raincoat')k='wet';
  else if(w==='dust'&&!f.has('mouth'))k='dust';  // 마스크 없이 미세먼지: 머리 아픔 (옷차림보다 먼저)
  else if(have<need-tol&&t<23)k=t<=0||t<=8&&have<need-tol*2?'cough':'cold';  // 영하이거나 추운 날 아주 얇으면 콜록콜록
  else if(have>need+tol&&t>-5)k='hot';  // 더운 날 얇게 입었다고 춥다고 하지 않음
  return{k,have,lo:Math.max(0,Math.round(need-tol)),hi:Math.round(need+tol)};
}
export const shown=()=>S.peek!=null&&S.saved[S.peek]?[S.saved[S.peek]]:S.scr==='out'&&S.group?S.group.map(i=>S.saved[i]).filter(Boolean):[S.me];
/* 밖에서 머리 위에 뜨는 기분 말: 직접 쓴 말이 있으면 그것만. 멘트도 말풍선도 안 썼을 때만 날씨에 맞춘 고정 말 */
/* 말풍선을 쓰면 방에서 쓴 멘트 대신 말풍선만 보임 (집에 오면 멘트가 다시 보임) */
export const mentOf=(p,out)=>out&&(p.feel||'').trim()?'':(p.ment||'').trim();
export const feelOf=(p,k=moodOf(fitOf(p),p.style).k)=>(p.feel||'').trim()||((p.ment||'').trim()?'':MOOD[k][0]);
/* 랜덤 추천: 기온·날씨에 맞는 모든 옷·소품·우산과 색을 섞고, '딱 좋아요'가 나오는 조합만 씀 */
const any=a=>a[Math.floor(Math.random()*a.length)],yes=p=>Math.random()<p,UMBS=ITEMS.filter(i=>/^umb/.test(i.k)).map(i=>i.k);
const GLS=ITEMS.filter(i=>/^gl/.test(i.k)&&i.s==='eyes').map(i=>i.k);
function rollFit(t,w,style){
  const m={},ok=s=>ITEMS.filter(i=>i.s===s&&(style!=='m'||!FONLY.includes(i.k))&&RANGE[i.k]&&t>=RANGE[i.k][0]&&t<=RANGE[i.k][1]).map(i=>i.k),put=(s,p=1,no=[])=>{const L=ok(s).filter(k=>!no.includes(k));if(L.length&&yes(p))m[s]=any(L)};
  const wet=w==='rain'||w==='storm',snow=w==='snow';
  put('top');if(m.top!=='dress')put('bottom');
  put('outer',t<12?1:t<20?.7:wet?.4:.15,wet?[]:['raincoat']);if(!m.outer||yes(.15))put('mid',.6);
  if((m.bottom==='skirt'||m.top==='dress')&&t<=13)m.leg='leggings';
  if(wet)m.shoes='rainboots';else if(snow)m.shoes=any(['boots','ugg']);else put('shoes');
  if(t<=5){if(yes(.5))put('hat',.9);else put('ear',.9)}else if(!wet&&w!=='wind'&&m.outer!=='raincoat')put('hat',.45);
  put('neck',snow||w==='wind'?.9:.6);put('hands',snow?1:.6);if(w==='sun')put('eyes',.45);if(!m.eyes&&yes(.25))m.eyes=any(GLS);
  if(w==='dust')m.mouth='mask';if(yes(.4))m.bag='bag';
  if(wet)m.held=any(UMBS);else if(w==='sun'&&t>=27&&style!=='m'&&yes(.45))m.held='parasol';else if(snow&&yes(.25))m.held=any(UMBS);
  if(m.outer==='raincoat')delete m.hat;
  return m}
function rollCol(wear){const c={},big=[];  // 넓게 보이는 옷끼리는 같은 색이 겹치지 않게
  for(const s of ORDER){const k=wear[s];if(!k)continue;let L=[...new Set([IT[k].c,...(RCOL[k]||PAL.map(x=>x[0]))])];const wide=['top','mid','outer','bottom'].includes(s);
    if(wide)L=L.filter(x=>!big.includes(x));c[k]=any(L);if(wide)big.push(c[k])}
  return c}
export function randomRec(t=S.temp,w=S.weather,style=S.me.style){
  let wear=null;const last=S.rec&&JSON.stringify(S.rec.wear);
  for(let i=0;i<300&&!wear;i++){const m=rollFit(t,w,style),f=new Map(ORDER.filter(s=>m[s]).map(s=>[s,m[s]]));if(moodOf(f,style,t,w).k==='good'&&JSON.stringify(m)!==last)wear=m}
  if(!wear)wear=Object.fromEntries(recFit(t,w,style,Math.floor(Math.random()*5)));
  return S.rec={wear,colors:rollCol(wear),key:style+band(t).min+w}}
/* 지금 보여 주는 추천. 기온대나 날씨가 바뀌면 새로 뽑음 */
export const curRec=()=>S.rec&&S.rec.key===S.me.style+band(S.temp).min+S.weather?S.rec:randomRec();
export function wearRec(r){S.me.wear={...r.wear};S.me.colors={...S.me.colors,...r.colors};S.sel=null}
