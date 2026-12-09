// 도시 검색과 실시간 날씨(Open-Meteo)
import {$} from './util.js';
import {CITIES,WXN} from './data.js';
import {S,band,fitsOf,recFit} from './state.js';
import {set} from './ui.js';
import {refresh} from './scene.js';

/* ---------- live weather (Open-Meteo) ---------- */
let busy=false,lastErr='';
export const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
async function getJSON(u){const r=await fetch(u);if(!r.ok)throw new Error('http '+r.status);return r.json()}
function wxKey(w){const c=w.code;
  if([71,73,75,77,85,86].includes(c))return'snow';
  if([65,67,82,95,96,99].includes(c)||w.pr>=7)return'storm';
  if((c>=51&&c<=67)||(c>=80&&c<=82))return'rain';
  if(w.wind>=30)return'wind';
  if((w.pm10??0)>80||(w.pm25??0)>35)return'dust';
  return c>=2?'cloud':'sun'}
function seasonOf(lat,month,t){
  if(Math.abs(lat)<23.5)return t>=20?'summer':'spring';
  let m=lat<0?((month+5)%12)+1:month;
  return m>=3&&m<=5?'spring':m>=6&&m<=8?'summer':m>=9&&m<=11?'fall':'winter'}
function applyLive(dress){const w=S.wx,feel=Math.round(w.feel),temp=Math.max(-10,Math.min(35,feel)),weather=wxKey(w);
  if(dress){const L=fitsOf(band(temp)).length,h=[...S.loc.n].reduce((a,c)=>a+c.charCodeAt(0),0);S.alt=h%L;S.me.wear=Object.fromEntries(recFit(temp,weather,S.me.style,S.alt));S.sel=null;S.dressed=S.loc.n}  // 도시를 고르면 그 날씨의 추천 코디로 갈아입음
  set({temp,weather,season:seasonOf(S.loc.lat,+w.time.slice(5,7),w.t),live:true},true)}
export async function loadWeather(loc,quiet){
  S.loc=loc;lastErr='';busy=!quiet;renderLoc();
  try{
    const q=`latitude=${loc.lat}&longitude=${loc.lon}&timezone=auto`;
    const [f,a]=await Promise.all([getJSON(`https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation`),getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm10,pm2_5`).catch(()=>null)]);
    const c=f.current;
    S.wx={t:c.temperature_2m,feel:c.apparent_temperature,code:c.weather_code,wind:c.wind_speed_10m,pr:c.precipitation||0,pm10:a&&a.current?a.current.pm10:null,pm25:a&&a.current?a.current.pm2_5:null,time:String(c.time)};
    busy=false;applyLive(!quiet);
  }catch(e){busy=false;S.live=false;S.wx=null;lastErr=(e instanceof TypeError)?'blocked':'fail';refresh(false)}
}
export function renderLoc(){
  const m=$('#mode');m.textContent=S.live?'실시간':'직접 고르기';m.classList.toggle('on',!!S.live);
  const box=$('#info');box.replaceChildren();
  if(busy){box.textContent=(S.loc?S.loc.n+' ':'')+'날씨를 불러오는 중…';return}
  if(lastErr){box.append(el('span','warn',lastErr==='blocked'?'날씨 서버에 연결할 수 없어요. claude.ai 화면 안에서는 보안 정책 때문에 외부 날씨를 불러올 수 없어요. 내 컴퓨터에서 이 페이지 파일을 브라우저로 열면 실시간 날씨가 나와요. 지금은 직접 고른 기온·날씨로 보여 줘요.':'날씨를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'));return}
  if(S.live&&S.wx){const w=S.wx,pm=w.pm10!=null?` · 미세먼지 PM10 ${Math.round(w.pm10)}, PM2.5 ${Math.round(w.pm25)}㎍/㎥`:'';
    box.append(el('b',null,S.loc.n+(S.loc.sub?' · '+S.loc.sub:'')),el('br'),
      document.createTextNode(`현지 ${w.time.slice(11,16)} 기준 · 기온 ${w.t.toFixed(1)}℃ · 체감 ${Math.round(w.feel)}℃ · ${WXN[wxKey(w)]} · 바람 ${Math.round(w.wind)}km/h${pm}`),
      el('br'),el('small',null,(S.dressed===S.loc.n?`${S.loc.n} 날씨에 맞는 추천 코디로 갈아입었어요. `:'')+'30분마다 날씨를 새로 불러와요.'));
    if(w.feel<-10||w.feel>35)box.append(el('br'),el('small',null,'체감 온도가 표의 범위를 넘어서 가장 가까운 구간으로 입혔어요.'));return}
  if(!S.loc){box.textContent='도시를 고르면 그곳의 지금 날씨로 나가 봐요. 고르지 않으면 아래에서 고른 기온·날씨로 보여 줘요.';return}
  if(S.loc&&!S.live){box.append(document.createTextNode(`직접 고른 기온·날씨로 보고 있어요.`));const b=el('button','btn','다시 '+S.loc.n+' 날씨로');b.type='button';b.onclick=()=>loadWeather(S.loc);box.append(el('br'),b)}
}
$('#quick').innerHTML=CITIES.map((c,i)=>`<button type="button" class="chip" data-i="${i}">${c[0]}</button>`).join('')+'<button type="button" class="chip" id="geo">현재 위치</button>';
$('#quick').onclick=e=>{const b=e.target.closest('button');if(!b)return;$('#res').replaceChildren();
  if(b.id==='geo'){if(!navigator.geolocation){lastErr='fail';renderLoc();return}busy=true;renderLoc();
    navigator.geolocation.getCurrentPosition(p=>loadWeather({n:'현재 위치',sub:'',lat:+p.coords.latitude.toFixed(3),lon:+p.coords.longitude.toFixed(3)}),()=>{busy=false;const box=$('#info');box.replaceChildren(el('span','warn','위치 권한을 받을 수 없어요. 도시 이름으로 찾아 주세요.'))});return}
  const c=CITIES[+b.dataset.i];loadWeather({n:c[0],sub:c[1],lat:c[2],lon:c[3]})};
$('#locF').onsubmit=async e=>{e.preventDefault();const q=$('#locQ').value.trim(),ul=$('#res');if(!q)return;ul.replaceChildren(el('li',null,'찾는 중…'));
  try{const d=await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=ko&format=json`);
    const rs=(d.results||[]).map(r=>({r,s:(r.population||0)+(/^PPLC/.test(r.feature_code||'')?1e9:/^PPLA/.test(r.feature_code||'')?1e8:/^PPL/.test(r.feature_code||'')?0:-1e9)})).sort((a,b)=>b.s-a.s).slice(0,6).map(x=>x.r);
    ul.replaceChildren();if(!rs.length){ul.append(el('li',null,'찾는 곳이 없어요. 다른 이름(영어 이름도 돼요)으로 찾아보세요.'));return}
    rs.forEach(r=>{const li=el('li'),b=el('button',null,r.name);b.type='button';b.append(el('small',null,[r.admin1,r.country].filter(Boolean).join(', ')));b.onclick=()=>{ul.replaceChildren();$('#locQ').value='';loadWeather({n:r.name,sub:r.country||'',lat:r.latitude,lon:r.longitude})};li.append(b);ul.append(li)});
  }catch(err){ul.replaceChildren(el('li','warn',err instanceof TypeError?'claude.ai 화면 안에서는 도시를 찾을 수 없어요. 내 컴퓨터에서 파일로 열어 주세요.':'찾지 못했어요. 잠시 뒤 다시 시도해 주세요.'))}};
setInterval(()=>{if(S.live&&S.loc&&!document.hidden)loadWeather(S.loc,true)},30*60*1000);
