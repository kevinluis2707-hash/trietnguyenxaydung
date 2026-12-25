// All dimensions use feet. Canvas y grows downwards and maps to world z.
const Parcel = (() => {
  const edges = ['top','right','bottom','left'];
  const isBuilding = r => !['pool','pergola'].includes(r.type);
  // Floor 2 of a plan that has its own rooms upstairs (layout-engine.js). Null means the floors are only counted, not drawn.
  const upper = s => Number(s.stories)>1 && s.layout?.upper?.length ? s.layout.upper : null;
  const visibleWall = (s,w) => s.rooms.some(r=>r.id===w.room &&
    Math.max(w.ax,w.bx)<=r.w && Math.max(w.ay,w.by)<=r.d);
  const intersects = (a,b) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.d && a.y+a.d > b.y;
  const fits = (r,b) => r.x >= b.left && r.x+r.w <= b.right && r.y >= b.top && r.y+r.d <= b.bottom;
  const cross=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(p.x-a.x)*(b.y-a.y);
  const on=(a,b,p)=>Math.abs(cross(a,b,p))<1e-8 &&
    (p.x-a.x)*(p.x-b.x)<=1e-8 && (p.y-a.y)*(p.y-b.y)<=1e-8;
  function surface(poly){
    return Math.abs(poly.reduce((sum,a,i)=>{
      const b=poly[(i+1)%poly.length];
      return sum+a.x*b.y-a.y*b.x;
    },0))/2;
  }
  function simple(poly){
    const n=poly.length;
    if(n<3 || surface(poly)<1)return false;
    for(let i=0;i<n;i++){
      const a=poly[i],b=poly[(i+1)%n],c=poly[(i+2)%n];
      if((a.x===b.x&&a.y===b.y)||on(a,b,c)||on(b,c,a))return false;
      for(let j=i+2;j<n;j++){
        if(i===0 && j===n-1)continue;
        const u=poly[j],v=poly[(j+1)%n];
        if(on(a,b,u)||on(a,b,v)||on(u,v,a)||on(u,v,b)||
           (cross(a,b,u)*cross(a,b,v)<0 && cross(u,v,a)*cross(u,v,b)<0))return false;
      }
    }
    return true;
  }
  function contains(poly,p){
    let inside=false;
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length];
      if(on(a,b,p))return true;
      if((a.y>p.y)!==(b.y>p.y) && p.x<a.x+(b.x-a.x)*(p.y-a.y)/(b.y-a.y))inside=!inside;
    }
    return inside;
  }
  // Corner tests alone miss notches passing through the middle of a room.
  function fitsOutline(poly,r){
    const x=r.x,y=r.y,right=x+r.w,bottom=y+r.d;
    if(![{x,y},{x:right,y},{x,y:bottom},{x:right,y:bottom}].every(p=>contains(poly,p)))return false;
    return !poly.some((a,i)=>{
      const b=poly[(i+1)%poly.length];
      let near=0,far=1;
      for(const [start,delta,min,max] of [[a.x,b.x-a.x,x,right],[a.y,b.y-a.y,y,bottom]]){
        if(!delta){if(start<=min||start>=max)return false;continue;}
        const t=(min-start)/delta,u=(max-start)/delta;
        near=Math.max(near,Math.min(t,u));far=Math.min(far,Math.max(t,u));
      }
      return near+1e-9<far;
    });
  }

  // Translate the whole building, including the garage. Keep outdoor features fixed.
  // Each feature creates a forbidden y interval for each possible x translation.
  function closestMove(house,building,fixed,b,lot) {
    let x0=-Infinity,x1=Infinity,y0=-Infinity,y1=Infinity;
    for (const r of building) {
      const limit=house.includes(r)?b:lot;
      x0=Math.max(x0,Math.ceil(limit.left-r.x));
      x1=Math.min(x1,Math.floor(limit.right-r.x-r.w));
      y0=Math.max(y0,Math.ceil(limit.top-r.y));
      y1=Math.min(y1,Math.floor(limit.bottom-r.y-r.d));
    }
    let best=null;
    for(let dx=x0;dx<=x1;dx++){
      const candidates=new Set([Math.max(y0,Math.min(0,y1))]);
      const blocked=[];
      for(const r of building) for(const f of fixed){
        if(r.x+dx>=f.x+f.w || r.x+dx+r.w<=f.x) continue;
        const lo=f.y-r.y-r.d, hi=f.y+f.d-r.y;
        blocked.push([lo,hi]);
        candidates.add(Math.floor(lo));
        candidates.add(Math.ceil(hi));
      }
      for(const dy of candidates){
        if(dy<y0 || dy>y1 || blocked.some(([lo,hi])=>dy>lo && dy<hi))continue;
        if(!best || dx*dx+dy*dy < best.dx**2+best.dy**2)best={dx,dy};
      }
    }
    return best;
  }

  function evaluate(s,guide,overlap){
    const lot={left:0,top:0,right:s.lotW,bottom:s.lotD};
    const area=s.outline?surface(s.outline):s.lotW*s.lotD;
    const building=s.rooms.filter(isBuilding);
    const house=building.filter(r=>r.type!=='garage');
    const fixed=s.rooms.filter(r=>!isBuilding(r));
    const above=upper(s);
    const outside=[...s.rooms,...(above||[])].filter(r=>!fits(r,lot)||(s.outline && !fitsOutline(s.outline,r)));
    const flagged=new Set(outside);
    const front=edges.includes(s.frontEdge)?s.frontEdge:'bottom';
    const setbacks=s.service==='newbuild' && !s.outline && !s.corner && guide?.interiorHouseFt;
    const margins={};
    const bounds=setbacks?{...lot}:null;
    const checks=[];
    let move=null, attempted=false;
    function compare(key,value,min,max,topic,unit='ft²'){
      const state=value==null?'unknown':value<min?'low':value>max?'high':'within';
      checks.push({key,value:value??null,min:min??null,max:Number.isFinite(max)?max:null,topic,unit,state});
    }
    for(const [i,edge] of edges.entries()){
      const role=edge===front?'front':edges[(i+2)%4]===front?'rear':'side';
      const min=setbacks?setbacks[role]:null;
      const actual=house.length && !s.outline?Math.min(...house.map(r=>({
        left:r.x,top:r.y,right:s.lotW-r.x-r.w,bottom:s.lotD-r.y-r.d
      })[edge])):null;
      margins[edge]={role,actual,min};
      if(bounds)bounds[edge]+=min*(i===0||i===3?1:-1);
    }
    if(bounds){
      for(const r of [...house,...(above||[])])if(!fits(r,bounds))flagged.add(r);
      // Moving only floor 1 would leave floor 2 behind.
      if(!above && house.length && flagged.size && !overlap && !s.walls?.some(w=>visibleWall(s,w)) && fixed.every(r=>fits(r,lot))){
        attempted=true;
        move=closestMove(house,building,fixed,bounds,lot);
        if(!move && fixed.length){
          move=closestMove(house,s.rooms,[],bounds,lot);
          if(move)move.wholePlan=true;
        }
      }
    }
    const footprint=!overlap && house.length?building.reduce((a,r)=>a+r.w*r.d,0):null;
    const sum=rs=>rs.reduce((a,r)=>a+r.w*r.d,0);
    const floor=footprint===null?null:above?footprint+sum(above):footprint*s.stories;
    const aduArea=!overlap && house.length?above?sum(house)+sum(above):sum(house)*s.stories:null;
    const home=s.service==='newbuild' && guide?.singleHome;
    if(setbacks?.minLotSqFt)compare('lot',area,setbacks.minLotSqFt,Infinity,'Lot size');
    if(setbacks?.coverage)compare('coverage',footprint,0,area*setbacks.coverage,'Lot coverage');
    if(home?.height)compare('height',s.heightFt>0?s.heightFt:null,0,home.height,'Height','ft');
    if(home?.far)compare('floor',floor,0,area*home.far,'Floor area');
    const adu=s.service==='adu' && guide?.detachedADU;
    if(adu){
      if(adu.minLot)compare('lot',area,adu.minLot,Infinity,'Accessory dwellings');
      let max=adu.max;
      if(adu.lotShare)max=Math.min(max,area*adu.lotShare);
      if(adu.mainShare)max=s.primaryFt>0?Math.min(max,s.primaryFt*adu.mainShare):null;
      if(adu.threeBedrooms && s.rooms.filter(r=>r.type==='bedroom').length>=3)max=adu.threeBedrooms;
      if(adu.max && max!=null)compare('adu',aduArea,adu.min||0,max,'Accessory dwellings');
    }
    return {bounds,flagged,front,margins,move,attempted,checks,area,aduArea,footprint,floor,
      outside:outside.length,hasHouse:!!house.length,overlap,adu,home};
  }
  return {evaluate,upper,isBuilding,intersects,surface,simple,contains,fitsOutline,visibleWall};
})();
if(typeof module!=='undefined')module.exports=Parcel;
