/* EMPARS v2.76 — محیط سه‌بعدی واقعی و قابل چرخش، آفلاین و بدون CDN.
 * WebGL سبک روی گوشی: هر دیوار و کف سطح جدا، کاشی با سایز/بند/چیدمان
 * دقیق، تجهیزات پخ‌دار با متریال و سایهٔ تماس، نور نرم و برچسب بیرون صحنه. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcRoomViewer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SURFACES = ['facing', 'left', 'right', 'back', 'floor'];
  const B = (x,y,z,sx,sy,sz,c,kind) => ({type:'box',p:[x,y,z],s:[sx,sy,sz],c,kind:kind||'matte'});
  const RB = (x,y,z,sx,sy,sz,c,kind,r) => ({type:'rbox',p:[x,y,z],s:[sx,sy,sz],c,kind:kind||'matte',r:r||.035});
  const CY = (x,y,z,rx,rz,h,c,kind,top,seg) => ({type:'cyl',p:[x,y,z],rx,rz,h,c,kind:kind||'matte',top:top==null?1:top,seg:seg||24});
  const SP = (x,y,z,rx,ry,rz,c,kind) => ({type:'sphere',p:[x,y,z],s:[rx,ry,rz],c,kind:kind||'matte'});
  const PL = (x,y,z,w,h,c,ry,kind,rx,alpha) => ({type:'plane',p:[x,y,z],s:[w,h],c,ry:ry||0,rx:rx||0,kind:kind||'matte',alpha});
  const TO = (x,y,z,R,tube,sx,sz,c,kind,axis) => ({type:'torus',p:[x,y,z],R,tube,s:[sx||1,sz||1],c,kind:kind||'matte',axis:axis||'xz'});
  const TU = (points,r,c,kind) => ({type:'tube',points,r,c,kind:kind||'metal'});
  const LA = (x,y,z,profile,sx,sz,c,kind,seg,openTop) => ({type:'lathe',p:[x,y,z],profile,s:[sx||1,sz||1],c,kind:kind||'ceramic',seg:seg||28,openTop:!!openTop});
  const DI = (x,y,z,rx,rz,c,kind,ry,alpha) => ({type:'disc',p:[x,y,z],s:[rx,rz],c,kind:kind||'matte',ry:ry==null?null:ry,alpha});
  const SH = (x,z,rx,rz,a) => ({type:'shadow',p:[x,.012,z],s:[rx,rz],c:'#2b1d12',kind:'shadow',alpha:a==null?.30:a});
  const AR = (x,y,z,w,h,c,ry,kind) => ({type:'arch',p:[x,y,z],s:[w,h],c,ry:ry||0,kind:kind||'wood'});

  const IVORY='#f4efe5', LINEN='#e7ddcd', BOUCLE='#ded2bf', OAK='#a9825f', WALNUT='#6f5138',
    BRASS='#b08a57', CHROME='#c9d1d3', BLACK='#2e2e30', SAGE='#8b9a84', LEAF='#5f7a55', STONE='#e9e2d4';

  function shrub(x,z,s,y) {
    s=s||1; y=y==null?.48:y;
    return [SP(x,y,z,.34*s,.30*s,.30*s,LEAF,'leaf'),SP(x-.25*s,y+.08,z+.08,.25*s,.24*s,.24*s,'#6d8a60','leaf'),
      SP(x+.26*s,y+.05,z-.06,.27*s,.25*s,.25*s,'#546f4c','leaf'),SP(x+.02,y+.28*s,z,.28*s,.24*s,.27*s,'#718f62','leaf')];
  }
  function plant(x,z,s) {
    s=s||1;
    return [SH(x,z,.34*s,.34*s,.26),LA(x,0,z,[[.16,0],[.24,.04],[.28,.34],[.25,.42]],s,s,'#b7a58d','stone'),
      TU([[x,.38*s,z],[x-.08*s,.86*s,z+.03]],.018*s,WALNUT,'wood'),TU([[x,.38*s,z],[x+.14*s,.98*s,z-.05]],.015*s,WALNUT,'wood'),
      TU([[x,.38*s,z],[x+.02,1.12*s,z+.10]],.013*s,WALNUT,'wood'),
      SP(x-.18*s,.98*s,z+.05,.24*s,.16*s,.20*s,LEAF,'leaf'),SP(x+.24*s,1.08*s,z-.08,.27*s,.18*s,.22*s,'#6d8a60','leaf'),
      SP(x+.02,1.28*s,z+.12,.30*s,.20*s,.25*s,'#718f62','leaf')];
  }
  function windowUnit(x,y,z,w,h,ry) {
    const side=Math.abs(Math.sin(ry*Math.PI/180))>.5, d=.055;
    const frame=(cx,cy,cz,sx,sy,sz)=>RB(cx,cy,cz,sx,sy,sz,'#f7f2e8','gloss',.012);
    const out=[PL(x,y,z,w,h,'#bfd6dc',ry,'glass')];
    if(side){
      out.push(frame(x,y+h/2,z,d,.07,w),frame(x,y-h/2,z,d,.07,w),frame(x,y,z-w/2,d,h,.07),frame(x,y,z+w/2,d,h,.07),
        frame(x,y,z,d,h,.035),frame(x,y,z,d,.035,w));
    }else{
      out.push(frame(x,y+h/2,z,w,.07,d),frame(x,y-h/2,z,w,.07,d),frame(x-w/2,y,z,.07,h,d),frame(x+w/2,y,z,.07,h,d),
        frame(x,y,z,.035,h,d),frame(x,y,z,w,.035,d));
    }
    return out;
  }
  function curtain(x,y,z,w,h,ry) {
    const out=[],side=Math.abs(Math.sin(ry*Math.PI/180))>.5;
    for(let i=0;i<7;i++){
      const t=-w/2+(i+.5)*w/7, wave=(i%2?.025:-.025);
      out.push(side?RB(x+wave,y,z+t,.035,h,w/7.6,'#e9dfcf','fabric',.016)
                   :RB(x+t,y,z+wave,w/7.6,h,.035,'#e9dfcf','fabric',.016));
    }
    return out;
  }
  function bathFixtures(toilet) {
    const out=[
      SH(-1.34,-.55,.48,.78,.30),SH(1.05,-.22,.58,1.02,.34),SH(.78,-1.35,.62,.55,.18),
      /* روشویی شناور چوبی، صفحه سنگی، کاسه و شیر */
      RB(-1.40,.43,-.55,.50,.54,1.24,OAK,'wood',.035),
      RB(-1.135,.56,-.55,.025,.20,1.13,'#b8926b','wood',.012),
      RB(-1.135,.31,-.55,.025,.20,1.13,'#a37c55','wood',.012),
      TU([[-1.105,.64,-.92],[-1.105,.64,-.18]],.011,BRASS),TU([[-1.105,.39,-.92],[-1.105,.39,-.18]],.011,BRASS),
      RB(-1.38,.735,-.55,.58,.055,1.34,STONE,'stone',.02),
      LA(-1.36,.76,-.55,[[.035,0],[.17,.012],[.245,.07],[.265,.15],[.25,.165]],1,1,'#ffffff','ceramic',28,true),
      DI(-1.36,.905,-.55,.215,.215,'#f2f7f7','gloss'),TO(-1.36,.925,-.55,.252,.018,1,1,'#ffffff','ceramic'),
      TU([[-1.60,.76,-.55],[-1.60,1.08,-.55],[-1.54,1.15,-.55],[-1.40,1.15,-.55],[-1.37,1.08,-.55]],.021,CHROME),
      TU([[-1.60,1.02,-.55],[-1.60,1.02,-.38]],.012,CHROME),
      /* آینه قاب‌دار با نور پشتی و دیوارکوب */
      PL(-1.685,1.68,-.55,.98,1.22,'#ffe4ae',90,'glow',0,.34),
      PL(-1.662,1.68,-.55,.86,1.08,'#c7dde2',90,'mirror'),
      RB(-1.65,2.245,-.55,.035,.045,.94,BRASS,'metal',.012),RB(-1.65,1.115,-.55,.035,.045,.94,BRASS,'metal',.012),
      RB(-1.65,1.68,-1.005,.035,1.17,.045,BRASS,'metal',.012),RB(-1.65,1.68,-.095,.035,1.17,.045,BRASS,'metal',.012),
      CY(-1.60,2.02,-1.18,.045,.045,.24,'#f6dfae','lamp'),CY(-1.60,2.02,.08,.045,.045,.24,'#f6dfae','lamp'),
      /* وان بیضی آزاد، آب، لبه و شیر ایستاده */
      LA(1.05,.015,-.22,[[.48,0],[.78,.035],[.94,.18],[1,.40],[.985,.55]],.43,.92,'#f8f5ef','ceramic',36,true),
      DI(1.05,.52,-.22,.36,.82,'#a9d2dc','water',null,1),TO(1.05,.565,-.22,1,.034,.425,.915,'#ffffff','ceramic'),
      TU([[1.43,.02,-1.18],[1.43,.82,-1.18],[1.34,.92,-1.10],[1.16,.92,-1.02],[1.12,.84,-.98]],.023,CHROME),
      TU([[1.43,.72,-1.18],[1.43,.72,-1.02]],.012,CHROME),
      /* دوش بارانی و شیشه جداکننده */
      TU([[.78,2.28,-1.88],[.78,2.28,-1.48],[.78,2.20,-1.42]],.022,CHROME),
      CY(.78,2.17,-1.42,.24,.24,.035,CHROME,'metal'),DI(.78,2.145,-1.42,.205,.205,'#eef4f4','metal'),
      TU([[.48,1.05,-1.86],[.48,1.05,-1.78]],.018,CHROME),DI(.48,1.05,-1.77,.075,.075,CHROME,'metal',0),
      PL(.10,1.08,-1.28,1.22,2.08,'#c8dde0',90,'glass'),
      TU([[.10,.04,-1.88],[.10,2.12,-1.88]],.018,CHROME),TU([[.10,.04,-.68],[.10,2.12,-.68]],.018,CHROME),
      TU([[.10,2.12,-1.88],[.10,2.12,-.68]],.016,CHROME),TU([[.035,.92,-.78],[.035,1.24,-.78]],.014,CHROME),
      /* حوله و چهارپایه کوچک */
      TU([[-1.64,1.18,.62],[-1.52,1.18,.62]],.013,BRASS),
      RB(-1.58,.88,.62,.07,.58,.34,'#e8dfcf','fabric',.035),
      RB(-1.28,.34,1.18,.42,.06,.42,WALNUT,'wood',.025),
      TU([[-1.43,.03,1.03],[-1.43,.32,1.03]],.018,WALNUT,'wood'),TU([[-1.13,.03,1.03],[-1.13,.32,1.03]],.018,WALNUT,'wood'),
      TU([[-1.43,.03,1.33],[-1.43,.32,1.33]],.018,WALNUT,'wood'),TU([[-1.13,.03,1.33],[-1.13,.32,1.33]],.018,WALNUT,'wood'),
    ];
    if(toilet) out.push(
      SH(1.18,1.28,.42,.55,.28),RB(1.18,.78,1.72,.58,.62,.18,'#f8f5ef','ceramic',.05),
      LA(1.18,.06,1.28,[[.30,0],[.42,.08],[.46,.30],[.42,.42]],.52,.78,'#ffffff','ceramic',30),
      TO(1.18,.50,1.27,1,.045,.27,.40,'#ffffff','ceramic'),DI(1.18,.495,1.27,.21,.32,'#d9e6e7','water'));
    return out;
  }
  function kitchenFixtures() {
    const out=[SH(0,-2.05,2.25,.55,.24),SH(.15,.42,1.25,.72,.32)];
    out.push(RB(-.25,.43,-2.16,3.75,.86,.62,'#ddd2c0','matte',.025),RB(-.25,.905,-2.14,3.88,.07,.70,STONE,'stone',.018));
    [-1.72,-.94,-.16,.62,1.25].forEach((x,i)=>{
      out.push(RB(x,.47,-1.835,.68,.68,.025,i%2?'#e4dac9':'#d8cbb7','matte',.012));
      out.push(TU([[x-.22,.76,-1.81],[x+.22,.76,-1.81]],.010,BRASS));
    });
    out.push(RB(.92,.42,-1.825,.72,.62,.03,BLACK,'gloss',.015),PL(.92,.43,-1.805,.56,.42,'#17181a',0,'mirror'),
      TU([[.62,.78,-1.80],[1.22,.78,-1.80]],.014,CHROME),
      RB(.92,.955,-2.14,.68,.025,.52,BLACK,'gloss',.01),
      CY(.74,.975,-2.28,.105,.105,.012,'#3a3b3d','metal'),CY(1.10,.975,-2.28,.085,.085,.012,'#3a3b3d','metal'),
      CY(.74,.975,-2.00,.085,.085,.012,'#3a3b3d','metal'),CY(1.10,.975,-2.00,.115,.115,.012,'#3a3b3d','metal'),
      RB(-1.02,.93,-2.14,.72,.035,.44,'#9aa3a4','metal',.012),RB(-1.02,.945,-2.14,.62,.012,.35,'#596264','metal',.008),
      TU([[-1.02,.94,-2.38],[-1.02,1.28,-2.38],[-1.02,1.36,-2.28],[-1.02,1.34,-2.12],[-1.02,1.24,-2.08]],.021,CHROME),
      RB(-.95,2.08,-2.28,2.25,.86,.40,'#e7ddcd','matte',.025),RB(1.05,2.08,-2.28,1.25,.86,.40,'#ded1bd','matte',.025));
    [-1.65,-.95,-.25,.72,1.38].forEach(x=>out.push(RB(x,2.08,-2.065,.60,.76,.025,'#efe6d6','matte',.012)));
    out.push(B(-.25,1.635,-2.05,3.55,.025,.035,'#ffe0a0','lamp'),
      RB(2.02,1.02,-2.12,.78,2.04,.68,'#c9ccca','metal',.035),B(2.02,1.38,-1.765,.025,.72,.02,'#8f9798','metal'),
      TU([[1.88,.78,-1.75],[1.88,1.28,-1.75]],.013,CHROME),TU([[2.16,.78,-1.75],[2.16,1.28,-1.75]],.013,CHROME),
      RB(.15,.45,.42,2.05,.90,.88,OAK,'wood',.03),RB(.15,.935,.42,2.18,.07,1.0,STONE,'stone',.018));
    [-.55,.15,.85].forEach(x=>{out.push(RB(x,.46,.875,.58,.72,.025,'#b8926b','wood',.012));});
    [-.45,.75].forEach(x=>{
      out.push(SH(x,1.22,.34,.34,.22),RB(x,.68,1.22,.52,.09,.46,'#d8c8ae','fabric',.045),
        RB(x,.86,1.42,.52,.36,.07,'#cbb894','fabric',.04));
      [[-.2,-.16],[.2,-.16],[-.2,.16],[.2,.16]].forEach(d=>out.push(TU([[x+d[0],.02,1.22+d[1]],[x+d[0]*.82,.64,1.22+d[1]*.82]],.018,WALNUT,'wood')));
      out.push(TU([[x,2.85,.42],[x,2.18,.42]],.008,BLACK,'metal'),CY(x,2.05,.42,.17,.17,.24,BLACK,'metal',.48),
        DI(x,1.925,.42,.13,.13,'#ffe2a8','lamp'),PL(x,1.72,.42,.52,.55,'#ffdf9e',0,'glow',0,.13));
    });
    out.push(LA(-.55,.97,.42,[[.10,0],[.20,.03],[.24,.13]],1,1,'#b7a58d','stone'),
      SP(-.62,1.16,.38,.13,.10,.12,'#d9a441','matte'),SP(-.45,1.17,.47,.12,.10,.11,'#c96f3b','matte'),SP(-.55,1.24,.43,.12,.10,.11,'#e4bd55','matte'));
    return out;
  }
  function livingFixtures() {
    return [SH(-.65,-2.05,1.55,.62,.30),SH(-.65,-.82,.78,.48,.24),SH(1.72,-1.65,.42,.42,.22),
      ...windowUnit(-2.565,1.62,-.55,2.35,1.85,90),...curtain(-2.50,1.58,-1.82,.48,2.05,90),...curtain(-2.50,1.58,.72,.48,2.05,90),
      RB(-.65,.36,-2.18,2.55,.48,.92,BOUCLE,'fabric',.09),RB(-.65,.72,-2.52,2.55,.62,.24,BOUCLE,'fabric',.09),
      RB(-1.98,.58,-2.18,.28,.72,.92,'#d4c5ae','fabric',.09),RB(.68,.58,-2.18,.28,.72,.92,'#d4c5ae','fabric',.09),
      RB(-1.28,.62,-2.20,1.08,.24,.72,'#e8dfcf','fabric',.08),RB(-.02,.62,-2.20,1.08,.24,.72,'#e2d5c1','fabric',.08),
      RB(-1.30,.82,-2.42,.72,.48,.18,'#eee5d5','fabric',.08),RB(-.02,.82,-2.42,.72,.48,.18,'#e7dbc8','fabric',.08),
      RB(-1.62,.78,-2.28,.38,.38,.14,SAGE,'fabric',.07),RB(.28,.78,-2.28,.38,.38,.14,'#b98268','fabric',.07),
      TU([[-1.78,.03,-1.88],[-1.78,.16,-1.88]],.02,WALNUT,'wood'),TU([[-1.78,.03,-2.48],[-1.78,.16,-2.48]],.02,WALNUT,'wood'),
      TU([[.48,.03,-1.88],[.48,.16,-1.88]],.02,WALNUT,'wood'),TU([[.48,.03,-2.48],[.48,.16,-2.48]],.02,WALNUT,'wood'),
      RB(-.65,.34,-.82,1.35,.07,.68,STONE,'stone',.035),
      TU([[-1.18,.03,-1.05],[-1.18,.31,-1.05]],.018,BRASS),TU([[-.12,.03,-1.05],[-.12,.31,-1.05]],.018,BRASS),
      TU([[-1.18,.03,-.59],[-1.18,.31,-.59]],.018,BRASS),TU([[-.12,.03,-.59],[-.12,.31,-.59]],.018,BRASS),
      LA(-.88,.375,-.82,[[.07,0],[.13,.03],[.15,.12]],1,1,'#aeb8a6','stone'),SP(-.88,.58,-.82,.17,.13,.15,LEAF,'leaf'),
      RB(-.35,.405,-.82,.42,.035,.30,'#7a2434','matte',.008),RB(-.35,.44,-.82,.36,.03,.26,'#e8dfcf','matte',.008),
      RB(1.55,.30,-2.38,1.65,.42,.42,OAK,'wood',.03),RB(1.55,.54,-2.38,1.72,.05,.46,WALNUT,'wood',.015),
      PL(1.55,1.72,-2.73,1.25,1.05,'#d9c8ae',0,'matte'),RB(1.55,2.27,-2.70,1.34,.05,.04,WALNUT,'wood',.01),
      RB(1.55,1.17,-2.70,1.34,.05,.04,WALNUT,'wood',.01),SP(1.30,1.82,-2.68,.28,.34,.025,'#9a6a52','matte'),
      SP(1.78,1.58,-2.68,.24,.28,.025,SAGE,'matte'),
      TU([[2.18,.02,-1.55],[2.18,1.48,-1.55]],.02,BRASS),CY(2.18,1.62,-1.55,.27,.27,.34,'#f3e4c2','fabric',.72),
      DI(2.18,.025,-1.55,.24,.24,BRASS,'metal'),...plant(2.05,.75,.92)];
  }
  function bedroomFixtures() {
    const out=[SH(0,-1.25,1.25,1.35,.30),...windowUnit(2.165,1.62,-.45,1.65,1.75,-90),
      ...curtain(2.10,1.58,-1.38,.42,2.0,-90),...curtain(2.10,1.58,.48,.42,2.0,-90),
      RB(0,.28,-1.25,1.92,.34,2.35,WALNUT,'wood',.05),RB(0,.86,-2.34,1.98,1.12,.16,'#cbb894','fabric',.07)];
    [-.64,0,.64].forEach(x=>out.push(RB(x,.88,-2.24,.56,.96,.07,'#d8c8ae','fabric',.06)));
    out.push(RB(0,.52,-1.20,1.82,.28,2.22,'#f5f0e6','fabric',.09),
      RB(0,.64,-.82,1.86,.16,1.48,'#e3d6c2','fabric',.08),RB(0,.73,-1.48,1.86,.10,.34,'#f8f3e9','fabric',.05),
      RB(-.46,.72,-1.94,.72,.18,.44,'#fffaf0','fabric',.09),RB(.46,.72,-1.94,.72,.18,.44,'#fffaf0','fabric',.09),
      RB(-.46,.76,-1.62,.58,.15,.34,SAGE,'fabric',.07),RB(.46,.76,-1.62,.58,.15,.34,'#c4a18a','fabric',.07),
      RB(0,.38,.18,1.55,.28,.42,OAK,'wood',.05),RB(0,.55,.18,1.62,.10,.48,'#d8c8ae','fabric',.05));
    [-1.42,1.42].forEach(x=>{
      out.push(SH(x,-2.05,.38,.34,.22),RB(x,.36,-2.05,.56,.58,.44,OAK,'wood',.035),
        RB(x,.48,-1.815,.46,.18,.025,'#b8926b','wood',.012),TU([[x-.14,.48,-1.79],[x+.14,.48,-1.79]],.010,BRASS),
        TU([[x,.66,-2.05],[x,.96,-2.05]],.016,BRASS),CY(x,1.08,-2.05,.19,.19,.26,'#f3e4c2','fabric',.70),
        DI(x,.665,-2.05,.13,.13,BRASS,'metal'));
    });
    out.push(...plant(-1.72,.72,.82));
    return out;
  }
  function outdoorGround(c){return B(0,-.035,0,18,.05,18,c||'#b9b39e','stone');}
  function yardFixtures() {
    return [outdoorGround('#aeb49b'),SH(1.75,1.55,1.15,.62,.24),SH(-2.15,-2.15,.72,.72,.24),
      ...windowUnit(-1.35,1.28,-3.365,2.65,2.15,0),
      RB(1.55,1.10,-3.34,1.15,2.20,.08,WALNUT,'wood',.025),TU([[1.12,1.05,-3.27],[1.12,1.05,-3.20]],.018,BRASS),
      TU([[-2.85,.02,1.15],[-2.85,2.45,1.15]],.055,WALNUT,'wood'),TU([[2.85,.02,1.15],[2.85,2.45,1.15]],.055,WALNUT,'wood'),
      TU([[-2.85,.02,2.85],[-2.85,2.45,2.85]],.055,WALNUT,'wood'),TU([[2.85,.02,2.85],[2.85,2.45,2.85]],.055,WALNUT,'wood')];
  }
  function pergolaBeams(){
    const out=[];for(let i=0;i<7;i++){const z=1.05+i*.32;out.push(RB(0,2.52,z,6.05,.10,.13,WALNUT,'wood',.02));}
    out.push(RB(-2.85,2.42,2.0,.13,.12,2.05,WALNUT,'wood',.02),RB(2.85,2.42,2.0,.13,.12,2.05,WALNUT,'wood',.02));
    return out;
  }
  function bench(x,z,ry){
    const side=Math.abs(Math.sin(ry*Math.PI/180))>.5,out=[SH(x,z,side?.45:.95,side?.95:.45,.24)];
    for(let i=0;i<5;i++){const t=-.24+i*.12;out.push(side?RB(x+t,.46,z,.085,.055,1.75,OAK,'wood',.018):RB(x,.46,z+t,1.75,.055,.085,OAK,'wood',.018));}
    [-.68,.68].forEach(t=>out.push(side?RB(x,.22,z+t,.52,.42,.08,BLACK,'metal',.02):RB(x+t,.22,z,.08,.42,.52,BLACK,'metal',.02)));
    return out;
  }
  function planter(x,z,w,d){
    return [SH(x,z,w/2+.12,d/2+.12,.24),RB(x,.27,z,w,.54,d,'#cbb894','stone',.045),
      RB(x,.56,z,w-.08,.06,d-.08,'#5c4a35','matte',.02),...shrub(x,z,Math.min(w,d)*1.25,.82)];
  }
  function tree(x,z,s){
    s=s||1;return [SH(x,z,.85*s,.85*s,.26),CY(x,.75*s,z,.13*s,.13*s,1.5*s,WALNUT,'wood',.55,14),
      TU([[x,1.25*s,z],[x-.45*s,1.85*s,z+.12]],.055*s,WALNUT,'wood'),TU([[x,1.35*s,z],[x+.48*s,1.95*s,z-.10]],.05*s,WALNUT,'wood'),
      SP(x,2.25*s,z,.82*s,.68*s,.78*s,LEAF,'leaf'),SP(x-.58*s,2.02*s,z+.18,.58*s,.50*s,.55*s,'#6d8a60','leaf'),
      SP(x+.60*s,2.08*s,z-.14,.62*s,.54*s,.58*s,'#546f4c','leaf'),SP(x+.05,2.72*s,z+.08,.62*s,.52*s,.60*s,'#718f62','leaf')];
  }
  function poolInsideFixtures(){
    const out=[outdoorGround('#c9c2ae'),
      RB(-2.78,1.58,0,.18,.10,7.35,STONE,'stone',.025),RB(2.78,1.58,0,.18,.10,7.35,STONE,'stone',.025),
      RB(0,1.58,-3.68,5.75,.10,.18,STONE,'stone',.025),RB(0,1.58,3.68,5.75,.10,.18,STONE,'stone',.025),
      B(0,.025,0,.14,.025,6.7,'#286b7d','matte')];
    for(let i=0;i<4;i++)out.push(RB(-1.85,.18+i*.30,3.18-i*.34,1.55,.16,.42,'#d9e6e7','ceramic',.035));
    out.push(TU([[2.18,.25,3.25],[2.18,1.72,3.25],[2.18,1.94,3.02],[2.18,1.94,2.72]],.028,CHROME),
      TU([[1.82,.25,3.25],[1.82,1.72,3.25],[1.82,1.94,3.02],[1.82,1.94,2.72]],.028,CHROME));
    [.55,.92,1.29].forEach(y=>out.push(TU([[1.82,y,3.25],[2.18,y,3.25]],.022,CHROME)));
    return out;
  }
  function lounger(x,z,ry){
    const side=Math.abs(Math.sin(ry*Math.PI/180))>.5,out=[SH(x,z,side?.48:.95,side?.95:.48,.22)];
    for(let i=0;i<6;i++){const t=-.72+i*.24;
      out.push(side?RB(x,.34,z+t,.62,.055,.17,'#e8dfcf','fabric',.018):RB(x+t,.34,z,.17,.055,.62,'#e8dfcf','fabric',.018));}
    out.push(side?PL(x,.62,z+.82,.62,.78,'#ded2bf',90,'fabric',-38):PL(x+.82,.62,z,.62,.78,'#ded2bf',0,'fabric',-38));
    [[-.62,-.24],[.62,-.24],[-.62,.24],[.62,.24]].forEach(d=>out.push(
      TU([[side?x+d[1]:x+d[0],.02,side?z+d[0]:z+d[1]],[side?x+d[1]:x+d[0],.32,side?z+d[0]:z+d[1]]],.018,WALNUT,'wood')));
    return out;
  }
  function poolAroundFixtures(){
    return [outdoorGround('#b7bfa5'),
      RB(0,.10,0,3.72,.20,5.52,STONE,'stone',.045),RB(0,.215,0,3.42,.035,5.22,'#e9e2d4','stone',.02),
      B(0,.245,0,3.18,.025,4.98,'#69b7c9','water'),
      ...lounger(-2.62,-1.55,90),...lounger(-2.62,.45,90),...lounger(2.62,-1.55,-90),
      SH(2.62,1.55,.85,.85,.22),TU([[2.62,.02,1.55],[2.62,2.28,1.55]],.035,WALNUT,'wood'),
      CY(2.62,2.38,1.55,1.12,1.12,.30,'#f0e2c4','fabric',.06,18),SP(2.62,2.58,1.55,.09,.09,.09,BRASS,'metal'),
      RB(2.62,.34,.72,.48,.05,.48,OAK,'wood',.02),TU([[2.62,.02,.72],[2.62,.32,.72]],.025,BLACK,'metal'),
      ...planter(-2.72,2.75,1.15,.62),...tree(3.05,-3.05,.82)];
  }
  function facadeFixtures(){
    const out=[outdoorGround('#b8bda6'),SH(0,-2.75,2.8,.55,.18),
      ...windowUnit(-2.15,2.72,-3.175,1.30,1.85,0),...windowUnit(2.15,2.72,-3.175,1.30,1.85,0),
      ...windowUnit(-2.15,1.15,-3.175,1.05,1.35,0),...windowUnit(2.15,1.15,-3.175,1.05,1.35,0),
      RB(0,1.12,-3.16,1.18,2.24,.09,WALNUT,'wood',.025)];
    [-.28,.28].forEach(x=>out.push(RB(x,1.12,-3.10,.42,1.92,.025,'#7d5b3c','wood',.015)));
    out.push(TU([[.42,.92,-3.04],[.42,1.32,-3.04]],.018,BRASS),
      RB(0,2.42,-2.88,1.85,.10,.62,BLACK,'metal',.025),
      TU([[-.82,2.36,-3.14],[-.82,2.02,-2.68]],.016,BLACK,'metal'),TU([[.82,2.36,-3.14],[.82,2.02,-2.68]],.016,BLACK,'metal'));
    for(let i=0;i<3;i++)out.push(RB(0,.055+i*.11,-2.55+i*.34,1.75,.11,.42,STONE,'stone',.02));
    out.push(RB(0,.07,1.55,1.55,.14,4.3,'#d8cfbd','stone',.025),
      CY(-1.05,2.05,-3.08,.055,.055,.28,'#f6dfae','lamp'),CY(1.05,2.05,-3.08,.055,.055,.28,'#f6dfae','lamp'),
      ...planter(-2.78,-2.62,1.25,.62),...planter(2.78,-2.62,1.25,.62),...tree(-3.05,2.55,.78),...tree(3.05,2.75,.72));
    return out;
  }
  function traditionalFixtures(){
    const out=[outdoorGround('#c2b596'),SH(0,0,1.25,1.65,.26),
      LA(0,.02,0,[[.82,0],[.98,.08],[1,.38],[.94,.48]],1.05,1.42,'#cbb493','stone',8),
      DI(0,.455,0,.82,1.18,'#7fb8c4','water'),CY(0,.68,0,.16,.16,.48,'#b7a58d','stone',.72,8),
      SP(0,.98,0,.20,.14,.20,'#cbb493','stone'),TU([[0,.92,0],[0,1.22,0]],.025,CHROME),
      SP(0,1.28,0,.09,.13,.09,'#bcdce4','water')];
    [-1.85,0,1.85].forEach((x,i)=>{
      out.push(AR(x,1.62,-3.285,i===1?1.55:1.25,i===1?3.05:2.65,i===1?'#6d4b32':'#7a5638',0,'wood'),
        AR(x,1.62,-3.255,(i===1?1.55:1.25)-.18,(i===1?3.05:2.65)-.18,'#4d3828',0,'wood'));
      for(let j=-2;j<=2;j++)out.push(B(x+j*.22,1.35,-3.235,.025,2.25,.018,'#8a6845','wood'));
    });
    [-2.85,-.95,.95,2.85].forEach(x=>out.push(CY(x,1.45,-3.12,.13,.13,2.9,'#d8c8ae','stone',.92,16),
      RB(x,2.96,-3.12,.42,.16,.42,'#cbb493','stone',.025),RB(x,.10,-3.12,.42,.20,.42,'#cbb493','stone',.025)));
    out.push(RB(0,3.16,-3.12,6.15,.18,.48,'#b7a58d','stone',.03),
      ...planter(-2.55,2.45,1.25,.62),...planter(2.55,2.45,1.25,.62),...bench(-2.25,.55,90),...tree(2.65,-1.85,.72));
    return out;
  }

  const SPECS = {
    'living-floor': {title:'پذیرایی و لابی',dims:[5.2,5.6,3],ceiling:true,sky:'#e9e2d4',cam:{yaw:21,pitch:18,radius:6.3,target:[-.12,1.02,-.42]},labels:{facing:'دیوار روبه‌رو',left:'دیوار چپ',right:'دیوار راست',back:'دیوار پشت',floor:'کف پذیرایی'},fixtures:livingFixtures()},
    'room-wall': {title:'دیوار اتاق',dims:[4.4,4.8,2.85],ceiling:true,sky:'#ece4d6',cam:{yaw:27,pitch:20,radius:5.6,target:[0,1.0,-.4]},labels:{facing:'دیوار اصلی',left:'دیوار چپ',right:'دیوار راست',back:'دیوار پشت',floor:'کف اتاق'},fixtures:bedroomFixtures()},
    'bath-wall': {title:'دیوار سرویس و حمام',dims:[3.4,3.8,2.65],ceiling:true,sky:'#e4ecea',cam:{yaw:26,pitch:20,radius:4.9,target:[0,1.0,-.35]},labels:{facing:'دیوار دوش',left:'دیوار روشویی',right:'دیوار وان',back:'دیوار پشت',floor:'کف حمام'},fixtures:bathFixtures(false)},
    'bath-floor': {title:'کف سرویس و حمام',dims:[3.4,3.8,2.65],ceiling:true,sky:'#e4ecea',cam:{yaw:34,pitch:38,radius:4.9,target:[0,.65,-.1]},labels:{facing:'دیوار دوش',left:'دیوار روشویی',right:'دیوار وان',back:'دیوار پشت',floor:'کف حمام'},fixtures:bathFixtures(true)},
    kitchen: {title:'آشپزخانه',dims:[4.8,5,2.85],ceiling:true,sky:'#eee7da',cam:{yaw:20,pitch:17,radius:6.2,target:[-.08,1.05,-.55]},labels:{facing:'دیوار بین کابینت',left:'دیوار چپ',right:'دیوار راست',back:'دیوار پشت',floor:'کف آشپزخانه'},fixtures:kitchenFixtures()},
    'yard-outdoor': {title:'حیاط، ویلا و روف‌گاردن',dims:[6.4,6.8,2.5],wallH:{facing:2.5,left:1.35,right:1.35,back:1.1},ceiling:false,sky:'#bfd9e8',cam:{yaw:-28,pitch:29,radius:8.2,target:[0,.85,.25]},labels:{facing:'دیوار روبه‌رو',left:'دیوار چپ حیاط',right:'دیوار راست حیاط',back:'دیوار پشت حیاط',floor:'کف حیاط'},
      fixtures:[...yardFixtures(),...pergolaBeams(),...bench(1.65,1.75,0),...planter(2.35,-2.65,1.5,.62),...planter(-2.55,2.55,1.25,.58),...tree(-2.45,-2.35,.92),...plant(2.55,.55,.9)]},
    'pool-inside': {title:'داخل استخر',dims:[5.4,7.2,1.55],ceiling:false,sky:'#c7e2ec',water:.92,cam:{yaw:28,pitch:34,radius:8.6,target:[0,.65,0]},labels:{facing:'دیوار انتهای استخر',left:'دیوار چپ استخر',right:'دیوار راست استخر',back:'دیوار شروع استخر',floor:'کف استخر'},fixtures:poolInsideFixtures()},
    'pool-around': {title:'اطراف استخر',dims:[7,8,1.15],ceiling:false,sky:'#c7e2ec',poolDeck:true,cam:{yaw:-30,pitch:32,radius:9.4,target:[0,.55,0]},labels:{facing:'دیوار روبه‌روی استخر',left:'دیوار چپ محوطه',right:'دیوار راست محوطه',back:'دیوار پشت محوطه',floor:'کف دور استخر'},fixtures:poolAroundFixtures()},
    facade: {title:'نمای ساختمان و دیوار حیاط',dims:[7.2,6.4,4.6],wallH:{facing:4.6,left:1.25,right:1.25,back:1.05},ceiling:false,sky:'#c4dcea',facade:true,cam:{yaw:0,pitch:12,radius:9.2,target:[0,1.75,-.4]},labels:{facing:'نمای ساختمان',left:'دیوار چپ حیاط',right:'دیوار راست حیاط',back:'دیوار پشت حیاط',floor:'کف حیاط'},fixtures:facadeFixtures()},
    traditional: {title:'خانه سنتی',dims:[6.2,6.6,3.6],wallH:{facing:3.6,left:2.3,right:2.3,back:1.25},ceiling:false,sky:'#c9dfeb',traditional:true,cam:{yaw:-27,pitch:28,radius:8.6,target:[0,1.05,-.25]},labels:{facing:'ایوان روبه‌رو',left:'دیوار چپ حیاط',right:'دیوار راست حیاط',back:'دیوار پشت حیاط',floor:'کف حیاط سنتی'},fixtures:traditionalFixtures()},
  };
  const PRESETS = {
    facing:{fa:'جلو',yaw:0,pitch:7}, left:{fa:'چپ',yaw:90,pitch:7},
    right:{fa:'راست',yaw:-90,pitch:7}, back:{fa:'پشت',yaw:180,pitch:7},
    floor:{fa:'بالا',yaw:32,pitch:62}, overview:{fa:'کلی',yaw:38,pitch:19},
  };
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const rad=d=>d*Math.PI/180;
  function specFor(envId){return SPECS[envId]||SPECS['living-floor'];}
  function surfaceDims(spec,surface,state){
    const custom=state&&state.surfaceDims&&state.surfaceDims[(state.envId||'')+':'+surface];
    if(custom&&custom.w>0&&custom.h>0)return [custom.w,custom.h];
    const [W,L,H]=spec.dims;
    if(surface==='floor')return [W,L];
    if(surface==='left'||surface==='right')return [L,(spec.wallH&&spec.wallH[surface])||H];
    return [W,(spec.wallH&&spec.wallH[surface])||H];
  }
  function tileLayout(layout,w,h,surfW,surfH,groutMm){
    const tw=Math.max(.05,w/100),th=Math.max(.05,h/100),g=Math.max(0,(+groutMm||0)/1000);
    return {tw,th,g,cols:Math.ceil(surfW/(tw+g))+2,rows:Math.ceil(surfH/(th+g))+2,layout:layout||'straight'};
  }

  function init(opts){
    const canvas=opts.canvas,bar=opts.bar;
    if(!canvas||!bar||typeof document==='undefined')return null;
    const gl=canvas.getContext('webgl',{antialias:true,alpha:false,preserveDrawingBuffer:true})||canvas.getContext('experimental-webgl');
    if(!gl){canvas.hidden=true;bar.innerHTML='<span class="room3d-fallback">نمای سه‌بعدی روی این مرورگر روشن نشد؛ عکس فضا و ساخت عکس واقعی کار می‌کند.</span>';return null;}
    let state=opts.getState(),spec=specFor(state.envId),active=state.activeSurface||'floor',viewName='overview',hideSelection=false;
    function effectiveSpec(){
      const base=specFor(state.envId),dims=base.dims.slice(),all=state.surfaceDims||{};
      const get=s=>all[state.envId+':'+s];
      const f=get('facing')||get('back'); if(f){dims[0]=f.w;dims[2]=Math.max(dims[2],f.h);}
      const side=get('left')||get('right'); if(side){dims[1]=side.w;dims[2]=Math.max(dims[2],side.h);}
      const fl=get('floor'); if(fl){dims[0]=fl.w;dims[1]=fl.h;}
      return {...base,dims};
    }
    let yaw=34,pitch=24,radius=4.2,target=[0,spec.dims[2]*.42,0],anim=null,raf=0,dirty=true;
    const imageCache=new Map(),texCache=new Map();
    const vs=`attribute vec3 p;attribute vec3 n;attribute vec2 uv;attribute vec3 col;attribute float sid;attribute float gloss;attribute float alpha;attribute float mat;
      uniform mat4 mvp;uniform mat4 model;varying vec3 wp;varying vec3 wn;varying vec2 vuv;varying vec3 vc;varying float vsid;varying float vgloss;varying float valpha;varying float vmat;
      void main(){vec4 w=model*vec4(p,1.);wp=w.xyz;wn=normalize(mat3(model)*n);vuv=uv;vc=col;vsid=sid;vgloss=gloss;valpha=alpha;vmat=mat;gl_Position=mvp*vec4(p,1.);}`;
    const fs=`precision mediump float;varying vec3 wp;varying vec3 wn;varying vec2 vuv;varying vec3 vc;varying float vsid;varying float vgloss;varying float valpha;varying float vmat;
      uniform sampler2D tex;uniform float useTex;uniform vec3 cam;uniform float selected;uniform vec3 sky;uniform vec3 room;uniform vec2 resolution;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      void main(){
        vec3 base=useTex>.5?texture2D(tex,vuv).rgb:vc;
        vec3 N=normalize(wn);if(!gl_FrontFacing)N=-N;
        float alpha=valpha;
        if(vsid<.5){
          if(vmat>6.5&&vmat<7.5){base*= .94+.10*noise(wp.xz*55.+wp.y*31.);}              /* پارچه */
          else if(vmat>7.5&&vmat<8.5){float g=sin((wp.x*7.+wp.z*11.+wp.y*3.)*9.+noise(wp.xz*4.)*5.);
            base*= .95+.07*smoothstep(-1.,1.,g);}                                      /* رگه چوب */
          else if(vmat>8.5&&vmat<9.5){base*= .94+.11*noise(wp.xz*28.+wp.y*19.);}       /* سنگ */
          else if(vmat>10.5){base*= .82+.34*noise(wp.xz*18.+wp.y*23.);}                /* برگ */
          else if(vmat>1.5&&vmat<2.5){float streak=smoothstep(.18,.0,abs(vuv.x+vuv.y*.55-.82));
            float streak2=smoothstep(.10,.0,abs(vuv.x+vuv.y*.35-.38));
            base=mix(vec3(.55,.68,.72),vec3(.92,.97,.98),vuv.y*.55+vuv.x*.22)+streak*.20+streak2*.10;} /* آینه */
          else if(vmat>3.5&&vmat<4.5){float w=sin(wp.x*13.+wp.z*9.)*.5+sin(wp.z*19.-wp.x*5.)*.5;
            base=mix(base,vec3(.78,.93,.96),.18+.16*w);N=normalize(N+vec3(w*.045,0.,cos(wp.x*11.)*.04));}
        }
        vec3 V=normalize(cam-wp);
        vec3 L=normalize(vec3(-.48,.82,.38));vec3 L2=normalize(vec3(.62,.35,-.45));
        float dif=max(dot(N,L),0.);float fill=max(dot(N,L2),0.);
        vec3 hemi=mix(vec3(.48,.42,.36),vec3(.92,.95,.98),N.y*.5+.5);
        vec3 Hv=normalize(L+V);float fres=pow(1.-max(dot(N,V),0.),3.);
        float sp=pow(max(dot(N,Hv),0.),mix(18.,96.,vgloss))*(.10+.75*vgloss);
        float ao=.86+.14*smoothstep(0.,2.4,wp.y);
        if(vsid>.5){
          float ex=room.x*.5-abs(wp.x),ez=room.y*.5-abs(wp.z);
          float corner=1.-smoothstep(0.,.55,min(ex,ez));
          float low=1.-smoothstep(0.,.42,wp.y);
          ao*=1.-corner*.13-low*.10;
        }
        vec3 col=base*(hemi*.52+dif*.62+fill*.20)*ao+sp*.34+fres*vgloss*.10;
        if(vmat>5.5&&vmat<6.5)col+=base*.55;                                          /* چراغ */
        if(vmat>2.5&&vmat<3.5)alpha=.13+fres*.34;                                     /* شیشه */
        if(vmat>4.5&&vmat<5.5){vec2 q=vuv*2.-1.;alpha*=smoothstep(1.,.18,dot(q,q));col=vec3(.16,.11,.07);} /* سایه تماس */
        if(vmat>11.5)alpha*=.55+.45*smoothstep(0.,1.,vuv.y);                          /* هاله نور */
        float edge=min(min(vuv.x,1.-vuv.x),min(vuv.y,1.-vuv.y));
        if(abs(vsid-selected)<.1&&selected>.5){col=mix(col,vec3(1.,.72,.25),edge<.007?.55:.035);}
        float fog=smoothstep(11.,24.,length(cam-wp));col=mix(col,sky,fog*.30);
        col=col/(col+.72)*1.30;col=pow(col,vec3(.94));
        vec2 sp2=gl_FragCoord.xy/resolution;float vig=smoothstep(.92,.38,length(sp2-.5));
        col*= .94+.06*vig;
        gl_FragColor=vec4(col,alpha);
      }`;
    function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s;}
    const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vs));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);gl.useProgram(prog);
    const loc={};['p','n','uv','col','sid','gloss','alpha','mat'].forEach(k=>loc[k]=gl.getAttribLocation(prog,k));
    ['mvp','model','tex','useTex','cam','selected','sky','room','resolution'].forEach(k=>loc[k]=gl.getUniformLocation(prog,k));
    const buf=gl.createBuffer();
    function hex(c){const n=parseInt(String(c||'#ddd').slice(1),16);return [((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255];}
    const MAT={matte:[.08,0,1],fabric:[.03,7,1],wood:[.20,8,1],stone:[.32,9,1],gloss:[.72,0,1],ceramic:[.84,0,1],
      metal:[.94,10,1],mirror:[.98,2,1],glass:[.96,3,.22],water:[.96,4,.84],shadow:[0,5,.30],lamp:[.25,6,1],leaf:[.05,11,1],glow:[0,12,.30]};
    function matOf(f){const m=MAT[f.kind]||MAT.matte;return [m[0],m[1],f.alpha==null?m[2]:f.alpha];}
    function vert(out,p,n,uv,c,sid,gloss,alpha,mat){out.push(p[0],p[1],p[2],n[0],n[1],n[2],uv[0],uv[1],c[0],c[1],c[2],sid||0,gloss||0,alpha==null?1:alpha,mat||0);}
    function quad(a,b,c,d,n,col,sid,gloss,uv,alpha,mat){
      const u=uv||[[0,0],[1,0],[1,1],[0,1]],cc=hex(col),out=[];
      [0,1,2,0,2,3].forEach(i=>vert(out,[a,b,c,d][i],n,u[i],cc,sid,gloss,alpha,mat));
      return out;
    }
    function tri(a,b,c,n,col,gloss,alpha,mat,uvs){
      const cc=hex(col),out=[],u=uvs||[[0,0],[1,0],[.5,1]];
      [a,b,c].forEach((p,i)=>vert(out,p,n,u[i],cc,0,gloss,alpha,mat));return out;
    }
    function box(f){
      const [x,y,z]=f.p,[sx,sy,sz]=f.s,x0=x-sx/2,x1=x+sx/2,y0=y-sy/2,y1=y+sy/2,z0=z-sz/2,z1=z+sz/2;
      const [gls,mat,alpha]=matOf(f);
      return [].concat(
        quad([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1],f.c,0,gls,null,alpha,mat),
        quad([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],[0,0,-1],f.c,0,gls,null,alpha,mat),
        quad([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[1,0,0],f.c,0,gls,null,alpha,mat),
        quad([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0],f.c,0,gls,null,alpha,mat),
        quad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],[0,1,0],f.c,0,gls,null,alpha,mat),
        quad([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0],f.c,0,gls,null,alpha,mat));
    }
    const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);};
    function cylBetween(a,b,r0,r1,col,gls,alpha,mat,seg){
      seg=seg||12;const axis=norm(sub(b,a));
      const helper=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0];
      const u=norm(cross(axis,helper)),v=cross(axis,u),out=[];
      for(let i=0;i<seg;i++){
        const t0=i/seg*Math.PI*2,t1=(i+1)/seg*Math.PI*2;
        const d0=[u[0]*Math.cos(t0)+v[0]*Math.sin(t0),u[1]*Math.cos(t0)+v[1]*Math.sin(t0),u[2]*Math.cos(t0)+v[2]*Math.sin(t0)];
        const d1=[u[0]*Math.cos(t1)+v[0]*Math.sin(t1),u[1]*Math.cos(t1)+v[1]*Math.sin(t1),u[2]*Math.cos(t1)+v[2]*Math.sin(t1)];
        const p0=a.map((q,j)=>q+d0[j]*r0),p1=a.map((q,j)=>q+d1[j]*r0),p2=b.map((q,j)=>q+d1[j]*r1),p3=b.map((q,j)=>q+d0[j]*r1);
        out.push(...quad(p0,p1,p2,p3,norm(d0.map((q,j)=>q+d1[j])),col,0,gls,null,alpha,mat));
      }
      return out;
    }
    function sphereGeom(center,radii,col,gls,alpha,mat,detail){
      const out=[],lat=8,lon=12;
      const point=(la,lo)=>{const p=[center[0]+Math.cos(la)*Math.cos(lo)*radii[0],center[1]+Math.sin(la)*radii[1],center[2]+Math.cos(la)*Math.sin(lo)*radii[2]];
        return [p,norm([(p[0]-center[0])/(radii[0]*radii[0]),(p[1]-center[1])/(radii[1]*radii[1]),(p[2]-center[2])/(radii[2]*radii[2])])];};
      for(let i=0;i<lat;i++)for(let j=0;j<lon;j++){
        const la0=-Math.PI/2+i/lat*Math.PI,la1=-Math.PI/2+(i+1)/lat*Math.PI,lo0=j/lon*Math.PI*2,lo1=(j+1)/lon*Math.PI*2;
        const a=point(la0,lo0),b=point(la0,lo1),c=point(la1,lo1),d=point(la1,lo0),cc=hex(col);
        [[a,[0,0]],[d,[0,1]],[c,[1,1]],[a,[0,0]],[c,[1,1]],[b,[1,0]]].forEach(([pn,uv])=>vert(out,pn[0],pn[1],uv,cc,0,gls,alpha,mat));
      }
      return out;
    }
    function rbox(f){
      const [x,y,z]=f.p,[sx,sy,sz]=f.s,[gls,mat,alpha]=matOf(f);
      const r=Math.max(.004,Math.min(f.r||.035,sx/2-.002,sy/2-.002,sz/2-.002));
      const x0=x-sx/2,x1=x+sx/2,y0=y-sy/2,y1=y+sy/2,z0=z-sz/2,z1=z+sz/2;
      const ix0=x0+r,ix1=x1-r,iy0=y0+r,iy1=y1-r,iz0=z0+r,iz1=z1-r,out=[];
      out.push(...quad([ix0,iy0,z1],[ix1,iy0,z1],[ix1,iy1,z1],[ix0,iy1,z1],[0,0,1],f.c,0,gls,null,alpha,mat));
      out.push(...quad([ix1,iy0,z0],[ix0,iy0,z0],[ix0,iy1,z0],[ix1,iy1,z0],[0,0,-1],f.c,0,gls,null,alpha,mat));
      out.push(...quad([x1,iy0,iz1],[x1,iy0,iz0],[x1,iy1,iz0],[x1,iy1,iz1],[1,0,0],f.c,0,gls,null,alpha,mat));
      out.push(...quad([x0,iy0,iz0],[x0,iy0,iz1],[x0,iy1,iz1],[x0,iy1,iz0],[-1,0,0],f.c,0,gls,null,alpha,mat));
      out.push(...quad([ix0,y1,iz1],[ix1,y1,iz1],[ix1,y1,iz0],[ix0,y1,iz0],[0,1,0],f.c,0,gls,null,alpha,mat));
      out.push(...quad([ix0,y0,iz0],[ix1,y0,iz0],[ix1,y0,iz1],[ix0,y0,iz1],[0,-1,0],f.c,0,gls,null,alpha,mat));
      [[iy0,iz0],[iy0,iz1],[iy1,iz0],[iy1,iz1]].forEach(([yy,zz])=>out.push(...cylBetween([ix0,yy,zz],[ix1,yy,zz],r,r,f.c,gls,alpha,mat,7)));
      [[ix0,iz0],[ix0,iz1],[ix1,iz0],[ix1,iz1]].forEach(([xx,zz])=>out.push(...cylBetween([xx,iy0,zz],[xx,iy1,zz],r,r,f.c,gls,alpha,mat,7)));
      [[ix0,iy0],[ix0,iy1],[ix1,iy0],[ix1,iy1]].forEach(([xx,yy])=>out.push(...cylBetween([xx,yy,iz0],[xx,yy,iz1],r,r,f.c,gls,alpha,mat,7)));
      [ix0,ix1].forEach(xx=>[iy0,iy1].forEach(yy=>[iz0,iz1].forEach(zz=>out.push(...sphereGeom([xx,yy,zz],[r,r,r],f.c,gls,alpha,mat,true)))));
      return out;
    }
    function cyl(f){
      const out=[],seg=f.seg||24,[gls,mat,alpha]=matOf(f);
      for(let i=0;i<seg;i++){
        const a=i/seg*Math.PI*2,b=(i+1)/seg*Math.PI*2;
        const p0=[f.p[0]+Math.cos(a)*f.rx,f.p[1]-f.h/2,f.p[2]+Math.sin(a)*f.rz];
        const p1=[f.p[0]+Math.cos(b)*f.rx,f.p[1]-f.h/2,f.p[2]+Math.sin(b)*f.rz];
        const p2=[f.p[0]+Math.cos(b)*f.rx*f.top,f.p[1]+f.h/2,f.p[2]+Math.sin(b)*f.rz*f.top];
        const p3=[f.p[0]+Math.cos(a)*f.rx*f.top,f.p[1]+f.h/2,f.p[2]+Math.sin(a)*f.rz*f.top];
        out.push(...quad(p0,p1,p2,p3,norm([Math.cos((a+b)/2)/Math.max(f.rx,.01),0,Math.sin((a+b)/2)/Math.max(f.rz,.01)]),f.c,0,gls,null,alpha,mat));
        const ct=[f.p[0],f.p[1]+f.h/2,f.p[2]],cb=[f.p[0],f.p[1]-f.h/2,f.p[2]];
        out.push(...tri(ct,p3,p2,[0,1,0],f.c,gls,alpha,mat));
        out.push(...tri(cb,p0,p1,[0,-1,0],f.c,gls,alpha,mat));
      }
      return out;
    }
    function plane(f){
      const a=rad(f.ry||0),right=[Math.cos(a),0,-Math.sin(a)];
      let up=[0,1,0];
      if(f.rx){const t=rad(f.rx);up=[right[2]*Math.sin(t),Math.cos(t),-right[0]*Math.sin(t)];}
      const n=norm(cross(right,up)),[gls,mat,alpha]=matOf(f);
      const corner=(sx,sy)=>[f.p[0]+right[0]*sx*f.s[0]/2+up[0]*sy*f.s[1]/2,
        f.p[1]+right[1]*sx*f.s[0]/2+up[1]*sy*f.s[1]/2,
        f.p[2]+right[2]*sx*f.s[0]/2+up[2]*sy*f.s[1]/2];
      return quad(corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1),n,f.c,0,gls,null,alpha,mat);
    }
    function torus(f){
      const out=[],seg=30,tseg=10,[gls,mat,alpha]=matOf(f);
      const point=(u,v)=>{
        const ring=f.R+f.tube*Math.cos(v),off=f.tube*Math.sin(v);let p,n;
        if(f.axis==='xy'){p=[f.p[0]+Math.cos(u)*ring*f.s[0],f.p[1]+Math.sin(u)*ring*f.s[1],f.p[2]+off];
          n=norm([Math.cos(u)*Math.cos(v),Math.sin(u)*Math.cos(v),Math.sin(v)]);}
        else{p=[f.p[0]+Math.cos(u)*ring*f.s[0],f.p[1]+off,f.p[2]+Math.sin(u)*ring*f.s[1]];
          n=norm([Math.cos(u)*Math.cos(v),Math.sin(v),Math.sin(u)*Math.cos(v)]);}
        return [p,n];
      };
      const cc=hex(f.c);
      for(let i=0;i<seg;i++)for(let j=0;j<tseg;j++){
        const u0=i/seg*Math.PI*2,u1=(i+1)/seg*Math.PI*2,v0=j/tseg*Math.PI*2,v1=(j+1)/tseg*Math.PI*2;
        const a=point(u0,v0),b=point(u1,v0),c=point(u1,v1),d=point(u0,v1);
        [[a,[0,0]],[d,[0,1]],[c,[1,1]],[a,[0,0]],[c,[1,1]],[b,[1,0]]].forEach(([pn,uv])=>vert(out,pn[0],pn[1],uv,cc,0,gls,alpha,mat));
      }
      return out;
    }
    function lathe(f){
      const out=[],seg=f.seg||28,[gls,mat,alpha]=matOf(f),prof=f.profile;
      for(let k=0;k<prof.length-1;k++){
        const [r0,y0]=prof[k],[r1,y1]=prof[k+1],slope=(r1-r0)/Math.max(.001,y1-y0);
        for(let i=0;i<seg;i++){
          const a=i/seg*Math.PI*2,b=(i+1)/seg*Math.PI*2;
          const p0=[f.p[0]+Math.cos(a)*r0*f.s[0],f.p[1]+y0,f.p[2]+Math.sin(a)*r0*f.s[1]];
          const p1=[f.p[0]+Math.cos(b)*r0*f.s[0],f.p[1]+y0,f.p[2]+Math.sin(b)*r0*f.s[1]];
          const p2=[f.p[0]+Math.cos(b)*r1*f.s[0],f.p[1]+y1,f.p[2]+Math.sin(b)*r1*f.s[1]];
          const p3=[f.p[0]+Math.cos(a)*r1*f.s[0],f.p[1]+y1,f.p[2]+Math.sin(a)*r1*f.s[1]];
          const mid=(a+b)/2,n=norm([Math.cos(mid)/Math.max(f.s[0],.01),-slope,Math.sin(mid)/Math.max(f.s[1],.01)]);
          out.push(...quad(p0,p1,p2,p3,n,f.c,0,gls,null,alpha,mat));
        }
      }
      const first=prof[0],last=prof[prof.length-1];
      for(let i=0;i<seg;i++){
        const a=i/seg*Math.PI*2,b=(i+1)/seg*Math.PI*2;
        if(first[0]>.01)out.push(...tri([f.p[0],f.p[1]+first[1],f.p[2]],
          [f.p[0]+Math.cos(a)*first[0]*f.s[0],f.p[1]+first[1],f.p[2]+Math.sin(a)*first[0]*f.s[1]],
          [f.p[0]+Math.cos(b)*first[0]*f.s[0],f.p[1]+first[1],f.p[2]+Math.sin(b)*first[0]*f.s[1]],[0,-1,0],f.c,gls,alpha,mat));
        if(last[0]>.01&&!f.openTop)out.push(...tri([f.p[0],f.p[1]+last[1],f.p[2]],
          [f.p[0]+Math.cos(b)*last[0]*f.s[0],f.p[1]+last[1],f.p[2]+Math.sin(b)*last[0]*f.s[1]],
          [f.p[0]+Math.cos(a)*last[0]*f.s[0],f.p[1]+last[1],f.p[2]+Math.sin(a)*last[0]*f.s[1]],[0,1,0],f.c,gls,alpha,mat));
      }
      return out;
    }
    function disc(f){
      const out=[],seg=30,[gls,mat,alpha]=matOf(f),cc=hex(f.c);
      const vertical=f.ry!=null,a=rad(f.ry||0),right=[Math.cos(a),0,-Math.sin(a)],n=vertical?[Math.sin(a),0,Math.cos(a)]:[0,1,0];
      for(let i=0;i<seg;i++){
        const t0=i/seg*Math.PI*2,t1=(i+1)/seg*Math.PI*2;
        const point=t=>vertical
          ?[f.p[0]+right[0]*Math.cos(t)*f.s[0],f.p[1]+Math.sin(t)*f.s[1],f.p[2]+right[2]*Math.cos(t)*f.s[0]]
          :[f.p[0]+Math.cos(t)*f.s[0],f.p[1],f.p[2]+Math.sin(t)*f.s[1]];
        const uv=t=>[.5+Math.cos(t)*.5,.5+Math.sin(t)*.5];
        [[f.p,[.5,.5]],[point(t1),uv(t1)],[point(t0),uv(t0)]].forEach(([p,u])=>vert(out,p,n,u,cc,0,gls,alpha,mat));
      }
      return out;
    }
    function arch(f){
      const out=[],a=rad(f.ry||0),right=[Math.cos(a),0,-Math.sin(a)],n=[Math.sin(a),0,Math.cos(a)];
      const [gls,mat,alpha]=matOf(f),w=f.s[0]/2,base=f.p[1]-f.s[1]/2,shoulder=f.p[1]+f.s[1]/2-w;
      const point=(x,y)=>[f.p[0]+right[0]*x,y,f.p[2]+right[2]*x];
      out.push(...quad(point(-w,base),point(w,base),point(w,shoulder),point(-w,shoulder),n,f.c,0,gls,null,alpha,mat));
      const seg=18,center=point(0,shoulder);
      for(let i=0;i<seg;i++){
        const t0=i/seg*Math.PI,t1=(i+1)/seg*Math.PI;
        out.push(...tri(center,point(Math.cos(t0)*w,shoulder+Math.sin(t0)*w),point(Math.cos(t1)*w,shoulder+Math.sin(t1)*w),n,f.c,gls,alpha,mat));
      }
      return out;
    }
    function fixtureVerts(f){
      if(f._v)return f._v;
      const [gls,mat,alpha]=matOf(f);let out=[];
      if(f.type==='box')out=box(f);
      else if(f.type==='rbox')out=rbox(f);
      else if(f.type==='cyl')out=cyl(f);
      else if(f.type==='sphere')out=sphereGeom(f.p,f.s,f.c,gls,alpha,mat);
      else if(f.type==='plane')out=plane(f);
      else if(f.type==='torus')out=torus(f);
      else if(f.type==='lathe')out=lathe(f);
      else if(f.type==='disc'||f.type==='shadow')out=disc(f);
      else if(f.type==='arch')out=arch(f);
      else if(f.type==='tube'){
        for(let i=0;i<f.points.length-1;i++)out.push(...cylBetween(f.points[i],f.points[i+1],f.r,f.r,f.c,gls,alpha,mat,12));
        f.points.forEach(p=>out.push(...sphereGeom(p,[f.r,f.r,f.r],f.c,gls,alpha,mat,true)));
      }
      f._v=new Float32Array(out);return f._v;
    }
    function combined(fixtures,transparent){
      const key=transparent?'_transparent':'_opaque';
      if(spec[key])return spec[key];
      const parts=fixtures.filter(f=>{const a=matOf(f)[2];return transparent?a<.999:a>=.999;}).map(fixtureVerts);
      const total=parts.reduce((n,p)=>n+p.length,0),out=new Float32Array(total);let off=0;
      parts.forEach(p=>{out.set(p,off);off+=p.length;});
      spec[key]=out;return out;
    }
    function trimFixtures(){
      if(!spec.ceiling)return [];
      if(spec._trim)return spec._trim;
      const [W,L,H]=spec.dims,out=[
        RB(0,.055,-L/2+.035,W,.11,.07,'#f7f2e8','gloss',.015),RB(0,.055,L/2-.035,W,.11,.07,'#f7f2e8','gloss',.015),
        RB(-W/2+.035,.055,0,.07,.11,L,'#f7f2e8','gloss',.015),RB(W/2-.035,.055,0,.07,.11,L,'#f7f2e8','gloss',.015),
        RB(0,H-.055,-L/2+.035,W,.11,.07,'#fbf7ee','gloss',.015),RB(0,H-.055,L/2-.035,W,.11,.07,'#fbf7ee','gloss',.015),
        RB(-W/2+.035,H-.055,0,.07,.11,L,'#fbf7ee','gloss',.015),RB(W/2-.035,H-.055,0,.07,.11,L,'#fbf7ee','gloss',.015)];
      [-W/4,W/4].forEach(x=>[-L/4,L/4].forEach(z=>out.push(
        CY(x,H-.018,z,.085,.085,.025,'#fff3d6','lamp'),TO(x,H-.032,z,.085,.012,1,1,BRASS,'metal'))));
      spec._trim=out;return out;
    }
    function surfaceGeometry(surface){
      const [W,L]=spec.dims,H=(spec.wallH&&spec.wallH[surface])||spec.dims[2],x=W/2,z=L/2,sid=SURFACES.indexOf(surface)+1;
      if(surface==='floor')return quad([-x,0,z],[x,0,z],[x,0,-z],[-x,0,-z],[0,1,0],'#ddd',sid,.42);
      if(surface==='facing')return quad([-x,0,-z],[x,0,-z],[x,H,-z],[-x,H,-z],[0,0,1],'#eee',sid,.38);
      if(surface==='back')return quad([x,0,z],[-x,0,z],[-x,H,z],[x,H,z],[0,0,-1],'#eee',sid,.38);
      if(surface==='left')return quad([-x,0,z],[-x,0,-z],[-x,H,-z],[-x,H,z],[1,0,0],'#eee',sid,.38);
      return quad([x,0,-z],[x,0,z],[x,H,z],[x,H,-z],[-1,0,0],'#eee',sid,.38);
    }
    function loadImage(src){
      if(!src)return Promise.resolve(null);
      if(imageCache.has(src))return imageCache.get(src);
      const p=new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src=src;});
      imageCache.set(src,p);return p;
    }
    function drawTile(ctx,img,x,y,w,h,rot,flip){
      ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.translate(x+w/2,y+h/2);
      if(flip)ctx.scale(-1,1);ctx.rotate(rad(rot||0));
      const swap=(rot===90||rot===270),dw=swap?h:w,dh=swap?w:h;
      if(img)ctx.drawImage(img,-dw/2,-dh/2,dw,dh);else ctx.fillRect(-dw/2,-dh/2,dw,dh);
      ctx.restore();
    }
    async function surfaceTexture(surface){
      const a=state.assignments&&state.assignments[surface];
      const [sw,sh]=surfaceDims(spec,surface,state);
      const layout=(a&&a.layout)||state.layout,grout=(a&&a.groutMm)||state.grout;
      const key=[state.envId,surface,sw,sh,a&&a.catalogId,a&&a.name,a&&a.w,a&&a.h,a&&a.rot,layout,grout,state.groutColor].join('|');
      if(texCache.has(key))return texCache.get(key);
      const scale=Math.min(190,1400/sw,1050/sh),cv=document.createElement('canvas');
      cv.width=Math.max(64,Math.round(sw*scale));cv.height=Math.max(64,Math.round(sh*scale));
      const ctx=cv.getContext('2d');
      const plain=surface==='floor'?'#d9d0bf':spec.traditional?'#c8a37e':spec.facade?'#e4d8c3':'#eee7da';
      ctx.fillStyle=a?(state.groutColor||'#d8d2c4'):plain;ctx.fillRect(0,0,cv.width,cv.height);
      if(!a){
        const grad=ctx.createLinearGradient(0,0,cv.width,cv.height);
        grad.addColorStop(0,'rgba(255,255,255,.20)');grad.addColorStop(.55,'rgba(255,255,255,0)');grad.addColorStop(1,'rgba(90,70,45,.10)');
        ctx.fillStyle=grad;ctx.fillRect(0,0,cv.width,cv.height);
        ctx.globalAlpha=.055;ctx.strokeStyle='#8a7a63';ctx.lineWidth=1;
        for(let x=0;x<cv.width;x+=Math.round(scale*.6)){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,cv.height);ctx.stroke();}
        for(let y=0;y<cv.height;y+=Math.round(scale*.6)){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(cv.width,y);ctx.stroke();}
        ctx.globalAlpha=1;
      }else{
        const item=a.catalogId&&opts.catalogFind?opts.catalogFind(a.catalogId):null;
        const img=await loadImage(a.tileData||(item&&item.img)||'');
        const lay=tileLayout(layout,a.w,a.h,sw,sh,grout);
        const tw=lay.tw*scale,th=lay.th*scale,g=Math.max(1,lay.g*scale);
        ctx.fillStyle=a.base||'#e7ddcb';
        const one=(x,y,w,h,rot,flip)=>drawTile(ctx,img,x+g/2,y+g/2,Math.max(1,w-g),Math.max(1,h-g),rot,flip);
        if(layout==='herringbone'){
          const step=(tw+th)/Math.SQRT2;
          for(let yy=-step;yy<cv.height+step;yy+=step*.72)for(let xx=-step;xx<cv.width+step;xx+=step*.72){
            ctx.save();ctx.translate(xx,yy);ctx.rotate(Math.PI/4);ctx.translate(-xx,-yy);one(xx,yy,tw,th,a.rot,false);ctx.restore();
            ctx.save();ctx.translate(xx+step*.36,yy+step*.36);ctx.rotate(-Math.PI/4);ctx.translate(-xx-step*.36,-yy-step*.36);one(xx,yy,tw,th,a.rot,false);ctx.restore();
          }
        }else if(layout==='diagonal'){
          ctx.save();ctx.translate(cv.width/2,cv.height/2);ctx.rotate(Math.PI/4);ctx.translate(-cv.width/2,-cv.height/2);
          for(let r=-lay.rows;r<lay.rows*2;r++)for(let c=-lay.cols;c<lay.cols*2;c++)one(c*(tw+g),r*(th+g),tw,th,a.rot,false);
          ctx.restore();
        }else{
          for(let r=0;r<lay.rows;r++){
            const off=layout==='brick'&&r%2?(tw+g)/2:0;
            for(let c=-1;c<lay.cols;c++)one(c*(tw+g)-off,r*(th+g),tw,th,a.rot,layout==='bookmatch'&&c%2!==0);
          }
        }
      }
      const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      const pot=(cv.width&(cv.width-1))===0&&(cv.height&(cv.height-1))===0;gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,pot?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,cv);if(pot)gl.generateMipmap(gl.TEXTURE_2D);
      texCache.set(key,tex);return tex;
    }
    let surfaceTex={},buildToken=0,lastEnvId='';
    async function rebuild(){
      const token=++buildToken;state=opts.getState();spec=effectiveSpec();active=state.activeSurface||active;
      const next={};for(const s of SURFACES)next[s]=await surfaceTexture(s);
      if(token!==buildToken)return;surfaceTex=next;buildBar();dirty=true;request();if(lastEnvId!==state.envId){lastEnvId=state.envId;preset('overview');}
    }
    function matMul(a,b){const o=new Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
    function perspective(fov,asp,n,f){const t=1/Math.tan(fov/2);return [t/asp,0,0,0,0,t,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0];}
    function lookAt(e,c,up){
      let z=[e[0]-c[0],e[1]-c[1],e[2]-c[2]];let l=Math.hypot(...z)||1;z=z.map(v=>v/l);
      let x=[up[1]*z[2]-up[2]*z[1],up[2]*z[0]-up[0]*z[2],up[0]*z[1]-up[1]*z[0]];l=Math.hypot(...x)||1;x=x.map(v=>v/l);
      const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];
      return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-(x[0]*e[0]+x[1]*e[1]+x[2]*e[2]),-(y[0]*e[0]+y[1]*e[1]+y[2]*e[2]),-(z[0]*e[0]+z[1]*e[1]+z[2]*e[2]),1];
    }
    function cameraPos(){
      const cp=Math.cos(rad(pitch));
      let p=[target[0]+Math.sin(rad(yaw))*cp*radius,target[1]+Math.sin(rad(pitch))*radius,target[2]+Math.cos(rad(yaw))*cp*radius];
      const [W,L,H]=spec.dims;
      if(spec.ceiling){p[0]=clamp(p[0],-W/2+.24,W/2-.24);p[1]=clamp(p[1],.35,H-.20);p[2]=clamp(p[2],-L/2+.24,L/2-.24);}
      else{p[1]=Math.max(.45,p[1]);}
      return p;
    }
    function resize(){
      const r=canvas.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1);
      const w=Math.max(2,Math.round(r.width*d)),h=Math.max(2,Math.round(r.height*d));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;dirty=true;}
    }
    function draw(){
      raf=0;resize();if(!dirty&&!anim)return;dirty=false;
      const cam=cameraPos(),asp=canvas.width/canvas.height;
      const mvp=matMul(perspective(rad(58),asp,.05,70),lookAt(cam,target,[0,1,0]));
      const sky=hex(spec.sky);gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(sky[0],sky[1],sky[2],1);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog);gl.uniformMatrix4fv(loc.mvp,false,mvp);gl.uniformMatrix4fv(loc.model,false,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
      gl.uniform3fv(loc.cam,cam);gl.uniform3fv(loc.sky,sky);gl.uniform3fv(loc.room,spec.dims);
      gl.uniform2f(loc.resolution,canvas.width,canvas.height);
      gl.uniform1f(loc.selected,hideSelection?0:SURFACES.indexOf(active)+1);gl.uniform1i(loc.tex,0);
      gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      const stride=15*4;[['p',3,0],['n',3,3],['uv',2,6],['col',3,8],['sid',1,11],['gloss',1,12],['alpha',1,13],['mat',1,14]].forEach(([k,n,o])=>{
        gl.enableVertexAttribArray(loc[k]);gl.vertexAttribPointer(loc[k],n,gl.FLOAT,false,stride,o*4);});
      const render=(verts,tex)=>{const data=verts instanceof Float32Array?verts:new Float32Array(verts);
        gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
        gl.uniform1f(loc.useTex,tex?1:0);if(tex){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);}
        gl.drawArrays(gl.TRIANGLES,0,data.length/15);};
      gl.depthMask(true);
      SURFACES.forEach(s=>render(surfaceGeometry(s),surfaceTex[s]));
      if(spec.ceiling){const [W,L,H]=spec.dims;render(quad([-W/2,H,L/2],[W/2,H,L/2],[W/2,H,-L/2],[-W/2,H,-L/2],[0,-1,0],'#f7f1e5',0,.05),null);}
      trimFixtures().forEach(f=>render(fixtureVerts(f),null));
      render(combined(spec.fixtures,false),null);
      gl.depthMask(false);
      if(spec.water!=null){const [W,L]=spec.dims;
        render(quad([-W/2,spec.water,L/2],[W/2,spec.water,L/2],[W/2,spec.water,-L/2],[-W/2,spec.water,-L/2],[0,1,0],'#69b7c9',0,.96,null,.82,4),null);}
      render(combined(spec.fixtures,true),null);
      gl.depthMask(true);
      if(anim)request();
    }
    function request(){if(!raf)raf=requestAnimationFrame(draw);}
    function preset(name){
      const p=PRESETS[name];if(!p)return;viewName=name;
      const [W,L,H]=spec.dims;let to;
      if(name==='overview'&&spec.cam)to={yaw:spec.cam.yaw,pitch:spec.cam.pitch,radius:spec.cam.radius,target:spec.cam.target.slice()};
      else{
        let r=name==='overview'?Math.max(W,L)*.98:name==='floor'?Math.max(W,L)*.82:(name==='left'||name==='right'?W*.88:L*.88);
        to={yaw:p.yaw,pitch:p.pitch,radius:r,target:[0,H*(name==='floor'?.10:.42),0]};
        if(name==='facing')to.target=[0,H*.44,-L*.18];
        if(name==='back')to.target=[0,H*.44,L*.18];
        if(name==='left')to.target=[-W*.18,H*.44,0];
        if(name==='right')to.target=[W*.18,H*.44,0];
      }
      const from={yaw,pitch,radius,target:target.slice()};
      let dy=((to.yaw-from.yaw+540)%360)-180;const t0=performance.now();anim=true;buildBar();
      const step=t=>{const k=clamp((t-t0)/460,0,1),e=1-Math.pow(1-k,3);
        yaw=from.yaw+dy*e;pitch=from.pitch+(to.pitch-from.pitch)*e;radius=from.radius+(to.radius-from.radius)*e;
        target=from.target.map((v,i)=>v+(to.target[i]-v)*e);dirty=true;if(k<1)requestAnimationFrame(step);else{anim=false;request();}};
      requestAnimationFrame(step);
    }
    function select(surface,notify=true){
      if(!SURFACES.includes(surface))return;active=surface;buildBar();dirty=true;request();
      if(notify&&opts.onSelect)opts.onSelect(surface);
    }
    function buildBar(){
      bar.innerHTML='';
      const short={facing:'روبه‌رو',left:'چپ',right:'راست',back:'پشت',floor:'کف'};
      const surfGroup=document.createElement('div');surfGroup.className='room3d-group room3d-surface-group';
      const surfLabel=document.createElement('span');surfLabel.className='room3d-group-label';surfLabel.textContent='سطح کاشی';
      const surfs=document.createElement('div');surfs.className='room3d-surfaces';surfs.setAttribute('aria-label','انتخاب سطح کاشی');
      SURFACES.forEach(s=>{const b=document.createElement('button');b.type='button';b.textContent=short[s];b.title=spec.labels[s];b.dataset.surface=s;
        b.classList.toggle('active',s===active);b.setAttribute('aria-pressed',s===active?'true':'false');
        b.addEventListener('click',()=>{select(s);preset(s);});surfs.appendChild(b);});
      surfGroup.append(surfLabel,surfs);
      const viewGroup=document.createElement('div');viewGroup.className='room3d-group room3d-view-group';
      const viewLabel=document.createElement('span');viewLabel.className='room3d-group-label';viewLabel.textContent='زاویه دید';
      const views=document.createElement('div');views.className='room3d-views';views.setAttribute('aria-label','زاویه دید محیط سه‌بعدی');
      ['overview','facing','left','right','back','floor'].forEach(id=>{const b=document.createElement('button');b.type='button';b.textContent=PRESETS[id].fa;
        b.dataset.view=id;b.classList.toggle('active',id===viewName);b.setAttribute('aria-pressed',id===viewName?'true':'false');
        b.addEventListener('click',()=>preset(id));views.appendChild(b);});
      viewGroup.append(viewLabel,views);
      const hint=document.createElement('span');hint.className='room3d-hint';
      hint.textContent=spec.title+' · '+spec.labels[active]+' انتخاب شده · بکش بچرخان · روی سطح بزن';
      bar.append(surfGroup,viewGroup,hint);
    }
    function pick(clientX,clientY){
      const r=canvas.getBoundingClientRect(),nx=((clientX-r.left)/r.width)*2-1,ny=1-((clientY-r.top)/r.height)*2;
      const cam=cameraPos();let f=[target[0]-cam[0],target[1]-cam[1],target[2]-cam[2]];let l=Math.hypot(...f)||1;f=f.map(v=>v/l);
      let right=[f[2],0,-f[0]];l=Math.hypot(...right)||1;right=right.map(v=>v/l);
      const up=[right[1]*f[2]-right[2]*f[1],right[2]*f[0]-right[0]*f[2],right[0]*f[1]-right[1]*f[0]];
      const t=Math.tan(rad(29)),asp=r.width/r.height;
      const dir=[f[0]+right[0]*nx*t*asp+up[0]*ny*t,f[1]+right[1]*nx*t*asp+up[1]*ny*t,f[2]+right[2]*nx*t*asp+up[2]*ny*t];
      const [W,L,H]=spec.dims;let best=null;
      const test=(surface,axis,val,check)=>{if(Math.abs(dir[axis])<1e-6)return;const tt=(val-cam[axis])/dir[axis];if(tt<=0)return;
        const p=cam.map((v,i)=>v+dir[i]*tt);if(check(p)&&(!best||tt<best.t))best={surface,t:tt};};
      test('floor',1,0,p=>Math.abs(p[0])<=W/2&&Math.abs(p[2])<=L/2);
      test('facing',2,-L/2,p=>Math.abs(p[0])<=W/2&&p[1]>=0&&p[1]<=H);
      test('back',2,L/2,p=>Math.abs(p[0])<=W/2&&p[1]>=0&&p[1]<=H);
      test('left',0,-W/2,p=>Math.abs(p[2])<=L/2&&p[1]>=0&&p[1]<=H);
      test('right',0,W/2,p=>Math.abs(p[2])<=L/2&&p[1]>=0&&p[1]<=H);
      if(best)select(best.surface);
      return best&&best.surface;
    }
    const pointers=new Map();let lastPinch=0,lastMid=null,moved=0;
    canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);moved=0;});
    canvas.addEventListener('pointermove',e=>{
      if(!pointers.has(e.pointerId))return;const prev=pointers.get(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);
      const pts=[...pointers.values()];
      if(pts.length===1){const dx=e.clientX-prev[0],dy=e.clientY-prev[1];moved+=Math.abs(dx)+Math.abs(dy);
        if(e.shiftKey){target[0]=clamp(target[0]-dx*.006,-spec.dims[0]/2,spec.dims[0]/2);target[1]=clamp(target[1]+dy*.006,.1,spec.dims[2]);}
        else{yaw-=dx*.32;pitch=clamp(pitch+dy*.24,-18,78);}dirty=true;request();}
      else if(pts.length===2){const d=Math.hypot(pts[0][0]-pts[1][0],pts[0][1]-pts[1][1]),mid=[(pts[0][0]+pts[1][0])/2,(pts[0][1]+pts[1][1])/2];
        if(lastPinch)radius=clamp(radius*lastPinch/d,.75,Math.max(spec.dims[0],spec.dims[1])*1.45);
        if(lastMid){target[0]=clamp(target[0]-(mid[0]-lastMid[0])*.005,-spec.dims[0]/2,spec.dims[0]/2);
          target[1]=clamp(target[1]+(mid[1]-lastMid[1])*.005,.1,spec.dims[2]);}
        lastPinch=d;lastMid=mid;moved+=4;dirty=true;request();}
    });
    const end=e=>{const was=pointers.get(e.pointerId);pointers.delete(e.pointerId);lastPinch=0;lastMid=null;
      if(was&&moved<7)pick(e.clientX,e.clientY);
      else if(was&&viewName){viewName='';buildBar();}};
    canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
    canvas.addEventListener('wheel',e=>{e.preventDefault();radius=clamp(radius*(e.deltaY>0?1.1:.9),.75,Math.max(spec.dims[0],spec.dims[1])*1.45);dirty=true;request();},{passive:false});
    addEventListener('resize',()=>{dirty=true;request();});
    buildBar();rebuild();preset('overview');
    return {refresh:rebuild,preset,select,pick,
      snapshot:(snapshotOpts)=>{hideSelection=!!(snapshotOpts&&snapshotOpts.clean);dirty=true;draw();const url=canvas.toDataURL('image/png');hideSelection=false;dirty=true;request();return url;},
      getState:()=>({yaw,pitch,radius,active,view:viewName,envId:state.envId})};
  }
  return {SPECS,PRESETS,SURFACES,specFor,surfaceDims,tileLayout,init};
});
