// T18: realistic look for the 3D house. Procedural textures (drawn in code, nothing downloaded),
// real roofs with eaves, detailed windows and doors, and a sky. Sizes and positions of the house do not change.
// Units: scene units, where the caller's k converts feet (k = 0.42 in the studio).
const Real=(()=>{
  const FT=0.42; // scene units per foot, the studio scale
  let ready=false,low=false;
  const M={};

  // Small deterministic random generator, so textures look the same on every visit.
  function rng(seed){let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
  function canvas(n,draw){const c=document.createElement('canvas');c.width=c.height=n;draw(c.getContext('2d'),n);return c;}
  const grey=v=>{v=Math.max(0,Math.min(255,Math.round(v)));return`rgb(${v},${v},${v})`;};
  // tile = feet covered by one copy of the texture.
  function texture(c,tile,renderer){
    const t=new THREE.CanvasTexture(c);
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    t.userData={tile:tile*FT};
    return t;
  }
  function speckle(g,n,count,base,spread,r,seed,size=1.6){
    const rnd=rng(seed);
    for(let i=0;i<count;i++){g.fillStyle=grey(base+(rnd()-.5)*spread);g.fillRect(rnd()*n,rnd()*n,size*(.5+rnd()),size*(.5+rnd()));}
  }
  const DRAW={
    // Smooth troweled stucco: fine grain and soft blotches.
    stucco(g,n){
      g.fillStyle=grey(236);g.fillRect(0,0,n,n);
      const rnd=rng(7);
      for(let i=0;i<60;i++){const x=rnd()*n,y=rnd()*n,r=20+rnd()*60,gr=g.createRadialGradient(x,y,0,x,y,r),c=rnd()<.5?'0,0,0':'255,255,255';gr.addColorStop(0,`rgba(${c},0.05)`);gr.addColorStop(1,`rgba(${c},0)`);g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);}
      speckle(g,n,9000,236,26,1,11,1.4);
    },
    // Horizontal lap siding: 8 boards per tile, each with a shadow line under it.
    siding(g,n){
      const rows=8,h=n/rows,rnd=rng(21);
      for(let r=0;r<rows;r++){
        const y=r*h,gr=g.createLinearGradient(0,y,0,y+h);
        gr.addColorStop(0,grey(250));gr.addColorStop(.85,grey(232));gr.addColorStop(1,grey(214));
        g.fillStyle=gr;g.fillRect(0,y,n,h);
        for(let i=0;i<40;i++){g.fillStyle=`rgba(0,0,0,${.02+rnd()*.03})`;g.fillRect(0,y+rnd()*h*.8,n,1);}
        g.fillStyle=grey(150);g.fillRect(0,y+h-3,n,3);
      }
    },
    // Board and batten: wide vertical boards with raised battens.
    batten(g,n){
      g.fillStyle=grey(240);g.fillRect(0,0,n,n);speckle(g,n,3000,240,14,1,31);
      const cols=6,w=n/cols;
      for(let c=0;c<cols;c++){const x=c*w;g.fillStyle=grey(252);g.fillRect(x,0,12,n);g.fillStyle=grey(185);g.fillRect(x+12,0,3,n);}
    },
    // Architectural asphalt shingles: staggered tabs, varied tone, granules.
    shingle(g,n){
      const rows=12,h=n/rows,rnd=rng(41);
      g.fillStyle=grey(140);g.fillRect(0,0,n,n);
      for(let r=0;r<rows;r++){
        let x=-rnd()*60;const y=r*h;
        while(x<n){const w=40+rnd()*70,v=168+rnd()*34;g.fillStyle=grey(v);g.fillRect(x,y,w-2,h);x+=w;}
        const gr=g.createLinearGradient(0,y+h-6,0,y+h);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.3)');g.fillStyle=gr;g.fillRect(0,y+h-6,n,6);
      }
      speckle(g,n,14000,185,50,1,43,1.3);
    },
    // Spanish barrel clay tile: rounded columns, rows with overlap shadows.
    clay(g,n){
      const cols=8,rows=6,w=n/cols,h=n/rows,rnd=rng(51);
      for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
        const x=c*w,y=r*h,tone=.86+rnd()*.18,gr=g.createLinearGradient(x,0,x+w,0);
        gr.addColorStop(0,grey(110*tone));gr.addColorStop(.35,grey(245*tone));gr.addColorStop(.6,grey(215*tone));gr.addColorStop(1,grey(95*tone));
        g.fillStyle=gr;g.fillRect(x,y,w,h);
      }
      for(let r=0;r<rows;r++){const y=r*h+h,gr=g.createLinearGradient(0,y-12,0,y);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.5)');g.fillStyle=gr;g.fillRect(0,y-12,n,12);}
      speckle(g,n,4000,200,60,1,53,1.2);
    },
    // Standing seam metal: flat pans with a raised seam every foot.
    metal(g,n){
      g.fillStyle=grey(215);g.fillRect(0,0,n,n);
      const cols=8,w=n/cols;
      for(let c=0;c<cols;c++){const x=c*w;g.fillStyle=grey(250);g.fillRect(x,0,3,n);g.fillStyle=grey(150);g.fillRect(x+3,0,4,n);}
      const rnd=rng(61);for(let i=0;i<120;i++){g.fillStyle=`rgba(255,255,255,${rnd()*.05})`;g.fillRect(rnd()*n,0,2,n);}
    },
    // Low-slope roof membrane with gravel speckle.
    membrane(g,n){g.fillStyle=grey(170);g.fillRect(0,0,n,n);speckle(g,n,16000,170,70,1,71,1.5);},
    // Lawn: dense blades of light and dark green, tinted by the lawn colour.
    grass(g,n){
      g.fillStyle=grey(200);g.fillRect(0,0,n,n);
      const rnd=rng(81);
      for(let i=0;i<22000;i++){const x=rnd()*n,y=rnd()*n,l=3+rnd()*6;g.strokeStyle=grey(150+rnd()*105);g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(x+(rnd()-.5)*3,y-l);g.stroke();}
    },
    // Broom-finished concrete with control joints at the tile edges.
    concrete(g,n){g.fillStyle=grey(222);g.fillRect(0,0,n,n);speckle(g,n,12000,222,30,1,91,1.2);g.fillStyle=grey(160);g.fillRect(0,0,n,3);g.fillRect(0,0,3,n);},
    // Solar panel: dark cells in a silver grid.
    solar(g,n){g.fillStyle='#16213A';g.fillRect(0,0,n,n);g.fillStyle='#8B95A5';const c=6,r=10;for(let i=0;i<=c;i++)g.fillRect(i*n/c-1,0,3,n);for(let j=0;j<=r;j++)g.fillRect(0,j*n/r-1,n,2);},
    // Painted wood door with vertical grain.
    wood(g,n){g.fillStyle=grey(200);g.fillRect(0,0,n,n);const rnd=rng(101);for(let i=0;i<400;i++){g.fillStyle=`rgba(0,0,0,${rnd()*.08})`;g.fillRect(rnd()*n,0,1+rnd()*2,n);}}
  };
  // T18b: photo materials from Poly Haven (CC0). ft = real width of one copy of the photo.
  const PHOTO={"stucco": {"ft": 6.56, "src": "white_stucco", "author": "Amal Kumar"}, "brick": {"ft": 4.59, "src": "red_brick", "author": "Rob Tuytel"}, "stone": {"ft": 4.92, "src": "rustic_stone_wall_02", "author": "Amal Kumar"}, "clay": {"ft": 8.2, "src": "clay_roof_tiles_02", "author": "Amal Kumar"}, "concrete": {"ft": 6.56, "src": "concrete_floor_02", "author": "Rob Tuytel"}, "wood": {"ft": 6.0, "src": "oak_veneer_01", "author": "Jenelle van Heerden"}};
  // feet per tile for each texture
  const TILE={stucco:6,siding:5,batten:6,shingle:6,clay:5,metal:8,membrane:8,grass:8,concrete:5,wood:3};

  function mat(name,renderer,opts){
    const t=texture(canvas(512,DRAW[name]),TILE[name],renderer);
    const m=new THREE.MeshStandardMaterial(Object.assign({map:t,roughness:.85,metalness:0},opts));
    if(opts&&opts.bump){m.bumpMap=t;m.bumpScale=opts.bump;delete m.bump;}
    m.userData.tile=t.userData.tile;
    return m;
  }

  // Sky behind the scene and a matching haze at the horizon.
  function skyTexture(){
    const c=document.createElement('canvas');c.width=4;c.height=512;
    const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,512);
    gr.addColorStop(0,'#5E95D6');gr.addColorStop(.45,'#9CC2EA');gr.addColorStop(.72,'#DCE8F3');gr.addColorStop(1,'#EEF2F4');
    g.fillStyle=gr;g.fillRect(0,0,4,512);
    return new THREE.CanvasTexture(c);
  }

  // Called once, after the scene, renderer and material palette exist.
  function setup({scene,renderer,MAT,sun}){
    if(ready||renderer.isStub)return false;
    // Phones and small GPUs: smaller shadow map and pixel ratio, so turning the model stays smooth.
    low=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)||(navigator.hardwareConcurrency||8)<=4;
    const q=new URLSearchParams(location.search).get('quality');if(q==='high')low=false;if(q==='low')low=true;
    if(low){sun.shadow.mapSize.set(1024,1024);renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));}
    sun.shadow.radius=3;sun.shadow.normalBias=.02;
    M.sky=skyTexture();
    M.stucco=mat('stucco',renderer,{color:'#E9E2D6',roughness:.92,bump:.012});
    M.siding=mat('siding',renderer,{color:'#F3F1EC',roughness:.8,bump:.02});
    M.batten=mat('batten',renderer,{color:'#F6F5F1',roughness:.82,bump:.015});
    M.shingle=mat('shingle',renderer,{color:'#5D6268',roughness:.95,bump:.02});
    M.clay=mat('clay',renderer,{color:'#C0623B',roughness:.78,bump:.04});
    M.metal=mat('metal',renderer,{color:'#3B4148',roughness:.42,metalness:.55,bump:.01});
    M.membrane=mat('membrane',renderer,{color:'#9EA3A8',roughness:.95});
    M.concrete=mat('concrete',renderer,{color:'#E4E1DA',roughness:.95});
    M.wood=mat('wood',renderer,{color:'#5B3A26',roughness:.6});
    [M.shingle,M.clay,M.metal].forEach(m=>{m.side=THREE.DoubleSide;});
    M.casing=new THREE.MeshStandardMaterial({color:'#FBFAF7',roughness:.55});
    M.frame=new THREE.MeshStandardMaterial({color:'#22262B',roughness:.45,metalness:.3});
    M.fascia=new THREE.MeshStandardMaterial({color:'#F4F2EC',roughness:.6});
    M.soffit=new THREE.MeshStandardMaterial({color:'#E9E5DC',roughness:.9});
    M.plinth=new THREE.MeshStandardMaterial({color:'#9C9890',roughness:.9});
    M.gutter=new THREE.MeshStandardMaterial({color:'#EDEBE6',roughness:.4,metalness:.3});
    M.lamp=new THREE.MeshStandardMaterial({color:'#FFF6DA',emissive:new THREE.Color('#FFD27A'),emissiveIntensity:.35,roughness:.3});
    M.lamp.userData.glow='warm';
    M.garage=new THREE.MeshStandardMaterial({color:'#F1F0EC',roughness:.55});
    const blob=canvas(128,(g,n)=>{g.filter='blur(10px)';g.fillStyle='rgba(0,0,0,.6)';g.fillRect(n*.16,n*.16,n*.68,n*.68);});
    M.contact=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(blob),transparent:true,depthWrite:false,opacity:.5});
    // Glass: dark and reflective, like real windows in daylight. The night glow still uses its emissive colour.
    Object.assign(MAT.windowPane,{roughness:.04,metalness:.65});MAT.windowPane.color.set('#3C4A57');MAT.windowPane.envMapIntensity=1.6;
    // Solar panels: cell grid stretched over each panel.
    MAT.solar.map=new THREE.CanvasTexture(canvas(256,DRAW.solar));MAT.solar.color.set('#FFFFFF');Object.assign(MAT.solar,{roughness:.22,metalness:.45});MAT.solar.envMapIntensity=1.1;MAT.solar.needsUpdate=true;
    // Lawn: textured grass tinted by the lighting palette.
    const grass=texture(canvas(512,DRAW.grass),TILE.grass,renderer);
    MAT.lawn.map=grass;MAT.lawn.userData.tile=grass.userData.tile;MAT.lawn.needsUpdate=true;
    ['stucco','siding','batten','casing','fascia','soffit','plinth','garage','concrete','wood'].forEach(k=>{M[k].envMapIntensity=.25;});
    ['shingle','clay','membrane'].forEach(k=>{M[k].envMapIntensity=.35;});
    M.metal.envMapIntensity=1;M.frame.envMapIntensity=.8;
    scene.background=M.sky;
    ready=true;
    loadPhotos(scene,renderer,MAT);
    return true;
  }

  // T18b: swap the drawn textures for photo materials once they arrive. If one fails, the drawn one stays.
  const BASE=(document.currentScript&&document.currentScript.src||'').replace(/realism\.js.*$/,'');
  let onPhotos=()=>{};
  function loadPhotos(scene,renderer,MAT){
    const loader=new THREE.TextureLoader(),aniso=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    const get=(file,cb)=>loader.load(BASE+'assets/tex/'+file,t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=aniso;cb(t);},undefined,()=>{});
    // Each material: photo name, colour to multiply with, normal strength.
    // Gable roofs keep the drawn asphalt shingle: San Diego houses mostly use asphalt, which Poly Haven does not have.
    const use={stucco:['stucco','#F7F3EC',.6],clay:['clay','#D9A184',1],concrete:['concrete','#FFFFFF',.5],wood:['wood','#9A6A48',.4]};
    for(const [key,[name,color,n]] of Object.entries(use)){
      const m=M[key],tile=PHOTO[name].ft*FT;
      get(name+'.jpg',t=>{
        m.map=t;m.color.set(color);m.bumpMap=null;m.userData.tile=tile;m.needsUpdate=true;
        get(name+'_n.jpg',nt=>{m.normalMap=nt;m.normalScale.set(n,n);m.needsUpdate=true;});
        onPhotos(key);
      });
    }
    // Brick and stone, ready for the house styles.
    for(const name of ['brick','stone']){
      M[name]=new THREE.MeshStandardMaterial({color:'#FFFFFF',roughness:.9});M[name].userData.tile=PHOTO[name].ft*FT;M[name].envMapIntensity=.25;
      get(name+'.jpg',t=>{M[name].map=t;M[name].needsUpdate=true;get(name+'_n.jpg',nt=>{M[name].normalMap=nt;M[name].needsUpdate=true;});});
    }
    // Lawn stays the drawn grass: the photo lawn read as dry khaki from above.
    // Sky: a real partly cloudy sky behind the house and in the reflections.
    get('sky.jpg',t=>{
      t.mapping=THREE.EquirectangularReflectionMapping;t.wrapS=THREE.ClampToEdgeWrapping;
      M.sky=t;if(scene.background&&scene.background.isTexture)scene.background=t;
      const pm=new THREE.PMREMGenerator(renderer);M.env=pm.fromEquirectangular(t).texture;pm.dispose();
      if(scene.environment)scene.environment=M.env;
    });
  }
  // A rebuilt house picks up the photos; the studio passes a function that rebuilds when they arrive.
  function whenPhotos(fn){onPhotos=fn;}

  // SSAO was tried (three.js r128 SSAOPass) and dropped: it blurred window trim and shifted colours.
  function render(){return false;}
  function sky(scene,mode){
    if(!ready)return false;
    if(mode==='day'){scene.background=M.sky;if(M.env)scene.environment=M.env;scene.fog.color.set('#E3EBF2');return true;}
    scene.background=new THREE.Color(mode==='night'?'#0B1324':'#F5E2CF');
    return true;
  }

  // World-space UVs for a box, so a texture keeps its real size whatever the box size.
  function boxUV(geo,tile,ox=0,oy=0,oz=0){
    const p=geo.attributes.position,nm=geo.attributes.normal,uv=geo.attributes.uv;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)+ox,y=p.getY(i)+oy,z=p.getZ(i)+oz,nx=Math.abs(nm.getX(i)),ny=Math.abs(nm.getY(i));
      if(nx>.5)uv.setXY(i,z/tile,y/tile);else if(ny>.5)uv.setXY(i,x/tile,z/tile);else uv.setXY(i,x/tile,y/tile);
    }
    uv.needsUpdate=true;
  }
  function scaleUV(geo,tile){const uv=geo.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/tile,uv.getY(i)/tile);uv.needsUpdate=true;}

  function box(parent,w,h,d,m,x,y,z,o={}){
    const geo=new THREE.BoxGeometry(w,h,d);
    if(m.userData.tile)boxUV(geo,m.userData.tile,x,y,z);
    const mesh=new THREE.Mesh(geo,m);mesh.position.set(x,y,z);
    if(o.rx)mesh.rotation.x=o.rx;if(o.ry)mesh.rotation.y=o.ry;if(o.rz)mesh.rotation.z=o.rz;
    mesh.castShadow=o.cast!==false;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }

  // A wall block with a stone-coloured base band. Same size as the old plain box.
  function wall(parent,w,h,d,m,x,y,z,o={}){
    const mesh=box(parent,w,h,d,m,x,y,z);
    if(o.base){
      box(parent,w+.04,.22,d+.04,M.plinth,x,y-h/2+.11,z,{cast:false});
      // Soft contact shadow where the house meets the ground, so it does not look like it floats.
      const sh=new THREE.Mesh(new THREE.PlaneGeometry((w+.5)/.68,(d+.5)/.68),M.contact);sh.rotation.x=-Math.PI/2;sh.position.set(x,y-h/2+.015,z);sh.renderOrder=1;parent.add(sh);
    }
    if(o.band)box(parent,w+.06,.12,d+.06,M.casing,x,y+h/2-.02,z,{cast:false});
    return mesh;
  }

  // Roofs. b = {x,z,w,d} centre and size of the footprint, y = top of the walls, rise = ridge height.
  // kind: gable | hip | shed | flat. Eaves overhang the walls like a real house.
  function roof(parent,kind,{x,z,w,d},y,rise,o={}){
    const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);
    const ridgeX=w>=d,across=ridgeX?d:w,along=ridgeX?w:d,a=across/2,L=along/2;
    const ov=(o.overhang??1.5)*FT,s=kind==='flat'?0:rise/a,t=.1;
    const cover=o.mat||(kind==='hip'?M.clay:kind==='shed'?M.metal:kind==='flat'?M.membrane:M.shingle);
    // Local frame: across = x, along = z. Turn so the ridge follows the longer side.
    const r=new THREE.Group();r.rotation.y=ridgeX?Math.PI/2:0;g.add(r);
    const fasciaRun=(len,px,py,pz,ry=0)=>box(r,len,.2,.06,M.fascia,px,py,pz,{ry,cast:false});
    if(kind==='gable'){
      const eaveY=-ov*s,sh=new THREE.Shape();
      sh.moveTo(-(a+ov),eaveY);sh.lineTo(0,rise);sh.lineTo(a+ov,eaveY);sh.lineTo(a+ov,eaveY-t);sh.lineTo(0,rise-t);sh.lineTo(-(a+ov),eaveY-t);sh.closePath();
      const ovG=.4*FT*2,geo=new THREE.ExtrudeGeometry(sh,{depth:along+2*ovG,bevelEnabled:false});
      geo.translate(0,0,-(L+ovG));
      {const tile=cover.userData.tile||1,k=Math.hypot(1,s),p=geo.attributes.position,uv=geo.attributes.uv;
       for(let i=0;i<p.count;i++)uv.setXY(i,p.getZ(i)/tile,(a+ov-Math.abs(p.getX(i)))*k/tile);uv.needsUpdate=true;}
      const m=new THREE.Mesh(geo,cover);m.castShadow=m.receiveShadow=true;r.add(m);
      // Gable end walls fill the triangle above the wall top.
      const tri=new THREE.Shape();tri.moveTo(-a,0);tri.lineTo(0,rise-t);tri.lineTo(a,0);tri.closePath();
      for(const side of [-1,1]){
        const tg=new THREE.ExtrudeGeometry(tri,{depth:.04,bevelEnabled:false});
        const wm=o.wall||M.stucco;scaleUV(tg,wm.userData.tile||1);
        const tm=new THREE.Mesh(tg,wm);tm.position.z=side*L-(side>0?.04:0);tm.castShadow=tm.receiveShadow=true;r.add(tm);
        // Rake boards along both slopes of the gable end.
        const len=Math.hypot(a+ov,rise-eaveY),ang=Math.atan2(rise-eaveY,a+ov);
        for(const sx of [-1,1])box(r,len,.18,.07,M.fascia,sx*(a+ov)/2,(rise+eaveY)/2-.05,side*(L+ovG),{rz:-sx*ang,cast:false});
      }
      for(const sx of [-1,1]){
        fasciaRun(along+2*ovG,sx*(a+ov),eaveY-t-.06,0,Math.PI/2);
        box(r,.08,.08,along+2*ovG,M.gutter,sx*(a+ov+.05),eaveY-.05,0,{cast:false});
        // Soffit under the eave.
        box(r,ov,.03,along,M.soffit,sx*(a+ov/2),eaveY+ov*s/2-.02,0,{cast:false,rz:sx*Math.atan(s)});
      }
    }else if(kind==='hip'){
      const A=a+ov,B=L+ov,e=-ov*s,rl=Math.max(0,L-a),geo=new THREE.BufferGeometry(),pos=[],uv=[];
      const tile=cover.userData.tile||1,k=Math.hypot(1,s);
      // Each face: triangles with UV u along the eave, v up the slope.
      const face=(pts,eaveAxis,eaveAt)=>{
        for(const p of pts){pos.push(p[0],p[1],p[2]);const u=eaveAxis==='z'?p[2]:p[0],v=Math.abs((eaveAxis==='z'?p[0]:p[2])-eaveAt)*k;uv.push(u/tile,v/tile);}
      };
      const P=(px,py,pz)=>[px,py,pz];
      // Long sides (x = ±A): trapezoids, or triangles when the roof is square.
      face([P(-A,e,-B),P(-A,e,B),P(0,rise,rl)],'z',-A);face([P(-A,e,-B),P(0,rise,rl),P(0,rise,-rl)],'z',-A);
      face([P(A,e,B),P(A,e,-B),P(0,rise,-rl)],'z',A);face([P(A,e,B),P(0,rise,-rl),P(0,rise,rl)],'z',A);
      // Ends (z = ±B): triangles.
      face([P(-A,e,B),P(A,e,B),P(0,rise,rl)],'x',B);face([P(A,e,-B),P(-A,e,-B),P(0,rise,-rl)],'x',-B);
      geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
      const m=new THREE.Mesh(geo,cover);m.castShadow=m.receiveShadow=true;r.add(m);
      for(const sx of [-1,1]){fasciaRun(2*B,sx*A,e-.1,0,Math.PI/2);fasciaRun(2*A,0,e-.1,sx*B);}
      box(r,2*A,.03,2*B,M.soffit,0,e-.18,0,{cast:false});
    }else if(kind==='shed'){
      // A shed roof rises over the whole width, not half of it.
      const ss=rise/across,tilt=Math.atan(ss),len=Math.hypot(across+2*ov,(across+2*ov)*ss);
      box(r,len,t,along+2*ov,cover,0,rise/2,0,{rz:tilt});
      for(const sx of [-1,1])fasciaRun(along+2*ov,sx*(across/2+ov)*Math.cos(tilt),rise/2+sx*(across/2+ov)*Math.sin(tilt)-.1,0,Math.PI/2);
      // Wall infill under the high side.
      const tri=new THREE.Shape();tri.moveTo(-a,0);tri.lineTo(a,0);tri.lineTo(a,rise);tri.closePath();
      for(const side of [-1,1]){const tg=new THREE.ExtrudeGeometry(tri,{depth:.04,bevelEnabled:false}),wm=o.wall||M.stucco;scaleUV(tg,wm.userData.tile||1);const tm=new THREE.Mesh(tg,wm);tm.position.z=side*L-(side>0?.04:0);tm.castShadow=true;r.add(tm);}
    }else{
      // Flat roof with a parapet and a metal coping, as on modern stucco houses.
      const ph=o.parapet??.42,wm=o.wall||M.stucco;
      box(r,across-.1,.08,along-.1,cover,0,.04,0,{cast:false});
      for(const sx of [-1,1]){
        box(r,.16,ph,along,wm,sx*(a-.08),ph/2,0);
        box(r,across,ph,.16,wm,0,ph/2,sx*(L-.08));
        box(r,.24,.05,along+.08,M.frame,sx*(a-.08),ph+.025,0,{cast:false});
        box(r,across+.08,.05,.24,M.frame,0,ph+.025,sx*(L-.08),{cast:false});
      }
    }
    return g;
  }

  // A detailed window, facing +z in its own group: casing, dark frame, glass, muntins, sill and head trim.
  function windowUnit(parent,ww,wh,o={}){
    const g=new THREE.Group(),c=o.casing||M.casing,f=M.frame,grid=o.grid??(ww>1.3?[3,2]:[2,2]);
    box(g,ww+.26,wh+.26,.07,c,0,0,.035,{cast:false});
    box(g,ww+.04,wh+.04,.09,f,0,0,.05,{cast:false});
    box(g,ww-.06,wh-.06,.03,o.glass,0,0,.085,{cast:false});
    if(grid){
      const [nx,ny]=grid;
      for(let i=1;i<nx;i++)box(g,.035,wh-.06,.02,f,-ww/2+ww*i/nx,0,.105,{cast:false});
      for(let j=1;j<ny;j++)box(g,ww-.06,.035,.02,f,0,-wh/2+wh*j/ny,.105,{cast:false});
    }
    box(g,ww+.42,.07,.2,c,0,-wh/2-.17,.1,{cast:false});
    box(g,ww+.4,.09,.09,c,0,wh/2+.17,.05,{cast:false});
    parent.add(g);return g;
  }
  // Front door with panels, a glass lite, casing, a step and a wall lamp.
  function door(parent,w,h,o={}){
    const g=new THREE.Group(),c=M.casing,d=o.mat||M.wood;
    box(g,w+.3,h+.18,.07,c,0,h/2+.09,.035,{cast:false});
    box(g,w,h,.09,d,0,h/2,.08,{cast:false});
    const pw=(w-.36)/2;
    for(const sx of [-1,1]){
      box(g,pw,h*.32,.03,d,sx*(pw/2+.06),h*.22,.14,{cast:false});
      box(g,pw,h*.2,.03,d,sx*(pw/2+.06),h*.53,.14,{cast:false});
    }
    box(g,w-.3,h*.18,.03,o.glass,0,h*.8,.14,{cast:false});
    box(g,.05,.16,.07,M.frame,w*.36,h*.47,.17,{cast:false});
    box(g,w+1.1,.14,.9,M.concrete,0,.07,.5,{cast:false});
    box(g,.16,.3,.12,M.frame,w/2+.42,h*.78,.08,{cast:false});
    box(g,.1,.18,.08,M.lamp,w/2+.42,h*.78,.15,{cast:false});
    parent.add(g);return g;
  }
  // Sectional garage door with raised panels and a row of windows.
  function garage(parent,w,h,o={}){
    const g=new THREE.Group(),m=M.garage,rows=4,cols=Math.max(4,Math.round(w/.7));
    box(g,w+.3,h+.18,.07,M.casing,0,h/2+.09,.035,{cast:false});
    box(g,w,h,.08,m,0,h/2,.08,{cast:false});
    const pw=w/cols,ph=h/rows;
    for(let r=0;r<rows;r++)for(let c2=0;c2<cols;c2++){
      const top=r===rows-1;
      box(g,pw-.09,ph-.1,.025,top?o.glass:m,-w/2+pw*(c2+.5),ph*(r+.5),.13,{cast:false});
    }
    for(let r=1;r<rows;r++)box(g,w,.025,.02,M.frame,0,ph*r,.125,{cast:false});
    box(g,w+.6,.04,.6,M.concrete,0,.02,.4,{cast:false});
    parent.add(g);return g;
  }

  return {setup,whenPhotos,render,PHOTO,sky,boxUV,scaleUV,box,wall,roof,windowUnit,door,garage,M,FT,get ready(){return ready;},get low(){return low;}};
})();
if(typeof window!=="undefined")window.Real=Real;
if(typeof module!=="undefined")module.exports=Real;
