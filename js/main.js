// 시작점: 화면을 그리고 3D 를 켬
import {$} from './util.js';
import {refresh,start3D} from './scene.js';

refresh(false);
if(window.THREE)start3D();else $('#load').textContent='3D를 불러오지 못했어요. 새로고침해 주세요.';
