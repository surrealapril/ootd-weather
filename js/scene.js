// 3D 장면(캐릭터, 집, 날씨 연출, 애니메이션)
import {$} from './util.js';
import {BLMAP,BLUSH,HAIR,IT,ORDER,SKIN,SKY} from './data.js';
import {RM,RT,S,col,feelOf,fitOf,mentOf,moodOf,save,shown} from './state.js';
import {renderUI} from './ui.js';

/* ---------- 3D ---------- */
export function refresh(world){
  RT.P=S.me;renderUI();save();
  document.documentElement.style.setProperty('--sky',S.scr==='home'?'#f6c9a8':SKY[S.weather]);
  if(!RT.ready)return;
  if(world)RT.G3.buildWorld();
  const s=JSON.stringify([shown(),S.scr,RT.blState,S.temp,S.weather]);
  if(world||s!==RT.sig){RT.sig=s;RT.G3.buildChar()}
}

export function start3D(){
  const T3=THREE,stage=$('#stage'),cv=$('#cv');
  let R;
  try{R=new T3.WebGLRenderer({canvas:cv,antialias:true})}catch(e){$('#load').textContent='이 브라우저에서는 3D를 그릴 수 없어요.';return}
  R.setPixelRatio(Math.min(devicePixelRatio||1,2));R.shadowMap.enabled=true;R.shadowMap.type=T3.PCFSoftShadowMap;
  const scene=new T3.Scene(),cam=new T3.PerspectiveCamera(35,1,.1,120);
  const hemi=new T3.HemisphereLight(0xffffff,0x8a7a6a,.85);scene.add(hemi);
  const sun=new T3.DirectionalLight(0xffffff,1);sun.position.set(4,9,6);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-7.5,right:5.5,top:7.5,bottom:-4.5,near:1,far:34});sun.shadow.bias=-.0008;sun.shadow.normalBias=.03;scene.add(sun);
  const world=new T3.Group(),sky=new T3.Group(),root=new T3.Group(),charG=new T3.Group();
  scene.add(world,sky,root);root.add(charG);
  const procG=new T3.Group();charG.add(procG);
  let refs={eyes:[]},wr={},fx=[],t=0,rotY=-.35,vel=0,pop=1,lightBase=.85;

  const cap=(r,h,s=20)=>new T3.CapsuleGeometry(r,Math.max(.01,h-2*r),8,s);
  const capL=(r,l)=>new T3.CapsuleGeometry(r,l,10,24);
  const sph=(r,w=24,h=16)=>new T3.SphereGeometry(r,w,h);
  const cyl=(a,b,h,s=20,open=false)=>new T3.CylinderGeometry(a,b,h,s,1,open);
  const tor=(R,tb,arc,s)=>new T3.TorusGeometry(R,tb,8,s||28,arc||Math.PI*2);
  const box=(x,y,z)=>new T3.BoxGeometry(x,y,z);
  const M=(c,o={})=>new T3.MeshStandardMaterial({color:c,roughness:o.r??.78,metalness:o.m??0,side:o.ds?T3.DoubleSide:T3.FrontSide,flatShading:!!o.flat,transparent:o.op!=null,opacity:o.op??1,emissive:o.e??0});
  const dk=(c,f=.82)=>'#'+new T3.Color(c).multiplyScalar(f).getHexString();
  const lt=(c,f=.5)=>'#'+new T3.Color(c).lerp(new T3.Color('#ffffff'),f).getHexString();
  const lum=c=>{const k=new T3.Color(c);return k.r*.3+k.g*.59+k.b*.11};
  const add=(par,geo,c,p,r,s)=>{const m=new T3.Mesh(geo,c&&c.isMaterial?c:M(c));if(p)m.position.set(p[0],p[1],p[2]);if(r)m.rotation.set(r[0],r[1],r[2]);if(s)m.scale.set(s[0],s[1],s[2]);m.castShadow=m.receiveShadow=true;par.add(m);return m};
  const clear=g=>{g.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)[].concat(o.material).forEach(m=>{if(m.map)m.map.dispose();m.dispose()})});while(g.children.length)g.remove(g.children[0])};
  const H2=Math.PI/2;
  const umbs=[];

  function buildProc(fit){
    clear(procG);refs={eyes:[]};
    const A=RT.P.age==='adult',st=RT.P.style,on=s=>fit.get(s);
    const d=A?{legH:1,legR:.17,legX:.19,tH:1.05,tR:st==='m'?.46:st==='f'?.41:.44,hR:.62,aL:.86,aR:.12}:{legH:.62,legR:.155,legX:.17,tH:.8,tR:.4,hR:.64,aL:.62,aR:.11};
    const hip=d.legH,top=hip+d.tH,tLen=Math.max(.02,d.tH-2*d.tR),tC=hip+d.tH/2,ycB=hip+d.tR,ycT=top-d.tR;
    const rAt=(Rr,y)=>y<ycB?Math.sqrt(Math.max(.0001,Rr*Rr-(ycB-y)**2)):y>ycT?Math.sqrt(Math.max(.0001,Rr*Rr-(y-ycT)**2)):Rr;
    const fz=(o,y)=>rAt(d.tR+o,y)+.006;
    const skin=SKIN[RT.P.skin][0],hc=HAIR[RT.P.hair][0];
    const outer=on('outer'),pad=outer==='shortpad'||outer==='longpad';
    const off=pad?.14:outer?.1:on('mid')?.07:on('top')?.035:0;
    const T=new T3.Group();T.scale.z=.85;procG.add(T);
    add(T,cap(d.tR,d.tH),skin,[0,tC,0]);
    const shoes=on('shoes');
    const legs=[-1,1].map(sx=>{const g=new T3.Group();g.position.x=sx*d.legX;procG.add(g);add(g,cap(d.legR,hip),skin,[0,hip/2+.06,0]);add(g,cap(.11,.34),skin,[0,.08,.07],[H2,0,0],[1,1,.6]);return g});
    const sh=hip+d.tH*.8,ax=d.tR*.88,spread=.3+off*.9,umb=/^umb/.test(on('held')||'');
    const arms=[-1,1].map(sx=>{const g=new T3.Group();g.position.set(sx*ax,sh,0);g.rotation.z=sx*spread;if(umb&&sx<0)g.rotation.set(-1,0,-.22);procG.add(g);add(g,cap(d.aR,d.aL),skin,[0,-d.aL/2+.02,0]);add(g,sph(d.aR*1.3,14,10),skin,[0,-d.aL+.04,0]);return g});
    // head
    const hR=d.hR,H=new T3.Group();H.position.y=top+hR*.7;procG.add(H);refs.head=H;
    add(H,sph(hR,32,24),skin);
    [-1,1].forEach(sx=>{
      add(H,sph(hR*.19,12,8),skin,[sx*hR*.97,-.06*hR,0]);
      const e=add(H,sph(hR*.13,16,12),'#2b2220',[sx*.33*hR,-.1*hR,.96*hR],null,[1,1.3,.7]);refs.eyes.push(e);
      {const er=hR*.13;add(e,sph(er*.36,8,6),M('#ffffff',{e:0x666666}),[er*.3,er*.38,er*.8])}
      add(H,sph(hR*.13,14,10),'#ff9aa2',[sx*.55*hR,-.29*hR,.77*hR],[0,sx*.6,0],[1,.6,.35]);
    });
    add(H,tor(hR*.085,hR*.022,Math.PI,12),'#a0463c',[0,-.27*hR,.958*hR],[-.25,0,Math.PI]);
    // hair
    const HG=new T3.Group();H.add(HG);refs.hair=HG;const hm=M(hc,{r:.6});
    add(HG,new T3.SphereGeometry(hR*1.06,32,16,0,Math.PI*2,0,Math.PI*.56),hm,null,[-.5,0,0]);
    [-.32,0,.32].forEach(x=>add(HG,sph(hR*.22,14,10),hm,[x*hR,.44*hR,.82*hR],[0,0,-x],[1.25,.65,.55]));
    if(st==='f'&&A){add(HG,cap(hR*.6,hR*1.6),hm,[0,-.45*hR,-.42*hR],null,[1.2,1,.6]);[-1,1].forEach(sx=>add(HG,cap(hR*.17,hR*1.05),hm,[sx*.9*hR,-.42*hR,.05],[0,0,sx*.08]))}
    else if(st==='f'){[-1,1].forEach(sx=>{add(HG,sph(hR*.3,16,12),hm,[sx*1.08*hR,-.05*hR,-.25*hR]);add(HG,tor(hR*.12,hR*.04),'#ff6b81',[sx*.9*hR,.02*hR,-.22*hR],[0,H2,0])})}
    else if(st==='m'){add(HG,sph(hR*.18,12,8),hm,[.1*hR,1.02*hR,.15*hR],null,[1,.8,1])}
    else{[-1,1].forEach(sx=>add(HG,cap(hR*.28,hR*.85),hm,[sx*.82*hR,-.3*hR,-.1*hR]));add(HG,new T3.SphereGeometry(hR*1.07,24,12,Math.PI,Math.PI,Math.PI*.3,Math.PI*.42),M(hc,{r:.6,ds:true}))}
    // head items
    const hat=on('hat');
    if(hat){const k=col(hat),g=new T3.Group();H.add(g);
      if(hat==='beanie'){g.rotation.x=-.25;add(g,new T3.SphereGeometry(hR*1.12,32,16,0,Math.PI*2,0,H2),M(k,{r:.95}));add(g,tor(hR*1.1,hR*.11),dk(k,.85),[0,.02,0],[H2,0,0]);add(g,sph(hR*.2,14,10),M(lt(k,.75),{r:1}),[0,hR*1.17,0])}
      if(hat==='cap'){g.rotation.x=-.15;add(g,new T3.SphereGeometry(hR*1.08,32,16,0,Math.PI*2,0,H2),k);add(g,cyl(hR*.85,hR*.85,.035,24,false),k,[0,.1*hR,.38*hR]).geometry=new T3.CylinderGeometry(hR*.85,hR*.85,.035,24,1,false,-H2,Math.PI);add(g,sph(.05,8,6),dk(k),[0,hR*1.08,0])}
      if(hat==='bucket'){g.rotation.x=-.1;add(g,cyl(hR*.82,hR*.98,hR*.62,28),k,[0,.52*hR,0]);add(g,cyl(hR*1.5,hR*1.5,.04,32),k,[0,.24*hR,0]);add(g,tor(hR*.97,.035),'#ffffff',[0,.3*hR,0],[H2,0,0])}
    }
    if(on('ear')){const k=col('earmuff');add(H,tor(hR*1.13,.045,Math.PI,24),dk(k,.75));[-1,1].forEach(sx=>add(H,sph(hR*.26,16,12),M(k,{r:1}),[sx*1.08*hR,-.02,0],null,[.6,1,1]))}
    if(outer==='raincoat'){const g=new T3.Group();g.rotation.x=-.45;H.add(g);add(g,new T3.SphereGeometry(hR*1.16,32,16,0,Math.PI*2,0,Math.PI*.6),M(col('raincoat'),{r:1,ds:true}))}
    if(on('eyes')){const k=col('sunglass'),ln=M('#1c2330',{r:.15,m:.3});[-1,1].forEach(sx=>{add(H,cyl(hR*.19,hR*.19,.03,20),ln,[sx*.33*hR,-.1*hR,1.0*hR],[H2,0,0]);add(H,tor(hR*.19,.022,null,20),k,[sx*.33*hR,-.1*hR,1.01*hR])});add(H,box(hR*.18,.025,.025),k,[0,0,1.02*hR])}
    if(on('mouth'))add(H,new T3.SphereGeometry(hR*1.04,24,12,H2-.75,1.5,Math.PI*.55,Math.PI*.27),M(col('mask'),{ds:true,r:.9}));
    // tops
    const shell=(k,o,mo)=>add(T,capL(d.tR+o,tLen),M(col(k),mo),[0,tC,0]);
    const sl=(k,o,frac,x={})=>arms.forEach(g=>{const c=col(k),m=M(c,x.m),len=d.aL*frac;add(g,cyl(d.aR+o,d.aR+o*1.15,len,14),m,[0,-len/2+.02,0]);add(g,sph(d.aR+o,14,10),m);if(x.cuff)add(g,tor(d.aR+o*1.15,.028,null,16),dk(c,.86),[0,-len+.03,0],[H2,0,0]);if(x.puff)for(let j=1;j<4;j++)add(g,tor(d.aR+o+.004,.03,null,16),dk(c,.9),[0,-len*j/4,0],[H2,0,0])});
    const ring=(o,y,tb,c)=>add(T,tor(rAt(d.tR+o,y)+.004,tb,null,32),c,[0,y,0],[H2,0,0]);
    const btn=(o,ys,c,x=0)=>ys.forEach(y=>add(T,sph(.032,8,6),c,[x,y,fz(o,y)]));
    const hem=(k,o,toY,mo={},flare=.1,rings=false)=>{const c=col(k),y0=hip+.26,r0=rAt(d.tR+o,y0),rb=r0+flare,h=y0-toY;add(T,cyl(r0,rb,h,28,true),M(c,{...mo,ds:true}),[0,y0-h/2,0]);add(T,tor(rb,.032,null,32),dk(c,.88),[0,toY,0],[H2,0,0]);if(rings)for(let y=toY+.22;y<y0-.05;y+=.22)add(T,tor(r0+flare*(y0-y)/h+.004,.034,null,32),dk(c,.9),[0,y,0],[H2,0,0])};
    const hood=(k,o)=>add(T,sph(.3,18,12),col(k),[0,top-.04,-(rAt(d.tR+o,top-.1)*.72)],null,[1.15,.85,.75]);
    const lapel=(k,o)=>[-1,1].forEach(sx=>add(T,box(.13,.42,.03),dk(col(k),.84),[sx*.13,top-.36,fz(o,top-.36)],[-.12,0,-sx*.35]));
    const zip=(o,y1,y2,c)=>add(T,box(.028,y2-y1,.02),c,[0,(y1+y2)/2,rAt(d.tR+o,(y1+y2)/2)+.006]);
    const tk=on('top');
    if(tk){const c=col(tk),o=.035;
      if(tk==='knit')shell(tk,o,{r:1});else shell(tk,o);
      const full=tk!=='tee'&&tk!=='dress';sl(tk,.03,full?.95:.38,{cuff:full,m:tk==='knit'?{r:1}:{}});
      if(tk==='tee')add(T,sph(.075,12,8),lum(c)>.85?'#ff8a80':'#ffffff',[.1,hip+d.tH*.58,fz(o,hip+d.tH*.58)],null,[1,1,.35]);
      if(tk==='longtee')[.34,.5,.66].forEach(f=>ring(o,hip+d.tH*f,.022,lum(c)>.8?'#5c8fd6':'#ffffff'));
      if(tk==='shirt'){[-1,1].forEach(sx=>add(T,box(.2,.11,.035),lt(c,.3),[sx*.1,top-.1,fz(o,top-.1)],[-.3,0,sx*.55]));btn(o,[top-.26,top-.42,top-.58],lum(c)>.8?'#9aa7b4':'#ffffff')}
      if(tk==='sweat'){ring(o,top-.07,.035,dk(c,.86));ring(o,hip+.06,.03,dk(c,.86))}
      if(tk==='hoodie'){hood(tk,o);const y=hip+.25;add(T,box(.46,.2,.06),dk(c,.9),[0,y,fz(o,y)-.01]);[-1,1].forEach(sx=>add(T,cyl(.012,.012,.22,6),'#ffffff',[sx*.08,top-.3,fz(o,top-.3)+.01]))}
      if(tk==='knit'){add(T,cyl(.2,.24,.22,20),M(c,{r:1}),[0,top-.03,0]);[-.13,0,.13].forEach(x=>add(T,cap(.032,d.tH*.5,8),M(dk(c,.9),{r:1}),[x,tC,fz(o,tC)-.012]))}
      if(tk==='dress'){const y0=hip+.3,rt=rAt(d.tR+o,y0)+.01,h=d.legH*.6;add(T,cyl(rt,rt+.32,h,16,true),M(c,{ds:true,flat:true}),[0,y0-h/2,0]);ring(o,hip+.42,.035,'#ffffff');add(T,sph(.06,10,8),'#ffffff',[.18,hip+.42,fz(o,hip+.42)])}
    }
    const mk=on('mid');
    if(mk){const c=col(mk);
      if(mk==='cardigan'){shell(mk,.065,{r:.95});sl(mk,.05,.95,{cuff:true});add(T,box(.06,d.tH*.72,.03),dk(c,.85),[0,tC-.04,fz(.065,tC)]);btn(.07,[hip+.2,hip+.4,hip+.6,hip+.8],'#ffffff')}
      if(mk==='vest'){shell(mk,.08,{r:1});for(let y=hip+.12;y<top-.12;y+=.2)ring(.08,y,.03,dk(c,.88));zip(.08,hip+.05,top-.1,'#d0d4d9')}
    }
    if(outer){const c=col(outer);
      if(outer==='jacket'){shell(outer,.1);sl(outer,.075,.97,{cuff:true});lapel(outer,.1);btn(.1,[hip+.28,hip+.46],dk(c,.6));[-1,1].forEach(sx=>add(T,box(.2,.045,.03),dk(c,.84),[sx*.22,hip+.22,fz(.1,hip+.22)]))}
      if(outer==='windbreaker'){shell(outer,.1,{r:1});sl(outer,.075,.97,{cuff:true,m:{r:1}});zip(.1,hip,top-.05,'#ffffff');ring(.1,hip+d.tH*.62,.03,'#ffffff');hood(outer,.1)}
      if(outer==='trench'){shell(outer,.1);hem(outer,.1,d.legH*.42);sl(outer,.075,.97,{cuff:true});lapel(outer,.1);ring(.1,hip+.38,.04,dk(c,.78));add(T,box(.1,.08,.03),'#5d4037',[0,hip+.38,fz(.1,hip+.38)+.03]);[-1,1].forEach(sx=>btn(.1,[hip+.55,hip+.72],dk(c,.55),sx*.12))}
      if(outer==='coat'){shell(outer,.1,{r:.95});hem(outer,.1,d.legH*.45,{r:.95},.08);sl(outer,.075,.97,{cuff:true});ring(.1,top-.08,.05,dk(c,.85));btn(.1,[hip+.1,hip+.32,hip+.54,hip+.76],lt(c,.5))}
      if(pad){shell(outer,.14,{r:1});for(let y=hip+.1;y<top-.12;y+=.2)ring(.14,y,.035,dk(c,.88));sl(outer,.1,.97,{puff:true,cuff:true,m:{r:1}});hood(outer,.14);add(T,tor(rAt(d.tR+.14,top-.04)*.92,.085,null,24),M('#f3ece0',{r:1}),[0,top-.04,0],[H2,0,0]);
        if(outer==='longpad'){hem(outer,.14,.28,{r:1},.14,true);zip(.14,.3,top-.1,'#c8cdd3')}else zip(.14,hip-.05,top-.1,'#c8cdd3')}
      if(outer==='raincoat'){shell(outer,.1,{r:1});hem(outer,.1,d.legH*.4,{r:1},.12);sl(outer,.075,.97,{cuff:true,m:{r:1}});btn(.1,[hip+.2,hip+.42,hip+.64],'#ffffff')}
    }
    // bottoms
    const bk=on('bottom'),seat=(o,c)=>add(T,new T3.SphereGeometry(d.tR+o,24,12,0,Math.PI*2,H2,H2),c,[0,ycB,0]);
    const legShell=(o,y1,y2,c)=>legs.forEach(g=>{add(g,cyl(d.legR+o,d.legR+o*1.2,y2-y1,16),c,[0,(y1+y2)/2,0]);add(g,tor(d.legR+o*1.2,.022,null,16),dk(c,.86),[0,y1+.01,0],[H2,0,0])});
    const bootTop=shoes==='boots'?.46:shoes==='rainboots'?.56:.17;
    if(on('leg')){const c=col('leggings');seat(.02,c);legs.forEach(g=>add(g,cyl(d.legR+.014,d.legR+.014,hip-.1,14),c,[0,(hip+.12)/2+.02,0]))}
    if(bk==='pants'){const c=col(bk);seat(.04,c);legShell(.045,bootTop,hip+.02,c)}
    if(bk==='shorts'){const c=col(bk);seat(.045,c);legShell(.07,hip-hip*.38,hip+.02,c)}
    if(bk==='skirt'){const c=col(bk),y0=hip+.22,rt=rAt(d.tR+.045,y0)+.01,h=d.legH*.52;add(T,cyl(rt,rt+.3,h,14,true),M(c,{ds:true,flat:true}),[0,y0-h/2,0]);add(T,tor(rt,.03,null,28),dk(c,.85),[0,y0,0],[H2,0,0])}
    // socks & shoes
    const sk=on('socks');
    if(sk){const c=col(sk),h=sk==='thicksocks'?.28:.15;legs.forEach(g=>{add(g,cyl(d.legR+.018,d.legR+.018,h,14),M(c,{r:1}),[0,.12+h/2,0]);if(sk==='thicksocks')add(g,tor(d.legR+.02,.025,null,16),dk(c,.85),[0,.12+h-.03,0],[H2,0,0])})}
    if(shoes){const c=col(shoes);legs.forEach(g=>{
      if(shoes==='sandals'){add(g,cap(.14,.4),dk(c,.8),[0,.025,.07],[H2,0,0],[1,1,.18]);[.02,.15].forEach(z=>add(g,tor(.115,.026,Math.PI,12),c,[0,.04,z]))}
      if(shoes==='sneakers'){add(g,cap(.15,.42),'#ffffff',[0,.05,.075],[H2,0,0],[1.05,1,.33]);add(g,cap(.135,.38),c,[0,.1,.065],[H2,0,0],[1,1,.62]);add(g,box(.08,.02,.1),lum(c)>.8?'#ff8a65':'#ffffff',[0,.17,.12])}
      if(shoes==='boots'||shoes==='rainboots'){const gl=shoes==='rainboots',m=M(c,{r:1}),h=gl?.52:.42;add(g,cap(.15,.42),m,[0,.09,.075],[H2,0,0],[1,1,.6]);add(g,cyl(d.legR+.05,d.legR+.065,h,16),m,[0,.07+h/2,0]);add(g,tor(d.legR+.065,.045,null,16),gl?lt(c,.4):M('#f3ece0',{r:1}),[0,.07+h,0],[H2,0,0])}
    })}
    // neck, hands, bag
    if(on('neck')){const c=col('scarf'),y=top-.08,rs=Math.max(.3,rAt(d.tR+off,y)+.03);add(T,tor(rs,.11,null,24),M(c,{r:1}),[0,y,0],[H2,0,0]);const tl=new T3.Group();tl.position.set(.13,y-.04,rs+.06);T.add(tl);add(tl,box(.2,.5,.07),M(c,{r:1}),[0,-.25,0]);[-.32,-.42].forEach(yy=>add(tl,box(.205,.045,.075),'#ffffff',[0,yy,0]));refs.tail=tl}
    if(on('hands')){const c=col('gloves');arms.forEach(g=>{add(g,sph(d.aR*1.6,16,12),M(c,{r:.95}),[0,-d.aL+.02,0],null,[1,1.15,.85]);add(g,tor(d.aR*1.3,.04,null,16),lt(c,.5),[0,-d.aL+.2,0],[H2,0,0])})}
    if(on('bag')){const c=col('bag'),Rb=d.tR+off+.06,g1=new T3.Group(),g2=new T3.Group();g1.position.y=tC;g1.rotation.y=.7;g2.rotation.z=.75;T.add(g1);g1.add(g2);add(g2,tor(Rb,.022,null,40),dk(c,.75),null,[H2,0,0]);const bg=new T3.Group();bg.position.set(-Rb-.06,0,0);bg.rotation.z=-.75;g2.add(bg);add(bg,box(.13,.28,.34),c);add(bg,box(.14,.13,.35),dk(c,.85),[0,.08,0]);add(bg,sph(.03,8,6),'#ffd54f',[-.075,.04,0])}
    if(umb){const g=arms[0];g.updateMatrix();const hp=new T3.Vector3(0,-d.aL+.04,0).applyMatrix4(g.matrix);const len=H.position.y+hR+.45-hp.y,U=new T3.Group(),c=col(on('held')),rr=A?1.25:1.05;
      U.position.copy(hp);U.rotation.set(-Math.atan2(hp.z,len),0,-Math.atan2(-.05-hp.x,len));procG.add(U);
      add(U,cyl(.025,.025,len,8),'#6d5d4b',[0,len/2,0]);add(U,tor(.07,.022,Math.PI,10),'#6d5d4b',[.07,0,0],[0,0,Math.PI]);
      const CG=new T3.Group();CG.position.y=len;U.add(CG);for(let i=0;i<8;i++)add(CG,new T3.SphereGeometry(rr,3,6,i*Math.PI/4,Math.PI/4,0,Math.PI*.42),M(i%2?lt(c,.65):c,{ds:true,r:.45}),[0,-rr*.5,0],null,[1,.5,1]);
      add(CG,cyl(.02,.03,.18,8),'#6d5d4b',[0,.09,0]);refs.umb={x:hp.x,top:hp.y+len,r:rr}}
    pop=0;
  }

  /* ---------- Blender character (여러 명) ---------- */
  const V3=T3.Vector3,Q=T3.Quaternion;
  const bone=(I,n)=>I.bone[n]||I.bone[n.replace('.','')];
  let GL=null,insts=[],nShown=1,wide=false,procSig='';
  const BL={walk:false};
  function buildChar(){
    const list=shown(),out=S.scr==='out',n=list.length;
    if(!GL){insts.forEach(I=>{I.root.visible=false;I.bub.visible=false});procG.visible=true;RT.P=S.me;const f=fitOf(S.me),ps=JSON.stringify([S.me]);
      if(ps!==procSig){procSig=ps;buildProc(f);pop=0}procMood=out?moodOf(f,S.me.style).k:null;nShown=1;fit();RT.P=S.me;RT.walkIn=false;return}
    if(procG.children.length){clear(procG);refs={eyes:[]};procSig=''}procG.visible=false;
    while(insts.length<n)insts.push(newInst());
    wide=list.some((p,i)=>i&&p.wear.held);const gap=(n>2?1.75:1.55)+(wide?.5:0),k=n>2?.85:1;  // 우산을 들면 옆 사람과 더 떨어져 섬
    insts.forEach((I,i)=>{const p=list[i];I.root.visible=!!p;if(!p){I.bub.visible=false;I.umb&&(I.umb.visible=false);return}
      RT.P=p;I.p=p;const f=fitOf(p);I.fit=f;I.k=k;
      I.root.position.x=(i-(n-1)/2)*gap;
      const fs=JSON.stringify(p);if(fs!==I.fs){if(I.fs)I.pop=0;I.fs=fs;applyBL(I,p,f)}
      I.sc.scale.setScalar((p.style==='m'?2.24:2.15)*k);
      const md=out?moodOf(f,p.style).k:null;if(md!==I.mood){I.mood=md;I.nextHappy=t+1.2}
      if(RT.walkIn||!I.started){I.started=1;startCyc(I)}
      setBubble(I,p.name||'',mentOf(p,out),out?feelOf(p,md):'',md||'home')});
    /* 같이 서면 가장 큰 사람 머리보다 모든 우산이 위에 오게 (작은 사람 우산이 옆 사람 머리를 지나가지 않게) */
    const on=insts.slice(0,n),tall=Math.max(...on.map(I=>headTop(I)*I.sc.scale.x));on.forEach(I=>{if(I.umb)umbLen(I,tall/I.sc.scale.x)});
    RT.P=S.me;RT.walkIn=false;nShown=n;fit();
  }
  function newInst(){
    const sc=T3.SkeletonUtils?T3.SkeletonUtils.clone(GL.scene):GL.scene,I={sc,root:new T3.Group(),mesh:{},bone:{},act:{},len:{},pop:1,nextHappy:0,walkUntil:0,k:1};
    I.root.add(sc);charG.add(I.root);
    sc.traverse(o=>{if(o.isMesh){o.material=o.material.clone();I.mesh[o.name]=o;o.castShadow=o.receiveShadow=true;o.frustumCulled=false}if(o.isBone)I.bone[o.name]=o});
    I.mixer=new T3.AnimationMixer(sc);GL.animations.forEach(c=>{I.act[c.name]=I.mixer.clipAction(c);I.len[c.name]=c.duration});
    I.bub=new T3.Sprite(new T3.SpriteMaterial({depthTest:false,depthWrite:false,transparent:true}));I.bub.center.set(.5,0);I.bub.renderOrder=20;I.bub.visible=false;scene.add(I.bub);
    return I;
  }
  function setupBL(g){
    g.scene.traverse(o=>{if(o.isMesh){if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();o.material.flatShading=false;o.material.metalness=0;o.material.needsUpdate=true}});
    /* 몸은 부위별로 나뉘어 있어서, 이음매가 보이지 않게 같은 자리 정점의 법선을 맞춘다 */
    const bms=[];g.scene.traverse(o=>{if(o.isMesh&&o.name.startsWith('Body'))bms.push(o)});
    const acc=new Map(),key=(p,i)=>`${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    bms.forEach(o=>{const p=o.geometry.attributes.position,n=o.geometry.attributes.normal;for(let i=0;i<p.count;i++){const k=key(p,i),a=acc.get(k)||[0,0,0];a[0]+=n.getX(i);a[1]+=n.getY(i);a[2]+=n.getZ(i);acc.set(k,a)}});
    bms.forEach(o=>{const p=o.geometry.attributes.position,n=o.geometry.attributes.normal;for(let i=0;i<p.count;i++){const a=acc.get(key(p,i)),l=Math.hypot(a[0],a[1],a[2])||1;n.setXYZ(i,a[0]/l,a[1]/l,a[2]/l)}n.needsUpdate=true});
    if(!T3.SkeletonUtils)console.warn('SkeletonUtils 없음: 한 명만 보여요');
    GL=g;RT.blState='ok';refresh(false);
    0;
  }
  const cuts=new Map();
  function cutTop(o,n,over){
    const g0=o.userData.g0||(o.userData.g0=o.geometry);if(!over){o.geometry=g0;return}
    const k=n+over.name;
    if(!cuts.has(k)){const og=over.geometry;if(!og.boundingBox)og.computeBoundingBox();
      const y=og.boundingBox.min.y+.008,p=g0.attributes.position,a=g0.index.array,L=[],g=new T3.BufferGeometry();
      for(let i=0;i<a.length;i+=3)if(Math.max(p.getY(a[i]),p.getY(a[i+1]),p.getY(a[i+2]))<y)L.push(a[i],a[i+1],a[i+2]);
      for(const q in g0.attributes)g.setAttribute(q,g0.attributes[q]);g.setIndex(L);cuts.set(k,g)}
    o.geometry=cuts.get(k)}
  function applyBL(I,p,f){
    const show=new Map(),over=!!(f.get('outer')||f.get('mid')),
      /* 같이 입은 옷에 따라 모양을 바꿈: 부츠엔 바지를 넣어 입고, 겉옷 안의 원피스·멜빵바지는 겉옷에 맞는 모양으로 */
      parts=k=>k==='pants'&&['boots','rainboots','ugg'].includes(f.get('shoes'))?['Cloth_PantsIn','Cloth_Denim_Waist','Cloth_Denim_Stud']:k==='dress'&&over?['Cloth_Tee','Cloth_Tee_Collar','Cloth_Skirt']:k==='overalls'&&over?BLMAP.shorts:BLMAP[k]||[],
      put=k=>{const c=col(k,p);parts(k).forEach(n=>show.set(n,n.endsWith('_Sole')||n.endsWith('_Band')?'#ffffff':n.endsWith('_Lens')?'#1c2330':n.endsWith('_Glass')?'#e6f3fb':n.endsWith('_Stitch')?(lum(c)<.25?lt(c,.3):dk(c,.72)):n.endsWith('_Strap')?dk(c,.82):n.endsWith('_Fur')?'#f3ece0':n.endsWith('_Pom')?lt(c,.75):n.endsWith('_Zip')?'#e4e4e4':n.endsWith('_Inner')?(f.get('top')?col(f.get('top'),p):'#ffffff'):n.endsWith('_Btn')?dk(c,.5):n.endsWith('_Lapel')||n.endsWith('_Waist')?dk(c,.88):n.endsWith('_Cuff')?lt(c,.3):n.endsWith('_Stud')?'#d9a85a':n.endsWith('_Belt')||n.endsWith('_Tie')?dk(c,.9):c))};
    /* 겉옷을 입으면 가디건·조끼는 안에 가려지므로 그리지 않음 */
    ORDER.forEach(s=>{const k=f.get(s);if(k&&!(s==='mid'&&f.get('outer')))put(k)});
    /* 가방 끈은 입은 겉옷 겉면을 따라가는 모양을 고름 */
    if(f.get('bag')){const o=f.get('outer'),v={jacket:'Jacket',cardigan:'Jacket',windbreaker:'Jacket',hoodzip:'Jacket',leather:'Jacket',shorttrench:'Jacket',coat:'Coat',trench:'Coat',shortpad:'ShortPad',longpad:'LongPad',raincoat:'Raincoat'}[o]||(f.get('mid')==='vest'?'Vest':f.get('mid')==='cardigan'?'Jacket':'');show.set('Cloth_Bag'+(v?'_'+v:''),col('bag',p))}
    if(show.has('Cloth_Scarf')&&f.get('outer')){show.set('Cloth_Scarf_Out',show.get('Cloth_Scarf'));show.delete('Cloth_Scarf');show.delete('Cloth_LongPad_Fur')}
    /* 머리 길이: 레인코트는 모자 안으로 넣고, 목도리를 하면 깃 위까지만. 허리 길이는 겉옷 두께에 맞는 모양을 고름 */
    const man=p.style==='m',hat=!!(f.get('hat')||f.get('ear')),hood=f.get('outer')==='raincoat',
      o_=f.get('outer'),pad=o_==='longpad'||o_==='shortpad',tuck=f.get('neck')||pad&&p.hlen!=='waist',
      len=hood?'':tuck||p.hlen==='chin'?'Hair_Bob':p.hlen==='waist'?(pad?'Hair_WaistPad':o_||f.get('mid')?'Hair_WaistOut':'Hair_Waist'):'Hair_Long',
      thick=f.get('neck')||pad,
      covered=f.get('hat')==='beanie'||f.get('outer')==='raincoat',skin=SKIN[p.skin][0],
      fixed={Eye_Lash:'#2b2220',Eyes:'#2b2220',Eyes_Happy:'#2b2220',Eye_Shine:'#ffffff',Mouth_Smile:'#a0463c',Mouth_Open:'#8a2f2f',Mouth_O:'#8a2f2f',Cheeks:'#'+new T3.Color(skin).lerp(new T3.Color((BLUSH.find(b=>b[0]===p.blush)||BLUSH[0])[2]),.5).getHexString(),Eyes_Wink:'#2b2220',Shine_Wink:'#ffffff',Pose_Heart:'#ff6f91',Tears:'#a8dcff',Tear_Drop:'#a8dcff',Pose_V:f.get('hands')?col(f.get('hands'),p):skin,Eyes_Squint:'#2b2220',Eyes_Pain:'#2b2220',Mouth_Wavy:'#8a2f2f',Mouth_Cough:'#8a2f2f',...Object.fromEntries(['Brow_Sad','Brow_Angry','Brow_Up','Brow_M'].map(n=>[n,dk(HAIR[p.hair][0],.8)]))};
    /* 겉옷이 완전히 덮는 몸 부위·안쪽 옷은 숨김 (튀어나오지 않게) — Blender 에서 계산한 hides 목록 */
    const bangN={full:'Hair_Bangs',half:'Hair_BangsHalf',none:'Hair_BangsNone'}[p.bang]||'Hair_Bangs',hs=new Set(),H=(...a)=>a.forEach(n=>n&&hs.add(n));
    if(man){const st=p.mst;  // 모자를 쓰면 부푼 윗머리는 숨기고 옆머리만
      if(hat||hood)H(st==='crop'?'Hair_MCrop':'Hair_MCap',!covered&&(st==='basic'||st==='wolf')&&(st==='basic'?'Hair_MBasic':'Hair_MWolf'),!hood&&!thick&&st==='wolf'&&'Hair_MWolfBack');
      else H(...{basic:['Hair_MCap','Hair_MBasic'],part:['Hair_MCap','Hair_MPart'],up:['Hair_MUp'],crop:['Hair_MCrop'],curl:['Hair_MCurl'],wolf:['Hair_MCap','Hair_MWolf',!thick&&'Hair_MWolfBack']}[st])}
    else{H('Hair_Cap',!covered&&bangN);
      // 모자·귀도리를 쓰면 위쪽 묶음은 낮은 묶음으로 바뀌고, 레인코트 모자 안에는 다 넣음
      let st=p.hst;if(hat)st={pony:'ponylow',topbun:'ponylow',side:'twin',buns:'twin',bow:'down'}[st]||st;
      if(!hood)H(...{down:[len],bow:[len,'Hair_Bow','Tie_Bow'],wave:[thick?'Hair_Bob':'Hair_Wave'],hush:['Hair_HushTop',!thick&&'Hair_HushLow'],pixie:['Hair_Pixie'],pony:['Hair_Pony','Tie_Pony'],ponylow:['Hair_PonyLow','Tie_PonyLow'],side:['Hair_Side','Tie_Side'],twin:['Hair_Twin','Tie_Twin'],braid:['Hair_Braid','Tie_Braid'],buns:['Hair_Buns','Tie_Buns'],topbun:['Hair_TopBun','Tie_TopBun'],drill:['Hair_Bob','Hair_Drill',!hat&&'Tie_Drill']}[st]);I.hst=hood?'':st}
    if(man)I.hst=hat||hood?'':p.mst;
    const hid=new Set();for(const n of show.keys()){const h=I.mesh[n]&&I.mesh[n].userData.hides;if(h)h.split(',').forEach(x=>x&&hid.add(x))}
    for(const [n,o] of Object.entries(I.mesh)){
      if(n.startsWith('Cloth_')){o.visible=show.has(n)&&!hid.has(n);if(o.visible)o.material.color.set(show.get(n))}
      else if(n.startsWith('Body')){o.visible=!hid.has(n);o.material.color.set(skin)}
      else if(n.startsWith('Hair_')){o.visible=hs.has(n);o.material.color.set(HAIR[p.hair][0])}
      else if(n.startsWith('Tie_'))o.visible=hs.has(n);
      else if(n==='Head'||n==='Head_M'){o.visible=(n==='Head_M')===man;o.material.color.set(skin)}
      else if(n==='Nose_M'){o.visible=man&&f.get('mouth')!=='mask';o.material.color.set(dk(skin,.97))}
      else if(fixed[n])o.material.color.set(fixed[n]);
    }
    /* 긴 겉옷 안에 가려지는 바지 윗부분은 그리지 않음 (크게 걸을 때 겉옷을 뚫고 나오지 않게) */
    const cut=show.has('Cloth_LongPad')?'Cloth_LongPad':show.has('Cloth_Coat')?'Cloth_Coat':show.has('Cloth_Raincoat')?'Cloth_Raincoat':'';
    for(const n of ['Cloth_Pants','Cloth_PantsIn','Cloth_Leggings','Cloth_Shorts','Cloth_Shorts_Cuff'])if(I.mesh[n])cutTop(I.mesh[n],n,cut&&I.mesh[cut]);
    I.masked=f.get('mouth')==='mask';
    /* 옷감은 모두 무광. 레더자켓만 가죽 광택 (선글라스 렌즈는 그대로) */
    const lea=f.get('outer')==='leather';
    for(const [n,o] of Object.entries(I.mesh))if(n.startsWith('Cloth_')&&!/_(Lens|Glass)$/.test(n))o.material.roughness=lea&&(n==='Cloth_Jacket'||n==='Cloth_Jacket_Lapel')?.3:1;
    I.fem=!man;
    /* 안경알은 투명하게. 마스크를 쓰면 안경을 마스크 앞으로 조금 뺌 */
    for(const [n,o] of Object.entries(I.mesh)){if(!/^Cloth_(Sun|Glass)/.test(n))continue;
      if(n.endsWith('_Glass')){const m=o.material;if(!m.transparent){m.transparent=true;m.opacity=n.includes('Rimless')?.2:.12;m.depthWrite=false;m.needsUpdate=true}o.castShadow=o.receiveShadow=false;o.renderOrder=4}
      if(!o.userData.p0)o.userData.p0=o.position.clone();o.position.copy(o.userData.p0);if(I.masked)o.position.z+=.02}
    if(I.mesh.Eye_Shine)I.mesh.Eye_Shine.material.emissive.set('#777777');
    if(I.umb){I.umb.parent.remove(I.umb);clear(I.umb);I.umb=null}
    const hk=f.get('held');
    if(IT[hk]&&IT[hk].s==='held'&&bone(I,'hand.R')){I.umb=umbrella(hk,col(hk,p));I.root.add(I.umb)}
  }
  /* 우산: 살 8개 사이가 안으로 살짝 파인 덮개. 종류마다 깊이·무늬·손잡이가 다름 */
  const GRIP=.07,UHAND=[-.345,.87,.25],TILT=.06;  // 손잡이가 손 아래로 나온 길이, 우산 쥔 손 위치(build_character.py 의 UMB_HAND), 머리 쪽으로 기울인 각도
  const UTILT=new T3.Quaternion().setFromAxisAngle(new T3.Vector3(-UHAND[2],0,UHAND[0]).normalize(),TILT);
  const TOP={beanie:1.556,bucket:1.498,cap:1.512,earmuff:1.511},HTOP={topbun:1.605,bow:1.57,buns:1.515,pony:1.52,side:1.51,drill:1.53,up:1.53,curl:1.51};  // 머리 꼭대기 높이 (모자별)
  /* 우산대 길이: 덮개의 가장 낮은 끝도 머리·모자 꼭대기보다 위에 오게 한 번만 정함 (움직일 때 높이가 바뀌지 않음) */
  const headTop=I=>{const f=I.fit;return 1.06+(I.fem?1:1.04)*(Math.max(1.475,TOP[f.get('hat')]||0,TOP[f.get('ear')]||0,HTOP[I.hst]||0,f.get('outer')==='raincoat'?1.495:0)-1.06)};
  function umbLen(I,top){const u=I.umb.userData,L=(top+.05-UHAND[1]+u.rr*Math.sin(TILT))/Math.cos(TILT)+u.h;
    u.cg.position.y=L;u.stick.scale.y=L+GRIP;u.stick.position.y=(L-GRIP)/2}
  const UMB={umbrella:{r:.55,h:.21},umbsolid:{r:.56,h:.23,grip:'#6d4c41'},umbclear:{r:.52,h:.34,clear:1,grip:'#ffffff'},umbdot:{r:.54,h:.26,dots:1,grip:'#ffffff'},umbline:{r:.57,h:.22,line:1,grip:'#37474f'},parasol:{r:.46,h:.175,lace:1,grip:'#ffffff'}};
  function umbrella(kind,c){
    const o={...UMB[kind]};o.r*=1.22;o.h*=1.1;const U=new T3.Group(),CG=new T3.Group(),len=.82,pole=o.clear||o.lace?'#f4f4f4':o.grip?'#b9c0c7':'#6d5d4b',grip=o.grip||'#6d5d4b',A=1.36;
    const stick=add(U,cyl(.012,.012,1,8),pole,[0,.5,0]);add(U,tor(.032,.014,Math.PI,12),grip,[.032,-GRIP,0],[0,0,Math.PI]);add(U,cyl(.015,.015,GRIP+.07,10),grip,[0,(.07-GRIP)/2,0]);
    CG.position.y=len;U.add(CG);
    const at=(q,a,out=0)=>{const u=(a/(Math.PI/4))%1,dip=Math.sin(Math.PI*u)*q*q,R=(o.r+out)*Math.sin(q*A)/Math.sin(A)*(1-.07*dip);return[Math.cos(a)*R,-o.h*(1-Math.cos(q*A))/(1-Math.cos(A))+o.h*.1*dip+out,Math.sin(a)*R]};
    const part=(a0,a1,q0,q1,m,out=0)=>{const N=8,K=12,v=[],ix=[];for(let i=0;i<=K;i++)for(let j=0;j<=N;j++){const e=j===N?1e-6:0;v.push(...at(q0+(q1-q0)*i/K,a0+(a1-a0)*j/N-e,out))}
      for(let i=0;i<K;i++)for(let j=0;j<N;j++){const k=i*(N+1)+j;ix.push(k,k+1,k+N+1,k+1,k+N+2,k+N+1)}
      const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();return add(CG,g,m)};
    const P4=Math.PI/4,c2=kind==='umbrella'?lt(c,.65):o.lace?lt(c,.35):c;
    for(let i=0;i<8;i++){const a=i*P4;
      if(o.clear){const m=new T3.MeshStandardMaterial({color:lt(c,.25),roughness:.15,transparent:true,opacity:.3,side:T3.DoubleSide,depthWrite:false});const k=part(a,a+P4,0,1,m);k.castShadow=k.receiveShadow=false;k.renderOrder=3;part(a,a+P4,.965,1,M(lum(c)>.95?'#dfe9f2':c,{ds:true,r:.6}),.002)}
      else part(a,a+P4,0,1,M(i%2?c2:c,{ds:true,r:.85}));
      if(o.line)part(a,a+P4,.8,.9,M(lum(c)>.85?'#37474f':'#ffffff',{ds:true,r:.85}),.003);
      if(o.dots)[[.36,.5],[.62,.26],[.62,.74],[.86,.5]].forEach(([q,u])=>{const p=new V3(...at(q,a+P4*u,.002)),n=new V3(...at(q+.03,a+P4*u)).sub(new V3(...at(q-.03,a+P4*u))).cross(new V3(-Math.sin(a+P4*u),0,Math.cos(a+P4*u)));if(n.y<0)n.negate();n.normalize();
        const d=add(CG,new T3.CircleGeometry(q<.5?.034:.042,20),M(lum(c)>.85?'#ef5350':'#ffffff',{r:.85,ds:true}));d.position.copy(p).addScaledVector(n,.004);d.quaternion.setFromUnitVectors(new V3(0,0,1),n);d.castShadow=false});
      // 우산살과 살 끝
      const pts=[];for(let k=0;k<=8;k++)pts.push(new V3(...at(.03+.97*k/8,a,o.clear?.002:-.006)));add(CG,new T3.TubeGeometry(new T3.CatmullRomCurve3(pts),12,o.clear?.0045:.004,5),o.clear?'#ffffff':'#c9ced3').castShadow=false;
      if(!o.lace)add(CG,sph(.011,8,6),o.clear?'#ffffff':'#e4e7ea',at(1,a))}
    if(o.lace)for(let i=0;i<32;i++)add(CG,sph(.03,8,6),'#ffffff',at(1,i/32*Math.PI*2+.001),null,[1,.6,1]);  // 레이스 테두리
    add(CG,cyl(.008,.014,.08,8),pole,[0,.035,0]);
    U.userData={cg:CG,stick,rr:o.r,h:o.h,rain:!o.lace};return U}
  /* 말풍선: 이름 + 내가 쓴 멘트 + 기분(밖에서만) */
  const BUBC={home:'#ffffff',good:'#e3f8e9',cold:'#dbe9ff',cough:'#dbe9ff',hot:'#ffe1d6',wet:'#e2e8ef',dust:'#f6ecd0'};
  function setBubble(I,name,ment,txt,kind){
    const key=[name,ment,txt,kind,fontsOK].join('|'),any=!!(name||ment||txt);if(I.bkey===key){I.bub.visible=any;return}I.bkey=key;
    if(!any){I.bub.visible=false;return}
    const c=document.createElement('canvas'),g=c.getContext('2d'),font=n=>`${n}px Jua, 'Gowun Dodum', sans-serif`;
    const rows=[[name,36,46,'#e8553f'],[ment,44,56,'#1f2a35'],[txt,ment?34:44,ment?46:56,ment?'#536271':'#1f2a35']].filter(q=>q[0]);
    const wide=Math.max(...rows.map(q=>{g.font=font(q[1]);return g.measureText(q[0]).width}));
    const W=Math.ceil(wide+60),H=rows.reduce((a,q)=>a+q[2],28),T=22;c.width=W;c.height=H+T;
    g.fillStyle=BUBC[kind]||'#ffffff';g.strokeStyle='rgba(31,42,53,.18)';g.lineWidth=3;
    const r=26;g.beginPath();g.moveTo(r,2);g.lineTo(W-r,2);g.quadraticCurveTo(W-2,2,W-2,r);g.lineTo(W-2,H-r);g.quadraticCurveTo(W-2,H,W-r,H);g.lineTo(W/2+16,H);g.lineTo(W/2,H+T-2);g.lineTo(W/2-16,H);g.lineTo(r,H);g.quadraticCurveTo(2,H,2,H-r);g.lineTo(2,r);g.quadraticCurveTo(2,2,r,2);g.closePath();g.fill();g.stroke();
    g.textAlign='center';g.textBaseline='middle';let y=14;
    for(const [q,n,h,cl] of rows){g.font=font(n);g.fillStyle=cl;g.fillText(q,W/2,y+h/2);y+=h}
    const tex=new T3.CanvasTexture(c);tex.anisotropy=4;
    if(I.bub.material.map)I.bub.material.map.dispose();I.bub.material.map=tex;I.bub.material.needsUpdate=true;
    const s=rows.length>2?.0038:.0044;I.bub.scale.set(c.width*s,c.height*s,1);I.bub.visible=true;
  }
  let fontsOK=0;if(document.fonts)document.fonts.ready.then(()=>{fontsOK=1;if(RT.ready)buildChar()});
  function playOnce(I,n){const a=I.act[n];if(!a)return;I.one=n;I.oneEnd=t+I.len[n]-.25;a.reset().setLoop(T3.LoopOnce,1);a.clampWhenFinished=true;switchTo(I,n)}
  function switchTo(I,n){if(I.cur===n)return;const nx=I.act[n];if(!nx)return;const pv=I.act[I.cur];if(n!==I.one)nx.setLoop(T3.LoopRepeat,Infinity);nx.reset().setEffectiveWeight(1).fadeIn(.3).play();if(pv)pv.fadeOut(.3);I.cur=n}
  /* 처음 보일 때 안녕 → 웃기 → 걷기 차례로. 집에서는 계속 반복, 밖에서는 한 번 하고 기분 표현 */
  const CYC=['Wave','Happy','Walk'];
  function startCyc(I){I.cyc=true;I.cycI=0;I.cycNext=t;I.cycLoop=S.scr!=='out';I.one=null;I.walkUntil=0}
  /* 집에서 고른 표정: [동작, 보이는 얼굴 조각]. 웃는 표정은 지금처럼 인사·웃기·걷기를 반복 */
  const FACE={blank:['Idle','eyes','Mouth_Flat'],sad:['Sad','eyes','Brow_Sad','Mouth_Sad'],cry:['Cry','Eyes_Pain','Brow_Sad','Mouth_Cry','Tears','Tear_Drop'],angry:['Angry','eyes','Brow_Angry','Mouth_Angry'],pain:['Headache','Eyes_Pain','Brow_Sad','Mouth_Wavy'],cold:['Shiver','eyes','Brow_Sad','Mouth_Teeth','Mouth_TeethRim','Mouth_TeethLine'],shock:['Shock','Eyes_Shock','Rim_Shock','Pupil_Shock','Brow_Up','Mouth_Shock']};
  const FPART=['Eyes','Eye_Shine','Eye_Lash','Eyes_Happy','Eyes_Squint','Eyes_Pain','Eyes_Wink','Shine_Wink','Eyes_Shock','Rim_Shock','Pupil_Shock','Brow_Sad','Brow_Angry','Brow_Up','Mouth_Smile','Mouth_Open','Mouth_O','Mouth_Cough','Mouth_Wavy','Mouth_Flat','Mouth_Sad','Mouth_Cry','Mouth_Angry','Mouth_Shock','Mouth_Teeth','Mouth_TeethRim','Mouth_TeethLine','Tears','Tear_Drop'];
  const faceOf=I=>!I.mood&&FACE[I.p.face]||null;  // 밖에서는 날씨 기분을 따름
  function stepCyc(I){
    if(faceOf(I)){I.one=null;I.walkUntil=0;I.cycNext=t;return}
    if(!I.cyc||I.one||I.walkUntil>t||t<I.cycNext)return;
    if(!I.cycLoop&&(I.cycI>=CYC.length||I.fit.has('held'))){I.cyc=false;I.nextHappy=t+4;return}
    const a=CYC[I.cycI%CYC.length];I.cycI++;if(a==='Wave'&&I.fit.has('held'))return;  // 오른손에 우산을 들었으면 손 흔들기는 건너뜀
    if(a==='Walk'){I.walkUntil=t+3.2;I.cycNext=t+3.2+1.4}else{playOnce(I,a);I.cycNext=I.oneEnd+.6}
  }
  const COUGH=[.1,.26,.42];  // Cough 동작에서 콜록 하는 때 (build_character.py 의 COUGHS)
  function blBase(I){const fc=faceOf(I);if(fc&&!BL.walk)return fc[0]==='Idle'&&I.fit.has('held')?'Umbrella':fc[0];if(BL.walk||I.walkUntil>t)return'Walk';const sick={cough:'Cough',dust:'Headache'}[I.mood];if(sick&&I.act[sick])return sick;if(I.fit.has('held'))return'Umbrella';const m=I.mood;return m==='cold'||m==='wet'?'Shiver':m==='hot'?'Hot':'Idle'}
  const qa=new Q(),qb=new Q(),va=new V3(),vb=new V3();
  /* 우산을 든 오른팔은 어떤 동작에서도 같은 자세로 고정 (손과 우산이 어긋나지 않게). 다음 계산 전에는 원래 값으로 돌려놓음 */
  const ARM=['upperarm.R','lowerarm.R','hand.R'],LEAN=['spine','chest','neck','head'],Q0=new Q();let armQ=null;
  function unlock(I){if(I.arm){I.arm.forEach(([b,q])=>b.quaternion.copy(q));I.arm=null}}
  function lock(I){if(!I.umb)return;
    if(!armQ){const c=GL.animations.find(a=>a.name==='Umbrella');armQ=ARM.map(n=>{const k=c.tracks.find(x=>x.name.replace('.quaternion','').replace('.','')===n.replace('.','')&&x.name.endsWith('.quaternion'));return new Q().fromArray(k.values)})}
    I.arm=ARM.map((n,i)=>{const b=bone(I,n),q=b.quaternion.clone();b.quaternion.copy(armQ[i]);return[b,q]});
    // 고개·허리를 덜 숙여 머리가 우산대에 닿지 않게
    LEAN.forEach(n=>{const b=bone(I,n);if(!b)return;const r=(I.rest=I.rest||{})[n]=I.rest[n]||restQ(n);I.arm.push([b,b.quaternion.clone()]);b.quaternion.slerp(r,.6)})}
  const restQ=n=>{let q=Q0;GL.scene.traverse(o=>{if(o.isBone&&o.name.replace('.','')===n)q=o.quaternion.clone()});return q};
  /* 사진 포즈는 별도 믹서로: 끝나면 원래 동작 자세로 돌아옴 */
  function setPose(I,n){
    if(!I.pm)I.pm=new T3.AnimationMixer(I.sc);
    if(I.pn!==n){I.pm.stopAllAction();I.pn=n;if(n){const c=GL.animations.find(a=>a.name===n);if(c)I.pm.clipAction(c).reset().play()}}
    if(n){const a=I.pm.clipAction(GL.animations.find(c=>c.name===n));a.time=t%a.getClip().duration;I.pm.update(0)}}
  const PFACE={PoseV:['wink','open'],PoseHip:['eyes','smile'],PoseHeart:['happy','open'],PoseCheek:['happy','smile'],PoseCheer:['happy','open'],PoseThink:['eyes','o']};
  let ph=null;  // 촬영 중: {poses,sel,cb,k,rot,zoom,lookY}
  function stepBL(dt,pose){
    umbs.length=0;
    if(procG.visible&&refs.umb){const u=refs.umb;va.set(u.x,u.top,0);charG.localToWorld(va);umbs.push({x:va.x,z:va.z,top:va.y,r:u.r})}
    if(!GL)return;
    for(const I of insts){if(!I.root.visible)continue;
      unlock(I);setPose(I,pose||null);
      if(!pose){if(I.one&&t>I.oneEnd)I.one=null;stepCyc(I)}
      const md=I.mood;
      if(!pose&&md==='good'&&!I.cyc&&!I.one&&!BL.walk&&I.walkUntil<t&&t>I.nextHappy){I.nextHappy=t+6+Math.random()*4;if(!I.fit.has('held'))playOnce(I,'Happy')}
      if(!pose){const base=blBase(I);switchTo(I,I.one||base);if(!RM||I.one||base==='Walk')I.mixer.update(dt)}
      lock(I);
      // 남성: 어깨·가슴만 넓히고 목 위는 원래 비율로
      const W=I.fem?1:1.13,DP=I.fem?1:1.08,sp=bone(I,'spine'),nk=bone(I,'neck');if(sp&&nk){sp.scale.set(W,1,DP);nk.scale.set(I.fem?1:1.04/W,I.fem?1:1.04,I.fem?1:1.04/DP)}
      if(I.umb){I.umb.visible=true;  // 손바닥 위치에 맞춰 세움 (남성은 어깨를 넓혀서, 손뼈에 직접 붙이면 우산이 찌그러짐)
        const hb=bone(I,'hand.R');hb.updateWorldMatrix(true,false);I.umb.position.copy(I.root.worldToLocal(va.set(0,.035,0).applyMatrix4(hb.matrixWorld)));I.umb.quaternion.copy(UTILT);I.umb.scale.setScalar(I.sc.scale.y);
        const u=I.umb.userData;
        if(u.rain){u.cg.getWorldPosition(va);umbs.push({x:va.x,z:va.z,top:va.y,r:1.2*I.k})}}
      const happy=I.one==='Wave'||I.one==='Happy',blinkOn=blink>0&&!happy,sad=!!md&&md!=='good',pant=md==='hot'&&!RM&&Math.sin(t*15+I.root.position.x)>0,mk=I.masked,m=I.mesh,vis=(n,v)=>{if(m[n])m[n].visible=v};
      // 콜록: 기침하는 순간 눈을 질끈(> <) + 입 벌림. 두통: 감은 눈 + 처진 눈썹 + 구불구불한 입
      const acts=!I.one&&I.cur||'',cg=acts.startsWith('Cough'),cp=cg?I.act[I.cur].time/I.len[I.cur]:0,ci=cg?COUGH.findIndex(c=>cp>c-.03&&cp<c+.1):-1,hack=ci>=0,pain=md==='dust'&&!happy,brow=pain||md==='cough'&&!happy,open=!happy&&!blinkOn&&!hack&&!pain;
      if(hack&&!pose&&ci!==I.hackI&&!RM&&!mk)for(let k=0;k<2;k++)spawnPuff(false,headPos(I,new V3()),I.k*.8);I.hackI=ci;
      vis('Eyes',open);vis('Eye_Shine',open);vis('Eyes_Happy',happy||blinkOn&&!hack&&!pain);vis('Eyes_Squint',hack);vis('Eyes_Pain',pain);vis('Brow_Sad',brow);
      vis('Mouth_Open',!mk&&(happy||pant));vis('Mouth_Cough',!mk&&hack);vis('Mouth_Wavy',!mk&&pain);vis('Mouth_O',!mk&&!happy&&sad&&!pant&&!hack&&!pain);vis('Mouth_Smile',!mk&&!happy&&!sad);vis('Cheeks',!mk&&I.fem);vis('Eye_Lash',I.fem&&open);
      const pf=pose&&PFACE[pose];vis('Eyes_Wink',!!pf&&pf[0]==='wink');vis('Shine_Wink',!!pf&&pf[0]==='wink');vis('Pose_V',pose==='PoseV');vis('Pose_Heart',pose==='PoseHeart');
      if(pf){const e=pf[0],o=pf[1];['Eyes','Eye_Shine'].forEach(n=>vis(n,e==='eyes'));vis('Eyes_Happy',e==='happy');vis('Eye_Lash',I.fem&&e==='eyes');['Eyes_Squint','Eyes_Pain','Brow_Sad','Mouth_Cough','Mouth_Wavy'].forEach(n=>vis(n,false));vis('Mouth_Open',!mk&&o==='open');vis('Mouth_Smile',!mk&&o==='smile');vis('Mouth_O',!mk&&o==='o')}
      const fc=faceOf(I);
      for(const n of ['Eyes_Shock','Rim_Shock','Pupil_Shock','Brow_Angry','Brow_Up','Mouth_Flat','Mouth_Sad','Mouth_Cry','Mouth_Angry','Mouth_Shock','Mouth_Teeth','Mouth_TeethRim','Mouth_TeethLine','Tears','Tear_Drop'])vis(n,false);
      if(fc){FPART.forEach(n=>vis(n,false));fc.slice(1).forEach(n=>{if(n==='eyes'){const o=blink<=0;vis('Eyes',o);vis('Eye_Shine',o);vis('Eye_Lash',o&&I.fem&&!fc.includes('Brow_Sad'));vis('Eyes_Happy',!o)}else if(!mk||!n.startsWith('Mouth'))vis(n,true)});
        const d=m.Tear_Drop;if(d&&d.visible){if(!d.userData.y0)d.userData.y0=d.position.y;const q=RM?.2:(t*1.3)%1;d.position.y=d.userData.y0-.075*q*q}}
      if(!I.fem){// 남성: 작은 눈 + 짙은 눈썹, 윙크는 웃는 눈으로
        if(m.Eyes_Wink&&m.Eyes_Wink.visible){vis('Eyes_Wink',false);vis('Shine_Wink',false);vis('Eyes_Happy',true)}
        vis('Eyes_M',m.Eyes.visible);vis('Shine_M',m.Eyes.visible);vis('Eyes',false);vis('Eye_Shine',false)}else{vis('Eyes_M',false);vis('Shine_M',false)}
      vis('Brow_M',!I.fem&&!['Brow_Sad','Brow_Angry','Brow_Up'].some(n=>m[n]&&m[n].visible));
      if(I.bub.visible){headPos(I,va);I.bub.position.copy(va);I.bub.position.y+=I.umb?1.15*I.k:.45*I.k+Math.max(0,headTop(I)-1.475)*I.sc.scale.x;
        // 우산을 들어 말풍선이 높아져도 화면 위로 잘리지 않게
        if(zoom===1)I.bub.position.y=Math.min(I.bub.position.y,1.75+camD*Math.tan(cam.fov*Math.PI/360)*.97-I.bub.scale.y)}
    }
  }
  function headPos(I,v){if(I&&bone(I,'head')){bone(I,'head').getWorldPosition(v);v.y+=.4*(I.sc.scale.x/2.15)}else if(refs.head)refs.head.getWorldPosition(v);else v.set(0,2.5,0);return v}
  /* 더우면 땀, 추우면 입김 */
  const puffs=[];let procMood=null,procPuff=0;
  function spawnPuff(hot,p,k){const f=new V3(Math.sin(rotY),0,Math.cos(rotY));
    const m=new T3.Mesh(new T3.SphereGeometry(hot?.045:.09,12,8),new T3.MeshStandardMaterial({color:hot?'#7fd0ff':'#ffffff',roughness:.2,transparent:true,opacity:hot?.95:.75}));m.scale.setScalar(k);
    if(hot){const sd=Math.random()<.5?-1:1,side=new V3(f.z,0,-f.x).multiplyScalar(sd*.4*k);m.position.copy(p).add(side).add(f.clone().multiplyScalar(.15));m.position.y+=.25*k;m.scale.set(k,1.4*k,k);m.userData={v:new V3(side.x*.6,.6,side.z*.6),life:1,hot:1,k}}
    else{const sd=new V3(f.z,0,-f.x).multiplyScalar((Math.random()<.5?-1:1)*.32*k);m.position.copy(p).add(f.clone().multiplyScalar(.45*k)).add(sd);m.position.y-=.3*k;m.material.opacity=0;m.userData={v:sd.clone().multiplyScalar(1.1).add(new V3(0,.25,0)),life:1.3,hot:0,k}}
    scene.add(m);puffs.push(m)}
  function stepPuffs(dt){
    if(S.scr==='out'&&!RM&&!ph){
      if(GL){for(const I of insts){if(!I.root.visible)continue;const hot=I.mood==='hot',cold=['cold','cough','wet'].includes(I.mood)&&S.temp<=8;if((hot||cold)&&t>(I.nextPuff||0)){I.nextPuff=t+(hot?.45:.9)+Math.random()*.2;spawnPuff(hot,headPos(I,new V3()),I.k)}}}
      else if((procMood==='hot'||['cold','cough','wet'].includes(procMood)&&S.temp<=8)&&t>procPuff){const hot=procMood==='hot';procPuff=t+(hot?.45:.9);spawnPuff(hot,headPos(null,new V3()),1)}}
    for(let i=puffs.length-1;i>=0;i--){const m=puffs[i],u=m.userData;u.life-=dt;if(u.hot)u.v.y-=3.2*dt;m.position.addScaledVector(u.v,dt);
      if(u.hot)m.material.opacity=Math.min(.95,u.life*1.5);else{m.scale.setScalar(u.k*(.6+(1.3-u.life)*1.4));m.material.opacity=Math.max(0,Math.min(.4,u.life*.4))}
      if(u.life<=0){scene.remove(m);m.geometry.dispose();m.material.dispose();puffs.splice(i,1)}}
  }
  /* character.glb: 같은 폴더(GitHub Pages 등) 먼저, 없으면 claude.ai 에셋 */
  const GLB=['character.glb','/_blob/5346f49c92abe6275d6860875c9c87cc'];
  const tryGLB=i=>{if(i>=GLB.length){RT.blState='fail';refresh(false);return}const L=new T3.GLTFLoader();if(window.MeshoptDecoder)L.setMeshoptDecoder(window.MeshoptDecoder);L.load(GLB[i],setupBL,undefined,()=>tryGLB(i+1))};
  if(T3.GLTFLoader)tryGLB(0);else RT.blState='fail';

  let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,rr=(a,b)=>a+rnd()*(b-a);
  let PUD=[];  // 지금 장면의 물웅덩이 [x, z, 반지름] (풀·꽃이 겹치지 않게)
  function spot(){for(let i=0;i<50;i++){const a=rnd()*Math.PI*2,r=1.15+rnd()*1.95,x=Math.cos(a)*r,z=Math.sin(a)*r;if(z>.8&&Math.abs(x)<1.5)continue;if(PUD.some(([px,pz,r])=>Math.hypot(x-px,(z-pz)/.7)<r*1.35)||Math.hypot(x-2.25,z+.9)<.75||Math.hypot(x-2.3,z-.55)<.6)continue;return[x,z]}return[2.9,-.3]}
  function flakeTex(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.translate(32,32);g.strokeStyle='#ffffff';g.lineCap='round';g.shadowColor='rgba(150,190,230,.9)';g.shadowBlur=3;
    for(let k=0;k<6;k++){g.save();g.rotate(k*Math.PI/3);g.lineWidth=4;g.beginPath();g.moveTo(0,0);g.lineTo(0,-27);g.stroke();g.lineWidth=3;
      [[-12,7],[-20,6]].forEach(([y,w])=>{g.beginPath();g.moveTo(0,y);g.lineTo(-w,y-w);g.moveTo(0,y);g.lineTo(w,y-w);g.stroke()});g.restore()}
    g.fillStyle='#ffffff';g.beginPath();g.arc(0,0,4,0,7);g.fill();return new T3.CanvasTexture(c)}
  function windTex(){// 부드럽게 말리는 바람 한 줄기 (끝이 동그랗게 감김, 양 끝은 흐려짐)
    const c=document.createElement('canvas');c.width=256;c.height=96;const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,256,0);
    gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.35,'rgba(255,255,255,.9)');gr.addColorStop(1,'rgba(255,255,255,.95)');
    g.strokeStyle=gr;g.lineWidth=7;g.lineCap='round';g.beginPath();g.moveTo(8,62);g.bezierCurveTo(70,40,140,78,196,56);g.bezierCurveTo(236,40,232,12,206,16);g.bezierCurveTo(186,20,188,44,206,42);g.stroke();
    return new T3.CanvasTexture(c)}
  /* 둥글게 흐려지는 텍스처. 캔버스 반투명 그라데이션은 iPhone(WebKit)에서 3D 로 넘길 때 색이 노이즈로 깨져서 픽셀 값을 직접 계산한다.
     stops: [중심에서 거리 0~1, r, g, b, 투명도 0~1] */
  function radialTex(n,stops){const d=new Uint8Array(n*n*4),c=(n-1)/2;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){const q=Math.min(1,Math.hypot(x-c,y-c)/c);let k=1;while(k<stops.length-1&&q>stops[k][0])k++;
      const a=stops[k-1],b=stops[k],f=Math.min(1,Math.max(0,(q-a[0])/(b[0]-a[0]))),i=(y*n+x)*4;
      for(let j=0;j<4;j++)d[i+j]=Math.round((a[j+1]+(b[j+1]-a[j+1])*f)*(j===3?255:1))}
    const t=new T3.DataTexture(d,n,n,T3.RGBAFormat);t.magFilter=T3.LinearFilter;t.minFilter=T3.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t}
  const dotTex=()=>radialTex(64,[[0,255,255,255,1],[.55,255,255,255,.9],[1,255,255,255,0]]);
  /* 부드러운 덩어리(나무 잎, 덤불): 아래는 어둡고 위는 밝게 */
  const vt=new T3.Vector3();
  function blob(r,sd,c1,c2,flat=.4){const g=new T3.SphereGeometry(r,40,28),p=g.attributes.position,cols=[],A=new T3.Color(c1),B=new T3.Color(c2),C=new T3.Color();
    for(let i=0;i<p.count;i++){vt.fromBufferAttribute(p,i);const nx=vt.x/r,ny=vt.y/r,nz=vt.z/r;
      vt.multiplyScalar(1+.06*Math.sin(nx*3.1+sd)*Math.cos(nz*2.7+sd*1.7)+.04*Math.sin(ny*4.3+sd*2.3));
      if(vt.y<-r*flat)vt.y=-r*flat+(vt.y+r*flat)*.25;p.setXYZ(i,vt.x,vt.y,vt.z);
      C.copy(A).lerp(B,Math.min(1,Math.max(0,(vt.y/r+.35)/1.25)));cols.push(C.r,C.g,C.b)}
    g.setAttribute('color',new T3.Float32BufferAttribute(cols,3));g.computeVertexNormals();return g}
  /* 각진(로우폴리) 잎 덩어리: 면마다 한 색. 햇빛 받는 위·오른쪽은 밝고 아래·왼쪽은 어둡게. snow 면 윗면이 눈으로 덮임 */
  function leafy(r,sd,[c1,c2,c3],snow){const g=new T3.IcosahedronGeometry(r,1),p=g.attributes.position,cols=[],C1=new T3.Color(c1),C2=new T3.Color(c2),C3=new T3.Color(c3),W=new T3.Color('#f7fbff'),W2=new T3.Color('#d5e4f2'),C=new T3.Color(),a=new T3.Vector3(),b=new T3.Vector3(),c=new T3.Vector3();
    const hs=(x,y,z)=>{const q=Math.sin(Math.round(x/r*50)*12.9+Math.round(y/r*50)*78.2+Math.round(z/r*50)*37.7+sd*9.1)*43758.5;return q-Math.floor(q)};
    for(let i=0;i<p.count;i++){a.fromBufferAttribute(p,i);a.multiplyScalar(.9+.2*hs(a.x,a.y,a.z));p.setXYZ(i,a.x,a.y,a.z)}
    for(let i=0;i<p.count;i+=3){a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1).sub(a);c.fromBufferAttribute(p,i+2).sub(a);b.cross(c).normalize();
      const l=Math.min(1,Math.max(0,(b.x*.5+b.y*.75+b.z*.35)*.55+.45+(hs(b.x*r,b.y*r,b.z*r)-.5)*.16));
      if(snow&&b.y>.2)C.copy(W2).lerp(W,Math.min(1,l*1.15));else if(l<.5)C.copy(C1).lerp(C2,l*2);else C.copy(C2).lerp(C3,l*2-1);
      for(let k=0;k<3;k++)cols.push(C.r,C.g,C.b)}
    g.setAttribute('color',new T3.Float32BufferAttribute(cols,3));return g}
  const LM=()=>new T3.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:1});
  /* 두 점을 잇는 각진 가지 */
  function limb(par,a,b,r0,r1,c){const A=new T3.Vector3(...a),B=new T3.Vector3(...b),d=B.clone().sub(A),m=add(par,cyl(r1,r0,d.length()+r1*.6,7),M(c,{flat:true,r:1}));m.position.copy(A).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(new T3.Vector3(0,1,0),d.normalize());return m}
  /* 줄기: 아래로 갈수록 뿌리 모양으로 벌어짐 + 위에서 갈라지는 굵은 가지 */
  function trunk(par,c){
    const g=new T3.CylinderGeometry(1,1,1.25,15,7),p=g.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),y=p.getY(i)+.625,k=y/1.25,q=Math.hypot(x,z);if(q<.01){p.setXYZ(i,0,y,0);continue}
      const a=Math.atan2(z,x),root=Math.pow(Math.max(0,1-k*3.2),2),R=.145+.07*Math.pow(1-k,2)+root*(.1+.2*Math.max(0,Math.cos(a*5)));p.setXYZ(i,x/q*R,y,z/q*R)}
    const f=g.toNonIndexed();g.dispose();f.computeVertexNormals();add(par,f,M(c,{flat:true,r:1}));
    const B=[[[0,1.1,0],[-.36,1.5,.06],.1,.07],[[-.36,1.5,.06],[-.78,1.72,.1],.07,.04],[[-.36,1.5,.06],[-.42,1.98,0],.06,.035],[[0,1.1,0],[.36,1.48,.02],.1,.07],[[.36,1.48,.02],[.8,1.74,.06],.07,.04],[[.36,1.48,.02],[.46,2.0,-.06],.06,.035],[[0,1.15,0],[.03,1.75,.02],.11,.07],[[.03,1.75,.02],[-.08,2.3,0],.07,.035],[[0,1.2,0],[.05,1.65,-.42],.08,.045]];
    B.forEach(b=>limb(par,...b,c))}
  /* 풀 포기: 밑동에서 모여 나와 바깥으로 휘는 뾰족한 잎. 가운데가 접혀 한쪽은 밝고 한쪽은 어둡다. 여러 포기를 한 덩어리로 묶어 그림 */
  function grassGeo(list,[c1,c2,c3]){
    const v=[],cl=[],A=new T3.Color(c1),B=new T3.Color(c2),D=new T3.Color(c3),C=new T3.Color(),N=5;
    const tri=(p,q,w,cp,cq,cw)=>{v.push(...p,...q,...w);[cp,cq,cw].forEach(c=>cl.push(c.r,c.g,c.b))};
    for(const [x,z,size,wide] of list){const n=wide?15:8;
      for(let i=0;i<n;i++){
        const u=n>1?i/(n-1)*2-1:0,face=u*1.25+rr(-.2,.2),bx=x+u*(wide?.2:.07)*size,bz=z+rr(-.06,.06)*size,h=size*(1-.45*Math.abs(u))*rr(.75,1.1),lean=size*(.08+.5*Math.abs(u))*rr(.8,1.2),dx=Math.sin(face),dz=Math.cos(face)*rr(-.35,.5),w=.034*size*rr(1,1.5)*1.6;
        const P=[];for(let k=0;k<=N;k++){const q=k/N,o=lean*q*q,hw=w*(1-Math.pow(q,1.6))*(.75+.5*q);const cx=bx+dx*o,cz=bz+dz*o,y=h*(q-.18*Math.abs(u)*q*q);P.push([[cx-hw,y,cz],[cx,y,cz+hw*.7],[cx+hw,y,cz],q])}
        const sh=(q,l)=>{const c=new T3.Color();c.copy(A).lerp(l?D:B,Math.min(1,.12+q*1.1));return c};
        for(let k=0;k<N;k++){const a=P[k],b=P[k+1];
          [[0,1,0],[1,2,1]].forEach(([i0,i1,l])=>{const c0=sh(a[3],l),c1_=sh(b[3],l);tri(a[i0],a[i1],b[i1],c0,c0,c1_);if(k<N-1)tri(a[i0],b[i1],b[i0],c0,c1_,c1_)})}}}
    const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(v,3));g.setAttribute('color',new T3.Float32BufferAttribute(cl,3));
    const nn=new Float32Array(v.length);for(let i=0;i<v.length;i+=3){nn[i+1]=.9;nn[i+2]=.44}g.setAttribute('normal',new T3.BufferAttribute(nn,3));return g}  // 얇은 잎이 얼룩지지 않게 모두 위쪽 빛을 받음
  /* 물웅덩이: 구불구불한 가장자리 + 도톰하게 맺힌 물 + 앞쪽 테두리의 빛 + 빗방울이 떨어지는 자리마다 퍼지는 물결 */
  function puddle(x,z,r,sd,drops){
    const N=72,rim=a=>r*(1+.13*Math.sin(a*2+sd)+.09*Math.sin(a*3+sd*2.3)+.045*Math.sin(a*5+sd*1.7)),SQ=.68;
    const Q=[[0,.02],[.3,.02],[.55,.02],[.75,.02],[.88,.019],[.94,.016],[.975,.01],[1,.001]],v=[],cl=[],ix=[],deep=new T3.Color('#2f6f9f'),mid=new T3.Color('#4a93bd'),teal=new T3.Color('#58b3bd'),lite=new T3.Color('#e2f3fd'),edge=new T3.Color('#24597f'),C=new T3.Color();
    Q.forEach(([q,y],k)=>{for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,R=rim(a)*q,px=Math.cos(a)*R,pz=Math.sin(a)*R*SQ;v.push(px,y,pz);
      const m=.5+.5*Math.sin(px/r*3.1+sd)*Math.cos(pz/r*4.3+sd*1.4);C.copy(deep).lerp(mid,m);C.lerp(teal,.55*Math.max(0,Math.sin(px/r*2.2-sd)*Math.sin(pz/r*3.7+sd*.6)));
      const front=Math.max(0,Math.sin(a-.15)),back=Math.max(0,-Math.sin(a));
      if(k===5||k===6)C.lerp(lite,k===5?.75*front+.12*back:.95*front*front+.1);if(k===7)C.copy(edge);cl.push(C.r,C.g,C.b)}});
    for(let k=0;k<Q.length-1;k++)for(let i=0;i<N;i++){const a=k*(N+1)+i,b=a+N+1;ix.push(a,a+1,b,a+1,b+1,b)}
    const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(v,3));g.setAttribute('color',new T3.Float32BufferAttribute(cl,3));g.setIndex(ix);g.computeVertexNormals();
    const m=add(world,g,new T3.MeshStandardMaterial({vertexColors:true,roughness:.22,side:T3.DoubleSide}),[x,.004,z]);m.castShadow=false;
    for(let k=0;k<drops;k++){const w=new T3.Mesh(new T3.RingGeometry(.86,1,40),new T3.MeshBasicMaterial({color:'#dff1fc',transparent:true,depthWrite:false}));w.rotation.x=-H2;world.add(w);
      const sp=rr(.75,1.1),ph=rr(0,1);let n=-1;fx.push(()=>{const q=RM?.5+k:t*sp+ph+k/drops,c=Math.floor(q),f=q-c;if(c!==n){n=c;const a=Math.random()*6.28,d=Math.sqrt(Math.random())*r*.45;w.position.set(x+Math.cos(a)*d,.028,z+Math.sin(a)*d*SQ)}
        const R=r*(.03+.3*f);w.scale.set(R,R*SQ*1.1,1);w.material.opacity=.75*(1-f)*(1-f)})}}
  /* 벚꽃: 초록 잎 덩어리 겉면에 다섯 장짜리 분홍 꽃을 붙임. 눈이 쌓였으면 눈 덮인 윗면은 비움 */
  /* 단풍잎: 뾰족한 다섯 갈래 + 잎자루. 크기 1 */
  const MAPLE=['#d7301f','#ef6a2b','#f9a83a','#b3261c','#f4c542'];
  function mapleGeo(){const sh=new T3.Shape(),P=[[0,-.95],[.05,-.42],[.42,-.62],[.36,-.36],[.86,-.3],[.68,-.1],[.95,.22],[.6,.22],[.62,.5],[.3,.3],[.34,.66],[.17,.6],[0,1]],A=[...P,...P.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
    A.forEach(([x,y],i)=>sh[i?'lineTo':'moveTo'](x,y));sh.closePath();const g=new T3.ShapeGeometry(sh),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,.16*Math.abs(p.getX(i))+.1*p.getY(i)**2);g.computeVertexNormals();return g}
  /* 벚꽃(maple 이면 단풍잎)을 잎 덩어리 겉면에 붙임 */
  function blossoms(tree,bl,crown,snow,maple){
    const V=T3.Vector3,sh=new T3.Shape(),N=60;
    for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,p=Math.abs(Math.cos(a*2.5)),q=.3+.7*Math.pow(p,.55)-.16*Math.pow(p,14);sh[i?'lineTo':'moveTo'](Math.cos(a)*q,Math.sin(a)*q)}
    const fg=new T3.ShapeGeometry(sh),fp=fg.attributes.position;for(let i=0;i<fp.count;i++)fp.setZ(i,.28*(fp.getX(i)**2+fp.getY(i)**2));fg.computeVertexNormals();
    const rc=new T3.Raycaster(),c=new V(),d=new V(),o=new V(),n=new V(),q=new T3.Quaternion(),q2=new T3.Quaternion(),Z=new V(0,0,1),at=[];tree.updateMatrixWorld(true);
    crown.forEach(([x,y,z,r],k)=>{const m=Math.round((maple?58:30)*r);for(let i=0;i<m;i++){
      const u=1-2*(i+.5)/m,a=i*2.39996+k,w=Math.sqrt(1-u*u);d.set(Math.cos(a)*w+rr(-.12,.12),u+rr(-.12,.12),Math.sin(a)*w+rr(-.12,.12)).normalize();if(d.y<-.55)continue;
      c.set(x,y,z);tree.localToWorld(c);o.copy(c).addScaledVector(d,5);rc.set(o,d.clone().negate());const h=rc.intersectObject(bl[k])[0];if(!h)continue;
      const p=tree.worldToLocal(h.point.clone());if(crown.some(([X,Y,Z_,R],j)=>j!==k&&Math.hypot((p.x-X)/1.06,(p.y-Y)/.92,p.z-Z_)<R*.97))continue;  // 다른 덩어리에 묻힌 자리
      n.copy(h.face.normal);if(snow&&n.y>.15)continue;at.push([p,n.clone(),maple?rr(.13,.19):rr(.14,.185),rr(0,6)])}});
    if(maple){fg.dispose();const F=new T3.InstancedMesh(mapleGeo(),new T3.MeshStandardMaterial({roughness:1,side:T3.DoubleSide}),at.length),M4=new T3.Matrix4();F.frustumCulled=false;F.receiveShadow=true;tree.add(F);
      at.forEach(([p,nn,s,a],i)=>{q.setFromUnitVectors(Z,nn).multiply(q2.setFromAxisAngle(Z,a));F.setMatrixAt(i,M4.compose(p.clone().addScaledVector(nn,.015),q,new V(s,s,s)));F.setColorAt(i,new T3.Color(MAPLE[(i*7)%5]))});return}
    const mk=(g,mat)=>{const m=new T3.InstancedMesh(g,mat,at.length);m.frustumCulled=false;m.receiveShadow=true;tree.add(m);return m},F=mk(fg,new T3.MeshStandardMaterial({roughness:1})),E=mk(new T3.CircleGeometry(.2,8),new T3.MeshStandardMaterial({color:'#c92f68',roughness:1})),M4=new T3.Matrix4(),PK=['#f0699c','#f584ae','#f79fc0'].map(x=>new T3.Color(x));
    at.forEach(([p,nn,s,a],i)=>{q.setFromUnitVectors(Z,nn).multiply(q2.setFromAxisAngle(Z,a));F.setMatrixAt(i,M4.compose(p.clone().addScaledVector(nn,.012),q,new V(s,s,s)));F.setColorAt(i,PK[i%3]);E.setMatrixAt(i,M4.compose(p.clone().addScaledVector(nn,.012+s*.06),q,new V(s,s,s)))})}
  const VM=()=>new T3.MeshStandardMaterial({vertexColors:true,roughness:.9});
  function sunTex(part){
    if(part==='glow'){const t=radialTex(256,[[0,255,236,150,.85],[.234,255,236,150,.85],[.617,255,214,90,.35],[1,255,214,90,0]]);t.encoding=T3.sRGBEncoding;return t}
    const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d'),C=256;
    if(part==='rays'){for(let i=0;i<12;i++){g.save();g.translate(C,C);g.rotate(i*Math.PI/6);g.fillStyle=i%2?'#ffc24a':'#ff9f2e';g.beginPath();
        const L=i%2?205:235,W=i%2?34:42;g.moveTo(-W,-118);g.quadraticCurveTo(-W*.55,-L+30,0,-L);g.quadraticCurveTo(W*.55,-L+30,W,-118);g.closePath();g.fill();g.restore()}}
    else{const gr=g.createRadialGradient(C-40,C-50,20,C,C,140);gr.addColorStop(0,'#fff1a6');gr.addColorStop(.7,'#ffd23f');gr.addColorStop(1,'#ffb92e');
      g.fillStyle=gr;g.beginPath();g.arc(C,C,140,0,7);g.fill();g.lineWidth=8;g.strokeStyle='#f5a623';g.stroke();
      g.fillStyle='rgba(255,128,120,.55)';[-1,1].forEach(s=>{g.beginPath();g.ellipse(C+s*72,C+38,28,18,0,0,7);g.fill()});
      g.strokeStyle='#7a4a12';g.lineWidth=10;g.lineCap='round';[-1,1].forEach(s=>{g.beginPath();g.arc(C+s*50,C-8,20,Math.PI*1.1,Math.PI*1.9);g.stroke()});
      g.beginPath();g.arc(C,C+28,40,Math.PI*.2,Math.PI*.8);g.stroke();
      g.fillStyle='rgba(255,255,255,.55)';g.beginPath();g.ellipse(C-62,C-78,30,16,-.6,0,7);g.fill()}
    const t=new T3.CanvasTexture(c);t.encoding=T3.sRGBEncoding;return t}
  function storySun(sc){const g=new T3.Group(),sp=(tx,s,o)=>{const m=new T3.Sprite(new T3.SpriteMaterial({map:tx,transparent:true,depthWrite:false,fog:false}));m.scale.setScalar(s*sc);m.renderOrder=o;g.add(m);return m};
    const glow=sp(sunTex('glow'),2.6,0),rays=sp(sunTex('rays'),1.9,1);sp(sunTex('face'),1.9,2);
    fx.push(()=>{rays.material.rotation=t*.25;const k=1+Math.sin(t*1.6)*.04;glow.scale.setScalar(2.6*sc*k)});return g}
  const puffTex=()=>radialTex(128,[[0,255,255,255,1],[.42,255,255,255,.9],[.72,255,255,255,.35],[1,255,255,255,0]]);

  /* 집 안: 옷장 있는 방 */
  function buildRoom(){
    scene.background=new T3.Color('#f6d7bd');scene.fog=null;sun.intensity=.7;hemi.intensity=lightBase=.85;
    const Wd=6.6,D=4.8,Hh=3.7,zb=-.3-D/2;
    add(world,box(Wd,.34,D),'#d9a273',[0,-.17,-.3]).castShadow=false;
    for(let i=1;i<8;i++)add(world,box(Wd,.004,.025),'#c48a5b',[0,.002,zb+i*D/8]).castShadow=false;
    add(world,box(Wd,Hh,.22),'#fff3e6',[0,Hh/2,zb-.11]).castShadow=false;
    add(world,box(.22,Hh,D+.22),'#ffe6d3',[-Wd/2-.11,Hh/2,-.3-.11]).castShadow=false;
    add(world,box(Wd,.16,.06),'#eccdb0',[0,.08,zb+.03]);add(world,box(.06,.16,D),'#eccdb0',[-Wd/2+.03,.08,-.3]);
    for(let i=0;i<9;i++)add(world,box(.035,Hh-.2,.01),'#ffe9d6',[-Wd/2+.5+i*.72,Hh/2,zb+.005]).castShadow=false;
    // 러그
    add(world,cyl(1.55,1.55,.03,56),'#ffb3a0',[0,.015,.35],null,[1,1,.72]).castShadow=false;add(world,cyl(1.25,1.25,.034,56),'#ffd3c6',[0,.017,.35],null,[1,1,.72]).castShadow=false;
    // 창문: 바깥 날씨 색
    const wn=new T3.Group();wn.position.set(1.35,2.15,zb+.02);world.add(wn);
    add(wn,box(1.7,1.4,.08),'#ffffff');const gl=new T3.Mesh(new T3.PlaneGeometry(1.48,1.18),new T3.MeshBasicMaterial({color:SKY[S.weather]}));gl.position.z=.045;wn.add(gl);
    if(S.weather==='sun'){const s=storySun(.17);s.position.set(.4,.28,.06);wn.add(s)}
    if(['cloud','rain','storm','snow'].includes(S.weather)){const tx=puffTex();[[-.25,.25,.5],[.1,.3,.42],[.35,.2,.36]].forEach(([x,y,s])=>{const sp=new T3.Sprite(new T3.SpriteMaterial({map:tx,color:S.weather==='storm'?'#8794a2':'#ffffff',transparent:true,depthWrite:false}));sp.position.set(x,y,.06);sp.scale.set(s*1.3,s,1);wn.add(sp)})}
    add(wn,box(.06,1.2,.1),'#ffffff',[0,0,.05]);add(wn,box(1.5,.06,.1),'#ffffff',[0,0,.05]);add(wn,box(1.9,.08,.22),'#ffffff',[0,-.72,.08]);
    [-1,1].forEach(sx=>add(wn,box(.32,1.75,.06),'#ffa9b4',[sx*1.02,-.05,.12]));add(wn,box(2.4,.06,.06),'#c98b5a',[0,.86,.12]);
    // 액자
    const fr=new T3.Group();fr.position.set(-.55,2.45,zb+.03);world.add(fr);add(fr,box(.78,.6,.05),'#ffffff');add(fr,box(.64,.46,.02),'#bfe3ff',[0,0,.03]);add(fr,new T3.CircleGeometry(.2,24,0,Math.PI),'#7cc35a',[-.1,-.23,.045]);add(fr,new T3.CircleGeometry(.07,16),'#ffd54a',[.17,.1,.045]);
    // 옷장: 문이 열려 있고 옷이 걸려 있음
    const wd=new T3.Group();wd.position.set(-2.15,0,zb+.55);wd.rotation.y=.18;world.add(wd);
    const WW=1.6,WH=2.75,WD=.85,wood='#c98b5a';
    add(wd,box(WW,WH,.06),dk(wood,.8),[0,WH/2+.1,-WD/2+.03]);
    [-1,1].forEach(sx=>add(wd,box(.07,WH,WD),wood,[sx*(WW/2-.035),WH/2+.1,0]));
    add(wd,box(WW+.12,.12,WD+.1),dk(wood,.9),[0,WH+.16,0]);add(wd,box(WW,.1,WD),wood,[0,.15,0]);
    [-1,1].forEach(sx=>[-1,1].forEach(sz=>add(wd,cyl(.05,.04,.1,10),dk(wood,.7),[sx*(WW/2-.12),.05,sz*(WD/2-.1)])));
    add(wd,box(WW-.14,.42,WD-.06),lt(wood,.15),[0,.42,0]);add(wd,box(.3,.05,.05),'#f3e3c3',[0,.45,WD/2]);
    add(wd,box(WW-.14,.06,WD-.1),dk(wood,.85),[0,2.3,0]);
    add(wd,cyl(.02,.02,WW-.16,10),'#d9d9d9',[0,2.15,0],[0,0,H2]);
    // 옷장 칸 1·2·3: 넣어 둔 코디의 옷이 걸려 있음 (빈 칸은 빈 옷걸이)
    for(let si=0;si<3;si++){const p=S.saved[si],x0=-WW/2+.08+(si+.5)*((WW-.16)/3);
      if(si)add(wd,box(.03,2.0,WD-.1),dk(wood,.85),[x0-(WW-.16)/6,1.3,0]);
      const tag=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle=p?'#ff6b57':'#cfc2b4';g.beginPath();g.arc(32,32,30,0,7);g.fill();g.fillStyle='#fff';g.font="40px Jua, sans-serif";g.textAlign='center';g.textBaseline='middle';g.fillText(String(si+1),32,35);return new T3.CanvasTexture(c)})();
      const tg=new T3.Mesh(new T3.CircleGeometry(.09,24),new T3.MeshBasicMaterial({map:tag,transparent:true}));tg.position.set(x0,WH+.16,WD/2+.06);wd.add(tg);
      const its=p?['outer','top','bottom'].map(s=>p.wear[s]).filter(Boolean).slice(0,2):[];
      const slots=its.length?its:[null,null];
      slots.forEach((k,j)=>{const x=x0+(j-.5)*.18;add(wd,tor(.05,.008,Math.PI,8),'#d9d9d9',[x,2.17,0],[0,H2,0]);
        if(!k){add(wd,box(.02,.02,.36),'#d9d9d9',[x,2.08,0]);return}
        const it=IT[k],h=it.s==='outer'?1.1:it.s==='bottom'?.85:.7,c=col(k,p);
        add(wd,box(.09,h,.5),c,[x,2.12-h/2-.04,0]).castShadow=false;add(wd,box(.095,.08,.56),c,[x,2.06,0])})}
    const door=(sx)=>{const pv=new T3.Group();pv.position.set(sx*WW/2,0,WD/2);pv.rotation.y=sx*1.15;wd.add(pv);
      add(pv,box(WW/2,WH-.1,.06),wood,[-sx*WW/4,WH/2+.12,.03]);add(pv,box(WW/2-.2,WH-.6,.02),lt(wood,.12),[-sx*WW/4,WH/2+.12,.07]);add(pv,sph(.04,10,8),'#f3e3c3',[-sx*(WW/2-.1),WH/2+.1,.1])};
    door(-1);door(1);
    // 화분
    const pt=new T3.Group();pt.position.set(2.45,0,zb+.7);world.add(pt);add(pt,cyl(.24,.18,.4,20),'#e9876b',[0,.2,0]);add(pt,cyl(.25,.25,.05,20),'#d46f55',[0,.4,0]);
    add(pt,blob(.42,2,'#3f8f3a','#8fd46a'),VM(),[0,.78,0],null,[1,1.15,1]);
    // 스탠드
    const lp=new T3.Group();lp.position.set(2.6,0,zb+1.9);world.add(lp);add(lp,cyl(.2,.24,.06,20),'#ffffff',[0,.03,0]);add(lp,cyl(.025,.025,1.8,8),'#ffffff',[0,.93,0]);add(lp,cyl(.22,.34,.4,24,true),M('#fff1c1',{ds:true,e:0x554422}),[0,1.95,0]);
  }

  function buildWorld(){
    clear(world);clear(sky);fx=[];seed=7;wr={};PUD=[];
    if(S.scr==='home'){buildRoom();return}
    const w=S.weather,se=S.season,snowy=w==='snow',wet=w==='rain'||w==='storm',skyC=SKY[w];
    scene.background=new T3.Color(skyC);
    const fog={dust:[4,21],storm:[8,26],rain:[10,32],snow:[10,34]}[w]||[22,70];scene.fog=new T3.Fog(skyC,fog[0],fog[1]);
    const L={sun:[.9,.68],cloud:[.5,.72],wind:[.82,.68],rain:[.45,.66],storm:[.36,.58],snow:[.5,.72],dust:[.5,.66]}[w];
    sun.intensity=L[0];hemi.intensity=lightBase=L[1];
    let grass=snowy?'#f3f7fb':{spring:'#9fd36a',summer:'#5fbf4a',fall:'#d8b25c',winter:'#a9a578'}[se];if(wet)grass=dk(grass,.85);
    // 떠 있는 둥근 섬 대신, 화면 끝까지 이어지는 평평한 땅 (멀리는 안개로 하늘과 자연스럽게 이어짐)
    const gr=add(world,new T3.CircleGeometry(150,64),grass,[0,0,0],[-Math.PI/2,0,0]);gr.castShadow=false;gr.receiveShadow=true;
    // 나무: 뿌리가 벌어진 줄기 + 갈라진 가지 + 각진 잎 덩어리 여러 개
    const tree=new T3.Group();tree.position.set(-2.75,0,-4.1);world.add(tree);wr.tree=tree;
    const fall=se==='fall',frost=S.temp<=1&&!fall;tree.scale.setScalar(1.6);  // 사람 키의 두 배쯤
    const white=snowy,bark=frost||se==='winter'?'#7d5238':'#9a5a36';
    trunk(tree,bark);
    const LEAF=frost?['#1f5a4c','#3b8a5c','#7dbb7a']:{spring:['#357f3c','#55a046','#86bf57'],summer:['#1f9a50','#45c25a','#8fe86c'],fall:['#a32718','#d9431f','#f58a2c'],winter:null}[se];
    const CROWN=[[0,2.72,-.05,.6],[-.56,2.42,.02,.52],[.58,2.4,-.02,.52],[-.95,1.98,.08,.42],[.98,1.98,.04,.43],[-.36,2.06,.4,.43],[.3,2.1,.42,.5],[0,2.2,-.45,.58],[-.62,1.95,-.35,.42],[.66,1.95,-.35,.42]];
    if(LEAF){const bl=CROWN.map(([x,y,z,r],i)=>add(tree,leafy(r,i+1,LEAF,white),LM(),[x,y,z],[0,0,0],[1.06,.92,1]));if(se==='spring'&&!frost)blossoms(tree,bl,CROWN,white);if(fall)blossoms(tree,bl,CROWN,white,true)}
    else{// 잎이 진 겨울나무: 잔가지까지 뻗은 모양
      [[[-.78,1.72,.1],[-1.08,2.08,.12]],[[-.6,1.63,.08],[-.92,1.6,.28]],[[-.42,1.98,0],[-.66,2.42,.06]],[[-.42,1.98,0],[-.28,2.46,-.08]],[[.8,1.74,.06],[1.1,2.12,.06]],[[.6,1.62,.04],[.94,1.58,.24]],[[.46,2,-.06],[.74,2.46,-.04]],[[.46,2,-.06],[.34,2.5,.06]],[[-.08,2.3,0],[-.2,2.8,.02]],[[-.03,2.1,.01],[.16,2.72,.04]],[[.05,1.65,-.42],[.12,2.2,-.62]]].forEach(([a,b])=>{limb(tree,a,b,.036,.014,bark);
        const d=b.map((v,k)=>v-a[k]),m=a.map((v,k)=>v+d[k]*.55);limb(tree,m,[m[0]+d[1]*.3,m[1]+.2,m[2]+.1],.02,.009,bark);limb(tree,m,[m[0]-d[1]*.28,m[1]+.22,m[2]-.08],.02,.009,bark)});
      if(white)[[-.36,1.57,.06],[.36,1.55,.02],[-.6,1.69,.08],[.62,1.7,.04],[0,1.32,.1]].forEach(([x,y,z],i)=>add(tree,new T3.IcosahedronGeometry(.11,1),M('#ffffff',{flat:true,r:1}),[x,y,z],[0,i,0],[1.5,.55,1]))}
    if(frost){// 한겨울: 나무에 작은 장식 공 (눈은 눈 오는 날에만 쌓임)
      const BALL=['#e53935','#ffd54f','#42a5f5','#ec407a'];
      CROWN.slice(0,7).forEach(([x,y,z,r],i)=>[[-.5,-.28],[.42,-.1]].forEach(([u,v],k)=>{const q=Math.sqrt(1-u*u-v*v);add(tree,sph(.06,12,10),M(BALL[(i+k*2)%4],{r:.35}),[x+u*r*1.06,y+v*r,z+q*r*1.02])}));}
    const BU=frost?LEAF:{spring:['#2f7d46','#62ad4a','#c3e275'],summer:['#1f9a50','#45c25a','#8fe86c'],fall:['#a84a22','#dd7a30','#f7bd55'],winter:['#5d6b48','#87946a','#b4bd92']}[se];
    add(world,leafy(.5,12,BU,white),LM(),[2.25,.28,-.9],null,[1,.8,1]);add(world,leafy(.36,13,BU,white),LM(),[2.7,.2,-.5],null,[1,.8,1]);
    if(wet)PUD=[[1.5,1.25,.62],[-1.75,.95,.56],[1.5,-2.3,.7],[2.42,1.75,.2],[.72,1.95,.17],[-.98,1.62,.18],[-2.6,1.45,.22],[.45,-2.75,.2],[-1.1,-2.1,.3]];
    PUD.forEach(([x,z,r],i)=>puddle(x,z,r,i*1.9+.6,r>.5?5:r>.25?2:1));
    // 잡초: 크고 작은 포기. 멀리도 드문드문
    if(!snowy){const GC=frost?['#6f6a3e','#a39a5c','#cfc68a']:{spring:['#3f7d2f','#63a83f','#a9da6a'],summer:['#1f6a35','#3f9440','#93cf62'],fall:['#77692a','#a8923a','#dcc364'],winter:['#6f6a3e','#979056','#c6bd84']}[se],L=[],few=se==='fall'||se==='winter'||frost;
      for(let i=0;i<(few?9:15);i++){const[x,z]=spot();L.push([x,z,rr(.26,.42),i%3===0])}
      [[-3.5,-3.5,.62,1],[-2.0,-3.6,.5,1],[-2.9,-3.2,.42,0],[1.75,-.75,.45,1],[2.95,-.15,.4,0],[3.4,-2.6,.6,1],[.9,-4.2,.5,1],[4.2,-4.6,.6,0],[-.6,-5.4,.55,1],[-4.6,-5.6,.6,1],[2.4,-6.2,.6,1]].forEach(q=>{if(!PUD.some(([x,z,r])=>Math.hypot(q[0]-x,(q[1]-z)/.7)<r*1.3))L.push(q)});
      const gm=add(world,grassGeo(L,GC),new T3.MeshStandardMaterial({vertexColors:true,roughness:1,side:T3.DoubleSide}));gm.receiveShadow=false}
    if(se==='spring'&&!snowy)for(let i=0;i<14;i++){const[x,z]=spot();add(world,cyl(.015,.015,.22,5),'#4f9a3a',[x,.11,z]);add(world,sph(.065,10,8),['#ff7aa2','#ffd54f','#ffffff','#b388ff'][i%4],[x,.24,z])}
    if(fall){const g=mapleGeo(),mt=new T3.MeshStandardMaterial({roughness:1,side:T3.DoubleSide}),E=new T3.Euler(),q=new T3.Quaternion(),M4=new T3.Matrix4(),v=new T3.Vector3(),sv=new T3.Vector3();
      // 바닥에 떨어진 낙엽: 나무 아래에 수북하고 멀수록 드문드문. 눈이 쌓인 날은 몇 장만
      const L=[];for(let i=0;i<(snowy?14:150);i++){let x,z;if(i%5<3){const a=rr(0,6.28),d=Math.sqrt(rnd())*2.6;x=-2.75+Math.cos(a)*d;z=-3.6+Math.sin(a)*d}else{x=rr(-4.2,4.2);z=rr(-5.5,2.4)}
        if(Math.hypot(x+2.75,z+4.1)<.5||Math.hypot(x,z)<.55||PUD.some(([px,pz,r])=>Math.hypot(x-px,(z-pz)/.7)<r*1.15))continue;L.push([x,z])}
      const G=new T3.InstancedMesh(g,mt,L.length);G.frustumCulled=false;G.receiveShadow=true;world.add(G);
      L.forEach(([x,z],i)=>{const s=rr(.085,.135);G.setMatrixAt(i,M4.compose(v.set(x,.014+i*.00006,z),q.setFromEuler(E.set(-H2+rr(-.16,.16),rr(-.16,.16),rr(0,6.28))),sv.setScalar(s)));G.setColorAt(i,new T3.Color(MAPLE[i%5]))});
      // 바람에 흩날리는 단풍잎
      const n=w==='wind'?22:wet?7:12,sp=w==='wind'?1.9:.55,FL=new T3.InstancedMesh(g,mt,n),D=[];FL.frustumCulled=false;sky.add(FL);
      for(let i=0;i<n;i++){D.push([rr(-5.5,5.5),rr(.3,4.6),rr(-3,1.6),rr(.085,.125),rr(0,6.28),rr(.7,1.3)]);FL.setColorAt(i,new T3.Color(MAPLE[i%5]))}
      const fly=dt=>{D.forEach((d,i)=>{d[0]+=sp*d[5]*dt;d[1]+=(-.42*d[5]+Math.sin(t*1.7+d[4])*.4)*dt;if(d[1]<.05||d[0]>5.8){d[0]=d[1]<.05?Math.random()*8-5.5:-5.6;d[1]=2.2+Math.random()*2.6}
        FL.setMatrixAt(i,M4.compose(v.set(d[0],d[1],d[2]),q.setFromEuler(E.set(Math.sin(t*1.4+d[4])*1.1,t*.9*d[5]+d[4],Math.sin(t*1.1+d[4]*2)*1.2)),sv.setScalar(d[3])))});FL.instanceMatrix.needsUpdate=true};
      fly(0);fx.push(dt=>{if(!RM)fly(dt)})}
    if(snowy){for(let i=0;i<7;i++){const[x,z]=spot();add(world,sph(.3,14,10),'#ffffff',[x,0,z],null,[1,.35,1])}
      const sm=new T3.Group();sm.position.set(2.3,0,.55);sm.scale.setScalar(.6);sm.rotation.y=-.5;world.add(sm);add(sm,sph(.42,20,14),'#ffffff',[0,.38,0]);add(sm,sph(.3,20,14),'#ffffff',[0,.95,0]);add(sm,new T3.ConeGeometry(.05,.22,8),'#ff8a3d',[0,.95,.36],[H2,0,0]);[-1,1].forEach(sx=>add(sm,sph(.035,8,6),'#222222',[sx*.1,1.03,.26]));add(sm,tor(.25,.06,null,16),'#e53935',[0,.72,0],[H2,0,0])}
    // sky
    if(w==='sun'||w==='wind'){const g=storySun(1);g.position.set(2.1,4.0,-4);sky.add(g)}
    // 구름: 부드러운 솜 뭉치(빌보드)
    const cl={sun:[2,'#ffffff',.25,.95],cloud:[6,'#f2f5f8',.15,.95],wind:[4,'#ffffff',.9,.9],rain:[7,'#b3bcc6',.2,.97],storm:[9,'#7f8b97',.3,.98],snow:[6,'#eef2f7',.12,.95],dust:[4,'#efe2c0',.1,.8]}[w];
    const tx=puffTex(),under=dk(cl[1],.86),far=new T3.Group(),K=1.4;far.scale.setScalar(K);far.position.set(0,2.7*(1-K),8.6*(1-K));sky.add(far);
    for(let i=0;i<cl[0];i++){const g=new T3.Group(),s=rr(.8,1.3);g.position.set(rr(-6,6),w==='storm'?rr(3.3,4.2):rr(3.7,4.9),rr(-6,-3));far.add(g);
      const n=5+Math.floor(rnd()*3);
      for(let j=0;j<n;j++){const x=(j/(n-1)-.5)*2.3,sz=(1.35+rnd()*.7-Math.abs(x)*.35)*s;
        const sp=new T3.Sprite(new T3.SpriteMaterial({map:tx,color:cl[1],transparent:true,depthWrite:false,opacity:cl[3],fog:false}));sp.position.set(x*s,(.18-Math.abs(x)*.12+rr(0,.15))*s,rr(-.1,.1));sp.scale.set(sz*1.2,sz,1);g.add(sp)}
      for(let j=0;j<3;j++){const sp=new T3.Sprite(new T3.SpriteMaterial({map:tx,color:under,transparent:true,depthWrite:false,opacity:cl[3]*.9,fog:false}));sp.position.set((j-1)*.75*s,-.28*s,-.05);sp.scale.set(1.5*s,.7*s,1);g.add(sp)}
      const v=cl[2]*rr(.7,1.3);fx.push(dt=>{g.position.x+=v*dt;if(g.position.x>7.5)g.position.x=-7.5})}
    if(wet){const heavy=w==='storm',n=heavy?1300:700,pos=new Float32Array(n*6),PT=[];for(let i=0;i<n;i++)PT.push([rr(-5,5),rr(0,7),rr(-4,4.5)]);
      const geo=new T3.BufferGeometry();geo.setAttribute('position',new T3.BufferAttribute(pos,3));const ln=new T3.LineSegments(geo,new T3.LineBasicMaterial({color:heavy?'#d0dbe6':'#eef5fb',transparent:true,opacity:heavy?.85:.75,fog:false}));ln.frustumCulled=false;sky.add(ln);
      const v=heavy?13:9,len=heavy?.42:.3,sl=heavy?-1.4:-.5;
      const step=dt=>{for(let i=0;i<n;i++){const p=PT[i];p[1]-=v*dt;p[0]+=sl*dt*.12;let dead=p[1]<0;for(const u of umbs)if(p[1]<u.top&&p[1]>u.top-1&&Math.hypot(p[0]-u.x,p[2]-u.z)<u.r)dead=true;if(dead){p[1]=rr(6,7.5);p[0]=rr(-5,5)}const j=i*6;pos[j]=p[0];pos[j+1]=p[1];pos[j+2]=p[2];pos[j+3]=p[0]-sl*len*.12;pos[j+4]=p[1]+len;pos[j+5]=p[2]}geo.attributes.position.needsUpdate=true};
      step(0);fx.push(dt=>step(RM?0:dt))}
    if(snowy||w==='dust'){const n=snowy?650:420,pos=new Float32Array(n*3),ph=[];for(let i=0;i<n;i++){pos[i*3]=rr(-5,5);pos[i*3+1]=rr(0,7);pos[i*3+2]=rr(-4,4.5);ph.push(rr(0,6))}
      const geo=new T3.BufferGeometry();geo.setAttribute('position',new T3.BufferAttribute(pos,3));const pts=new T3.Points(geo,new T3.PointsMaterial({map:snowy?flakeTex():dotTex(),size:snowy?.24:.07,color:snowy?'#ffffff':'#e9d7a8',transparent:true,depthWrite:false,opacity:snowy?1:.75,fog:false}));pts.frustumCulled=false;sky.add(pts);
      fx.push(dt=>{if(RM)return;for(let i=0;i<n;i++){const j=i*3;if(snowy){pos[j+1]-=(.55+(ph[i]%1)*.5)*dt;pos[j]+=Math.sin(t+ph[i])*.25*dt;if(pos[j+1]<0){pos[j+1]=7;pos[j]=rr(-5,5)}}else{pos[j]+=Math.sin(t*.3+ph[i])*.08*dt;pos[j+1]+=Math.cos(t*.4+ph[i])*.05*dt}}geo.attributes.position.needsUpdate=true})}
    if(w==='wind'){const wt=windTex();
      for(let i=0;i<9;i++){const sp=new T3.Sprite(new T3.SpriteMaterial({map:wt,transparent:true,depthWrite:false,opacity:0,fog:false}));const sc=rr(1.1,1.8);sp.scale.set(sc,sc*.375,1);sp.position.set(rr(-6,6),rr(.9,3.8),rr(-2.5,1.5));sky.add(sp);
        const v=rr(1.6,2.4),ph=rr(0,6),y0=sp.position.y;fx.push(dt=>{if(RM)return;sp.position.x+=v*dt;sp.position.y=y0+Math.sin(t*.9+ph)*.18;const k=(sp.position.x+6.5)/13;sp.material.opacity=.75*Math.sin(Math.PI*Math.min(1,Math.max(0,k)));if(sp.position.x>6.5)sp.position.x=-6.5})}
      const leaf=new T3.Shape();leaf.moveTo(0,-.07);leaf.quadraticCurveTo(.06,0,0,.07);leaf.quadraticCurveTo(-.06,0,0,-.07);const lg=new T3.ShapeGeometry(leaf);
      if(!fall)for(let i=0;i<14;i++){const m=new T3.Mesh(lg,M(['#7cc35a','#a5d66f','#ffb347','#e8792e'][i%4],{ds:true}));m.position.set(rr(-6,6),rr(.4,3.2),rr(-2.5,2.5));sky.add(m);const v=rr(1.4,2.2),ph=rr(0,6);
        fx.push(dt=>{if(RM)return;m.position.x+=v*dt;m.position.y+=Math.sin(t*1.6+ph)*.35*dt;m.rotation.set(Math.sin(t+ph)*1.2,t*.8+ph,Math.sin(t*1.3+ph)*.9);if(m.position.x>6.5)m.position.x=-6.5})}}
    if(w==='storm'){let nf=t+3,fl=0;fx.push(dt=>{if(RM)return;if(t>nf){fl=.35;nf=t+4+rnd()*5}if(fl>0){fl-=dt;hemi.intensity=lightBase+(fl>.2||fl<.1&&fl>.05?2.2:0)}else hemi.intensity=lightBase})}
  }

  /* 확대: 카메라를 당기지 않고 화각만 좁혀서 우산·비를 뚫고 들어가지 않음. lookY 는 보고 있는 높이 */
  const ZMAX=4;let camD=8.6,zoom=1,lookY=1.75;
  function view(){const s=1-1/zoom;lookY=Math.min(1.75+1.7*s,Math.max(1.75-1.75*s,lookY));
    cam.zoom=zoom;cam.position.set(0,lookY+.95,camD);cam.lookAt(0,lookY,0);cam.updateProjectionMatrix()}
  function setZoom(z){zoom=Math.min(ZMAX,Math.max(1,z));if(zoom<1.02)zoom=1;view();
    stage.classList.toggle('zoomed',zoom>1);$('#zTxt').textContent=(Math.round(zoom*10)/10)+'x';$('#zIn').disabled=zoom>=ZMAX;$('#zOut').disabled=$('#zTxt').disabled=zoom<=1}
  $('#zIn').onclick=()=>setZoom(zoom*1.4);$('#zOut').onclick=()=>setZoom(zoom/1.4);$('#zTxt').onclick=()=>setZoom(1);
  function fit(){const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;R.setSize(w,h,false);const a=w/h;cam.aspect=a;const k=(nShown>2?1.28:nShown>1?1.12:1)+(wide?.12:0),dist=Math.min(21,Math.max(8.6,8.6/a)*k);camD=dist;view()}
  const ro=new ResizeObserver(fit);ro.observe(stage);fit();setZoom(1);
  let visible=true;const io=new IntersectionObserver(es=>{visible=es[0].isIntersecting});io.observe(stage);
  // 한 손가락(마우스): 좌우로 돌리기, 확대했을 때는 위아래로 옮겨 보기. 두 손가락: 벌려서 확대
  let drag=null,pinch=null;const pts=new Map();
  const gap=()=>{const [a,b]=[...pts.values()];return Math.hypot(a.x-b.x,a.y-b.y)||1};
  stage.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size===2){drag=null;vel=0;pinch={d:gap(),z:zoom}}else if(pts.size===1)drag={x:e.clientX,y:e.clientY,id:e.pointerId,on:false}});
  stage.addEventListener('pointermove',e=>{const q=pts.get(e.pointerId);if(!q)return;q.x=e.clientX;q.y=e.clientY;
    if(pinch&&pts.size===2){setZoom(pinch.z*gap()/pinch.d);return}
    if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.on&&(Math.abs(dx)>6&&Math.abs(dx)>Math.abs(dy)||zoom>1&&Math.abs(dy)>6)){drag.on=true;try{stage.setPointerCapture(e.pointerId)}catch(_){}}
    if(drag.on){rotY+=dx*.012/Math.sqrt(zoom);vel=dx*.012/Math.sqrt(zoom);if(zoom>1){lookY+=dy*2*camD*Math.tan(cam.fov*Math.PI/360)/zoom/stage.clientHeight;view()}drag.x=e.clientX;drag.y=e.clientY}});
  const end=e=>{pts.delete(e.pointerId);if(pts.size<2)pinch=null;if(!drag||drag.id===e.pointerId)drag=null};
  window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
  // iPhone 은 두 손가락 동작을 페이지 확대로 쓰므로 3D 화면 위에서는 막음
  stage.addEventListener('touchmove',e=>{if(e.touches.length>1&&e.cancelable)e.preventDefault()},{passive:false});
  stage.addEventListener('gesturestart',e=>e.preventDefault());
  // 마우스 휠: 위로 굴리면 확대, 아래로 굴리면 축소. 이미 원래 크기에서 아래로 굴리면 페이지가 스크롤됨
  let wheelAt=0;
  stage.addEventListener('wheel',e=>{const pin=e.ctrlKey||e.metaKey,d=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1),now=performance.now();if(!d)return;
    if(!pin&&d>0&&zoom<=1&&now-wheelAt>300)return;
    e.preventDefault();wheelAt=now;setZoom(zoom*Math.exp(-Math.max(-120,Math.min(120,d))*(pin?.01:.002)))},{passive:false});
  stage.addEventListener('dblclick',e=>{if(!e.target.closest('button'))setZoom(zoom>1?1:2)});
  stage.addEventListener('keydown',e=>{const k=e.key;if(k==='ArrowLeft')rotY-=.3;else if(k==='ArrowRight')rotY+=.3;else if(k==='+'||k==='=')setZoom(zoom*1.4);else if(k==='-')setZoom(zoom/1.4);else if(zoom>1&&(k==='ArrowUp'||k==='ArrowDown')){lookY+=k==='ArrowUp'?.15:-.15;view()}else return;e.preventDefault()});

  let blinkAt=2,blink=0,last=performance.now();
  function loop(now){requestAnimationFrame(loop);const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;if(!visible&&!ph||document.hidden)return;t+=dt;
    if(!drag||!drag.on){rotY+=vel;vel*=.9}root.rotation.y=ph?-.06:rotY;
    if(!RM){charG.position.y=Math.sin(t*2.2)*.02;
      if(pop<1){pop=Math.min(1,pop+dt*2.6);procG.scale.setScalar(1+Math.sin(pop*Math.PI)*.09*(1-pop*.5))}else procG.scale.setScalar(1);
      for(const I of insts){if(I.pop<1){I.pop=Math.min(1,I.pop+dt*2.6);I.root.scale.setScalar(1+Math.sin(I.pop*Math.PI)*.09*(1-I.pop*.5))}else I.root.scale.setScalar(1)}}
    if(t>blinkAt){blink=.13;blinkAt=t+2.4+Math.random()*3}blink-=dt;refs.eyes.forEach(e=>e.scale.y=blink>0?.15:1.3);
    const windy=S.scr==='out'&&S.weather==='wind'&&!RM;
    if(refs.tail)refs.tail.rotation.z=windy?.25+Math.sin(t*7)*.3:.08+Math.sin(t*1.5)*.04;
    if(refs.hair)refs.hair.rotation.z=windy?Math.sin(t*5)*.05:0;
    if(wr.tree)wr.tree.rotation.z=windy?Math.sin(t*2.5)*.05:0;
    if(ph&&GL){fx.forEach(f=>f(dt));stepPuffs(dt);insts.forEach(I=>I.root.scale.setScalar(1));
      // 한 번에 작은 화면 하나씩 돌아가며 + 고른 포즈는 매번
      const n=ph.poses[ph.k++%ph.poses.length];if(n&&n!==ph.poses[ph.sel])draw(n);draw(ph.poses[ph.sel]);return}
    stepBL(dt);stepPuffs(dt);
    fx.forEach(f=>f(dt));R.render(scene,cam);if(ph)ph.cb(cv,null)}
  function draw(pose){scene.updateMatrixWorld(true);stepBL(0,pose);scene.updateMatrixWorld(true);R.render(scene,cam);ph.cb(cv,pose)}
  function photoStart(cb){ph={poses:[],sel:0,cb,k:0,zoom,lookY};vel=0;drag=null;if(zoom>1)setZoom(1)}
  function photoSet(poses,sel){if(ph){ph.poses=poses;ph.sel=sel}}
  function photoEnd(){if(!ph)return;const {zoom:z,lookY:y}=ph;ph=null;if(z>1){setZoom(z);lookY=y;view()}}
  RT.G3={buildChar,buildWorld,photoStart,photoSet,photoEnd};RT.ready=true;
  buildWorld();buildChar();requestAnimationFrame(loop);$('#load').remove();
}
