// 3D 장면(캐릭터, 집, 날씨 연출, 애니메이션)
import {$} from './util.js';
import {BLMAP,HAIR,IT,MOOD,ORDER,SKIN,SKY} from './data.js';
import {RM,RT,S,col,fitOf,moodOf,save,shown} from './state.js';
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
  const sun=new T3.DirectionalLight(0xffffff,1);sun.position.set(4,9,6);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-4.5,right:4.5,top:5,bottom:-4,near:1,far:30});sun.shadow.bias=-.0008;scene.add(sun);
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
    const sh=hip+d.tH*.8,ax=d.tR*.88,spread=.3+off*.9,umb=on('held')==='umbrella';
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
    if(outer==='raincoat'){const g=new T3.Group();g.rotation.x=-.45;H.add(g);add(g,new T3.SphereGeometry(hR*1.16,32,16,0,Math.PI*2,0,Math.PI*.6),M(col('raincoat'),{r:.28,ds:true}))}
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
      if(mk==='vest'){shell(mk,.08,{r:.55});for(let y=hip+.12;y<top-.12;y+=.2)ring(.08,y,.03,dk(c,.88));zip(.08,hip+.05,top-.1,'#d0d4d9')}
    }
    if(outer){const c=col(outer);
      if(outer==='jacket'){shell(outer,.1);sl(outer,.075,.97,{cuff:true});lapel(outer,.1);btn(.1,[hip+.28,hip+.46],dk(c,.6));[-1,1].forEach(sx=>add(T,box(.2,.045,.03),dk(c,.84),[sx*.22,hip+.22,fz(.1,hip+.22)]))}
      if(outer==='windbreaker'){shell(outer,.1,{r:.35});sl(outer,.075,.97,{cuff:true,m:{r:.35}});zip(.1,hip,top-.05,'#ffffff');ring(.1,hip+d.tH*.62,.03,'#ffffff');hood(outer,.1)}
      if(outer==='trench'){shell(outer,.1);hem(outer,.1,d.legH*.42);sl(outer,.075,.97,{cuff:true});lapel(outer,.1);ring(.1,hip+.38,.04,dk(c,.78));add(T,box(.1,.08,.03),'#5d4037',[0,hip+.38,fz(.1,hip+.38)+.03]);[-1,1].forEach(sx=>btn(.1,[hip+.55,hip+.72],dk(c,.55),sx*.12))}
      if(outer==='coat'){shell(outer,.1,{r:.95});hem(outer,.1,d.legH*.45,{r:.95},.08);sl(outer,.075,.97,{cuff:true});ring(.1,top-.08,.05,dk(c,.85));btn(.1,[hip+.1,hip+.32,hip+.54,hip+.76],lt(c,.5))}
      if(pad){shell(outer,.14,{r:.5});for(let y=hip+.1;y<top-.12;y+=.2)ring(.14,y,.035,dk(c,.88));sl(outer,.1,.97,{puff:true,cuff:true,m:{r:.5}});hood(outer,.14);add(T,tor(rAt(d.tR+.14,top-.04)*.92,.085,null,24),M('#f3ece0',{r:1}),[0,top-.04,0],[H2,0,0]);
        if(outer==='longpad'){hem(outer,.14,.28,{r:.5},.14,true);zip(.14,.3,top-.1,'#c8cdd3')}else zip(.14,hip-.05,top-.1,'#c8cdd3')}
      if(outer==='raincoat'){shell(outer,.1,{r:.28});hem(outer,.1,d.legH*.4,{r:.28},.12);sl(outer,.075,.97,{cuff:true,m:{r:.28}});btn(.1,[hip+.2,hip+.42,hip+.64],'#ffffff')}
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
      if(shoes==='boots'||shoes==='rainboots'){const gl=shoes==='rainboots',m=M(c,{r:gl?.25:.7}),h=gl?.52:.42;add(g,cap(.15,.42),m,[0,.09,.075],[H2,0,0],[1,1,.6]);add(g,cyl(d.legR+.05,d.legR+.065,h,16),m,[0,.07+h/2,0]);add(g,tor(d.legR+.065,.045,null,16),gl?lt(c,.4):M('#f3ece0',{r:1}),[0,.07+h,0],[H2,0,0])}
    })}
    // neck, hands, bag
    if(on('neck')){const c=col('scarf'),y=top-.08,rs=Math.max(.3,rAt(d.tR+off,y)+.03);add(T,tor(rs,.11,null,24),M(c,{r:1}),[0,y,0],[H2,0,0]);const tl=new T3.Group();tl.position.set(.13,y-.04,rs+.06);T.add(tl);add(tl,box(.2,.5,.07),M(c,{r:1}),[0,-.25,0]);[-.32,-.42].forEach(yy=>add(tl,box(.205,.045,.075),'#ffffff',[0,yy,0]));refs.tail=tl}
    if(on('hands')){const c=col('gloves');arms.forEach(g=>{add(g,sph(d.aR*1.6,16,12),M(c,{r:.95}),[0,-d.aL+.02,0],null,[1,1.15,.85]);add(g,tor(d.aR*1.3,.04,null,16),lt(c,.5),[0,-d.aL+.2,0],[H2,0,0])})}
    if(on('bag')){const c=col('bag'),Rb=d.tR+off+.06,g1=new T3.Group(),g2=new T3.Group();g1.position.y=tC;g1.rotation.y=.7;g2.rotation.z=.75;T.add(g1);g1.add(g2);add(g2,tor(Rb,.022,null,40),dk(c,.75),null,[H2,0,0]);const bg=new T3.Group();bg.position.set(-Rb-.06,0,0);bg.rotation.z=-.75;g2.add(bg);add(bg,box(.13,.28,.34),c);add(bg,box(.14,.13,.35),dk(c,.85),[0,.08,0]);add(bg,sph(.03,8,6),'#ffd54f',[-.075,.04,0])}
    if(umb){const g=arms[0];g.updateMatrix();const hp=new T3.Vector3(0,-d.aL+.04,0).applyMatrix4(g.matrix);const len=H.position.y+hR+.45-hp.y,U=new T3.Group(),c=col('umbrella'),rr=A?1.25:1.05;
      U.position.copy(hp);U.rotation.set(-Math.atan2(hp.z,len),0,-Math.atan2(-.05-hp.x,len));procG.add(U);
      add(U,cyl(.025,.025,len,8),'#6d5d4b',[0,len/2,0]);add(U,tor(.07,.022,Math.PI,10),'#6d5d4b',[.07,0,0],[0,0,Math.PI]);
      const CG=new T3.Group();CG.position.y=len;U.add(CG);for(let i=0;i<8;i++)add(CG,new T3.SphereGeometry(rr,3,6,i*Math.PI/4,Math.PI/4,0,Math.PI*.42),M(i%2?lt(c,.65):c,{ds:true,r:.45}),[0,-rr*.5,0],null,[1,.5,1]);
      add(CG,cyl(.02,.03,.18,8),'#6d5d4b',[0,.09,0]);refs.umb={x:hp.x,top:hp.y+len,r:rr}}
    pop=0;
  }

  /* ---------- Blender character (여러 명) ---------- */
  const V3=T3.Vector3,Q=T3.Quaternion;
  const bone=(I,n)=>I.bone[n]||I.bone[n.replace('.','')];
  let GL=null,insts=[],nShown=1,procSig='';
  const BL={walk:false};
  function buildChar(){
    const list=shown(),out=S.scr==='out',n=list.length;
    if(!GL){insts.forEach(I=>{I.root.visible=false;I.bub.visible=false});procG.visible=true;RT.P=S.me;const f=fitOf(S.me),ps=JSON.stringify([S.me]);
      if(ps!==procSig){procSig=ps;buildProc(f);pop=0}procMood=out?moodOf(f,S.me.style).k:null;nShown=1;fit();RT.P=S.me;RT.walkIn=false;return}
    if(procG.children.length){clear(procG);refs={eyes:[]};procSig=''}procG.visible=false;
    while(insts.length<n)insts.push(newInst());
    const gap=n>2?1.75:1.55,k=n>2?.85:1;
    insts.forEach((I,i)=>{const p=list[i];I.root.visible=!!p;if(!p){I.bub.visible=false;I.umb&&(I.umb.visible=false);return}
      RT.P=p;I.p=p;const f=fitOf(p);I.fit=f;I.k=k;
      I.root.position.x=(i-(n-1)/2)*gap;
      const fs=JSON.stringify(p);if(fs!==I.fs){if(I.fs)I.pop=0;I.fs=fs;applyBL(I,p,f)}
      I.sc.scale.setScalar((p.age==='adult'?2.15:1.75)*k);
      const md=out?moodOf(f,p.style).k:null;if(md!==I.mood){I.mood=md;I.nextHappy=t+1.2}
      if(RT.walkIn||!I.started){I.started=1;startCyc(I)}
      const nm=p.name||'';setBubble(I,nm,out?MOOD[md][0]:'',md||'home')});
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
  function applyBL(I,p,f){
    I.headS=p.age==='adult'?1:1.15;
    const show=new Map(),put=k=>{const c=col(k,p);(BLMAP[k]||[]).forEach(n=>show.set(n,n.endsWith('_Sole')||n.endsWith('_Band')?'#ffffff':n.endsWith('_Lens')?'#1c2330':n.endsWith('_Fur')?'#f3ece0':n.endsWith('_Pom')?lt(c,.75):n.endsWith('_Zip')?'#e4e4e4':n.endsWith('_Btn')?dk(c,.5):n.endsWith('_Lapel')?dk(c,.88):n.endsWith('_Belt')||n.endsWith('_Tie')?dk(c,.9):c))};
    ORDER.forEach(s=>{const k=f.get(s);if(k)put(k)});
    /* 가방 끈은 입은 겉옷 겉면을 따라가는 모양을 고름 */
    if(f.get('bag')){const o=f.get('outer'),v={jacket:'Jacket',cardigan:'Jacket',windbreaker:'Jacket',hoodzip:'Jacket',leather:'Jacket',shorttrench:'Jacket',coat:'Coat',trench:'Coat',shortpad:'ShortPad',longpad:'LongPad',raincoat:'Raincoat'}[o]||(f.get('mid')==='vest'?'Vest':f.get('mid')==='cardigan'?'Jacket':'');show.set('Cloth_Bag'+(v?'_'+v:''),col('bag',p))}
    if(show.has('Cloth_Scarf')&&f.get('outer')){show.set('Cloth_Scarf_Out',show.get('Cloth_Scarf'));show.delete('Cloth_Scarf');show.delete('Cloth_LongPad_Fur')}
    const hairN={f:'Hair_Long',m:'Hair_Short',n:'Hair_Bob'}[p.style],covered=f.get('hat')==='beanie'||f.get('outer')==='raincoat',skin=SKIN[p.skin][0],
      fixed={Eye_Lash:'#2b2220',Eyes:'#2b2220',Eyes_Happy:'#2b2220',Eye_Shine:'#ffffff',Mouth_Smile:'#a0463c',Mouth_Open:'#8a2f2f',Mouth_O:'#8a2f2f',Cheeks:'#ff9aa2'};
    /* 겉옷이 완전히 덮는 몸 부위·안쪽 옷은 숨김 (튀어나오지 않게) — Blender 에서 계산한 hides 목록 */
    const hid=new Set();for(const n of show.keys()){const h=I.mesh[n]&&I.mesh[n].userData.hides;if(h)h.split(',').forEach(x=>x&&hid.add(x))}
    for(const [n,o] of Object.entries(I.mesh)){
      if(n.startsWith('Cloth_')){o.visible=show.has(n)&&!hid.has(n);if(o.visible)o.material.color.set(show.get(n))}
      else if(n.startsWith('Body')){o.visible=!hid.has(n);o.material.color.set(skin)}
      else if(n.startsWith('Hair_')){o.visible=n==='Hair_Cap'||(n==='Hair_Bangs'&&!covered)||n===hairN;o.material.color.set(HAIR[p.hair][0])}
      else if(n==='Head')o.material.color.set(skin);
      else if(fixed[n])o.material.color.set(fixed[n]);
    }
    I.masked=f.get('mouth')==='mask';
    if(I.mesh.Cloth_Raincoat)I.mesh.Cloth_Raincoat.material.roughness=.3;
    /* 겉옷 질감: 바람막이는 반짝, 가디건은 포근한 니트, 자켓은 보통 */
    if(I.mesh.Cloth_Jacket)I.mesh.Cloth_Jacket.material.roughness={windbreaker:.32,leather:.28,cardigan:1,hoodzip:1}[f.get('outer')]??.8;
    if(I.mesh.Cloth_Boots)I.mesh.Cloth_Boots.material.roughness=f.get('shoes')==='rainboots'?.22:.5;
    I.fem=p.style==='f';
    if(I.mesh.Eye_Shine)I.mesh.Eye_Shine.material.emissive.set('#777777');
    if(I.umb){I.umb.parent.remove(I.umb);clear(I.umb);I.umb=null}
    const hk=f.get('held');
    if((hk==='umbrella'||hk==='parasol')&&bone(I,'hand.R')){const U=new T3.Group(),c=col(hk,p),par=hk==='parasol',len=.82,rr=par?.46:.55;
      const stick=add(U,cyl(.012,.012,1,8),par?'#ffffff':'#6d5d4b',[0,.5,0]);add(U,tor(.035,.011,Math.PI,10),par?'#ffffff':'#6d5d4b',[.035,0,0],[0,0,Math.PI]);
      const CG=new T3.Group();CG.position.y=len;U.add(CG);for(let i=0;i<8;i++)add(CG,new T3.SphereGeometry(rr,3,6,i*Math.PI/4,Math.PI/4,0,Math.PI*.42),M(i%2?lt(c,par?.35:.65):c,{ds:true,r:.45}),[0,-rr*.5,0],null,[1,.5,1]);
      if(par)for(let i=0;i<24;i++){const a=i/24*Math.PI*2;add(CG,sph(.035,8,6),'#ffffff',[Math.cos(a)*rr*.97,-rr*.5+Math.cos(Math.PI*.42)*rr*.5,Math.sin(a)*rr*.97],null,[1,.6,1])}  // 레이스 테두리
      add(CG,cyl(.01,.015,.09,8),par?'#ffffff':'#6d5d4b',[0,.045,0]);U.userData={cg:CG,stick,rr,rain:!par};I.umb=U;bone(I,'hand.R').add(U)}
  }
  /* 말풍선: 이름 + 기분 */
  const BUBC={home:'#ffffff',good:'#e3f8e9',cold:'#dbe9ff',hot:'#ffe1d6',wet:'#e2e8ef',dust:'#f6ecd0'};
  function setBubble(I,name,txt,kind){
    const key=[name,txt,kind,fontsOK].join('|');if(I.bkey===key){I.bub.visible=!!(name||txt);return}I.bkey=key;
    if(!name&&!txt){I.bub.visible=false;return}
    const c=document.createElement('canvas'),g=c.getContext('2d'),F1="36px Jua, 'Gowun Dodum', sans-serif",F2="44px Jua, 'Gowun Dodum', sans-serif";
    g.font=F1;const w1=name?g.measureText(name).width:0;g.font=F2;const w2=txt?g.measureText(txt).width:0;
    const W=Math.ceil(Math.max(w1,w2)+60),H=(name?46:0)+(txt?56:0)+28,T=22;c.width=W;c.height=H+T;
    g.fillStyle=BUBC[kind]||'#ffffff';g.strokeStyle='rgba(31,42,53,.18)';g.lineWidth=3;
    const r=26;g.beginPath();g.moveTo(r,2);g.lineTo(W-r,2);g.quadraticCurveTo(W-2,2,W-2,r);g.lineTo(W-2,H-r);g.quadraticCurveTo(W-2,H,W-r,H);g.lineTo(W/2+16,H);g.lineTo(W/2,H+T-2);g.lineTo(W/2-16,H);g.lineTo(r,H);g.quadraticCurveTo(2,H,2,H-r);g.lineTo(2,r);g.quadraticCurveTo(2,2,r,2);g.closePath();g.fill();g.stroke();
    g.textAlign='center';g.textBaseline='middle';let y=14;
    if(name){g.font=F1;g.fillStyle='#e8553f';g.fillText(name,W/2,y+23);y+=46}
    if(txt){g.font=F2;g.fillStyle='#1f2a35';g.fillText(txt,W/2,y+28)}
    const tex=new T3.CanvasTexture(c);tex.anisotropy=4;
    if(I.bub.material.map)I.bub.material.map.dispose();I.bub.material.map=tex;I.bub.material.needsUpdate=true;
    const s=.0044;I.bub.scale.set(c.width*s,c.height*s,1);I.bub.visible=true;
  }
  let fontsOK=0;if(document.fonts)document.fonts.ready.then(()=>{fontsOK=1;if(RT.ready)buildChar()});
  function playOnce(I,n){const a=I.act[n];if(!a)return;I.one=n;I.oneEnd=t+I.len[n]-.25;a.reset().setLoop(T3.LoopOnce,1);a.clampWhenFinished=true;switchTo(I,n)}
  function switchTo(I,n){if(I.cur===n)return;const nx=I.act[n];if(!nx)return;const pv=I.act[I.cur];if(n!==I.one)nx.setLoop(T3.LoopRepeat,Infinity);nx.reset().setEffectiveWeight(1).fadeIn(.3).play();if(pv)pv.fadeOut(.3);I.cur=n}
  /* 처음 보일 때 안녕 → 웃기 → 걷기 차례로. 집에서는 계속 반복, 밖에서는 한 번 하고 기분 표현 */
  const CYC=['Wave','Happy','Walk'];
  function startCyc(I){I.cyc=true;I.cycI=0;I.cycNext=t;I.cycLoop=S.scr!=='out';I.one=null;I.walkUntil=0}
  function stepCyc(I){
    if(!I.cyc||I.one||I.walkUntil>t||t<I.cycNext)return;
    if(!I.cycLoop&&(I.cycI>=CYC.length||I.fit.has('held'))){I.cyc=false;I.nextHappy=t+4;return}
    const a=CYC[I.cycI%CYC.length];I.cycI++;
    if(a==='Walk'){I.walkUntil=t+3.2;I.cycNext=t+3.2+1.4}else{playOnce(I,a);I.cycNext=I.oneEnd+.6}
  }
  function blBase(I){if(BL.walk||I.walkUntil>t)return'Walk';if(I.fit.has('held'))return'Umbrella';const m=I.mood;return m==='cold'||m==='wet'?'Shiver':m==='hot'?'Hot':'Idle'}
  const qa=new Q(),qb=new Q(),va=new V3(),vb=new V3();
  function stepBL(dt){
    umbs.length=0;
    if(procG.visible&&refs.umb){const u=refs.umb;va.set(u.x,u.top,0);charG.localToWorld(va);umbs.push({x:va.x,z:va.z,top:va.y,r:u.r})}
    if(!GL)return;
    for(const I of insts){if(!I.root.visible)continue;
      if(I.one&&t>I.oneEnd)I.one=null;
      const md=I.mood;stepCyc(I);
      if(md==='good'&&!I.cyc&&!I.one&&!BL.walk&&I.walkUntil<t&&t>I.nextHappy){I.nextHappy=t+6+Math.random()*4;if(!I.fit.has('held'))playOnce(I,'Happy')}
      const base=blBase(I);switchTo(I,I.one||base);
      if(!RM||I.one||base==='Walk')I.mixer.update(dt);
      const hb=bone(I,'head');if(hb)hb.scale.setScalar(I.headS||1);
      if(I.umb){I.umb.visible=true;I.umb.parent.getWorldQuaternion(qa);root.getWorldQuaternion(qb);I.umb.quaternion.copy(qa.invert().multiply(qb));
        // 덮개가 항상 머리보다 위에 오도록 손잡이 길이를 매 프레임 맞춤
        const u=I.umb.userData;I.umb.getWorldPosition(va);const sy=I.umb.getWorldScale(vb).y||1;headPos(I,vb);
        const L=Math.max(.82,(vb.y+.12*I.k-va.y)/sy+.44*u.rr);u.cg.position.y=L;u.stick.scale.y=L;u.stick.position.y=L/2;
        if(u.rain){u.cg.getWorldPosition(va);umbs.push({x:va.x,z:va.z,top:va.y,r:1.2*I.k})}}
      const happy=I.one==='Wave'||I.one==='Happy',blinkOn=blink>0&&!happy,sad=!!md&&md!=='good',pant=md==='hot'&&!RM&&Math.sin(t*15+I.root.position.x)>0,mk=I.masked,m=I.mesh,vis=(n,v)=>{if(m[n])m[n].visible=v};
      vis('Eyes',!happy&&!blinkOn);vis('Eye_Shine',!happy&&!blinkOn);vis('Eyes_Happy',happy||blinkOn);
      vis('Mouth_Open',!mk&&(happy||pant));vis('Mouth_O',!mk&&!happy&&sad&&!pant);vis('Mouth_Smile',!mk&&!happy&&!sad);vis('Cheeks',!mk&&I.fem);vis('Eye_Lash',I.fem&&!happy&&!blinkOn);
      if(I.bub.visible){headPos(I,va);I.bub.position.copy(va);I.bub.position.y+=(I.umb?.95:.45)*I.k}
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
    if(S.scr==='out'&&!RM){
      if(GL){for(const I of insts){if(!I.root.visible)continue;const hot=I.mood==='hot',cold=(I.mood==='cold'||I.mood==='wet')&&S.temp<=8;if((hot||cold)&&t>(I.nextPuff||0)){I.nextPuff=t+(hot?.45:.9)+Math.random()*.2;spawnPuff(hot,headPos(I,new V3()),I.k)}}}
      else if((procMood==='hot'||(procMood==='cold'||procMood==='wet')&&S.temp<=8)&&t>procPuff){const hot=procMood==='hot';procPuff=t+(hot?.45:.9);spawnPuff(hot,headPos(null,new V3()),1)}}
    for(let i=puffs.length-1;i>=0;i--){const m=puffs[i],u=m.userData;u.life-=dt;if(u.hot)u.v.y-=3.2*dt;m.position.addScaledVector(u.v,dt);
      if(u.hot)m.material.opacity=Math.min(.95,u.life*1.5);else{m.scale.setScalar(u.k*(.6+(1.3-u.life)*1.4));m.material.opacity=Math.max(0,Math.min(.4,u.life*.4))}
      if(u.life<=0){scene.remove(m);m.geometry.dispose();m.material.dispose();puffs.splice(i,1)}}
  }
  /* character.glb: 같은 폴더(GitHub Pages 등) 먼저, 없으면 claude.ai 에셋 */
  const GLB=['character.glb','/_blob/5346f49c92abe6275d6860875c9c87cc'];
  const tryGLB=i=>{if(i>=GLB.length){RT.blState='fail';refresh(false);return}new T3.GLTFLoader().load(GLB[i],setupBL,undefined,()=>tryGLB(i+1))};
  if(T3.GLTFLoader)tryGLB(0);else RT.blState='fail';

  let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,rr=(a,b)=>a+rnd()*(b-a);
  function spot(){for(let i=0;i<50;i++){const a=rnd()*Math.PI*2,r=1.15+rnd()*1.95,x=Math.cos(a)*r,z=Math.sin(a)*r;if(z>.8&&Math.abs(x)<1.5)continue;if(Math.hypot(x+2.15,z+1.25)<.85||Math.hypot(x-2.25,z+.9)<.75||Math.hypot(x-2.3,z-.55)<.6)continue;return[x,z]}return[2.9,-.3]}
  function flakeTex(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.translate(32,32);g.strokeStyle='#ffffff';g.lineCap='round';g.shadowColor='rgba(150,190,230,.9)';g.shadowBlur=3;
    for(let k=0;k<6;k++){g.save();g.rotate(k*Math.PI/3);g.lineWidth=4;g.beginPath();g.moveTo(0,0);g.lineTo(0,-27);g.stroke();g.lineWidth=3;
      [[-12,7],[-20,6]].forEach(([y,w])=>{g.beginPath();g.moveTo(0,y);g.lineTo(-w,y-w);g.moveTo(0,y);g.lineTo(w,y-w);g.stroke()});g.restore()}
    g.fillStyle='#ffffff';g.beginPath();g.arc(0,0,4,0,7);g.fill();return new T3.CanvasTexture(c)}
  function windTex(){// 부드럽게 말리는 바람 한 줄기 (끝이 동그랗게 감김, 양 끝은 흐려짐)
    const c=document.createElement('canvas');c.width=256;c.height=96;const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,256,0);
    gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.35,'rgba(255,255,255,.9)');gr.addColorStop(1,'rgba(255,255,255,.95)');
    g.strokeStyle=gr;g.lineWidth=7;g.lineCap='round';g.beginPath();g.moveTo(8,62);g.bezierCurveTo(70,40,140,78,196,56);g.bezierCurveTo(236,40,232,12,206,16);g.bezierCurveTo(186,20,188,44,206,42);g.stroke();
    return new T3.CanvasTexture(c)}
  function dotTex(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.55,'rgba(255,255,255,.9)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return new T3.CanvasTexture(c)}
  /* 부드러운 덩어리(나무 잎, 덤불): 아래는 어둡고 위는 밝게 */
  const vt=new T3.Vector3();
  function blob(r,sd,c1,c2,flat=.4){const g=new T3.SphereGeometry(r,40,28),p=g.attributes.position,cols=[],A=new T3.Color(c1),B=new T3.Color(c2),C=new T3.Color();
    for(let i=0;i<p.count;i++){vt.fromBufferAttribute(p,i);const nx=vt.x/r,ny=vt.y/r,nz=vt.z/r;
      vt.multiplyScalar(1+.06*Math.sin(nx*3.1+sd)*Math.cos(nz*2.7+sd*1.7)+.04*Math.sin(ny*4.3+sd*2.3));
      if(vt.y<-r*flat)vt.y=-r*flat+(vt.y+r*flat)*.25;p.setXYZ(i,vt.x,vt.y,vt.z);
      C.copy(A).lerp(B,Math.min(1,Math.max(0,(vt.y/r+.35)/1.25)));cols.push(C.r,C.g,C.b)}
    g.setAttribute('color',new T3.Float32BufferAttribute(cols,3));g.computeVertexNormals();return g}
  const VM=()=>new T3.MeshStandardMaterial({vertexColors:true,roughness:.9});
  function sunTex(part){const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d'),C=256;
    if(part==='glow'){const gr=g.createRadialGradient(C,C,60,C,C,256);gr.addColorStop(0,'rgba(255,236,150,.85)');gr.addColorStop(.5,'rgba(255,214,90,.35)');gr.addColorStop(1,'rgba(255,214,90,0)');g.fillStyle=gr;g.fillRect(0,0,512,512)}
    else if(part==='rays'){for(let i=0;i<12;i++){g.save();g.translate(C,C);g.rotate(i*Math.PI/6);g.fillStyle=i%2?'#ffc24a':'#ff9f2e';g.beginPath();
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
  function puffTex(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.42,'rgba(255,255,255,.9)');gr.addColorStop(.72,'rgba(255,255,255,.35)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);return new T3.CanvasTexture(c)}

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
    clear(world);clear(sky);fx=[];seed=7;wr={};
    if(S.scr==='home'){buildRoom();return}
    const w=S.weather,se=S.season,snowy=w==='snow',wet=w==='rain'||w==='storm',skyC=SKY[w];
    scene.background=new T3.Color(skyC);
    const fog={dust:[4,17],storm:[8,26],rain:[10,32],snow:[10,34]}[w]||[22,70];scene.fog=new T3.Fog(skyC,fog[0],fog[1]);
    const L={sun:[.9,.68],cloud:[.5,.72],wind:[.82,.68],rain:[.45,.66],storm:[.36,.58],snow:[.5,.72],dust:[.5,.66]}[w];
    sun.intensity=L[0];hemi.intensity=lightBase=L[1];
    let grass=snowy?'#f3f7fb':{spring:'#9fd36a',summer:'#5fbf4a',fall:'#d8b25c',winter:'#c2c79a'}[se];if(wet)grass=dk(grass,.85);
    add(world,cyl(3.3,2.6,.8,48),'#a87b54',[0,-.5,0]);const gr=add(world,cyl(3.34,3.34,.18,48),grass,[0,-.09,0]);gr.castShadow=false;
    // 나무: 굵은 줄기 + 부드러운 잎 덩어리 하나
    const tree=new T3.Group();tree.position.set(-2.15,0,-1.25);world.add(tree);wr.tree=tree;
    const xmas=S.temp<=1;
    if(xmas){// 크리스마스 트리: 겹겹이 쌓인 전나무 + 장식 공 + 별 (+ 눈 덮인 끝)
      // 나무 기둥(껍질 결 + 뿌리)이 잎 아래로 보이게
      add(tree,cyl(.13,.2,1.0,12),'#7a4f33',[0,.5,0]);for(let k=0;k<5;k++){const a=k/5*Math.PI*2;add(tree,cyl(.012,.012,.7,5),'#5d3a22',[Math.cos(a)*.15,.45,Math.sin(a)*.15])}
      [0,2.1,4.2].forEach(a=>add(tree,new T3.ConeGeometry(.09,.35,8),'#6d4428',[Math.cos(a)*.2,.08,Math.sin(a)*.2],[Math.sin(a)*.9,0,-Math.cos(a)*.9]));
      const tiers=[[1.0,.85,1.05],[.82,.78,1.55],[.62,.7,2.02],[.42,.58,2.45]];
      tiers.forEach(([r,h,y],i)=>{add(tree,new T3.ConeGeometry(r,h,22),M(i%2?'#2e7d32':'#357a38',{r:.9}),[0,y,0]);if(snowy||S.temp<=0)add(tree,new T3.ConeGeometry(r*.55,h*.38,22),'#ffffff',[0,y+h*.32,0])});
      const BALL=['#e53935','#ffd54f','#42a5f5','#ec407a','#ffffff'];
      tiers.forEach(([r,h,y],i)=>{for(let k=0;k<6-i;k++){const a=k/(6-i)*Math.PI*2+i,rad=r*.78;add(tree,sph(.065,12,10),M(BALL[(k+i)%5],{r:.25,m:.3}),[Math.cos(a)*rad,y-h*.32,Math.sin(a)*rad])}});
      const star=new T3.Shape();for(let k=0;k<10;k++){const a=k/10*Math.PI*2+Math.PI/2,r=k%2?.09:.2;star[k?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)}
      const st=add(tree,new T3.ExtrudeGeometry(star,{depth:.05,bevelEnabled:true,bevelSize:.015,bevelThickness:.015,bevelSegments:2}),M('#ffd54f',{e:0xffb300}),[0,2.86,-.025]);
      fx.push(()=>{st.rotation.y=t*.8})}
    if(!xmas){
    add(tree,cyl(.11,.2,1.55,12),'#8a5a3b',[0,.77,0]);add(tree,cyl(.04,.07,.6,8),'#8a5a3b',[.2,1.3,0],[0,0,-.7]);add(tree,cyl(.04,.07,.55,8),'#8a5a3b',[-.18,1.35,.05],[0,0,.75]);
    const LEAF={spring:['#ee8fb0','#ffd8e6'],summer:['#3c8a37','#86cf5e'],fall:['#c9562a','#ffb347'],winter:null}[se];
    if(LEAF){const top=snowy?'#f4f8ff':LEAF[1];add(tree,blob(.98,1.3,LEAF[0],top),VM(),[0,2.05,0],null,[1.05,.88,1]);add(tree,blob(.6,4.1,LEAF[0],top),VM(),[.42,2.55,-.1],null,[1,.85,1])}
    else{[[-.5,.5],[.45,-.45],[0,.15]].forEach(([z,x],i)=>add(tree,cyl(.03,.055,.8,6),'#8a5a3b',[x*.5,1.6+i*.15,z*.2],[0,0,x]));if(snowy)add(tree,sph(.2,16,10),'#ffffff',[0,1.5,0],null,[1,.4,1])}
    }
    const BU={spring:['#4f9a3a','#9ad66a'],summer:['#2f7d2c','#6cc24f'],fall:['#c4642a','#f0a04a'],winter:['#6f7d55','#a3ad80']}[se],btop=snowy?'#ffffff':BU[1];
    add(world,blob(.5,2.2,BU[0],btop),VM(),[2.25,.28,-.9],null,[1,.8,1]);add(world,blob(.36,3.7,BU[0],btop),VM(),[2.7,.2,-.5],null,[1,.8,1]);
    if(se==='spring'&&!snowy)for(let i=0;i<14;i++){const[x,z]=spot();add(world,cyl(.015,.015,.22,5),'#4f9a3a',[x,.11,z]);add(world,sph(.065,10,8),['#ff7aa2','#ffd54f','#ffffff','#b388ff'][i%4],[x,.24,z])}
    if(se==='summer'&&!snowy)for(let i=0;i<14;i++){const[x,z]=spot();for(let j=0;j<3;j++)add(world,new T3.ConeGeometry(.05,.24,5),'#3f9e3a',[x+j*.06-.06,.1,z],[0,0,(j-1)*.35])}
    if(se==='fall'&&!snowy)for(let i=0;i<18;i++){const[x,z]=spot();add(world,cyl(.09,.09,.012,10),['#e8572e','#ff9b42','#c0392b','#f4b400'][i%4],[x,.012,z],[0,rnd()*3,0],[1.6,1,1])}
    if(snowy){for(let i=0;i<7;i++){const[x,z]=spot();add(world,sph(.3,14,10),'#ffffff',[x,0,z],null,[1,.35,1])}
      const sm=new T3.Group();sm.position.set(2.3,0,.55);sm.scale.setScalar(.6);sm.rotation.y=-.5;world.add(sm);add(sm,sph(.42,20,14),'#ffffff',[0,.38,0]);add(sm,sph(.3,20,14),'#ffffff',[0,.95,0]);add(sm,new T3.ConeGeometry(.05,.22,8),'#ff8a3d',[0,.95,.36],[H2,0,0]);[-1,1].forEach(sx=>add(sm,sph(.035,8,6),'#222222',[sx*.1,1.03,.26]));add(sm,tor(.25,.06,null,16),'#e53935',[0,.72,0],[H2,0,0])}
    if(wet){[[1.4,1.4,.42],[-1.6,.9,.34],[.9,-1.9,.38]].forEach(([x,z,r])=>{add(world,cyl(r,r,.01,24),M('#7ea6c8',{r:.15,m:.2}),[x,.006,z]).castShadow=false;for(let k=0;k<2;k++){const m=new T3.Mesh(tor(r*.5,.012,null,24),new T3.MeshBasicMaterial({color:'#e6f2ff',transparent:true}));m.position.set(x,.02,z);m.rotation.x=H2;world.add(m);const ph=rnd();fx.push(dt=>{const s=(t*.7+ph+k*.5)%1;m.scale.setScalar(.2+s*1.6);m.material.opacity=1-s})}})}
    // sky
    if(w==='sun'||w==='wind'){const g=storySun(1);g.position.set(2.1,4.0,-4);sky.add(g)}
    // 구름: 부드러운 솜 뭉치(빌보드)
    const cl={sun:[2,'#ffffff',.25,.95],cloud:[6,'#f2f5f8',.15,.95],wind:[4,'#ffffff',.9,.9],rain:[7,'#b3bcc6',.2,.97],storm:[9,'#7f8b97',.3,.98],snow:[6,'#eef2f7',.12,.95],dust:[4,'#efe2c0',.1,.8]}[w];
    const tx=puffTex(),under=dk(cl[1],.86);
    for(let i=0;i<cl[0];i++){const g=new T3.Group(),s=rr(.8,1.3);g.position.set(rr(-6,6),w==='storm'?rr(3.3,4.2):rr(3.7,4.9),rr(-6,-3));sky.add(g);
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
      for(let i=0;i<14;i++){const m=new T3.Mesh(lg,M(['#7cc35a','#a5d66f','#ffb347','#e8792e'][i%4],{ds:true}));m.position.set(rr(-6,6),rr(.4,3.2),rr(-2.5,2.5));sky.add(m);const v=rr(1.4,2.2),ph=rr(0,6);
        fx.push(dt=>{if(RM)return;m.position.x+=v*dt;m.position.y+=Math.sin(t*1.6+ph)*.35*dt;m.rotation.set(Math.sin(t+ph)*1.2,t*.8+ph,Math.sin(t*1.3+ph)*.9);if(m.position.x>6.5)m.position.x=-6.5})}}
    if(w==='storm'){let nf=t+3,fl=0;fx.push(dt=>{if(RM)return;if(t>nf){fl=.35;nf=t+4+rnd()*5}if(fl>0){fl-=dt;hemi.intensity=lightBase+(fl>.2||fl<.1&&fl>.05?2.2:0)}else hemi.intensity=lightBase})}
  }

  function fit(){const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;R.setSize(w,h,false);const a=w/h;cam.aspect=a;const k=nShown>2?1.28:nShown>1?1.12:1,dist=Math.min(21,Math.max(8.6,8.6/a)*k);cam.position.set(0,2.7,dist);cam.lookAt(0,1.75,0);cam.updateProjectionMatrix()}
  const ro=new ResizeObserver(fit);ro.observe(stage);fit();
  let visible=true;const io=new IntersectionObserver(es=>{visible=es[0].isIntersecting});io.observe(stage);
  // drag
  let drag=null;
  stage.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;drag={x:e.clientX,y:e.clientY,id:e.pointerId,on:false}});
  stage.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x;if(!drag.on&&Math.abs(dx)>6&&Math.abs(dx)>Math.abs(e.clientY-drag.y)){drag.on=true;try{stage.setPointerCapture(e.pointerId)}catch(_){}}if(drag.on){rotY+=dx*.012;vel=dx*.012;drag.x=e.clientX;drag.y=e.clientY}});
  const end=()=>{drag=null};stage.addEventListener('pointerup',end);stage.addEventListener('pointercancel',end);
  stage.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){rotY-=.3;e.preventDefault()}if(e.key==='ArrowRight'){rotY+=.3;e.preventDefault()}});

  let blinkAt=2,blink=0,last=performance.now();
  function loop(now){requestAnimationFrame(loop);const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;if(!visible||document.hidden)return;t+=dt;
    if(!drag||!drag.on){rotY+=vel;vel*=.9}root.rotation.y=rotY;
    if(!RM){charG.position.y=Math.sin(t*2.2)*.02;
      if(pop<1){pop=Math.min(1,pop+dt*2.6);procG.scale.setScalar(1+Math.sin(pop*Math.PI)*.09*(1-pop*.5))}else procG.scale.setScalar(1);
      for(const I of insts){if(I.pop<1){I.pop=Math.min(1,I.pop+dt*2.6);I.root.scale.setScalar(1+Math.sin(I.pop*Math.PI)*.09*(1-I.pop*.5))}else I.root.scale.setScalar(1)}}
    if(t>blinkAt){blink=.13;blinkAt=t+2.4+Math.random()*3}blink-=dt;refs.eyes.forEach(e=>e.scale.y=blink>0?.15:1.3);
    const windy=S.scr==='out'&&S.weather==='wind'&&!RM;
    if(refs.tail)refs.tail.rotation.z=windy?.25+Math.sin(t*7)*.3:.08+Math.sin(t*1.5)*.04;
    if(refs.hair)refs.hair.rotation.z=windy?Math.sin(t*5)*.05:0;
    if(wr.tree)wr.tree.rotation.z=windy?Math.sin(t*2.5)*.05:0;
    stepBL(dt);stepPuffs(dt);
    fx.forEach(f=>f(dt));R.render(scene,cam)}
  /* 지금 장면을 한 장 그려서 2D 캔버스로 복사 */
  function shot(){
    scene.updateMatrixWorld(true);stepBL(0);scene.updateMatrixWorld(true);
    insts.forEach(I=>I.root.scale.setScalar(1));procG.scale.setScalar(1);
    R.render(scene,cam);
    const c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;c.getContext('2d').drawImage(cv,0,0);return c;
  }
  RT.G3={buildChar,buildWorld,shot};RT.ready=true;
  buildWorld();buildChar();requestAnimationFrame(loop);$('#load').remove();
}
