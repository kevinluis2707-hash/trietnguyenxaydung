// Shows the floors of layout-engine.js on the 2D sheet, the 3D model, the PDF and the estimate.
// Legacy plans share the furniture renderer without inventing a second floor.
// Furniture comes from LayoutEngine.furnish(). It is shown, not saved, and follows the rooms.
const LayoutSync=(()=>{
  const floors=()=>LayoutEngine.floors(cadState);
  const sf=n=>Math.round(n).toLocaleString('en-US')+' ft²';
  // A drawn plan spans its short side. A sample plan keeps the old check on the long side.
  const span=r=>cadState.layout?Math.min(r.w,r.d):Math.max(r.w,r.d);
  const level=n=>L('Tầng ','Floor ')+n;
  const areaText=f=>level(f.level)+': '+sf(f.areas.living)+L(' ở',' living')+(f.areas.garage?' + '+L('gara ','garage ')+sf(f.areas.garage):'');

  // ---- Furniture symbols. Local frame: x along the wall, y away from it, the back of the piece at the top.
  const TURN={s:0,w:Math.PI/2,n:Math.PI,e:-Math.PI/2},flat=i=>i.face==='s'||i.face==='n'?[i.w,i.d]:[i.d,i.w];
  function drawPiece(ctx,i,ox,oy,sc,ink,paper){
    const [W,D]=flat(i),l=-W/2,t=-D/2;
    ctx.save();ctx.translate(ox+(i.x+i.w/2)*sc,oy+(i.y+i.d/2)*sc);ctx.rotate(TURN[i.face]);
    ctx.strokeStyle=ink;ctx.fillStyle=paper;ctx.lineWidth=.9;
    const box=(x,y,w,d,r=.15)=>{ctx.beginPath();ctx.roundRect((l+x)*sc,(t+y)*sc,w*sc,d*sc,r*sc);ctx.fill();ctx.stroke();};
    const ring=(x,y,a,b=a)=>{ctx.beginPath();ctx.ellipse((l+x)*sc,(t+y)*sc,a*sc,b*sc,0,0,2*Math.PI);ctx.fill();ctx.stroke();};
    const line=(x,y,u,v)=>{ctx.beginPath();ctx.moveTo((l+x)*sc,(t+y)*sc);ctx.lineTo((l+u)*sc,(t+v)*sc);ctx.stroke();};
    const fridge=x=>{box(x,0,3,2.5);line(x,2.1,x+3,2.1);},stove=x=>{box(x,0,2.5,2.5);for(const a of [.7,1.8])for(const b of [.7,1.7])ring(x+a,b,.35);},sink=(x,w)=>{box(x,0,w,2.1);box(x+w/2-1,.4,2,1.3,.3);};
    ({
      bed(){box(0,0,W,D);const n=W>4?2:1,p=(W-.6)/n-.3;for(let k=0;k<n;k++)box(.45+k*(p+.3),.4,p,1.3,.3);line(0,2.2,W,2.2);},
      wardrobe(){box(0,0,W,D);line(0,D/2,W,D/2);for(let x=.5;x<W;x+=.8)line(x,.4,x,D-.4);},
      sofa(){box(0,0,W,D,.4);box(.7,.8,W-1.4,D-.9,.3);line(W/2,.8,W/2,D-.1);},
      tv(){box(0,0,W,D);line(.5,D*.55,W-.5,D*.55);},
      run(){fridge(0);sink(3,W-5.5);stove(W-2.5);},
      fridge(){fridge(0);},stove(){stove(0);},sink(){sink(0,W);},
      dining(){
        const single=D<6,y=single?0:(D-3)/2,n=W>=6?3:2;
        for(let k=0;k<n;k++){const x=W*(k+.5)/n-.7;if(!single)box(x,y-1.5,1.4,1.4,.3);box(x,y+3.1,1.4,1.3,.3);}
        box(0,y,W,3,.3);
      },
      desk(){box(0,0,W,D*.75);ring(W/2,D*.85,.7);},books(){box(0,0,W,D);for(let x=1;x<W;x++)line(x,0,x,D);},
      toilet(){box(W/2-.8,0,1.6,.7);ring(W/2,1.5,.7,.9);},
      vanity(){box(0,0,W,D);ring(W/2,D*.52,Math.min(.8,W*.3),D*.3);},
      tub(){box(0,0,W,D);if(W>D*1.4)box(.3,.3,W-.6,D-.6,.9);else{line(0,0,W,D);line(W,0,0,D);}},
      shelf(){box(0,0,W,D);line(0,0,W,D);line(W,0,0,D);},
      washer(){for(let x=0;x+2.5<=W;x+=2.5){box(x,0,2.5,D);ring(x+1.25,D/2,.8);}},
      car(){box(.2,0,W-.4,D,1.2);box(.9,D*.3,W-1.8,D*.42,.7);}
    }[i.kind]||(()=>box(0,0,W,D)))();
    ctx.restore();
  }
  // Middle of a w x d label that covers as little furniture and door space as possible. All in feet.
  function spot(r,busy,w,d){
    let best=null;
    for(let x=Math.min(r.w/2,w/2+.4);x<=Math.max(r.w/2,r.w-w/2-.4)+.01;x+=.5)for(let y=Math.min(r.d/2,d/2+.4);y<=Math.max(r.d/2,r.d-d/2-.4)+.01;y+=.5){
      let cost=Math.hypot(x-r.w/2,y-r.d/2)*.15;
      for(const o of busy)cost+=Math.max(0,Math.min(r.x+x+w/2,o.x+o.w)-Math.max(r.x+x-w/2,o.x))*Math.max(0,Math.min(r.y+y+d/2,o.y+o.d)-Math.max(r.y+y-d/2,o.y));
      if(!best||cost<best.cost-1e-9)best={cost,x:r.x+x,y:r.y+y};
    }
    return best||{x:r.x+r.w/2,y:r.y+r.d/2,cost:0};
  }
  const doorSpace=(f,r)=>f.doors.filter(o=>o.kind!=='open'&&o.rooms.includes(r.id)).map(o=>o.axis==='h'?{x:o.x-o.w/2,y:o.y-o.w,w:o.w,d:o.w*2}:{x:o.x-o.w,y:o.y-o.w/2,w:o.w*2,d:o.w});

  // ---- 2D and PDF
  function drawStair(ctx,r,ox,oy,sc,up){
    const x=ox+r.x*sc,y=oy+r.y*sc,w=r.w*sc,d=r.d*sc,run=w>=d,n=8,landing=(run?w:d)*.28;
    ctx.beginPath();
    for(let i=0;i<=n;i++){
      const t=landing+((run?w:d)-landing)*i/n;
      if(run){ctx.moveTo(x+t,y);ctx.lineTo(x+t,y+d);}else{ctx.moveTo(x,y+t);ctx.lineTo(x+w,y+t);}
    }
    if(run){ctx.moveTo(x+landing,y+d/2);ctx.lineTo(x+w,y+d/2);}else{ctx.moveTo(x+w/2,y+landing);ctx.lineTo(x+w/2,y+d);}
    ctx.stroke();
    if(Math.min(w,d)>34){
      ctx.save();ctx.font='700 10px Arial';ctx.textAlign='left';ctx.fillText(up?L('LÊN','UP'):L('XUỐNG','DOWN'),x+3,y+12,Math.max(18,(run?landing:w)-6));ctx.restore();
    }
  }
  // The leaf swings into the smaller or private room. A small bath or closet has a sliding door.
  function drawDoor(ctx,d,rooms,ox,oy,sc,ink,paper){
    const [a,b]=d.rooms.map(id=>rooms.find(r=>r.id===id)),into=b||a,slide=d.kind==='door'&&b&&[a,b].some(LayoutEngine.slides);
    const flip=d.axis==='h'?into.y+into.d/2>d.y:into.x+into.w/2<d.x;
    const x=ox+d.x*sc,y=oy+d.y*sc,h=d.w*sc/2;
    ctx.save();ctx.translate(x,y);if(d.axis==='v')ctx.rotate(Math.PI/2);if(flip)ctx.scale(1,-1);
    ctx.strokeStyle=paper;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-h,0);ctx.lineTo(h,0);ctx.stroke();
    ctx.strokeStyle=ink;ctx.lineWidth=1.2;ctx.beginPath();
    if(d.kind==='open'){ctx.setLineDash([3,3]);ctx.moveTo(-h,0);ctx.lineTo(h,0);}
    else if(d.kind==='garage'){for(const k of [-2,2]){ctx.moveTo(-h,k);ctx.lineTo(h,k);}}
    else if(slide){ctx.lineWidth=2.2;ctx.moveTo(-h*.2,-2.5);ctx.lineTo(h*1.7,-2.5);}
    else{ctx.moveTo(-h,0);ctx.lineTo(-h,-2*h);ctx.arc(-h,0,2*h,-Math.PI/2,0);}
    ctx.stroke();ctx.restore();
  }
  // shown is the room list on screen; only a real floor gets doors and stairs.
  function sample(rooms){
    // Reserve space for the bottom-left swing shown by the legacy CAD renderer.
    const doors=rooms.filter(r=>ROOM_COLORS[r.type].cond).map(r=>({
      rooms:[r.id],axis:'h',kind:'door',w:3,x:r.x+2,y:r.y+r.d
    }));
    return {level:1,rooms,doors};
  }
  function details(ctx,shown,ox,oy,sc,night){
    const real=floors()?.find(f=>f.rooms===shown);
    const f=real || sample(shown);
    const ink=night?'#cbd5e1':'#334155',paper=night?'#111C33':'#ffffff';
    const items=LayoutEngine.furnish(f).items;
    for(const i of items)drawPiece(ctx,i,ox,oy,sc,ink,paper);
    if(!real)return items;
    ctx.save();ctx.fillStyle=ctx.strokeStyle=ink;ctx.lineWidth=.8;
    for(const r of f.rooms)if(r.type==='stair')drawStair(ctx,r,ox,oy,sc,f.level===1);
    for(const d of f.doors)drawDoor(ctx,d,f.rooms,ox,oy,sc,ink,paper);
    ctx.restore();
    return items;
  }
  // PDF page: the lot on the left, each floor with sizes and doors on the right.
  function sheet(canvas){
    const fs=floors(),ctx=canvas.getContext('2d'),{width:W,height:H}=canvas,side=Math.round(W*.3);
    ctx.fillStyle='#f6f8fb';ctx.fillRect(0,0,W,H);
    const lot=Object.assign(document.createElement('canvas'),{width:side,height:H-50});
    Studio.preview(lot,cadState);ctx.drawImage(lot,0,50);
    ctx.fillStyle='#122b45';ctx.textAlign='left';ctx.font='700 22px Arial';ctx.fillText(L('Vị trí trên lô','Position on the lot'),4,32,side-8);
    const cell=H/fs.length,x0=side+25;
    fs.forEach((f,i)=>{
      const b=f.bounds,sc=Math.min((W-x0-15)/b.w,(cell-75)/b.d),ox=x0+(W-x0-b.w*sc)/2-b.x*sc,oy=i*cell+50-b.y*sc;
      ctx.fillStyle='#122b45';ctx.textAlign='left';ctx.font='700 22px Arial';ctx.fillText(areaText(f),x0,i*cell+32,W-x0);
      for(const r of f.rooms.filter(Parcel.isBuilding)){
        const c=ROOM_COLORS[r.type],x=ox+r.x*sc,y=oy+r.y*sc;
        ctx.fillStyle='#fff';ctx.fillRect(x,y,r.w*sc,r.d*sc);ctx.fillStyle=c.fill;ctx.fillRect(x,y,r.w*sc,r.d*sc);
        ctx.strokeStyle='#334155';ctx.lineWidth=2;ctx.strokeRect(x,y,r.w*sc,r.d*sc);
      }
      details(ctx,f.rooms,ox,oy,sc,false);
      ctx.textAlign='center';
      const pieces=LayoutEngine.furnish(f).items;
      for(const r of f.rooms.filter(Parcel.isBuilding)){
        const w=r.w*sc,d=r.d*sc,tall=w<64&&d>w*1.5;
        const long=(tall?d:w)-10,two=(tall?w:d)>44,name=tr(r.name),high=two?39:20,busy=[...pieces.filter(i=>i.room===r.id),...doorSpace(f,r)];
        ctx.save();ctx.font='700 16px Arial';const wide=ctx.measureText(name).width;ctx.font='14px Arial';
        // The long size line only when it hides no more furniture than the short one.
        const [size,plate,at]=[r.w+' × '+r.d+' ft · '+r.w*r.d+' ft²',r.w+' × '+r.d+' ft'].map(t=>{
          const p=Math.min(long,Math.max(two?ctx.measureText(t).width:0,wide))+6;
          return [t,p,spot(r,busy,(tall?high:p)/sc,(tall?p:high)/sc)];
        }).reduce((a,b)=>b[2].cost<a[2].cost-1?b:a);
        // A plate keeps doors and stair lines out of the words.
        ctx.translate(ox+at.x*sc,oy+at.y*sc);if(tall)ctx.rotate(-Math.PI/2);
        ctx.fillStyle='#ffffffe6';ctx.fillRect(-plate/2,two?-18:-10,plate,two?39:20);
        ctx.fillStyle='#122b45';ctx.font='700 16px Arial';ctx.fillText(name,0,two?-3:5,long);
        if(two){ctx.font='14px Arial';ctx.fillStyle='#47617a';ctx.fillText(size,0,16,long);}
        ctx.restore();
      }
    });
  }

  // ---- Notes for the side panel, the 3D card and the PDF
  const pieceNames=()=>({bed:L('giường','bed'),nightstand:L('tủ đầu giường','nightstand'),wardrobe:L('tủ áo','wardrobe'),sofa:'sofa',coffee:L('bàn trà','coffee table'),tv:L('kệ TV','TV stand'),fridge:L('tủ lạnh','fridge'),stove:L('bếp nấu','stove'),sink:L('chậu rửa','kitchen sink'),
    dining:L('bàn ăn','dining table'),desk:L('bàn làm việc','desk'),books:L('kệ sách','bookcase'),toilet:L('bồn cầu','toilet'),vanity:L('lavabo','washbasin'),tub:L('bồn tắm hoặc vòi sen','tub or shower'),shelf:L('kệ đồ','shelves'),washer:L('máy giặt','washer'),car:L('một chỗ đậu xe','one parking space')});
  function notes(){
    const fs=floors();if(!fs)return [];
    const out=fs.map(areaText),bad=LayoutEngine.check(cadState),names=i=>i.rooms.map(id=>tr(fs.flatMap(f=>f.rooms).find(r=>r.id===id)?.name||'')).join(', ');
    // One line for each floor, with the names of the rooms.
    for(const f of fs){
      const shut=bad.filter(i=>i.code==='no-access'&&i.level===f.level);
      if(shut.length)out.push(level(f.level)+' · '+L('Chưa có lối vào: ','No way in: ')+shut.map(names).join(', ')+'. '+L('Kê phòng sát hành lang hoặc phòng chung.','Place it against the hall or a shared room.'));
    }
    for(const i of bad){
      if(i.code==='stair')out.push(L('Cầu thang hai tầng không còn khớp vị trí.','The stairs on the two floors no longer line up.'));
      if(i.code==='unsupported')out.push(L('Không có tường tầng 1 đỡ hết: ','Not fully above floor 1: ')+names(i));
    }
    const word=pieceNames();
    for(const f of fs){
      const by=new Map();
      for(const i of LayoutEngine.furnish(f).left)by.set(i.room,[...(by.get(i.room)||[]),word[i.kind]]);
      if(by.size)out.push(level(f.level)+' · '+L('Không đủ chỗ cho: ','No room for: ')+[...by].map(([id,k])=>k.join(', ')+' ('+tr(f.rooms.find(r=>r.id===id).name)+')').join('; ')+'.');
    }
    return out;
  }

  // ---- 3D. Returns the floor labels, or null for a sample plan.
  function build3D({foundation,framing,mep,envelope,interior,errors,k,storyH,flagged}){
    const fs=floors();
    const cx=cadState.lotW/2,cz=cadState.lotD/2,X=x=>(x-cx)*k,Z=y=>(y-cz)*k,mid=r=>[X(r.x+r.w/2),Z(r.y+r.d/2)];
    if(!fs){
      for(const i of LayoutEngine.furnish(sample(cadState.rooms)).items)
        model(i,X(i.x+i.w/2),Z(i.y+i.d/2));
      return null;
    }
    const at=(parent,y)=>{const g=new THREE.Group();g.position.y=y;parent.add(g);return g;};
    const R=window.Real&&Real.ready?Real:null;
    // T18: textured walls when the device draws 3D; the old flat colours otherwise.
    // T19: the chosen house style sets the coverings; without one, the T18 defaults stay.
    const lk=R&&cadState.style?R.look(cadState.style):null;
    const wall=lk?lk.wall:R?(cadState.roof==='shed'?R.M.siding:R.M.stucco):cadState.roof==='shed'?MAT.cedar:cadState.roof==='hip'?MAT.alabaster:MAT.porcelain;
    const top=fs.at(-1),labels=[];
    // T22: street direction in scene x/z, for dormers on the street-side slope.
    const frontV={bottom:{x:0,z:1},top:{x:0,z:-1},left:{x:-1,z:0},right:{x:1,z:0}}[cadState.frontEdge]||{x:0,z:1};
    const topBuilt=top.rooms.filter(Parcel.isBuilding),topFull=Math.abs(topBuilt.reduce((s,r)=>s+r.w*r.d,0)-top.bounds.w*top.bounds.d)<1;
    // Second floor cutaway lies next to the first, so both can be read: behind the house, else in front, else beside it.
    const a=fs[0].bounds,b=top.bounds;
    const shift=fs.length<2?[0,0]:a.y-5-b.d>=0?[0,a.y-5-b.y-b.d]:a.y+a.d+5+b.d<=cadState.lotD?[0,a.y+a.d+5-b.y]:[a.x+a.w+5-b.x,0];
    for(const f of fs){
      const base=(f.level-1)*storyH,env=at(envelope,base),frame=at(framing,base),pipes=at(mep,base),built=f.rooms.filter(Parcel.isBuilding);
      const inside=(r,face,x,y)=>built.some(o=>o!==r&&(face==='front'?Math.abs(o.y-r.y-r.d)<.6&&x>o.x&&x<o.x+o.w:face==='back'?Math.abs(o.y+o.d-r.y)<.6&&x>o.x&&x<o.x+o.w:
        face==='left'?Math.abs(o.x+o.w-r.x)<.6&&y>o.y&&y<o.y+o.d:Math.abs(o.x-r.x-r.w)<.6&&y>o.y&&y<o.y+o.d));
      const full=Math.abs(built.reduce((s,r)=>s+r.w*r.d,0)-f.bounds.w*f.bounds.d)<1;
      for(const r of full?[f.bounds]:built){
        const [x,z]=mid(r);
        if(R)R.wall(env,r.w*k,storyH,r.d*k,wall,x,storyH/2,z,{base:f.level===1,baseMat:lk?.base?.mat,baseH:lk?.base?.h});
        else addBox(env,r.w*k,storyH,r.d*k,wall,x,storyH/2,z,{edges:true});
        if(f.level===1)addBox(foundation,r.w*k+.15,.3,r.d*k+.15,MAT.concrete,x,.15,z,{cast:false});
        else addBox(env,r.w*k+.08,.14,r.d*k+.08,R?R.M.casing:MAT.trim,x,0,z,{cast:false});
      }
      const outer=f.doors.filter(d=>d.rooms[1]==='out');
      for(const r of built){
        const [x,z]=mid(r),w=r.w*k,d=r.d*k;
        buildFraming(frame,w-.15,storyH-.2,d-.15,x,z,cadState.framing.includes('thép')||Math.min(r.w,r.d)>20);
        if(r.type==='kitchen'||r.type==='bath')buildMEP(pipes,w-.4,storyH,d-.4,x,z);
        if(!['garage','closet'].includes(r.type)){
          const big=['living','kitchen','dining'].includes(r.type),small=r.type==='bath';
          addWindows(env,x,z,w,d,{faces:['front','back','left','right'],ww:big?1.5:small?.8:1,wh:small?.8:1.4,levels:[small?1.9:1.6],
            skip:(face,px,pz)=>{
              const fx=px/k+cx,fy=pz/k+cz;
              const room=o=>o.w/2+2+(lk?.panel&&o.kind==='entry'?2.2:0);
              return inside(r,face,fx,fy)||outer.some(o=>(o.axis==='h'?Math.abs(o.x-fx)<room(o)&&Math.abs(o.y-fy)<1:Math.abs(o.y-fy)<room(o)&&Math.abs(o.x-fx)<1));
            }});
        }
        if(flagged.has(r))addBox(errors,w+.2,storyH+.3,d+.2,MAT.errorMat,x,base+(storyH+.3)/2,z,{cast:false,receive:false});
      }
      for(const o of outer){
        const r=built.find(r=>r.id===o.rooms[0]),g=new THREE.Group();
        g.position.set(X(o.x),0,Z(o.y));g.rotation.y=o.axis==='h'?(o.y>r.y+r.d/2?0:Math.PI):o.x>r.x+r.w/2?Math.PI/2:-Math.PI/2;env.add(g);
        if(o.kind==='garage')addGarageDoor(g,0,0,o.w*k*.95,2.3);
        else if(o.kind==='entry')addDoor(g,0,0,{w:1.1});
        else addBox(g,1,2.15,.08,MAT.door,0,1.08,.07,{cast:false});
      }
      cutaway(f,f===fs[0]?[0,0]:shift);
    }
    // T28: a long house under one big roof looks like a warehouse. Past 56 ft, or longer than 1.5 times its width, the roof
    // is split: the main part keeps its ridge, the other part (on the street side for a deep house, a side wing for a
    // wide one) turns its gable to the street and sits a little lower. Looks only: walls and sizes are unchanged.
    const long=Math.max(b.w,b.d),short=Math.min(b.w,b.d);cadState.roofCapped=null;
    if(cadState.roof!=='flat'&&(long>=56||long>=short*1.5)){
      const deep=b.d>b.w,cut=Math.round(long*.6);
      const main=deep?{x:b.x,y:b.y,w:b.w,d:cut}:{x:b.x,y:b.y,w:cut,d:b.d},wing=deep?{x:b.x,y:b.y+cut,w:b.w,d:b.d-cut}:{x:b.x+cut,y:b.y,w:b.w-cut,d:b.d};
      roof(envelope,main,fs.length*storyH);
      roof(envelope,wing,fs.length*storyH,{ridgeX:frontV.x!==0,riseK:.85});
    }else roof(envelope,b,fs.length*storyH);
    // T28: a detached garage has its own low roof.
    for(const g of fs[0].rooms.filter(r=>r.detached))roof(envelope,g,storyH,{riseK:.7,small:true});
    // Parts of floor 1 that floor 2 does not cover get their own low roof.
    if(fs.length>1)for(const r of fs[0].rooms.filter(r=>Parcel.isBuilding(r)&&!r.detached))for(const p of minus(r,b)){
      const [x,z]=mid(p);
      // T21: a one-storey wing gets the same kind of roof and covering as the main roof.
      if(R){const main=cadState.roof,kind=main==='flat'?'flat':main==='shed'?'shed':'hip',cover=lk&&main!=='flat'?lk.cover:main==='hip'?R.M.clay:main==='shed'?R.M.metal:main==='flat'?R.M.membrane:R.M.shingle;
        R.roof(envelope,kind,{x,z,w:p.w*k,d:p.d*k},storyH,kind==='flat'?0:Math.min(1.6,Math.min(p.w,p.d)*k*.22)*(lk?.pitch||1),{wall,mat:cover,overhang:lk?Math.min(1.4,lk.overhang):1,parapet:.3,...(lk?{...lk.roofExtras,dormers:false}:{})});}
      else addBox(envelope,p.w*k+.1,.18,p.d*k+.1,MAT.slateDark,x,storyH+.09,z);
    }
    // T20: lawn paths, driveway, fence, trees and shrubs. Decoration only; sizes and the law check are untouched.
    if(R){
      const poly=cadState.outline?.length>=3?cadState.outline:[{x:0,y:0},{x:cadState.lotW,y:0},{x:cadState.lotW,y:cadState.lotD},{x:0,y:cadState.lotD}];
      const front={bottom:{x:0,y:1},top:{x:0,y:-1},left:{x:-1,y:0},right:{x:1,y:0}}[cadState.frontEdge]||{x:0,y:1};
      const rooms=fs[0].rooms.filter(Parcel.isBuilding);
      const doors=fs[0].doors.filter(d=>d.rooms[1]==='out').map(o=>{const r=rooms.find(r=>r.id===o.rooms[0]);if(!r)return null;
        const nx=o.axis==='h'?0:(o.x>r.x+r.w/2?1:-1),ny=o.axis==='h'?(o.y>r.y+r.d/2?1:-1):0;return {x:o.x,y:o.y,nx,ny,kind:o.kind,w:o.w,detached:!!r.detached};}).filter(Boolean);
      // T28: a detached garage is reached by an apron in front of its doors and a lane beside the house.
      let drive=null;const gd=rooms.find(r=>r.detached),det=cadState.layout?.detached;
      if(gd&&det){
        const hb=fs[0].bounds,apron={x:gd.x,y:gd.y+gd.d,w:gd.w,d:Math.max(0,hb.y-gd.y-gd.d)};
        const x0=det.lane==='right'?hb.x+hb.w+1:gd.x,x1=det.lane==='right'?gd.x+gd.w:hb.x-1;
        if(x1-x0>=6)drive={apron,lane:{x:(x0+x1)/2,y:apron.y+apron.d-1,w:Math.min(12,x1-x0)}};
      }
      cadState.landscape=R.landscape(envelope,{poly,houses:rooms,doors,front,X,Z,k,y0:.1,drive});
    }
    return labels;

    function minus(r,b){
      const x0=Math.max(r.x,b.x),x1=Math.min(r.x+r.w,b.x+b.w),y0=Math.max(r.y,b.y),y1=Math.min(r.y+r.d,b.y+b.d);
      if(x1<=x0||y1<=y0)return [r];
      return [{x:r.x,y:r.y,w:r.w,d:y0-r.y},{x:r.x,y:y1,w:r.w,d:r.y+r.d-y1},{x:r.x,y:y0,w:x0-r.x,d:y1-y0},{x:x1,y:y0,w:r.x+r.w-x1,d:y1-y0}].filter(p=>p.w>.4&&p.d>.4);
    }
    function roof(parent,b,y,o={}){
      const [x,z]=mid(b),w=b.w*k,d=b.d*k,ridgeX=o.ridgeX??w>=d,across=ridgeX?d:w,along=ridgeX?w:d;
      let rise=0;
      if(R){
        rise=cadState.roof==='flat'?0:cadState.roof==='shed'?d*.07:Math.min(3.2,across*.24);
        if(lk)rise*=lk.pitch;
        rise*=o.riseK||1;
        // T19: a steeper style roof must not push the house over the lot's height limit. Assume 10 ft per storey
        // (a typical wall height, not the drawing scale) and lower the pitch if the ridge would pass the limit.
        const maxH=Studio.lotSummary().limits?.maxHeight,stories=o.small?1:fs.length;
        if(maxH&&rise>0&&stories*10+rise/k>maxH){const cap=Math.max(.3*k,(maxH-stories*10)*k);if(cap<rise){cadState.roofCapped={maxH,ft:Math.round(stories*10+rise/k)};rise=cap;}}
        R.roof(parent,cadState.roof,{x,z,w,d},y,rise,{ridgeX:o.ridgeX,wall,mat:lk&&cadState.roof!=='flat'?lk.cover:undefined,overhang:lk?.overhang,parapet:lk?.parapet,
          ...(lk?{...lk.roofExtras,downspouts:lk.roofExtras.downspouts&&topFull}:{}),front:frontV,glass:MAT.windowPane});
      }
      else if(cadState.roof==='flat')addBox(parent,w+.4,.22,d+.4,MAT.slateDark,x,y+.11,z);
      else if(cadState.roof==='shed'){rise=d*.07;addBox(parent,w+.5,.2,d+.5,MAT.slateDark,x,y+rise+.1,z,{rx:.14});}
      else{
        rise=Math.min(3.2,across*.24);
        addGable(parent,across+.6,rise,along+.4,cadState.roof==='gable'?MAT.slateDark:MAT.terracotta,x,y+rise/2,z,ridgeX?{ry:Math.PI/2}:{});
      }
      if(!cadState.solar)return;
      const pitched=cadState.roof==='gable'||cadState.roof==='hip',tilt=pitched?Math.atan(rise/(across/2)):cadState.roof==='shed'?.14:0,off=pitched?across/4:0;
      const size=[pitched&&!ridgeX?across*.32:w*.4,pitched&&!ridgeX?along*.4:pitched?across*.32:d*.3];
      addBox(parent,size[0],.08,size[1],MAT.solar,x+(ridgeX?0:off),y+(pitched?rise/2+.12:rise+.3),z+(ridgeX?off:0),pitched&&!ridgeX?{rz:-tilt}:{rx:tilt});
    }
    // One piece of furniture in the cutaway. Sizes in feet; y is up, z away from the wall.
    function model(i,x,z){
      const [W,D]=flat(i),g=new THREE.Group();
      g.name='furniture-'+i.kind;
      g.position.set(x,.06,z);g.rotation.y=-TURN[i.face];interior.add(g);
      // Tall pieces are cut at the height of the walls, like the walls themselves.
      const b=(mat,x,z,w,d,from,high,to=Math.min(high,3.1))=>to>from&&addBox(g,w*k,(to-from)*k,d*k,mat,(x+w/2-W/2)*k,(from+to)/2*k,(z+d/2-D/2)*k,{cast:to-from>1});
      const counter=(x,w)=>{b(MAT.cabinet,x,0,w,2.1,0,2.8);b(MAT.counterTop,x,0,w,2.2,2.8,3);},fridge=x=>b(MAT.appliance,x,0,3,2.5,0,5.8);
      const stove=x=>{b(MAT.appliance,x,0,2.5,2.3,0,2.95);b(MAT.black,x+.2,.2,2.1,1.9,2.95,3.02);},sink=(x,w)=>{counter(x,w);b(MAT.steel,x+w/2-1,.4,2,1.3,3,3.05);};
      ({
        bed(){b(MAT.furnWood,0,0,W,.3,0,3.2);b(MAT.furnWood,0,.3,W,D-.3,0,.9);b(MAT.bedding,.1,.3,W-.2,D-.4,.9,1.8);b(MAT.blanket,.05,D*.4,W-.1,D*.59,1.8,1.95);const n=W>4?2:1,p=(W-.6)/n-.3;for(let j=0;j<n;j++)b(MAT.cushion,.45+j*(p+.3),.5,p,1.2,1.8,2.2);},
        nightstand(){b(MAT.lightWood,0,0,W,D,0,1.7);},
        wardrobe(){b(MAT.lightWood,0,0,W,D,0,6.5);},
        sofa(){b(MAT.sofa,0,0,W,D,0,1.4);b(MAT.sofa,0,0,W,.8,1.4,2.8);for(const x of [0,W-.7])b(MAT.sofa,x,.8,.7,D-.8,1.4,2);b(MAT.cushion,.8,.9,W-1.6,D-1.1,1.4,1.65);},
        coffee(){b(MAT.lightWood,0,0,W,D,1.1,1.35);b(MAT.furnWood,.4,.3,W-.8,D-.6,0,1.1);},
        tv(){b(MAT.furnWood,0,0,W,D,0,1.6);b(MAT.black,W*.1,D*.4,W*.8,.2,1.7,4.2);},
        run(){fridge(0);sink(3,W-5.5);stove(W-2.5);},
        fridge(){fridge(0);},stove(){stove(0);},sink(){sink(0,W);},
        dining(){
          const single=D<6,z=single?0:(D-3)/2,n=W>=6?3:2,chair=(x,z,back)=>{b(MAT.cushion,x,z,1.4,1.4,0,1.5);b(MAT.cushion,x,back,1.4,.2,1.5,3);};
          b(MAT.lightWood,0,z,W,3,2.3,2.5);b(MAT.furnWood,W/2-.7,z+1,1.4,1,0,2.3);
          for(let j=0;j<n;j++){const x=W*(j+.5)/n-.7;if(!single)chair(x,z-1.5,z-1.5);chair(x,z+3.1,z+4.3);}
        },
        desk(){b(MAT.lightWood,0,0,W,D*.75,2.3,2.5);for(const x of [0,W-.3])b(MAT.furnWood,x,0,.3,D*.75,0,2.3);b(MAT.black,W/2-1,.4,2,.15,2.6,3.8);b(MAT.cushion,W/2-.7,D*.6,1.4,1.4,0,1.5);},
        books(){b(MAT.furnWood,0,0,W,D,0,5.5);},
        toilet(){b(MAT.sanitary,W/2-.8,0,1.6,.7,0,2.6);b(MAT.sanitary,W/2-.65,.7,1.3,1.6,0,1.4);},
        vanity(){b(MAT.furnWood,0,0,W,D,0,2.6);b(MAT.counterTop,0,0,W,D,2.6,2.8);b(MAT.sanitary,W/2-.7,D*.25,1.4,D*.5,2.8,2.95);},
        tub(){if(W>D*1.4){b(MAT.sanitary,0,0,W,D,0,1.7);b(MAT.water,.3,.3,W-.6,D-.6,1.7,1.74);}else{b(MAT.sanitary,0,0,W,D,0,.3);b(MAT.showerGlass,0,D-.1,W,.1,.3,2.9);}},
        shelf(){b(MAT.lightWood,0,0,W,D,0,5.5);},
        washer(){for(let x=0;x+2.5<=W;x+=2.5){b(MAT.appliance,x+.05,0,2.4,D,0,3);}},
        car(){const c=makeEV();c.rotation.y=-Math.PI/2;c.scale.set(D*k/3.8,k/.42,(W-.4)*k/1.85);g.add(c);}
      }[i.kind])?.();
    }
    // Floors, cut walls with the real door openings, stair steps and labels.
    function cutaway(f,[dx,dy]){
      const h=1.25,t=.1,pieces=LayoutEngine.furnish(f).items;
      for(const i of pieces)model(i,X(i.x+dx+i.w/2),Z(i.y+dy+i.d/2));
      for(const r of f.rooms.filter(Parcel.isBuilding)){
        const q={...r,x:r.x+dx,y:r.y+dy},[x,z]=mid(q),w=r.w*k,d=r.d*k;
        addBox(interior,w-.02,.06,d-.02,floorMats[r.type]||floorMats.living,x,.03,z,{cast:false});
        for(const [axis,line,from,len] of [['h',q.y,q.x,r.w],['h',q.y+r.d,q.x,r.w],['v',q.x,q.y,r.d],['v',q.x+r.w,q.y,r.d]]){
          const gaps=f.doors.filter(o=>o.axis===axis&&Math.abs((axis==='h'?o.y+dy:o.x+dx)-line)<.05).map(o=>{const c=axis==='h'?o.x+dx:o.y+dy;return [c-o.w/2,c+o.w/2];}).filter(([m,n])=>m<from+len&&n>from).sort((m,n)=>m[0]-n[0]);
          let p=from;const segs=[];
          for(const [m,n] of gaps){if(m>p)segs.push([p,m]);p=Math.max(p,n);}
          if(p<from+len)segs.push([p,from+len]);
          // Half the wall on each side of the line, so neighbours never overlap.
          const side=line===(axis==='h'?q.y:q.x)?1:-1,off=side*t/2;
          for(const [m,n] of segs){
            const c=(m+n)/2,l=(n-m)*k,pos=axis==='h'?[X(c),Z(line)+off]:[X(line)+off,Z(c)],box=axis==='h'?[l,t]:[t,l];
            addBox(interior,box[0],h,box[1],MAT.cutWall,pos[0],h/2,pos[1]);
            addBox(interior,box[0]+.01,.03,box[1]+.01,MAT.cutCap,pos[0],h+.015,pos[1],{cast:false});
          }
        }
        if(r.type==='stair'){
          const run=r.w>=r.d,L0=run?w:d,S=run?d:w,n=7,step=L0*.72/n;
          for(let i=0;i<n;i++)for(const s of [-1,1]){
            const u=L0/2-step*(i+.5),y=.06+.08*(s<0?i+1:2*n-i),v=s*S/4;
            addBox(interior,run?step:S/2-.12,y,run?S/2-.12:step,MAT.lightWood,x+(run?u:v),y/2,z+(run?v:u),{cast:false});
          }
        }
        const meta=INTERIOR[r.type]||INTERIOR.living;
        // The name goes where it hides the least furniture.
        const own=pieces.filter(i=>i.room===r.id),at=spot(r,own,Math.min(r.w*.8,10),Math.min(r.d*.36,2.4));
        labels.push(makeFloorLabel(interior,{cx:X(at.x+dx),cz:Z(at.y+dy),w,d,name:r.name,sub:()=>`${r.w}' × ${r.d}' · ${r.w*r.d} sf`+(fs.length>1?' · '+level(f.level):''),color:meta.color}));
      }
    }
  }

  // ---- Estimate. Same formula as evalCAD(), for a floor area that is not drawn yet. Null without a rate for the ZIP.
  function estimate(area,zip,service){
    const rate=ZIP_DATA[zip];if(!rate)return null;
    const hard=area*385*rate.mult,impact=service==='adu'&&area<=750||service==='jadu'?0:area*10;
    return hard*1.14+5200+area*3+impact+(cadState.solar?18500:0);
  }
  // Largest floor area, in steps of 10 ft², that stays inside the budget.
  function afford(budget,zip,service){
    if(!budget||estimate(100,zip,service)==null)return null;
    let a=0;while(a<20000&&estimate(a+10,zip,service)<=budget)a+=10;
    return a;
  }

  // Why no plan was drawn, in words.
  function why(r){
    if(r.code==='no-setbacks')return L('Chưa thiết kế được vì chưa có vùng xây. Chọn cạnh mặt tiền và mã khu ở bước địa chỉ.','No design yet because there is no buildable area. Set the front edge and the zone in the address step.');
    const n=r.needs,ask=sf(n.area)+', '+n.stories+L(' tầng, ',n.stories===1?' floor, ':' floors, ')+n.beds+L(' phòng ngủ, ',' bedrooms, ')+n.baths+L(' phòng tắm',' bathrooms');
    const text={
      'no-area':()=>L('Khoảng lùi chiếm hết lô nên không còn chỗ xây.','Setbacks take the whole lot, so nothing can be built.'),
      program:()=>L('App vẽ được tối đa '+r.beds+' phòng ngủ và '+r.baths+' phòng tắm.','The app draws up to '+r.beds+' bedrooms and '+r.baths+' bathrooms.'),
      'adu-size':()=>L('ADU phải rộng từ '+sf(r.min)+' đến '+sf(r.max)+'.','An ADU must be '+sf(r.min)+' to '+sf(r.max)+'.'),
      'adu-stories':()=>L('ADU ở đây tối đa '+r.max+' tầng.','An ADU here may have up to '+r.max+' floors.'),
      'floor-limit':()=>L('Yêu cầu '+sf(n.area)+' vượt tổng sàn tối đa '+sf(r.max)+' của khu đất.','The '+sf(n.area)+' asked for is over the '+sf(r.max)+' floor limit of this lot.'),
      narrow:()=>L('Vùng xây chỉ rộng khoảng '+r.width+' × '+r.depth+' ft, quá hẹp cho mặt bằng có hành lang và phòng hai bên.','The buildable area is only about '+r.width+' × '+r.depth+' ft, too narrow for a hall with rooms on both sides.'),
      footprint:()=>L('Vùng xây chỉ đủ khoảng '+sf(r.max)+' với '+r.stories+' tầng.','The buildable area holds about '+sf(r.max)+' with '+r.stories+(r.stories===1?' floor.':' floors.'))+(r.stories===1?L(' Thử 2 tầng.',' Try 2 floors.'):''),
      'rooms-tight':()=>L('Số phòng này cần khoảng '+sf(r.need)+' trở lên để mọi phòng đủ rộng và có lối vào.','These rooms need about '+sf(r.need)+' or more so that each is large enough and has a way in.'),
      'rooms-few':()=>L('Quá ít phòng cho diện tích này. Thêm phòng hoặc giảm còn khoảng '+sf(r.most)+'.','Too few rooms for this area. Add rooms or go down to about '+sf(r.most)+'.')
    }[r.code]?.()||L('Không xếp được các phòng mà vẫn có đủ lối đi.','The rooms cannot be arranged with access to each one.');
    return L('Chưa bố trí được ','Could not lay out ')+ask+'. '+text+L(' Kích thước đất không bị đổi.',' The lot size is not changed.');
  }
  return {floors,span,details,spot,sheet,notes,build3D,estimate,afford,why,areaText};
})();
