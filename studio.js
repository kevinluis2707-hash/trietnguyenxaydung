const Studio=(()=>{
  const $=id=>document.getElementById(id);
  const modal=$('studio-dialog'),body=$('studio-content');
  let tool='',points=[],history=[],disposeModal=null;
  function clearModal(){
    disposeModal?.();
    disposeModal=null;
    body.replaceChildren();
  }
  const el=(parent,tag,text,cls)=>{
    const node=document.createElement(tag);
    if(text!=null)node.textContent=text;
    if(cls)node.className=cls;
    parent.append(node);
    return node;
  };
  function button(parent,text,click,cls){
    const node=el(parent,'button',text,cls);
    node.type='button'; node.onclick=click;
    return node;
  }
  function open(title){
    modal.querySelector('h2').textContent=title;
    clearModal();
    modal.showModal();
    modal.scrollTop=0;
    return body;
  }
  modal.addEventListener('close',()=>{if(!modal.open)clearModal();});
  function reset(){history=[];tool='';points=[];toolbar();}
  function cancel(){
    if(!tool)return false;
    mode('');return true;
  }
  function mode(next){
    tool=next;points=[];cadState.dragMode=null;toolbar();drawCAD();
  }
  function remember(){
    history.push(structuredClone({outline:cadState.outline,walls:cadState.walls}));
    if(history.length>50)history.shift();
  }
  function undo(){
    if(points.length)points.pop();
    else if(history.length)Object.assign(cadState,history.pop());
    toolbar();drawCAD();
  }
  function toolbar(){
    const bar=$('design-tools'),tip=$('draw-instructions');
    bar.replaceChildren();tip.replaceChildren();
    const actions=[
      ['map',cadState.site?L('Bản đồ ✓','Map ✓'):L('Bản đồ','Map'),openMap],
      ['site',L('Tính vùng xây','Buildable'),()=>Site.open()],
      ['library',L('Thư viện mẫu','Plan library'),library],
      ['shape',L('Ranh đất','Lot shape'),()=>mode('shape')],
      ['wall',L('Vẽ vách','Wall'),()=>mode('wall')],
      ['door',L('Thêm cửa','Door'),()=>mode('door')],
      ['undo',L('Hoàn tác','Undo'),undo],
      ['ask',L('Hỏi AI','Ask AI'),()=>Advisor.open()],
      ['pdf',L('Tải PDF','Get PDF'),()=>Report.download()]
    ];
    // T15: everyday tools stay in the bar; the rest sit under "More".
    const MAIN=['wall','door','undo','pdf'];
    const more=document.createElement('details');more.className='tool-more';
    const sum=document.createElement('summary');sum.textContent=L('Thêm ▾','More ▾');sum.id='tool-more';more.append(sum);
    const menu=document.createElement('div');menu.className='tool-more-menu';more.append(menu);
    more.addEventListener('click',e=>{if(e.target.closest('.tool-more-menu button'))more.open=false;});
    for(const [key,title,fn] of [...actions.filter(a=>MAIN.includes(a[0])),...actions.filter(a=>!MAIN.includes(a[0]))]){
      if(!MAIN.includes(key)&&!more.isConnected)bar.append(more);
      const b=button(MAIN.includes(key)?bar:menu,title,()=>tool===key?cancel():fn(),tool===key?'selected':'');
      b.id='tool-'+key;if(key==='pdf')b.dataset.report='';
      if(key==='undo')b.disabled=!points.length&&!history.length;
    }
    tip.hidden=!tool;
    if(!tool)return;
    if(tool==='shape'){
      el(tip,'span',L('Chấm lần lượt các góc trong khung đất','Mark corners in order within the frame')+' · '+points.length);
      button(tip,L('Khép ranh','Close polygon'),()=>finish(points));
      button(tip,L('Chữ L','L shape'),()=>{
        const w=cadState.lotW,d=cadState.lotD,x=Math.round(w*.65),y=Math.round(d*.3);
        finish([{x:0,y:0},{x,y:0},{x,y},{x:w,y},{x:w,y:d},{x:0,y:d}]);
      });
      button(tip,L('Chữ nhật','Rectangle'),()=>finish(null));
    }else if(tool==='wall'){
      el(tip,'span',points.length?L('Chọn điểm cuối vách','Pick wall end'):L('Chọn hai đầu vách ngăn trong một phòng','Pick two partition endpoints in one room'));
    }else el(tip,'span',L('Chạm vách tự vẽ để đặt hoặc dời cửa 3 ft. Chạm lại để gỡ.','Tap a custom wall to set or move a 3 ft door. Tap again to clear.'));
    button(tip,L('Thoát','Done'),cancel);
  }
  function finish(poly){
    if(poly&&!Parcel.simple(poly)){showToast(L('Cần ít nhất 3 góc và các cạnh không cắt nhau.','Use 3+ corners without crossing edges.'));return;}
    remember();cadState.outline=poly;mode('');
  }
  function pointer(e){
    if(!tool)return false;
    const s=cadState,b=cadCanvas.getBoundingClientRect();
    const p={x:Math.round((e.clientX-b.left-s.offX)/s.scale),y:Math.round((e.clientY-b.top-s.offY)/s.scale)};
    if(p.x<0||p.y<0||p.x>s.lotW||p.y>s.lotD)return true;
    if(tool==='shape'){
      if(points.length>=3&&points[0].x===p.x&&points[0].y===p.y){finish(points);return true;}
      if(points.length<100)points.push(p);
    }else if(tool==='wall'){
      if(!points.length)points.push(p);
      else{
        const a=points[0];
        const r=s.rooms.find(r=>Parcel.isBuilding(r)&&[a,p].every(t=>t.x>=r.x&&t.x<=r.x+r.w&&t.y>=r.y&&t.y<=r.y+r.d));
        if(!r||Math.hypot(a.x-p.x,a.y-p.y)<2){
          showToast(L('Hai đầu cần nằm trong cùng một phòng, cách ít nhất 2 ft.','Use two endpoints at least 2 ft apart in the same room.'));return true;
        }
        remember();
        s.walls.push({room:r.id,ax:a.x-r.x,ay:a.y-r.y,bx:p.x-r.x,by:p.y-r.y,door:null});
        points=[];
      }
    }else{
      let hit=null;
      for(const w of walls(s)){
        const t=(p.x-w.x)*w.u+(p.y-w.y)*w.v;
        const d=Math.abs((p.x-w.x)*w.v-(p.y-w.y)*w.u);
        if(t<0||t>w.len||d>Math.max(1,9/s.scale)||w.len<4||hit&&hit.d<=d)continue;
        hit={w,t,d};
      }
      if(!hit){showToast(L('Chọn vách tự vẽ dài ít nhất 4 ft.','Select a custom wall at least 4 ft long.'));return true;}
      remember();
      const {w,t}=hit;
      w.data.door=w.data.door!=null&&Math.abs(t-w.data.door)<1?null:Math.min(w.len-2,Math.max(2,t));
    }
    toolbar();drawCAD();return true;
  }
  function walls(s){
    const out=[];
    for(const data of s.walls){
      const r=s.rooms.find(r=>r.id===data.room);
      if(!r||!Parcel.visibleWall(s,data))continue;
      const dx=data.bx-data.ax,dy=data.by-data.ay,len=Math.hypot(dx,dy);
      out.push({data,x:r.x+data.ax,y:r.y+data.ay,len,u:dx/len,v:dy/len,
        parts:data.door==null?[[0,len]]:[[0,data.door-1.5],[data.door+1.5,len]]});
    }
    return out;
  }
  function path(ctx,poly,ox,oy,sc){
    ctx.beginPath();poly.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](ox+p.x*sc,oy+p.y*sc));ctx.closePath();
  }
  // The buildable line is valid only for the exact lot, zone, project and height it was computed for.
  const envelopeKey=s=>JSON.stringify([s.outline,s.lotW,s.lotD,s.zone,s.service,s.service==='adu'?s.heightFt:null,s.corner]);
  // Parcel facts (APN, area, map line) belong to the lot itself, so a new project type or height does not remove them.
  const sameLot=(s,...more)=>!!s.envelope?.key?.startsWith(JSON.stringify([s.outline,s.lotW,s.lotD,...more]).slice(0,-1)+',');
  // These share the base-zone yards. An ADU has its own, so its area is never carried over to a main house or back.
  const mainHouse=v=>['newbuild','remodel','addition'].includes(v);
  const carries=(from,to)=>from===to||mainHouse(from)&&mainHouse(to);
  const studied=s=>!!s.envelope&&s.envelope.key===envelopeKey(s);
  function guideFor(s){
    if(typeof currentGuide==='function'&&s===cadState)return currentGuide();
    return typeof zoneGuides!=='undefined'?zoneGuides.find(g=>g.city===s.zone):null;
  }
  function lotSummary(s=cadState,p=null){
    const env=s.envelope,validEnv=studied(s);
    const rectPoly=[{x:0,y:0},{x:s.lotW,y:0},{x:s.lotW,y:s.lotD},{x:0,y:s.lotD}];
    const lotPoly=s.outline?.length>=3?s.outline:rectPoly;
    const g=guideFor(s),evP=p||Parcel.evaluate(s,g,false);
    let buildPoly=null,mode='incomplete',warning='';
    if(validEnv&&Array.isArray(env.poly)){
      buildPoly=env.poly;mode='studied';
      if(!buildPoly.length)warning=L('Khoảng lùi chiếm hết diện tích lô — không còn vùng được phép xây dựng.','Setbacks consume the entire lot — no buildable area remains.');
      else if(env.unconfirmed)warning=L('Vùng xây dựng sơ bộ (mô phỏng) — cần đối chiếu mã quy hoạch chính thức với thành phố.','Preliminary buildable area (simulation) — verify official zoning with the city.');
      else if(env.missing?.length)warning=L('Chưa đủ dữ liệu quy hoạch để chốt toàn bộ chỉ tiêu.','Some zoning inputs are still missing.');
    }else if(validEnv){
      warning=L('Đã có ranh đất thực tế nhưng chưa tính được vùng xây: thiếu cạnh mặt tiền hoặc thông tin quy hoạch.','The actual lot is loaded, but there is no buildable area yet: the front edge or zoning details are missing.');
    }else if(evP.bounds){
      const b=evP.bounds;
      buildPoly=b.right>b.left&&b.bottom>b.top?[{x:b.left,y:b.top},{x:b.right,y:b.top},{x:b.right,y:b.bottom},{x:b.left,y:b.bottom}]:[];
      mode='sample';
      warning=env&&!validEnv?
        L('Ranh hoặc thông số lô đã đổi nên vùng xây sơ bộ cũ hết hiệu lực; đang hiển thị khoảng lùi mẫu tham khảo (chưa có APN/ranh thực tế).','Lot or settings changed, expiring the previous preliminary envelope; showing sample reference setbacks (no APN or actual parcel lines).'):
        L('Đang hiển thị khoảng lùi mẫu tham khảo; chưa nạp APN và ranh thửa thực tế đã xác minh.','Showing sample reference setbacks; verified APN and actual parcel lines are not loaded.');
    }else{
      warning=env&&!validEnv?
        L('Ranh đất hoặc thông số quy hoạch đã đổi — vùng xây dựng sơ bộ cũ hết hiệu lực. Mở "Tính vùng xây" để tính lại.','Lot boundary or zoning inputs changed — previous buildable area expired. Open "Buildable" to recalculate.'):
        !s.zone?L('Chưa đủ dữ liệu quy hoạch (thiếu mã Zoning). Chọn khu quy hoạch mẫu hoặc mở "Tính vùng xây" để hiển thị khoảng lùi và vùng xây dựng.','Insufficient zoning data (Zoning not set). Select a sample zone or open "Buildable" to show setbacks and buildable area.'):
        s.outline?L('Ranh đa giác chưa có dữ liệu mặt tiền và khoảng lùi. Mở "Tính vùng xây" để tính vùng được phép xây dựng.','Polygon lot lacks front-edge and setback data. Open "Buildable" to compute the buildable area.'):
        s.corner?L('Lô góc cần chỉ định cạnh giáp đường trong "Tính vùng xây" để hiển thị vùng xây dựng.','Corner lots need street-side edge assignment in "Buildable" to show the buildable area.'):
        L('Chưa đủ quy tắc khoảng lùi cho loại công trình này. Mở "Tính vùng xây" để kiểm tra.','Insufficient setback rules for this project type. Open "Buildable" to check.');
    }
    const known=sameLot(s),apn=known&&env.apn?String(env.apn):'';
    const zone=sameLot(s,s.zone)&&(env.zoneCode||env.zone)?String(env.zoneCode||env.zone):(g?g.city+' · '+g.scope.split(' · ')[0]:(s.zone||''));
    const lotArea=known&&Number.isFinite(env.lotArea)?env.lotArea:evP.area;
    const buildableArea=validEnv&&Number.isFinite(env.buildableArea)?env.buildableArea:(buildPoly?(buildPoly.length>=3?Parcel.surface(buildPoly):0):null);
    const lotRing=known&&Array.isArray(env.lotRing)?env.lotRing:null;
    const envelopeRing=validEnv&&Array.isArray(env.envelopeRing)?env.envelopeRing:null;
    const limits=validEnv&&env.limits?env.limits:null;
    return {validEnv,mode,lotPoly,buildPoly,apn,zone,lotArea,buildableArea,lotRing,envelopeRing,limits,unconfirmed:!!(validEnv&&env.unconfirmed),warning};
  }
  function paintZones(ctx,ox,oy,sc,sum,isNight=false){
    if(!sum?.lotPoly?.length)return;
    if(Array.isArray(sum.buildPoly)&&sum.buildPoly.length>=3){
      ctx.save();
      ctx.beginPath();
      sum.lotPoly.forEach((pt,i)=>ctx[i?'lineTo':'moveTo'](ox+pt.x*sc,oy+pt.y*sc));
      ctx.closePath();
      sum.buildPoly.forEach((pt,i)=>ctx[i?'lineTo':'moveTo'](ox+pt.x*sc,oy+pt.y*sc));
      ctx.closePath();
      ctx.fillStyle=isNight?'rgba(248,113,113,0.22)':'rgba(239,68,68,0.14)';
      ctx.fill('evenodd');
      ctx.restore();
      ctx.save();
      path(ctx,sum.buildPoly,ox,oy,sc);
      ctx.fillStyle=isNight?'rgba(34,197,94,0.20)':'rgba(34,197,94,0.16)';
      ctx.fill();
      ctx.setLineDash([7,5]);ctx.lineWidth=2;
      ctx.strokeStyle=isNight?'#22c55e':'#16a34a';
      ctx.stroke();
      ctx.restore();
    }else if(sum.mode==='studied'&&Array.isArray(sum.buildPoly)&&!sum.buildPoly.length){
      ctx.save();
      path(ctx,sum.lotPoly,ox,oy,sc);
      ctx.fillStyle=isNight?'rgba(248,113,113,0.22)':'rgba(239,68,68,0.14)';
      ctx.fill();
      ctx.restore();
    }
  }
  function decorate(ctx,ox,oy,sc,draft=true,s=cadState){
    const sbToggle=typeof document!=='undefined'?document.getElementById('cad-l-sb'):null;
    const showZone=s!==cadState||!sbToggle||sbToggle.checked;
    if(showZone&&s.envelope?.poly?.length>=3&&s.envelope.key===envelopeKey(s)){
      ctx.save();path(ctx,s.envelope.poly,ox,oy,sc);ctx.setLineDash([7,5]);ctx.lineWidth=2;ctx.strokeStyle='#16a34a';ctx.stroke();ctx.restore();
    }
    ctx.save();ctx.translate(ox,oy);ctx.scale(sc,sc);
    for(const w of walls(s)){
      ctx.save();ctx.translate(w.x,w.y);ctx.rotate(Math.atan2(w.v,w.u));
      ctx.strokeStyle='#0d607d';ctx.lineWidth=Math.max(.33,3/sc);
      for(const [a,b] of w.parts){ctx.beginPath();ctx.moveTo(a,0);ctx.lineTo(b,0);ctx.stroke();}
      if(w.data.door!=null){
        ctx.translate(w.data.door-1.5,0);ctx.lineWidth=Math.max(.12,1.6/sc);ctx.strokeStyle='#d97706';
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-3);ctx.arc(0,0,3,-Math.PI/2,0);ctx.stroke();
      }
      ctx.restore();
    }
    if(draft&&points.length){
      ctx.fillStyle=ctx.strokeStyle='#0e7490';ctx.lineWidth=2/sc;ctx.beginPath();
      points.forEach(p=>{ctx.lineTo(p.x,p.y);ctx.fillRect(p.x-4/sc,p.y-4/sc,8/sc,8/sc);});ctx.stroke();
    }
    ctx.restore();
  }
  function ground(group,k){
    const shape=new THREE.Shape(cadState.outline.map(p=>new THREE.Vector2((p.x-cadState.lotW/2)*k,(cadState.lotD/2-p.y)*k)));
    const geom=new THREE.ExtrudeGeometry(shape,{depth:.1,bevelEnabled:false});
    geom.rotateX(-Math.PI/2);
    if(window.Real&&Real.ready&&MAT.lawn.userData.tile)Real.scaleUV(geom,MAT.lawn.userData.tile);
    const mesh=new THREE.Mesh(geom,MAT.lawn);mesh.name='custom-lot';mesh.receiveShadow=true;
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geom),edgeCobalt));group.add(mesh);
  }
  function partitions(group,k){
    for(const w of walls(cadState)){
      const segment=(a,b,height,mat)=>{
        const mid=(a+b)/2;
        addBox(group,(b-a)*k,height,.12,mat,(w.x+w.u*mid-cadState.lotW/2)*k,height/2,
          (w.y+w.v*mid-cadState.lotD/2)*k,{ry:-Math.atan2(w.v,w.u),edges:true});
      };
      w.parts.forEach(([a,b])=>segment(a,b,1.32,MAT.cutWall));
      if(w.data.door!=null)segment(w.data.door-1.5,w.data.door+1.5,.08,MAT.cedar);
    }
  }

  function preview(canvas,s,full=false){
    const ctx=canvas.getContext('2d'),cw=canvas.width,ch=canvas.height,pad=full?55:15;
    const k=Math.min((cw-pad*2)/s.lotW,(ch-pad*2)/s.lotD),ox=(cw-k*s.lotW)/2,oy=(ch-k*s.lotD)/2;
    ctx.fillStyle='#e7edf5';ctx.fillRect(0,0,cw,ch);
    const p=Parcel.evaluate(s,guideFor(s),false);
    const sum=lotSummary(s,p);
    path(ctx,sum.lotPoly,ox,oy,k);
    ctx.fillStyle='#fff';ctx.fill();
    paintZones(ctx,ox,oy,k,sum,false);
    path(ctx,sum.lotPoly,ox,oy,k);
    ctx.strokeStyle='#2563eb';ctx.lineWidth=2.4;ctx.stroke();
    s.rooms.forEach((r,i)=>{
      const x=ox+r.x*k,y=oy+r.y*k,w=r.w*k,h=r.d*k;
      ctx.fillStyle=p.flagged.has(r)?'#ffdad7':ROOM_COLORS[r.type].fill;
      ctx.fillRect(x,y,w,h);
      ctx.strokeStyle=p.flagged.has(r)?'#b91c1c':ROOM_COLORS[r.type].stroke;
      ctx.strokeRect(x,y,w,h);
      if(full){
        ctx.fillStyle='#163856';ctx.textAlign='center';ctx.font='bold 20px Arial';
        ctx.fillText((i+1)+' · '+tr(r.name),x+w/2,y+h/2-3,w*.89);
        ctx.font='16px Arial';ctx.fillText(r.w+' × '+r.d+' ft',x+w/2,y+h/2+19,w*.9);
      }
    });
    decorate(ctx,ox,oy,k,false,s);
  }
  // Moves a plan into the buildable area; yard features only need to stay on the lot. Nothing is resized. Null when it does not fit.
  function seat(plan,build,outline){
    if(!(build?.length>2))return null;
    const box=ps=>{const x=ps.map(p=>p.x),y=ps.map(p=>p.y);return {l:Math.min(...x),r:Math.max(...x),t:Math.min(...y),b:Math.max(...y)};};
    const h=box(plan.rooms.filter(Parcel.isBuilding).flatMap(r=>[{x:r.x,y:r.y},{x:r.x+r.w,y:r.y+r.d}])),b=box(build);
    const cx=Math.round((b.l+b.r-h.l-h.r)/2),cy=Math.round((b.t+b.b-h.t-h.b)/2);
    // Whole feet, nearest to the middle first.
    const steps=(lo,hi,c)=>{const a=[];for(let v=Math.ceil(lo);v<=hi;v++)a.push(v);return a.sort((p,q)=>Math.abs(p-c)-Math.abs(q-c));};
    const xs=steps(b.l-h.l,b.r-h.r,cx),ys=steps(b.t-h.t,b.b-h.b,cy);
    let best=null,near=Infinity;
    for(const x of xs){
      if((x-cx)**2>=near)break;
      for(const y of ys){
        const d=(x-cx)**2+(y-cy)**2;
        if(d>=near)break;
        const rooms=plan.rooms.map(r=>({...r,x:r.x+x,y:r.y+y}));
        if(rooms.every(r=>Parcel.fitsOutline(Parcel.isBuilding(r)?build:outline,r))){best=rooms;near=d;}
      }
    }
    return best&&{...plan,rooms:best};
  }
  function fit(plan){
    const s=cadState;
    if(studied(s)&&carries(s.service,plan.service)&&s.outline){
      const seated=seat(plan,s.envelope.poly,s.outline);
      if(seated)return seated;
    }
    const width=Math.max(...plan.rooms.map(r=>r.x+r.w)),depth=Math.max(...plan.rooms.map(r=>r.y+r.d));
    const minX=Math.min(...plan.rooms.map(r=>r.x)),minY=Math.min(...plan.rooms.map(r=>r.y));
    const p=Parcel.evaluate({...s,...plan,walls:[]},currentGuide(),false);
    if(p.move){for(const r of plan.rooms)if(p.move.wholePlan||Parcel.isBuilding(r)){r.x+=p.move.dx;r.y+=p.move.dy;}}
    else if(p.outside){
      // Try translations only. Keep dimensions intact even on a very small site.
      for(let y=0;y<=s.lotD-depth+minY;y++)for(let x=0;x<=s.lotW-width+minX;x++){
        const rooms=plan.rooms.map(r=>({...r,x:r.x+x-minX,y:r.y+y-minY}));
        if(!s.outline||rooms.every(r=>Parcel.fitsOutline(s.outline,r))){plan.rooms=rooms;return plan;}
      }
    }
    return plan;
  }
  // T29: an in-page yes/no box instead of window.confirm(). In-app browsers (Messenger, Facebook) and automated
  // browsers block confirm() or answer Cancel by themselves, so buttons that asked first did nothing at all.
  // Resolves true for the OK button or Enter, false for Cancel, Esc or the backdrop.
  function ask(text,ok,cancel){
    return new Promise(done=>{
      const d=document.createElement('dialog');d.id='ask-dialog';d.setAttribute('role','alertdialog');
      d.style.cssText='position:fixed;inset:0;margin:auto;height:fit-content;max-width:440px;width:calc(100% - 32px);border:0;border-radius:16px;padding:20px;background:#fff;color:#0f172a;box-shadow:0 20px 60px #0005;font:inherit;z-index:2147483000';
      const p=el(d,'p',text);p.id='ask-text';p.style.cssText='margin:0 0 16px;line-height:1.5;font-size:14.5px';d.setAttribute('aria-labelledby','ask-text');
      const row=el(d,'div');row.style.cssText='display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap';
      let answer=false;
      const no=button(row,cancel||L('Hủy','Cancel'),()=>d.close());no.id='ask-cancel';
      const yes=button(row,ok||L('Đồng ý','OK'),()=>{answer=true;d.close();},'primary');yes.id='ask-ok';
      const look=(b,main)=>b.style.cssText='min-height:44px;padding:10px 18px;border-radius:10px;font:inherit;font-weight:600;cursor:pointer;'+(main?'background:#0f172a;color:#fff;border:1px solid #0f172a':'background:#fff;color:#0f172a;border:1px solid #cbd5e1');
      look(no,false);look(yes,true);
      d.addEventListener('click',e=>{if(e.target===d)d.close();});
      d.addEventListener('close',()=>{d.remove();done(answer);});
      document.body.append(d);d.showModal();yes.focus();
    });
  }
  async function apply(key,plan){
    if(!await ask(L('Thay các phòng và xóa vách, cửa tự vẽ cùng lịch sử hoàn tác? Ranh đất, ghim và khu quy hoạch vẫn được giữ.','Replace rooms and clear custom partitions, doors and undo history? The lot boundary, pin and zone will stay.')))return false;
    if(modal.open)modal.close();
    const from=cadState.service,height=cadState.heightFt,live=studied(cadState);
    if(live&&!plan)plan=fit(templatePlan(key));
    loadCADTemplate(key,plan);
    if(!live||!carries(from,cadState.service))return true;
    // The lot did not change, so its buildable area stays. For another kind of project it is only a simulation.
    if(cadState.service==='adu')cadState.heightFt=height;
    cadState.envelope={...cadState.envelope,unconfirmed:cadState.envelope.unconfirmed||from!==cadState.service,key:envelopeKey(cadState)};
    syncCADControls();drawCAD();
    return true;
  }
  const compact=()=>({service:'adu',stories:1,roof:'gable',rooms:[
    {id:1,type:'living',name:L('Sinh hoạt','Living'),x:4,y:4,w:14,d:16},
    {id:2,type:'bath',name:L('Phòng tắm','Bath'),x:18,y:4,w:8,d:6},
    {id:3,type:'kitchen',name:L('Bếp','Kitchen'),x:18,y:10,w:8,d:10}
  ]});
  function library(){
    open(L('Thư viện mặt bằng','Plan library'));
    el(body,'p',L('So sánh trên ranh hiện tại. Mẫu có thể dịch vị trí nhưng giữ nguyên kích thước. Cần kiểm tra quy hoạch riêng.','Compare against the current boundary. Plans may shift without resizing. Check zoning separately.'));
    const filter=el(body,'label');
    const tick=el(filter,'input');tick.type='checkbox';tick.style.cssText='width:auto;display:inline;margin-right:6px';
    filter.append(L('Chỉ hiện mẫu nằm trong ranh đất','Only plans inside the lot'));
    const cards=el(body,'div',null,'cards');cards.style.marginTop='12px';
    const options=[...document.querySelectorAll('.tpl-btn')].map(b=>[b.dataset.tpl,b.textContent,fit(templatePlan(b.dataset.tpl))]);
    options.push(['studio',L('Studio nhỏ · 352 sf','Compact studio · 352 sf'),fit(compact())]);
    const entries=options.map(([key,title,plan])=>{
      const s={...cadState,...plan,walls:[],heightFt:null};
      const p=Parcel.evaluate(s,currentGuide(),false);
      const card=el(cards,'article');
      const canvas=el(card,'canvas');canvas.width=420;canvas.height=265;preview(canvas,s);
      el(card,'h3',title);
      const area=studied(cadState)&&carries(cadState.service,s.service)&&cadState.envelope.poly;
      const beyond=area?s.rooms.filter(r=>Parcel.isBuilding(r)&&!Parcel.fitsOutline(area,r)).length:0;
      const alert=p.outside?L('Vượt ranh đất','Outside lot'):beyond?L('Ngoài vùng xây','Outside the buildable area'):p.flagged.size?L('Chạm khoảng lùi mẫu','Crosses sample setback'):L('Nằm trong ranh đất','Inside lot boundary');
      el(card,'p',alert+' · '+s.stories+L(' tầng',s.stories===1?' floor':' floors'),p.flagged.size||beyond?'warn':'');
      button(card,L('Dùng mẫu này','Use this plan'),()=>apply(key,plan),'primary');
      return {card,p};
    });
    const empty=el(body,'p',L('Chưa có mẫu vừa khu đất.','No plans fit this lot.'));empty.hidden=true;
    tick.onchange=()=>{for(const {card,p} of entries)card.hidden=tick.checked&&p.outside>0;empty.hidden=entries.some(x=>!x.card.hidden);};
  }
  const centers={'Los Angeles':[34.0522,-118.2437],'San Diego':[32.7157,-117.1611],'San Francisco':[37.7749,-122.4194],Houston:[29.7604,-95.3698],Austin:[30.2672,-97.7431],Dallas:[32.7767,-96.797],Miami:[25.7617,-80.1918],Orlando:[28.5383,-81.3792],Seattle:[47.6062,-122.3321],Portland:[45.5152,-122.6784]};
  function km(a,b){
    const rad=Math.PI/180,h=Math.sin((b[0]-a[0])*rad/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2;
    return 12742*Math.asin(Math.sqrt(h));
  }
  // Only flags an old pin or zone that clearly belongs to another place. Never picks a zone.
  const nearCity=(site,city)=>!site||!centers[city]||km([site.lat,site.lng],centers[city])<=100;
  function openMap(){
    open(L('Vị trí dự án','Project location'));
    el(body,'p',L('Chọn điểm tham khảo hoặc nhập tọa độ. Không tự xác định ranh đất, địa chỉ hay mã quy hoạch.','Pick a reference point or enter coordinates. The pin does not determine parcel lines, addresses or zoning.'));
    const row=el(body,'div',null,'row');
    const input=(title,value,ph='')=>{
      const node=el(el(row,'label',title),'input');
      node.value=value??'';if(ph)node.placeholder=ph;return node;
    };
    const lat=input(L('Vĩ độ','Latitude'),cadState.site?.lat,'32.7157'),lng=input(L('Kinh độ','Longitude'),cadState.site?.lng,'-117.1611');
    const label=input(L('Tên dự án (tùy chọn)','Project label (optional)'),cadState.site?.label);
    label.maxLength=65;
    const get=()=>lat.value.trim()&&lng.value.trim()&&Math.abs(Number(lat.value))<=85&&Math.abs(Number(lng.value))<=180?
      {lat:Number(lat.value),lng:Number(lng.value),label:label.value.trim()}:null;
    const sum=lotSummary(cadState);
    const fmtArea=(v,empty)=>Number.isFinite(v)?Math.round(v).toLocaleString('en-US')+' ft²':empty;
    const summaryCard=el(body,'article',null,'map-lot-card');
    const grid=el(summaryCard,'div',null,'cad-parcel-metrics');
    for(const [k,v] of [
      ['APN',sum.apn||L('Chưa có','Not set')],
      ['Zoning',sum.zone||L('Chưa xác định','Not set')],
      [L('Diện tích đất','Lot area'),fmtArea(sum.lotArea,L('Chưa có','Not set'))],
      [L('Diện tích xây dựng','Buildable area'),fmtArea(sum.buildableArea,L('Chưa tính','Not calculated'))]
    ]){
      const item=el(grid,'div',null,'cad-pm-item');el(item,'span',k);el(item,'b',v);
    }
    const leg=el(summaryCard,'div',null,'cad-legend');
    for(const [cls,txt] of [
      ['sw-lot',L('Ranh đất thực tế','Actual lot boundary')],
      ['sw-build',L('Vùng có thể xây dựng','Buildable area')],
      ['sw-sb',L('Khoảng lùi','Setback')]
    ]){
      const sp=el(leg,'span',null,'cad-leg-item');el(sp,'i',null,cls);el(sp,'span',txt);
    }
    const mapWarn=sum.warning||(!sum.lotRing?L('Chưa nạp đa giác ranh đất WGS84 lên bản đồ (hiện chỉ vẽ trên Bản vẽ 2D). Tra địa chỉ hoặc dán GeoJSON trong "Tính vùng xây" để hiển thị ranh thực địa.','No WGS84 parcel polygon loaded on the map yet (currently drawn on the 2D sheet only). Look up an address or paste GeoJSON in "Buildable" to overlay on the map.'):'');
    if(mapWarn)el(summaryCard,'p','⚠ '+mapWarn,'warn');
    const frame=el(body,'iframe');frame.title=L('Bản đồ','Map');frame.hidden=true;
    const sendOverlay=()=>{
      if(frame.hidden||!frame.contentWindow)return;
      frame.contentWindow.postMessage({
        type:'beehive-overlay',lang:LANG,
        lotRing:sum.lotRing,envelopeRing:sum.envelopeRing,
        apn:sum.apn,zone:sum.zone,lotArea:sum.lotArea,buildableArea:sum.buildableArea,
        unconfirmed:sum.unconfirmed,warning:mapWarn
      },'*');
    };
    frame.addEventListener('load',sendOverlay);
    const actions=el(body,'div',null,'row'),notice=el(body,'small');
    notice.textContent=L('Bản đồ chỉ tải ảnh khu vực từ County San Diego hoặc USGS (thư viện qua unpkg); bản vẽ của bạn không bị gửi đi.','Map imagery loads from the County of San Diego or USGS (library via unpkg); your design never leaves your device.');
    const warn=()=>{notice.textContent=L('Nhập đủ vĩ độ và kinh độ hợp lệ hoặc chạm bản đồ.','Enter valid latitude and longitude or tap the map.');};
    const load=button(actions,L('Tải bản đồ','Load map'),()=>{
      const site=get(),ringPt=sum.lotRing?.[0]&&[sum.lotRing[0][1],sum.lotRing[0][0]];
      const center=site?[site.lat,site.lng]:ringPt||centers[cadState.zone]||centers['Los Angeles'];
      frame.hidden=false;frame.src='map.html?lang='+LANG+'&v='+Date.now()+'#'+center.join(',')+','+(site||ringPt?18:12);
      load.textContent=site?L('Đến tọa độ','Go to coordinates'):L('Về tâm thành phố','Reset map view');
    });
    const link=el(actions,'a','Google Maps ↗');link.target='_blank';link.rel='noopener';
    function update(){const site=get();link.hidden=!site;if(site)link.href='https://www.google.com/maps/search/?api=1&query='+site.lat+','+site.lng;}
    lat.oninput=lng.oninput=update;update();
    const receive=e=>{
      if(!modal.open||e.source!==frame.contentWindow)return;
      if(e.data?.type==='map-ready'){sendOverlay();return;}
      if(e.data?.type!=='pin')return;
      if(!Number.isFinite(e.data.lat)||!Number.isFinite(e.data.lng))return;
      lat.value=e.data.lat.toFixed(6);lng.value=e.data.lng.toFixed(6);update();
    };
    window.addEventListener('message',receive);
    disposeModal=()=>window.removeEventListener('message',receive);
    const save=site=>{cadState.site=site;modal.close();toolbar();drawCAD();};
    button(actions,L('Lưu điểm','Save pin'),async()=>{
      const pin=get();
      if(!pin)return warn();
      const {lat,lng}=pin;
      const plausible=(lat>=24&&lat<=50&&lng>=-125&&lng<=-66)||
        (lat>=51&&lat<=72&&(lng<=-129||lng>=172))||(lat>=18&&lat<=23&&lng>=-161&&lng<=-154);
      if(!plausible&&!await ask(L('Điểm này có vẻ ngoài 50 bang Mỹ. Chỉ lưu làm mốc tham khảo?','This point appears outside the 50 US states. Save as a reference only?')))return;
      const old=cadState.site,zone=cadState.zone;
      if(zone&&(!nearCity(pin,zone)||old&&km([old.lat,old.lng],[lat,lng])>.1)){
        if(!await ask(L('Vị trí này khác khu đất đang dùng quy hoạch '+zone+'. Lưu ghim và bỏ chọn khu quy hoạch cũ? Bản vẽ được giữ; hãy chọn lại khu và ZIP. Chọn Hủy để giữ nguyên.',
          'This location differs from the site using '+zone+' zoning. Save the pin and clear the old zone? Your drawing stays; choose the zone and ZIP again. Cancel to keep everything.')))return;
        Object.assign(cadState,{zone:'',heightFt:null,primaryFt:null});syncCADControls();
      }
      save(pin);
    },'primary');
    if(cadState.site)button(actions,L('Bỏ ghim','Remove pin'),()=>save(null));
  }
  return {ask,nearCity,compact,seat,envelopeKey,lotSummary,paintZones,open,el,button,apply,toolbar,reset,cancel,pointer,decorate,path,ground,partitions,preview,walls};
})();
