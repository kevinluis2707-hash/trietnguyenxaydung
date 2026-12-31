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
    M.walk=mat('concrete',renderer,{color:'#D9D2C4',roughness:.95});
    M.fence=mat('wood',renderer,{color:'#A98863',roughness:.85});
    M.shrubGeo=new THREE.DodecahedronGeometry(.62,1);
    M.shrubA=new THREE.MeshStandardMaterial({color:'#24421B',roughness:1});M.shrubB=new THREE.MeshStandardMaterial({color:'#36521F',roughness:1});M.shrubA.envMapIntensity=M.shrubB.envMapIntensity=.1;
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
      M[name]=new THREE.MeshStandardMaterial({color:'#B9A99A',roughness:.9});M[name].userData.tile=PHOTO[name].ft*FT;M[name].envMapIntensity=.25;
      get(name+'.jpg',t=>{M[name].map=t;M[name].color.set('#FFFFFF');M[name].needsUpdate=true;resetLooks();onPhotos(name);get(name+'_n.jpg',nt=>{M[name].normalMap=nt;M[name].needsUpdate=true;});});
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

  // A round bar from p to q (tile caps, downspouts).
  function cyl(parent,p,q,r,m){
    const a=new THREE.Vector3(...p),b=new THREE.Vector3(...q),dir=b.clone().sub(a),len=dir.length();
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,10),m);
    mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
    mesh.castShadow=true;parent.add(mesh);return mesh;
  }
  // A wall block with a stone-coloured base band. Same size as the old plain box.
  function wall(parent,w,h,d,m,x,y,z,o={}){
    const mesh=box(parent,w,h,d,m,x,y,z);
    if(o.base){
      const bh=o.baseH||.22;box(parent,w+.05,bh,d+.05,o.baseMat||M.plinth,x,y-h/2+bh/2,z,{cast:false});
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
    const ridgeX=o.ridgeX??w>=d,across=ridgeX?d:w,along=ridgeX?w:d,a=across/2,L=along/2;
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
        // T22 Craftsman: exposed rafter tails under the eave, one every 2 ft.
        if(o.rafters){const n=Math.max(2,Math.round(along/(2*FT)));for(let i=0;i<=n;i++)box(r,ov+.1,.1,.07,o.trim||M.fascia,sx*(a+ov/2+.05),eaveY+ov*s/2-.09,-along/2+along*i/n,{cast:false,rz:sx*Math.atan(s)});}
      }
      // T22 Craftsman: knee braces under the rake at each gable end.
      if(o.rafters)for(const side of [-1,1])for(const sx of [-1,1]){
        const yr=u=>rise*(1-u)-t,x1=sx*a*.6,y1=yr(.6)-.8,x2=sx*a*.9,y2=yr(.9)-.04,len=Math.hypot(x2-x1,y2-y1);
        box(r,len,.12,.12,o.trim||M.fascia,(x1+x2)/2,(y1+y2)/2,side*(L+.07),{rz:Math.atan2(y2-y1,x2-x1),cast:false});
        box(r,.12,.8,.12,o.trim||M.fascia,x1,y1+.4,side*(L+.07),{cast:false});
      }
      // T22 Farmhouse: dormers on the slope that faces the street. They sit below the ridge and inside the roof.
      if(o.dormers&&rise>1.1){
        // Street-side slope; when the street faces a gable end, the +x/+z slope (the one the default camera sees).
        // Solar panels sit in the middle 40% of that slope, so dormers go near the ends of the roof.
        const fr=o.front||{x:0,z:1},dot=ridgeX?-fr.z:fr.x,solarSide=ridgeX?-1:1,sx=Math.abs(dot)<.5?solarSide:dot<0?-1:1;
        const dh=Math.min(1.9,rise*.3),dr=dh*.5,dw=dh*1.25,xf=a*.55,yf=rise*(1-.55),dd=Math.min(a*.45,dh*a/rise+.3);
        const cnt=along>dw*5?2:1;
        for(let i=0;i<cnt;i++){
          const zc=(cnt===1?-1:i?1:-1)*Math.max(along*.36-dw*.1,0),cx=sx*(xf-dd/2);
          box(r,dd,dh,dw,o.wall||M.stucco,cx,yf+dh/2-.1,zc);
          const ang=Math.atan2(dr,dw/2),sl=Math.hypot(dr,dw/2)+.15;
          for(const sz of [-1,1])box(r,dd+.25,.08,sl,o.mat||M.shingle,cx+sx*.12,yf+dh-.1+dr/2+.02,zc+sz*(dw/4+.02),{rx:sz*ang});
          const tri=new THREE.Shape();tri.moveTo(-dw/2,0);tri.lineTo(0,dr);tri.lineTo(dw/2,0);tri.closePath();
          const tg=new THREE.Mesh(new THREE.ExtrudeGeometry(tri,{depth:.04,bevelEnabled:false}),o.wall||M.stucco);
          tg.rotation.y=sx*Math.PI/2;tg.position.set(sx*xf,yf+dh-.1,zc);tg.castShadow=true;r.add(tg);
          const wu=windowUnit(r,dw*.55,dh*.55,{glass:o.glass||M.frame,casing:o.casing,frame:o.frameMat,grid:[2,2]});
          wu.rotation.y=sx*Math.PI/2;wu.position.set(sx*xf,yf+dh*.45,zc);
        }
      }
      if(o.downspouts)for(const sx of [-1,1])for(const sz of [-1,1])cyl(r,[sx*(a+.1),eaveY-.05,sz*(L-.12)],[sx*(a+.1),-y+.05,sz*(L-.12)],.055,M.gutter);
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
      // T22 Spanish: round tile caps on the hips and ridge, and a row of tile noses along the eaves.
      if(o.ridgeCap){
        const cap=cover,rc=.08;
        for(const sx of [-1,1])for(const sz of [-1,1])cyl(r,[sx*A,e+.04,sz*B],[0,rise+.04,sz*rl],rc,cap);
        if(rl>0)cyl(r,[0,rise+.04,-rl],[0,rise+.04,rl],rc,cap);
        for(const sx of [-1,1]){cyl(r,[sx*A,e-.02,-B],[sx*A,e-.02,B],.07,cap);cyl(r,[-A,e-.02,sx*B],[A,e-.02,sx*B],.07,cap);}
      }
      if(o.downspouts)for(const sx of [-1,1])for(const sz of [-1,1])cyl(r,[sx*(a+.08),e-.05,sz*(L-.12)],[sx*(a+.08),-y+.05,sz*(L-.12)],.055,M.gutter);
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
    const g=new THREE.Group(),c=o.casing||M.casing,f=o.frame||M.frame,grid='grid' in o?o.grid:(ww>1.3?[3,2]:[2,2]);
    box(g,ww+.26,wh+.26,.07,c,0,0,.035,{cast:false});
    box(g,ww+.04,wh+.04,.09,f,0,0,.05,{cast:false});
    box(g,ww-.06,wh-.06,.03,o.glass,0,0,.085,{cast:false});
    if(grid){
      const [nx,ny]=grid;
      for(let i=1;i<nx;i++)box(g,.035,wh-.06,.02,f,-ww/2+ww*i/nx,0,.105,{cast:false});
      for(let j=1;j<ny;j++)box(g,ww-.06,.035,.02,f,0,-wh/2+wh*j/ny,.105,{cast:false});
    }
    box(g,ww+.42,.07,.2,c,0,-wh/2-.17,.1,{cast:false});
    // T22: shutters beside street-side windows (Ranch, Traditional, Cottage).
    if(o.shutters){const sw=ww*.36;for(const sx of [-1,1]){const px=sx*(ww/2+.16+sw/2);box(g,sw,wh+.04,.05,o.shutters,px,0,.06,{cast:false});for(const yy of [-1,0,1])box(g,sw-.06,.035,.03,o.shutters,px,yy*wh*.3,.1,{cast:false});}}
    box(g,ww+.4,.09,.09,c,0,wh/2+.17,.05,{cast:false});
    parent.add(g);return g;
  }
  // Front door with panels, a glass lite, casing, a step and a wall lamp.
  function door(parent,w,h,o={}){
    const g=new THREE.Group(),c=o.casing||M.casing,d=o.mat||M.wood;
    // T22 Spanish: arched glass transom over the door with a curved casing.
    if(o.arch){
      const arc=(rad,depth,m,z)=>{const sh=new THREE.Shape();sh.moveTo(-rad,0);sh.absarc(0,0,rad,Math.PI,0,true);sh.closePath();
        const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:false,curveSegments:20}),m);mesh.position.set(0,h,z);g.add(mesh);};
      arc(w/2+.15,.07,c,0);arc(w/2,.08,o.glass,.05);box(g,w,.05,.09,M.frame,0,h+.02,.1,{cast:false});
    }
    // T22 Modern: wood cladding behind the entry and a flat canopy over it.
    if(o.panel)box(g,w+1.4,3.0,.04,M.wood,0,1.5,.005,{cast:false});
    if(o.canopy)box(g,w+1.8,.1,1.3,o.casing||M.frame,0,h+.5,.65);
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
    // T19: covered front porch for the styles that have one: two posts, a beam and a small roof.
    if(o.porch){
      const pw=w+2.2,pd=1.7,ph=h+.55,post=o.porch==='craftsman'?.34:.2,c2=o.casing||M.casing;
      box(g,pw,.16,pd+.2,M.concrete,0,.08,pd/2+.1,{cast:false});
      for(const sx of [-1,1]){
        if(o.porch==='craftsman')box(g,post+.16,h*.38,post+.16,M.stone||M.plinth,sx*(pw/2-.3),h*.19,pd-.1);
        box(g,post,ph-(o.porch==='craftsman'?h*.38:0),post,c2,sx*(pw/2-.3),o.porch==='craftsman'?h*.38+(ph-h*.38)/2:ph/2,pd-.1);
      }
      box(g,pw,.22,.22,c2,0,ph+.11,pd-.1);
      box(g,pw+.3,.12,pd+.5,o.cover||M.shingle,0,ph+.34,pd/2+.05,{rx:-.18});
    }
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

  // T19: eight house styles. Each sets the roof kind and pitch, the wall and roof coverings, trim, window frames
  // and grids, the front door and the base. Sizes and positions of the house never change; only the look does.
  const STYLES={
    modern:     {canopy:true,panel:true,vi:'Hiện đại',en:'Modern',roof:'flat',wall:['stucco','#F4F2EE'],casing:'#2A2E33',frame:'#1E2226',grid:null,door:['paint','#2B2B2B'],overhang:.6,pitch:1,parapet:.6},
    farmhouse:  {dormers:true,porch:'plain',vi:'Modern Farmhouse',en:'Modern Farmhouse',roof:'gable',wall:['batten','#F8F7F3'],casing:'#F8F7F3',frame:'#1E2226',grid:[2,3],door:['paint','#1F2327'],cover:['metal','#2C3136'],pitch:1.45,overhang:1.2},
    craftsman:  {rafters:true,porch:'craftsman',vi:'Craftsman',en:'Craftsman',roof:'gable',wall:['siding','#8C9A80'],casing:'#F3EFE4',frame:'#F3EFE4',grid:[3,1],door:['wood','#8A5A36'],cover:['shingle','#5C5852'],pitch:.85,overhang:2.2,base:['stone',.9]},
    spanish:    {arch:true,ridgeCap:true,downspouts:true,vi:'Tây Ban Nha',en:'Spanish',roof:'hip',wall:['stucco','#F1E4CF'],casing:'#F1E4CF',frame:'#3A2A20',grid:[2,2],door:['wood','#6A4026'],cover:['clay','#D9A184'],pitch:.8,overhang:.6},
    ranch:      {shutters:'#3E5A73',porch:'plain',vi:'Ranch',en:'Ranch',roof:'hip',wall:['siding','#C6CFD5'],casing:'#FBFAF7',frame:'#FBFAF7',grid:[2,2],door:['paint','#3E5A73'],cover:['shingle','#686C71'],pitch:.65,overhang:1.6,base:['brick',.9]},
    midcentury: {tallFront:true,vi:'Mid-century Modern',en:'Mid-century Modern',roof:'shed',wall:['batten','#A87A52'],casing:'#2A2E33',frame:'#2A2E33',grid:null,door:['paint','#D9892B'],cover:['metal','#3B4148'],pitch:.6,overhang:2},
    traditional:{shutters:'#1F2A36',porch:'plain',vi:'Truyền thống',en:'Traditional',roof:'gable',wall:['brick','#FFFFFF'],casing:'#FBFAF7',frame:'#FBFAF7',grid:[3,2],door:['paint','#1F2A36'],cover:['shingle','#47494E'],pitch:1.2,overhang:1},
    cottage:    {shutters:'#6B7F5E',porch:'plain',vi:'Cottage',en:'Cottage',roof:'gable',wall:['stucco','#EFE5CF'],casing:'#FBFAF7',frame:'#FBFAF7',grid:[2,3],door:['paint','#8E2F2B'],cover:['shingle','#5E5A55'],pitch:1.5,overhang:.9,base:['stone',.9]}
  };
  const looks={};
  // Materials for one style, made once and reused. Photo materials keep their photo; colours tint drawn ones.
  function look(key){
    const st=STYLES[key];if(!st||!ready)return null;
    if(looks[key])return looks[key];
    const tint=([name,color])=>{const src=M[name]||M.stucco,m=src.clone();m.color.set(color);m.userData={...src.userData};return m;};
    const plain=color=>new THREE.MeshStandardMaterial({color,roughness:.5,envMapIntensity:.3});
    const l={key,roof:st.roof,pitch:st.pitch,overhang:st.overhang,parapet:st.parapet,grid:st.grid,
      wall:['brick','stone'].includes(st.wall[0])?M[st.wall[0]]:tint(st.wall),
      cover:st.cover?tint(st.cover):M.membrane,casing:plain(st.casing),frame:plain(st.frame),
      door:st.door[0]==='wood'?tint(['wood',st.door[1]]):plain(st.door[1]),
      porch:st.porch||null,base:st.base?{mat:M[st.base[0]]||M.plinth,h:st.base[1]}:null};
    l.frame.metalness=.2;
    // T22 details.
    Object.assign(l,{arch:!!st.arch,canopy:!!st.canopy,panel:!!st.panel,tallFront:!!st.tallFront,
      roofExtras:{dormers:!!st.dormers,rafters:!!st.rafters,ridgeCap:!!st.ridgeCap,downspouts:!!st.downspouts,trim:l.casing,casing:l.casing,frameMat:l.frame},
      shutters:st.shutters?plain(st.shutters):null});
    return looks[key]=l;
  }
  // Brick and stone arrive with the photos; drop cached looks so they pick them up.
  function resetLooks(){for(const k in looks)delete looks[k];}

  // T20: landscaping on the lot. Decoration only, never part of the law check.
  // o: {poly:[{x,y}] lot in plan feet, houses:[{x,y,w,d}] ground-floor rooms, doors:[{x,y,nx,ny,kind,w}],
  //     front:{x,y} unit vector toward the street, X,Z plan-feet to scene converters, k, y0 ground top}.
  function landscape(parent,o){
    const g=new THREE.Group();g.name='landscape';parent.add(g);
    const {poly,houses,doors,front:f,X,Z,k}=o,y0=o.y0??.1,rnd=rng(Math.round(poly.reduce((t,p)=>t+p.x*7+p.y*3,0)));
    const inside=(x,y)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)c=!c;}return c;};
    const segDist=(x,y,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a.x-t*dx,y-a.y-t*dy);};
    const edgeDist=(x,y)=>Math.min(...poly.map((p,i)=>segDist(x,y,p,poly[(i+1)%poly.length])));
    const rectDist=(x,y,r)=>Math.hypot(Math.max(r.x-x,0,x-r.x-r.w),Math.max(r.y-y,0,y-r.y-r.d));
    const hard=[];
    const near=(x,y,list)=>Math.min(Infinity,...list.map(r=>rectDist(x,y,r)));
    // A paved strip from a door toward the street, stopping at the lot line.
    const pave=(x,y,dx,dy,width,m,maxLen=400)=>{
      let len=0;while(len<maxLen&&inside(x+dx*(len+1),y+dy*(len+1)))len+=1;
      if(len<1)return null;
      const r=dx?{x:Math.min(x,x+dx*len),y:y-width/2,w:len,d:width}:{x:x-width/2,y:Math.min(y,y+dy*len),w:width,d:len};
      hard.push(r);
      box(g,r.w*k,.05,r.d*k,m,X(r.x+r.w/2),y0+.03,Z(r.y+r.d/2),{cast:false});
      return {x:x+dx*len,y:y+dy*len};
    };
    const toStreet=d=>Math.abs(d.nx-f.x)<.1&&Math.abs(d.ny-f.y)<.1;
    if(o.drive){const a=o.drive.apron;if(a.d>0){hard.push(a);box(g,a.w*k,.05,a.d*k,M.concrete,X(a.x+a.w/2),y0+.03,Z(a.y+a.d/2),{cast:false});}
      pave(o.drive.lane.x,o.drive.lane.y,f.x,f.y,o.drive.lane.w,M.concrete);}
    for(const d of doors.filter(d=>d.kind==='garage'&&!d.detached&&toStreet(d)))pave(d.x+d.nx*.3,d.y+d.ny*.3,f.x,f.y,(d.w||16)+2,M.concrete);
    for(const d of doors.filter(d=>d.kind==='entry')){
      if(toStreet(d)){pave(d.x+d.nx*2.5,d.y+d.ny*2.5,f.x,f.y,4,M.walk);continue;}
      // Side entry: step out 6 ft, then turn toward the street.
      const out=pave(d.x+d.nx*2.5,d.y+d.ny*2.5,d.nx,d.ny,4,M.walk,6);
      if(out)pave(out.x-d.nx*2,out.y-d.ny*2,f.x,f.y,4,M.walk);
    }
    // Fence along the side and rear lot lines (not the street side): posts every 8 ft and board panels.
    let area=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];area+=a.x*b.y-b.x*a.y;}
    const fh=6*FT,pt=.35*FT;
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<4)continue;
      const nx=(area>0?dy:-dy)/len,ny=(area>0?-dx:dx)/len;
      if(nx*f.x+ny*f.y>.6)continue;
      const ux=dx/len,uy=dy/len,inset=.6,n=Math.max(1,Math.round(len/8)),ang=-Math.atan2(dy,dx);
      for(let j=0;j<=n;j++){const t=j/n*len,px=a.x+ux*t-nx*inset,py=a.y+uy*t-ny*inset;box(g,pt,fh+.1,pt,M.fence,X(px),y0+(fh+.1)/2,Z(py));}
      const cx=(a.x+b.x)/2-nx*inset,cy=(a.y+b.y)/2-ny*inset;
      box(g,len*k,fh-.25,.06,M.fence,X(cx),y0+(fh-.25)/2+.08,Z(cy),{ry:ang});
      box(g,len*k,.08,.12,M.fence,X(cx),y0+fh-.02,Z(cy),{ry:ang,cast:false});
    }
    // Plants on a grid of candidate spots, kept clear of the house, paving, fence and each other.
    const spots=[];
    const minX=Math.min(...poly.map(p=>p.x)),maxX=Math.max(...poly.map(p=>p.x)),minY=Math.min(...poly.map(p=>p.y)),maxY=Math.max(...poly.map(p=>p.y));
    for(let x=minX+2;x<maxX;x+=4)for(let y=minY+2;y<maxY;y+=4){const jx=x+(rnd()-.5)*2,jy=y+(rnd()-.5)*2;if(inside(jx,jy))spots.push({x:jx,y:jy,r:rnd()});}
    spots.sort((p,q)=>p.r-q.r);
    const hc={x:houses.reduce((t,r)=>t+r.x+r.w/2,0)/houses.length,y:houses.reduce((t,r)=>t+r.y+r.d/2,0)/houses.length};
    const frontness=p=>(p.x-hc.x)*f.x+(p.y-hc.y)*f.y;
    const houseFront=Math.max(...houses.map(r=>Math.max((r.x-hc.x)*f.x+(r.y-hc.y)*f.y,(r.x+r.w-hc.x)*f.x+(r.y+r.d-hc.y)*f.y)));
    const trees=[],maxT=low?{front:1,back:2}:{front:2,back:4},count={front:0,back:0};
    for(const p of spots){
      const zone=frontness(p)>houseFront?'front':'back';
      if(count[zone]>=maxT[zone])continue;
      // The front yard is shallow (setbacks), so front trees may stand a little closer to the house.
      const gap=zone==='front'?{house:7,hard:4,edge:4}:{house:10,hard:5,edge:5};
      if(near(p.x,p.y,houses)<gap.house||near(p.x,p.y,hard)<gap.hard||edgeDist(p.x,p.y)<gap.edge||trees.some(t=>Math.hypot(t.x-p.x,t.y-p.y)<16))continue;
      trees.push(p);count[zone]++;
      const type=zone==='front'?(count.front%2?'olive':'palm'):(count.back%3===0?'cypress':'olive');
      if(window.addTree)window.addTree(g,X(p.x),Z(p.y),type,type==='palm'?1.35:1.6+p.r*.5);
    }
    // Foundation shrubs along the street side of the house, skipping doors and paving.
    const shrubs=[];
    for(const r of houses){
      const edge=f.y?{a:r.x,b:r.x+r.w,fixed:f.y>0?r.y+r.d:r.y}:{a:r.y,b:r.y+r.d,fixed:f.x>0?r.x+r.w:r.x};
      if(Math.abs((f.y?edge.fixed-hc.y:edge.fixed-hc.x)*(f.y||f.x)-houseFront)>2)continue;
      for(let t=edge.a+2;t<edge.b-1;t+=3.5){
        const x=f.y?t:edge.fixed+f.x*2.4,y=f.y?edge.fixed+f.y*2.4:t;
        if(!inside(x,y)||near(x,y,hard)<1.5||doors.some(d=>Math.hypot(d.x-x,d.y-y)<4.5)||near(x,y,houses)<1.2)continue;
        shrubs.push({x,y});
      }
    }
    for(const p of shrubs.slice(0,low?10:24)){
      const sh=new THREE.Mesh(M.shrubGeo,rnd()<.5?M.shrubA:M.shrubB);const sc=.8+rnd()*.5;
      sh.scale.set(sc,sc*.8,sc);sh.position.set(X(p.x),y0+.45*sc,Z(p.y));sh.castShadow=true;g.add(sh);
    }
    return {trees:trees.length,shrubs:Math.min(shrubs.length,low?10:24),paved:hard.length};
  }

  return {cyl,landscape,STYLES,look,resetLooks,setup,whenPhotos,render,PHOTO,sky,boxUV,scaleUV,box,wall,roof,windowUnit,door,garage,M,FT,get ready(){return ready;},get low(){return low;}};
})();
if(typeof window!=="undefined")window.Real=Real;
if(typeof module!=="undefined")module.exports=Real;
