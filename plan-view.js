// Demo viewport only. Geometry and project totals stay in the shared CAD model.
window.PlanView=(()=>{
  const $=id=>document.getElementById(id),box=$('cad-container'),canvas=$('cad-canvas');
  const bar=document.createElement('div');
  bar.id='plan-view';
  box.before(bar);
  const group=()=>Studio.el(bar,'div',null,'pv-group');
  const fit=group(),levels=group();
  let house=true,upper=false,last,source;
  function action(parent,id,fn){
    const b=Studio.button(parent,'',()=>{fn();drawCAD();});
    b.id='pv-'+id;
    return b;
  }
  const home=action(fit,'house',()=>{house=true;});
  const lot=action(fit,'lot',()=>{house=false;});
  let furnished=false;
  const furniture=action(fit,'furniture',()=>{
    furnished=!furnished;
    if(furnished){Studio.cancel();house=true;}
  });
  const selected=new WeakMap();
  function editingRooms(){
    if(source!==cadState.rooms || !upper)return cadState.rooms;
    return Parcel.upper(cadState) || [];
  }
  function switchLevel(next){
    if(next===upper)return;
    cadState.dragMode=null;
    if(next)Studio.cancel();
    selected.set(editingRooms(),cadState.selId);
    upper=next;
    const rooms=editingRooms();
    cadState.selId=rooms.find(r=>r.id===selected.get(rooms))?.id ?? null;
    syncCADControls();
  }
  const first=action(levels,'first',()=>switchLevel(false));
  const second=action(levels,'second',()=>switchLevel(true));
  const note=Studio.el(bar,'span',null,'pv-note');
  note.setAttribute('role','status');
  function mark(b,label,on){
    if(b.textContent!==label)b.textContent=label;
    b.setAttribute('aria-pressed',String(on));
  }
  function frame(w,h){
    if(source!==cadState.rooms){
      source=cadState.rooms;
      upper=false;
      last=null;
    }
    if(cadState.dragMode && last)return last;
    levels.hidden=Number(cadState.stories)<2;
    if(levels.hidden && upper)switchLevel(false);
    // LayoutSync matches the displayed floor by array identity to draw doors and stairs.
    const real=upper && LayoutEngine.floors(cadState)?.[1];
    const rooms=upper?(real?.rooms ?? source.filter(r=>ROOM_COLORS[r.type].cond)):source;
    const focus=house && rooms.length>0 && $('draw-instructions').hidden;
    mark(home,L('Căn nhà','House'),!!focus);
    mark(lot,L('Toàn lô','Full lot'),!focus);
    mark(furniture,L('Nội thất','Furniture'),furnished);
    mark(first,L('Tầng 1','Floor 1'),!upper);
    mark(second,L('Tầng 2','Floor 2'),upper);
    const msg=real
      ? real.areas.living.toLocaleString('en-US')+L(' ft² · Chọn phòng để sửa',' ft² · Select a room to edit')
      : upper?L('Xem thử theo phòng ở tầng 1. Chưa có mặt bằng riêng.','Preview based on first-floor living spaces. No separate plan yet.'):'';
    if(note.textContent!==msg)note.textContent=msg;
    const readOnly=upper && !real;
    box.classList.toggle('pv-preview',readOnly);
    const current=editingRooms().find(r=>r.id===cadState.selId);
    const stair=cadState.layout && current?.type==='stair';
    $('cad-sel-box').inert=!current;
    $('cad-del-rm').disabled=!current || !!stair || (!!cadState.layout && rooms.length===1);
    $('cad-dup-rm').disabled=!current || !!stair;
    for(const b of document.querySelectorAll('.add-rm')){
      b.disabled=readOnly || (upper && !ROOM_COLORS[b.dataset.type].cond);
    }
    let x=0,y=0,right=cadState.lotW,bottom=cadState.lotD;
    if(focus){
      x=Math.min(...rooms.map(r=>r.x));
      y=Math.min(...rooms.map(r=>r.y));
      right=Math.max(...rooms.map(r=>r.x+r.w));
      bottom=Math.max(...rooms.map(r=>r.y+r.d));
    }
    const pad=focus?24:cadState.outline?32:50;
    const height=h-(innerWidth>=1280 && !upper?42:0);
    const scale=Math.max(.01,Math.min((w-2*pad)/(right-x),(height-2*pad)/(bottom-y)));
    last={scale,x:(w-(right+x)*scale)/2,y:(height-(bottom+y)*scale)/2,rooms,upper,readOnly,house:focus,furnished};
    return last;
  }
  // Paint after MEP so utility lines cannot run through text.
  function labels(ctx,v,night){
    if(v.furnished)return;
    const used=[];
    ctx.save();
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    for(const r of v.rooms){
      const w=r.w*v.scale,h=r.d*v.scale,limit=w-10;
      if(limit<10 || h<19)continue;
      let x=v.x+(r.x+r.w/2)*v.scale,y=v.y+(r.y+r.d/2)*v.scale;
      const size=w>=115 && h>=55?13:11;
      const title='700 '+size+'px Inter, sans-serif';
      const small='600 10px Inter, sans-serif';
      const width=t=>ctx.measureText(t).width;
      ctx.font=title;
      const full=String(tr(r.name)).trim().slice(0,80);
      let name=full;
      if(width(name)>limit){
        while(name && width(name+'…')>limit)name=name.slice(0,-1);
        name=name.length>=3?name+'…':String(r.id);
      }
      if(!name || width(name)>limit)continue;
      const nameWidth=width(name);
      ctx.font=small;
      const dim=h>=41 && [r.w+' × '+r.d+' ft · '+r.w*r.d+' ft²',r.w+'×'+r.d+' ft',r.w+'×'+r.d].find(t=>width(t)<=limit);
      const a=Math.ceil(Math.max(nameWidth,dim?width(dim):0)/2)+3,b=dim?16:9;
      const pieces=v.items?.filter(i=>i.room===r.id);
      if(pieces?.length){
        const pos=LayoutSync.spot(r,pieces,2*a/v.scale,2*b/v.scale);
        x=v.x+pos.x*v.scale;y=v.y+pos.y*v.scale;
      }
      if(used.some(p=>Math.abs(x-p.x)<p.a+a+2 && Math.abs(y-p.y)<p.b+b+2))continue;
      used.push({x,y,a,b});
      ctx.fillStyle=night?'#111c33':'#ffffff';
      ctx.beginPath();ctx.roundRect(x-a,y-b,2*a,2*b,4);ctx.fill();
      ctx.fillStyle=night?'#f8fafc':'#10213b';
      ctx.font=title;
      ctx.fillText(name,x,y-(dim?6:0));
      if(dim){
        ctx.font=small;
        ctx.fillStyle=night?'#cbd5e1':'#475569';
        ctx.fillText(dim,x,y+8);
      }
    }
    ctx.restore();
  }
  // Site geometry and custom wall tools still belong to the ground floor.
  $('ws-2d-editor').addEventListener('click',e=>{
    if(upper && e.target.closest('#tool-shape,#tool-wall,#tool-door,#tool-undo')){
      switchLevel(false);
      drawCAD();
    }
  },true);
  const refresh=()=>{
    if(box.clientWidth && box.clientHeight && !cadState.dragMode)drawCAD();
  };
  new ResizeObserver(refresh).observe(box);
  // A fresh tab can open the furnished ADU without walking through the questionnaire.
  if(new URLSearchParams(location.search).get('view')==='furniture'){
    furnished=true;
    $('studio-dialog').close();
    ws3Step=1;
    switchWorkspace(3);
    loadCADTemplate('adu');
    requestAnimationFrame(refresh);
  }
  canvas.addEventListener('pointerdown',()=>{
    window.addEventListener('pointerup',refresh,{once:true});
  });
  return {frame,labels,editingRooms,preview:()=>upper && !Parcel.upper(cadState)};
})();
