// 공통 도우미 (DOM 선택, 복사, HTML 이스케이프)


export const $=s=>document.querySelector(s);
export const clone=o=>JSON.parse(JSON.stringify(o));
export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* 직접 쓰는 글: 이모지도 한 글자로 셈. 멘트 10글자, 기분 말풍선은 10글자 미만 */
export const MENT=10,FEEL=9;
const seg=window.Intl&&Intl.Segmenter?new Intl.Segmenter('ko',{granularity:'grapheme'}):null;
export const chars=s=>seg?[...seg.segment(s)].map(x=>x.segment):[...s];
export const cutMent=(s,n=MENT)=>chars(String(s||'').replace(/\s+/g,' ')).slice(0,n).join('');
