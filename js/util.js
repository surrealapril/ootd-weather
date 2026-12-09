// 공통 도우미 (DOM 선택, 복사, HTML 이스케이프)


export const $=s=>document.querySelector(s);
export const clone=o=>JSON.parse(JSON.stringify(o));
export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
