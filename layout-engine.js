// Draws a real floor plan for each story from the customer's needs. Pure calculation, no page access. Units are feet.
//
// Shape: a hall runs from the front door to the back with a column of rooms on each side, so every room is one door
// from the hall (or from the room that owns it, like an ensuite). The stair takes the same spot on both floors.
// Small one-floor homes use a shorter hall behind the living room and kitchen, see compact().
// Nothing is copied from floor 1 to floor 2 and the lot is never changed. When no plan fits, design() says why.
//
// Data (cadState):
//   rooms          floor 1, the same list the 2D sheet edits: {id,type,name,x,y,w,d}. y grows toward the street.
//   layout.upper   floor 2, same room shape, ids from 101.
//   layout.links   {1:[...],2:[...]}: {a,b,kind} room ids that open into each other; b is 'out' for an outside door.
// Read it through floors(cadState): [{level,rooms,doors,areas,bounds}], or null for a plan without real floors.
// Doors and furniture are worked out from the rooms each time and never saved, so edits by the person are never overwritten.
const LayoutEngine=(()=>{
  const P=typeof Parcel!=='undefined'?Parcel:require('./parcel.js');
  const HALL=4,DOOR=3;
  const LIVED=new Set(['living','kitchen','dining','bedroom','bath','hall','stair','closet']);
  const area=rs=>rs.reduce((s,r)=>s+r.w*r.d,0);

  // Smallest, preferred and largest length of a room in a column of width w. Null when the column is too narrow.
  const sizes={bed:[10,10,110,165,240],primary:[11,11,150,220,320],living:[11,12,170,280,460],kitchen:[9,9,90,170,280],
    dining:[9,9,90,150,280],study:[8,8,80,130,300],loft:[8,8,80,150,300]};
  const strip=(w,item)=>{
    const [inner,outer]=item.slice(2).split('|');
    // The hall side holds the shared room, the outside wall the one entered from the next room.
    const hw=inner==='half'?Math.min(6,w-4):outer==='ensuite'?Math.min(9,Math.ceil(w/2)):Math.min(9,w-4);
    return {inner,outer,hw,ow:w-hw};
  };
  function range(item,w){
    if(item.startsWith('garage'))return w>=12?[+item.slice(7),+item.slice(7),+item.slice(7)]:null;
    if(item==='stair')return w>=11?[8,8,8]:null;
    if(item.startsWith('S:')){
      const {inner,outer,hw,ow}=strip(w,item);
      if(hw<5||ow<(outer==='ensuite'?5:4))return null;
      const need=Math.max(inner==='bath'?Math.ceil(40/hw):5,outer==='ensuite'?Math.ceil(40/ow):5,inner==='half'?5:6);
      return need>10?null:[need,Math.max(need,8),10];
    }
    const [minW,minL,least,best,most]=sizes[item];
    if(w<minW)return null;
    let lo=Math.max(minL,Math.ceil(least/w)),hi=Math.max(lo,Math.floor(most/w));
    // T28: no room longer than ASPECT times its width (a hall-like bedroom is no use). Infinity = the old soft rule only.
    if(ASPECT<Infinity){lo=Math.max(lo,Math.ceil(w/ASPECT));hi=Math.min(hi,Math.floor(w*ASPECT));if(lo>hi)return null;}
    return [lo,Math.min(hi,Math.max(lo,Math.round(best/w))),hi];
  }
  // Whole-foot lengths that fill the column exactly, as near to the preferred sizes as possible.
  let memo=new Map(),ASPECT=Infinity;
  function pack(w,total,items){
    const key=ASPECT+'/'+w+'/'+total+'/'+items.join();
    if(memo.has(key))return memo.get(key);
    const done=v=>{memo.set(key,v);return v;};
    if(!items.length)return done(total===0?{lens:[],cost:0}:null);
    const r=items.map(i=>range(i,w));
    if(r.includes(null)||r.reduce((s,x)=>s+x[0],0)>total||r.reduce((s,x)=>s+x[2],0)<total)return done(null);
    const lens=r.map(x=>x[1]);
    for(let diff=total-lens.reduce((a,b)=>a+b,0);diff;diff-=Math.sign(diff)){
      const s=Math.sign(diff);let pick=-1,low=Infinity;
      r.forEach((x,i)=>{
        const next=lens[i]+s;if(next<x[0]||next>x[2])return;
        const strain=Math.abs(next-x[1])/x[1];if(strain<low){low=strain;pick=i;}
      });
      lens[pick]+=s;
    }
    let cost=0;
    items.forEach((item,i)=>{
      cost+=((lens[i]-r[i][1])/r[i][1])**2;
      if(sizes[item]){const k=Math.max(w,lens[i])/Math.min(w,lens[i]);if(k>1.7)cost+=(k-1.7)*.6;}
      if(item==='study'||item==='loft')cost+=.5;
    });
    return done({lens,cost});
  }

  // Bath strips: the first has the shared bath, later ones a linen closet, each with an ensuite while there are any left.
  function strips(full,half){
    const out=[];
    if(half)out.push('S:half|laundry');
    if(full)out.push('S:bath|'+(full>1?'ensuite':'closet'));
    for(let i=2;i<full;i++)out.push('S:linen|ensuite');
    return out;
  }
  // Every way to share bedrooms and bath strips over the free stretches of the columns.
  function spread(beds,baths,n){
    const groups=[],left=['primary',...Array(Math.max(0,beds-1)).fill('bed')].slice(0,beds);
    for(const s of baths)groups.push(s.endsWith('ensuite')&&left.length?[left.shift(),s]:s.endsWith('closet')&&left.length?[left.shift(),s]:[s]);
    for(const b of left)groups.push([b]);
    let all=[Array.from({length:n},()=>[])];
    for(const g of groups){
      const next=new Map();
      for(const a of all)for(let i=0;i<n;i++)for(const order of g.length>1?[g,[...g].reverse()]:[g]){
        const b=a.map((x,j)=>j===i?[...x,...order]:x);next.set(JSON.stringify(b),b);
      }
      all=[...next.values()];
    }
    return all;
  }
  // Fill each stretch, adding one flexible room to a stretch when that is needed to use its length.
  function fill(stretches,parts,extra){
    let cost=0;const out=[];
    for(let i=0;i<stretches.length;i++){
      const [w,len,before=[],after=[]]=stretches[i];
      let best=null;
      for(const more of [[],[extra]]){
        const items=[...before,...parts[i],...more,...after],p=pack(w,len,items);
        if(p&&(!best||p.cost<best.cost))best={items,...p};
      }
      if(!best)return null;
      cost+=best.cost;out.push(best);
    }
    return {cost,out};
  }

  function floorOne(o){
    const {A,B,D,g,down,half,full}=o,bath=strips(full,half),front=g?['garage:'+g]:['living'];
    let best=null;
    const lefts=[[...front,...bath,'kitchen'],[...front,...bath,'study','kitchen']],rights=g?[['living','stair','dining'],['living','stair','study','dining']]:[['study','stair','dining'],['stair','dining'],['stair','study','dining']];
    if(down){lefts.splice(0,2,[...front,...bath,'kitchen'],[...front,...bath,...Array(down).fill('bed'),'kitchen']);rights.push([g?'living':'study','stair',...Array(down).fill('bed'),'dining']);if(!g)rights.push(['bed','stair',...Array(down-1).fill('bed'),'dining']);}
    const beds=a=>a.filter(i=>i==='bed').length;
    for(const l of lefts)for(const r of rights){
      if(beds(l)+beds(r)!==down)continue;
      const a=pack(A,D,l),b=a&&pack(B,D,r);
      if(b&&(!best||a.cost+b.cost<best.cost))best={cost:a.cost+b.cost,left:{items:l,lens:a.lens},right:{items:r,lens:b.lens}};
    }
    if(best){const i=best.right.items.indexOf('stair');best.stair=best.right.lens.slice(0,i).reduce((x,y)=>x+y,0);}
    return best;
  }
  const upMemo=new Map();
  function floorTwo(A,B,D2,s,beds,baths){
    const key=[ASPECT,A,B,D2,s,beds,baths].join('/');
    if(upMemo.has(key))return upMemo.get(key);
    let best=null;
    if(s+8<=D2)for(const parts of spread(beds,strips(baths,0),3)){
      const f=fill([[A,D2],[B,s],[B,D2-s-8]],parts,'loft');
      if(f&&(!best||f.cost<best.cost))best={cost:f.cost,left:f.out[0],right:{items:[...f.out[1].items,'stair',...f.out[2].items],lens:[...f.out[1].lens,8,...f.out[2].lens]}};
    }
    upMemo.set(key,best);return best;
  }
  function single(o){
    const {A,B,D,g,beds,full,half}=o;let best=null;
    const before=g?[['garage:'+g],['living','dining','kitchen']]:[['living'],['kitchen','dining']];
    for(const parts of spread(beds,strips(full,half),2)){
      const f=fill([[A,D,before[0]],[B,D,before[1]]],parts,'study');
      if(f&&(!best||f.cost<best.cost))best={cost:f.cost,left:f.out[0],right:f.out[1]};
    }
    return best;
  }

  const NAMES={living:'Phòng khách',kitchen:'Bếp',dining:'Phòng ăn',study:'Phòng làm việc',loft:'Phòng sinh hoạt',stair:'Cầu thang',hall:'Hành lang',
    bath:'Phòng tắm',half:'WC',ensuite:'Phòng tắm riêng',closet:'Tủ đồ',linen:'Tủ đồ',laundry:'Phòng giặt',store:'Kho'};
  // Flexible rooms on one floor get different names.
  const SPARE=['Phòng sinh hoạt','Phòng làm việc','Phòng đa năng'];
  const TYPES={study:'living',loft:'living',bed:'bedroom',primary:'bedroom',half:'bath',ensuite:'bath',linen:'closet',laundry:'closet',store:'closet'};
  // Column lists to rooms with positions. v is the distance from the front wall.
  function build(level,f,A,B,D,firstId,count){
    const rooms=[],links=[],W=A+HALL+B;
    let id=firstId,spare=level===2?0:1;
    const add=(kind,x,v,w,d,name)=>{const r={id:id++,type:TYPES[kind]||kind,name:name||NAMES[kind],x,y:D-v-d,w,d};if(kind==='half')r.half=true;rooms.push(r);return Object.assign(Object.create({kind,v}),r,{ref:r});};
    let hallEnd=D;
    if(level===1&&f.right.items.at(-1)==='dining'&&f.left.items.at(-1)==='kitchen'){
      // The dining room takes the back of the hall when everything on the other side still reaches the hall or the kitchen.
      const start=D-f.right.lens.at(-1),kitchen=D-f.left.lens.at(-1);
      if(kitchen<=start+4&&kitchen>=DOOR&&D-Math.max(kitchen,start)>=5&&(kitchen<=start||start-(kitchen-f.left.lens.at(-2))>=DOOR+.5))hallEnd=start;
    }
    const hall=add('hall',A,0,HALL,hallEnd);
    const sides=[];
    for(const [side,w,x0] of [['left',A,0],['right',B,A+HALL]]){
      let v=0;const col=[];
      f[side].items.forEach((item,i)=>{
        const len=f[side].lens[i],split=(inner,outer,hw)=>{
          const ix=side==='left'?A-hw:x0,ox=side==='left'?0:x0+hw;
          const a=add(inner,ix,v,hw,len),b=add(outer,ox,v,w-hw,len);
          col.push({main:a,outer:b,outerKind:outer});
        };
        if(item==='stair'&&w>14)split('stair','store',Math.max(11,Math.min(12,w-4)));
        else if(item.startsWith('S:')){const s=strip(w,item);split(s.inner,s.outer,s.hw);}
        else{
          const kind=item.split(':')[0],wide=item==='dining'&&hallEnd<D;
          const name=kind==='primary'?'Phòng ngủ chính':kind==='bed'?(count.bed++,count.bed===1&&!count.primary?'Phòng ngủ':'Phòng ngủ '+(count.bed+(count.primary?1:0))):
            kind==='garage'?(w>=30?'Gara 3 xe':w>=20?'Gara 2 xe':'Gara'):kind==='loft'||kind==='study'?SPARE[spare++%3]:undefined;
          col.push({main:add(kind,wide?A:x0,v,wide?w+HALL:w,len,name)});
        }
        v+=len;
      });
      sides.push(col);
    }
    const open=new Set(['living','dining','kitchen','stair']);
    for(const col of sides)col.forEach((c,i)=>{
      if(shared(hall,c.main)>=DOOR)links.push({a:hall.id,b:c.main.id,kind:open.has(c.main.type)&&c.main.kind!=='study'?'open':'door'});
      if(!c.outer)return;
      const near=[col[i-1],col[i+1]].filter(n=>n&&!n.outer).map(n=>n.main);
      const rank=r=>c.outerKind==='ensuite'?(r.kind==='primary'?0:r.kind==='bed'?1:9):c.outerKind==='laundry'?(r.kind==='kitchen'?0:r.kind==='garage'?1:r.type==='bedroom'?9:2):
        c.outerKind==='closet'?(r.type==='bedroom'?0:2):r.type==='garage'?3:1;
      // An ensuite taken by one bedroom is not offered to a second one.
      const owner=near.filter(r=>rank(r)<9).sort((a,b)=>rank(a)-rank(b))[0];
      if(c.outerKind==='closet'&&owner?.type==='garage')c.outer.ref.name=NAMES.store;
      if(owner)links.push({a:owner.id,b:c.outer.id,kind:'door'});else links.push({a:c.main.id,b:c.outer.id,kind:c.main.type==='bath'?'blocked':'door'});
    });
    const all=sides.flat().map(c=>c.main),pub=all.filter(r=>['kitchen','dining','living'].includes(r.kind));
    for(let i=0;i<pub.length;i++)for(let j=i+1;j<pub.length;j++)if(shared(pub[i],pub[j])>=4)links.push({a:pub[i].id,b:pub[j].id,kind:'open'});
    if(level===1){
      links.push({a:hall.id,b:'out',kind:'entry',side:'bottom'});
      const garage=all.find(r=>r.type==='garage');if(garage)links.push({a:garage.id,b:'out',kind:'garage',side:'bottom'});
      const rear=hallEnd<D?all.find(r=>r.type==='dining'):hall;links.push({a:rear.id,b:'out',kind:'door',side:'top'});
    }
    return {rooms,links:links.filter(l=>l.kind!=='blocked'),blocked:links.some(l=>l.kind==='blocked'),W};
  }

  // Length of wall two rooms share.
  function edge(a,b){
    const e=.01,x0=Math.max(a.x,b.x),x1=Math.min(a.x+a.w,b.x+b.w),y0=Math.max(a.y,b.y),y1=Math.min(a.y+a.d,b.y+b.d);
    if(Math.abs(a.x+a.w-b.x)<e||Math.abs(b.x+b.w-a.x)<e)return y1>y0?{axis:'v',x:Math.abs(a.x+a.w-b.x)<e?b.x:a.x,y:(y0+y1)/2,len:y1-y0}:null;
    if(Math.abs(a.y+a.d-b.y)<e||Math.abs(b.y+b.d-a.y)<e)return x1>x0?{axis:'h',x:(x0+x1)/2,y:Math.abs(a.y+a.d-b.y)<e?b.y:a.y,len:x1-x0}:null;
    return null;
  }
  const shared=(a,b)=>edge(a,b)?.len||0;
  // ---- Doors
  // People walk through shared rooms only. A bedroom leads to its own bath or closet, a garage to its store.
  const COMMON=['hall','living','dining','kitchen'],FROM=[...COMMON,'stair','bedroom','garage','bath'],SIDES=['bottom','left','right','top'];
  const leads=(a,b,level)=>COMMON.includes(a.type)||level===2&&a.type==='stair'||a.type==='bedroom'&&['bath','closet'].includes(b.type)||['garage','bath'].includes(a.type)&&b.type==='closet';
  // The end of the stair where people step on and off. The steps fill the rest.
  const landing=r=>r.w>=r.d?{axis:'v',line:r.x,from:r.x,to:r.x+r.w*.28}:{axis:'h',line:r.y,from:r.y,to:r.y+r.d*.28};
  // Longest part of a wall that no other room covers.
  function clear(axis,from,to,probes,others){
    let parts=[[from,to]];
    for(const c of others){
      const [n,m,s,t]=axis==='v'?[c.x,c.x+c.w,c.y,c.y+c.d]:[c.y,c.y+c.d,c.x,c.x+c.w];
      if(probes.some(p=>p>n+.01&&p<m-.01))parts=parts.flatMap(([p,q])=>t<=p||s>=q?[[p,q]]:[[p,s],[t,q]].filter(([i,j])=>j-i>.01));
    }
    return parts.sort((a,b)=>b[1]-b[0]-a[1]+a[0])[0]||[0,0];
  }
  function between(a,b,kind,built){
    const e=edge(a,b);if(!e)return null;
    const v=e.axis==='v',mid=v?e.y:e.x,line=v?e.x:e.y;let from=mid-e.len/2,to=mid+e.len/2;
    for(const r of [a,b])if(r.type==='stair'){
      const l=landing(r);
      if(l.axis===e.axis){if(Math.abs(line-l.line)>.01)return null;}else{from=Math.max(from,l.from);to=Math.min(to,l.to);}
    }
    if(to>from)[from,to]=clear(e.axis,from,to,[line],built.filter(r=>r!==a&&r!==b));
    const len=to-from;let c=(from+to)/2;
    if(len<2.5)return null;
    // In a small bath a 2.5 ft door in the corner leaves whole walls for the fixtures.
    const small=kind==='door'&&(slides(a)||slides(b)),wide=small?2.5:DOOR;
    if(small&&len>3)c=from+1.5;
    return {axis:e.axis,x:v?line:c,y:v?c:line,w:kind==='open'?Math.min(len,Math.max(DOOR,Math.min(8,len-1))):Math.min(wide,len-.4),kind,rooms:[a.id,b.id]};
  }
  function outside(a,side,kind,built){
    const v=side==='left'||side==='right',line=side==='left'?a.x:side==='right'?a.x+a.w:side==='top'?a.y:a.y+a.d,out=side==='left'||side==='top'?-.5:.5;
    const [from,to]=clear(v?'v':'h',v?a.y:a.x,v?a.y+a.d:a.x+a.w,[line,line+out],built.filter(r=>r!==a)),len=to-from,c=(from+to)/2;
    if(len<(kind==='garage'?11:DOOR))return null;
    // T27: a 3-car garage (wall 30 ft or more) gets a 16 ft and a 9 ft door, as is usual for three cars.
    if(kind==='garage'&&len>=30){const p=from+1.5+8,q=to-1.5-4.5;return [{axis:v?'v':'h',x:v?line:p,y:v?p:line,w:16,kind,rooms:[a.id,'out']},{axis:v?'v':'h',x:v?line:q,y:v?q:line,w:9,kind,rooms:[a.id,'out']}];}
    return {axis:v?'v':'h',x:v?line:c,y:v?c:line,w:kind==='garage'?Math.min(16,len-3):DOOR,kind,rooms:[a.id,'out']};
  }
  // Doors for the rooms as they stand now. Planned doors stay while their wall is there. A room left without a way in gets a
  // new door from the best room beside it. reached: rooms one can walk to from the front door, on floor 2 from the stair.
  function resolve(rooms,links=[],level=1){
    const built=rooms.filter(P.isBuilding),by=id=>built.find(r=>r.id===id),inner=[],outer=[];
    for(const l of links||[]){
      const a=by(l.a),b=by(l.b),d=!a?null:l.b==='out'?(l.kind==='entry'?null:outside(a,l.side,l.kind,built)):b&&between(a,b,l.kind,built);
      if(d)(l.b==='out'?outer:inner).push(...[d].flat());
    }
    for(const g of built)if(g.type==='garage'&&!outer.some(d=>d.kind==='garage'&&d.rooms[0]===g.id))for(const side of SIDES){const d=outside(g,side,'garage',built);if(d){outer.push(...[d].flat());break;}}
    const walk=root=>{
      const doors=[...inner],seen=new Set([root.id]);
      const follow=()=>{for(let grown=true;grown;){grown=false;for(const {rooms:[i,j]} of doors)for(const [p,q] of [[i,j],[j,i]])if(seen.has(p)&&!seen.has(q)&&leads(by(p),by(q),level)){seen.add(q);grown=true;}}};
      const extend=()=>{for(;;){
        follow();let best=null;
        for(const b of built)if(!seen.has(b.id))for(const a of built)if(seen.has(a.id)&&leads(a,b,level)){
          const d=between(a,b,b.type==='stair'||COMMON.includes(a.type)&&COMMON.includes(b.type)?'open':'door',built);
          // Shared rooms first: the next room may need them on its way.
          if(d){const cost=(COMMON.includes(b.type)?0:100)+FROM.indexOf(a.type)*10-d.w;if(!best||cost<best.cost)best={cost,d,id:b.id};}
        }
        if(!best)return;
        doors.push(best.d);seen.add(best.id);
      }};
      extend();
      for(const d of outer)if(d.kind==='garage')seen.add(d.rooms[0]);
      extend();
      return {doors,reached:seen};
    };
    if(level===2){const stair=built.find(r=>r.type==='stair');return stair?walk(stair):{doors:inner,reached:new Set()};}
    // The planned front door stays unless another place reaches more rooms.
    const plan=(links||[]).find(l=>l.kind==='entry'),spots=[];
    if(plan&&by(plan.a))for(const side of [plan.side,...SIDES])spots.push([by(plan.a),side]);
    for(const side of SIDES)for(const type of COMMON)for(const r of built)if(r.type===type)spots.push([r,side]);
    let best=null;const tried=new Set();
    for(const [r,side] of spots){
      if(tried.has(r.id))continue;
      const d=outside(r,side,'entry',built);if(!d)continue;
      tried.add(r.id);const way=walk(r);
      if(!best||way.reached.size>best.reached.size)best={...way,doors:[...way.doors,d]};
      if(best.reached.size===built.length)break;
    }
    return best?{doors:[...best.doors,...outer],reached:best.reached}:{doors:[...inner,...outer],reached:new Set()};
  }
  const doors=(rooms,links,level)=>resolve(rooms,links,level).doors;
  const areas=rooms=>{
    const living=area(rooms.filter(r=>LIVED.has(r.type))),garage=area(rooms.filter(r=>r.type==='garage'));
    return {living,garage,gross:living+garage};
  };
  const box=rs=>{const x=Math.min(...rs.map(r=>r.x)),y=Math.min(...rs.map(r=>r.y));return {x,y,w:Math.max(...rs.map(r=>r.x+r.w))-x,d:Math.max(...rs.map(r=>r.y+r.d))-y};};
  // The real floors of a drawing, or null when it has none (a sample plan). rooms are the live lists, not copies.
  function floors(s){
    if(!s?.layout||!s.rooms?.length)return null;
    const list=[[1,s.rooms]];
    if(Number(s.stories)>1){const up=P.upper(s);if(!up)return null;list.push([2,up]);}
    return list.map(([level,rooms])=>({level,rooms,doors:doors(rooms,s.layout.links?.[level],level),areas:areas(rooms),bounds:box(rooms.filter(r=>P.isBuilding(r)&&!r.detached).length?rooms.filter(r=>P.isBuilding(r)&&!r.detached):rooms)}));
  }
  // What is wrong with the floors as they stand, also after the person has edited them.
  function check(s,build){
    const fs=floors(s),out=[];
    if(!fs)return out;
    for(const f of fs){
      const built=f.rooms.filter(P.isBuilding);
      built.forEach((a,i)=>built.slice(i+1).forEach(b=>{if(P.intersects(a,b))out.push({code:'overlap',level:f.level,rooms:[a.id,b.id]});}));
      if(build)for(const r of built)if(!P.fitsOutline(build,r))out.push({code:'outside',level:f.level,rooms:[r.id]});
      const {reached}=resolve(f.rooms,s.layout.links?.[f.level],f.level);
      for(const r of built)if(!reached.has(r.id))out.push({code:'no-access',level:f.level,rooms:[r.id]});
    }
    if(fs[1]){
      const [a,b]=fs.map(f=>f.rooms.find(r=>r.type==='stair'));
      if(!a||!b||['x','y','w','d'].some(k=>a[k]!==b[k]))out.push({code:'stair',level:2,rooms:[a?.id,b?.id].filter(Boolean)});
      const ground=fs[0].rooms.filter(P.isBuilding);
      for(const r of fs[1].rooms)if(Math.abs(ground.reduce((t,g)=>t+Math.max(0,Math.min(r.x+r.w,g.x+g.w)-Math.max(r.x,g.x))*Math.max(0,Math.min(r.y+r.d,g.y+g.d)-Math.max(r.y,g.y)),0)-r.w*r.d)>1)
        out.push({code:'unsupported',level:2,rooms:[r.id]});
    }
    return out;
  }

  // ---- Furniture. Real sizes, worked out in half feet inside the walls: [along the wall, depth].
  const SETS={bed:[[13,14],[10,14],[9,13],[7,13]],wardrobe:[[12,4],[10,4],[8,4],[6,4]],sofa:[[14,6],[10,6]],coffee:[[8,4],[6,3]],tv:[[10,3],[7,3]],
    run:[[28,5],[24,5],[20,5],[17,5]],fridge:[[6,5]],stove:[[5,5]],sink:[[6,5]],dining:[[12,14],[8,13],[8,9]],desk:[[10,5],[8,4]],books:[[8,2],[6,2]],
    toilet:[[5,5]],vanity:[[10,4],[8,4],[6,4],[4,3]],tub:[[10,5],[9,5],[7,6],[6,6]],shelf:[[16,3],[12,3],[8,3],[6,3]],washer:[[10,5],[5,5]],car:[[13,31]]};
  // Small baths and closets get a sliding door, so no door leaf swings over the fixtures.
  const slides=r=>['bath','closet'].includes(r.type)&&Math.min(r.w,r.d)<=9;
  const hit=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.d&&b.y<a.y+a.d,BACK={s:'n',n:'s',e:'w',w:'e'};
  let kept=new Map();
  // Places the furniture of one room. A piece needs free floor in front of it and never stands in a doorway, and every door
  // and every piece must stay within reach on foot. What does not fit is left out and listed.
  function arrange(q){
    // Starting on another wall sometimes makes room for everything.
    let best=null;
    // If one thing has to go, it is not the toilet or the bed.
    const loss=r=>r.left.length+(r.left.includes('toilet')||r.left.includes('bed')?.5:0);
    for(const swap of q.type==='bath'?[false,true]:[false])for(const first of [null,'s','n','e','w'])for(const second of q.type==='bath'?[null,'s','n','e','w']:[null]){
      const r=lay(q,first,second,swap);if(!best||loss(r)<loss(best))best=r;
      if(!best.left.length)return best;
    }
    return best;
  }
  function lay(q,first,second,swap){
    const nx=Math.floor((q.w-.5)*2+.01),ny=Math.floor((q.d-.5)*2+.01),items=[],left=[];
    const inside=r=>r.x>=0&&r.y>=0&&r.x+r.w<=nx&&r.y+r.d<=ny;
    // From (along the wall, away from the wall) to the room. face is where the piece looks.
    const turn=(face,a,b,w,d)=>face==='s'?{x:a,y:b,w,d}:face==='n'?{x:a,y:ny-b-d,w,d}:face==='e'?{x:b,y:a,w:d,d:w}:{x:nx-b-d,y:a,w:d,d:w};
    const wall=face=>face==='s'||face==='n'?nx:ny;
    const zones=[],strips=[],doorAt={s:0,n:0,e:0,w:0};
    for(const o of q.doors){
      if(o.kind==='garage')continue;
      const face=o.axis==='h'?(o.y<q.d/2?'s':'n'):o.x<q.w/2?'e':'w',c=((o.axis==='h'?o.x:o.y)-.25)*2,gap=slides(q)?0:.5,from=Math.floor(c-o.w-gap),to=Math.ceil(c+o.w+gap);
      doorAt[face]++;zones.push(turn(face,from,0,to-from,slides(q)?3:o.kind==='open'?4:6));strips.push(turn(face,Math.floor(c)-1,0,2,2));
    }
    const walls=q.over.map(r=>({x:(r.x-.25)*2,y:(r.y-.25)*2,w:r.w*2,d:r.d*2}));
    const body=q.type==='bath'||q.type==='closet'?4:5,mx=nx-body+1,my=ny-body+1;
    // Which door strips and pieces a person can walk to from the first door.
    function walk(list){
      if(mx<1||my<1||!strips.length)return null;
      const sum=new Int32Array((nx+1)*(ny+1)),full=new Uint8Array(nx*ny);
      for(const r of list)for(let y=Math.max(0,Math.floor(r.y));y<Math.min(ny,Math.ceil(r.y+r.d));y++)for(let x=Math.max(0,Math.floor(r.x));x<Math.min(nx,Math.ceil(r.x+r.w));x++)full[y*nx+x]=1;
      for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)sum[(y+1)*(nx+1)+x+1]=full[y*nx+x]+sum[y*(nx+1)+x+1]+sum[(y+1)*(nx+1)+x]-sum[y*(nx+1)+x];
      const free=(x,y)=>!(sum[(y+body)*(nx+1)+x+body]-sum[y*(nx+1)+x+body]-sum[(y+body)*(nx+1)+x]+sum[y*(nx+1)+x]);
      const seen=new Uint8Array(mx*my),todo=[];
      const go=(x,y)=>{if(x>=0&&y>=0&&x<mx&&y<my&&!seen[y*mx+x]&&free(x,y)){seen[y*mx+x]=1;todo.push([x,y]);}};
      for(let y=0;y<my;y++)for(let x=0;x<mx;x++)if(hit({x,y,w:body,d:body},strips[0]))go(x,y);
      for(let i=0;i<todo.length;i++){const [x,y]=todo[i];go(x+1,y);go(x-1,y);go(x,y+1);go(x,y-1);}
      return {door:s=>todo.some(([x,y])=>hit({x,y,w:body,d:body},s)),zone:r=>todo.some(([x,y])=>x+body/2>=r.x&&x+body/2<=r.x+r.w&&y+body/2>=r.y&&y+body/2<=r.y+r.d)};
    }
    const bare=walk(walls),must=bare?strips.filter(s=>bare.door(s)):[];
    const passable=list=>{
      const w=walk([...walls,...list]);if(!w)return true;
      return must.every(s=>w.door(s))&&list.every(i=>!i.reach||i.clear.some(c=>w.zone(c)));
    };
    const fits=i=>inside(i)&&![...zones,...walls].some(z=>hit(i,z))&&!items.some(o=>hit(i,o)||o.clear.some(c=>hit(i,c)))&&i.clear.every(c=>inside(c)&&![...items,...walls].some(o=>hit(c,o)));
    // Best allowed spot of a list of candidates.
    function put(kind,list){
      const good=list.filter(fits).sort((a,b)=>a.cost-b.cost);
      for(const i of good.slice(0,60))if(passable([...items,i])){items.push(Object.assign(i,{kind}));return i;}
      return null;
    }
    // A piece against a wall, largest size first.
    function stand(kind,cost,{sizes=SETS[kind],front=4,reach=true,extra=()=>[[]],only,step}={}){
      for(const [w,d] of sizes){
        const list=[];
        for(const face of only?[only]:['s','n','e','w'])for(let a=0;a+w<=wall(face);a++)for(const more of extra(face,a,w,d))for(const [from,len] of step&&step<w?[[a,step],[a+w-step,step]]:[[a,w]])
          list.push({...turn(face,a,0,w,d),face,a,reach,clear:[turn(face,from,d,len,front),...more],cost:cost(face,a,w,d)+(more.cost||0)});
        const i=put(kind,list);if(i)return i;
      }
      left.push(kind);return null;
    }
    const corner=(face,a,w)=>Math.min(a,wall(face)-w-a)*.5+doorAt[face],middle=(face,a,w)=>Math.abs(a+w/2-wall(face)/2)*.3+doorAt[face]*4;
    const bed=()=>{
      const area=q.w*q.d,b=stand('bed',middle,{only:first,sizes:SETS.bed.slice(area>=200?0:area>=115?1:2),front:4,extra:(face,a,w,d)=>{
        const l=turn(face,a-4,3,4,d-3),r=turn(face,a+w,3,4,d-3);
        return [Object.assign([l,r],{cost:0}),Object.assign([l],{cost:6}),Object.assign([r],{cost:6})];
      }});
      if(!b)return;
      const w=b.face==='s'||b.face==='n'?b.w:b.d,next=a=>({...turn(b.face,a,0,3,3),face:b.face,clear:[],cost:0});
      const one=put('nightstand',[next(b.a-3)]),two=put('nightstand',[next(b.a+w)]);
      if(!one&&!two)left.push('nightstand');
    };
    const seats=()=>{
      const s=stand('sofa',(face,a,w)=>middle(face,a,w)+((face==='s'||face==='n'?ny:nx)<18?8:0),{front:3,reach:false,only:first});
      if(!s){left.push('coffee','tv');return;}
      const w=s.face==='s'||s.face==='n'?s.w:s.d,mid=s.a+w/2;
      // The TV first: it needs a wall. The low table then takes the floor that is left.
      const tv=stand('tv',(face,a,tw)=>(face===BACK[s.face]?0:face===s.face?90:30)+Math.abs(a+tw/2-mid)*.4,{front:3,reach:false});
      if(!SETS.coffee.some(([tw,d])=>{
        const a=Math.round(mid-tw/2),i={...turn(s.face,a,6+3,tw,d),face:s.face,clear:[],cost:0};
        const at=items.indexOf(s);if(tv&&hit(i,tv))return false;
        return at>=0&&!!put('coffee',[i]);
      }))left.push('coffee');
    };
    const eat=()=>{
      for(const [w,d] of SETS.dining){
        const list=[];
        // The smallest table stands against a wall.
        if(d<13)for(const face of ['s','n','e','w'])for(let a=0;a+w<=wall(face);a++)list.push({...turn(face,a,0,w,d),face,clear:[],cost:middle(face,a,w)});
        else for(const face of ['s','e'])for(let x=0;x<=nx;x++)for(let y=0;y<=ny;y++){
          const i=face==='s'?{x,y,w,d}:{x,y,w:d,d:w};list.push({...i,face,clear:[],cost:Math.hypot(x+i.w/2-nx/2,y+i.d/2-ny/2)});
        }
        if(put('dining',list))return true;
      }
      return false;
    };
    ({
      bedroom:()=>{bed();stand('wardrobe',corner);},
      living:()=>{
        if(q.sleep)bed();
        if(q.study){stand('desk',corner,{front:5,only:first});stand('books',corner);}else seats();
        if(q.eat&&!eat())left.push('dining');
      },
      kitchen:()=>{
        if(!stand('run',corner,{front:6,only:first})){left.pop();for(const k of ['fridge','sink','stove'])stand(k,corner,{front:5});}
        if(q.eat&&!eat())left.push('dining');
      },
      dining:()=>{if(!eat())left.push('dining');},
      bath:()=>{
        const tub=()=>q.half||stand('tub',corner,{only:first,step:5});
        if(!swap)tub();
        stand('toilet',corner,{only:second});
        if(swap)tub();
        stand('vanity',corner);
      },
      closet:()=>stand(q.wash?'washer':'shelf',corner),
      garage:()=>{
        const o=q.doors.find(o=>o.kind==='garage');if(!o)return;
        const face=o.axis==='h'?(o.y<q.d/2?'s':'n'):o.x<q.w/2?'e':'w',len=wall(face),want=len>=58?3:len>=35?2:1,[w,d]=SETS.car[0];
        const park=dir=>{
          items.length=0;
          for(let k=0;k<want;k++){
            const list=[];for(let a=1;a+w<len;a++)list.push({...turn(face,a,1,w,d),face,clear:[turn(face,a+(dir>0?w:-3),1,3,d)],cost:want===1?Math.abs(a+w/2-len/2):dir>0?a:len-a});
            if(!put('car',list))break;
          }
          return items.length;
        };
        if(park(1)<want){const first=[...items];if(park(-1)<first.length){items.length=0;items.push(...first);}}
        for(let k=items.length;k<want;k++)left.push('car');
      }
    })[q.type]?.();
    return {items:items.map(({kind,face,x,y,w,d})=>({kind,face,x:.25+x/2,y:.25+y/2,w:w/2,d:d/2})),left};
  }
  // Furniture of a floor from floors(): {items:[{room,kind,face,x,y,w,d}],left:[{room,kind}]}. left is what has no place.
  // Only looks at the rooms, never changes them.
  function furnish(f){
    const built=f.rooms.filter(P.isBuilding),has=t=>built.some(r=>r.type===t),items=[],left=[];
    const eat=f.level===1&&!has('dining')&&(built.find(r=>r.type==='kitchen')||built.find(r=>r.type==='living')),sleep=f.level===1&&!has('bedroom')&&!has('stair')&&built.find(r=>r.type==='living');
    const solve=(r,eats)=>{
      const q={type:r.type,w:r.w,d:r.d,half:!!r.half,study:/làm việc|study|office/i.test(r.name),wash:/giặt|laundry/i.test(r.name),eat:eats,sleep:r===sleep,
        doors:f.doors.filter(d=>d.rooms.includes(r.id)).map(d=>({axis:d.axis,kind:d.kind,w:d.w,x:d.x-r.x,y:d.y-r.y})),over:built.filter(o=>o!==r&&P.intersects(o,r)).map(o=>({x:o.x-r.x,y:o.y-r.y,w:o.w,d:o.d}))};
      const key=JSON.stringify(q);
      if(!kept.has(key)){if(kept.size>500)kept=new Map();kept.set(key,arrange(q));}
      return kept.get(key);
    };
    let table=!!eat;
    for(const r of [...built].sort((a,b)=>(b===eat)-(a===eat))){
      // Without a dining room the table goes in the kitchen, or else in the living room.
      const here=table&&(r===eat||r.type==='living');let done=solve(r,here);
      const other=here&&r===eat&&built.some(o=>o!==r&&o.type==='living');
      if(here){if(!done.left.includes('dining'))table=false;else if(other)done=solve(r,false);else if(r.type==='living'&&built.find(o=>o.type==='living')!==r)done=solve(r,false);}
      for(const i of done.items)items.push({room:r.id,...i,x:r.x+i.x,y:r.y+i.y});
      for(const kind of done.left)left.push({room:r.id,kind});
    }
    return {items,left};
  }

  // Place for a W x D house: centred, as near to the street as the buildable area allows. Null when it does not fit.
  function seatFor(build){
    const xs=build.map(p=>p.x),ys=build.map(p=>p.y),l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys),seen=new Map();
    const seat=(W,D)=>{
      const key=W+'/'+D;if(seen.has(key))return seen.get(key);
      let hit=null;
      if(W<=r-l&&D<=b-t){
        const mid=Math.round((l+r-W)/2),span=Math.floor((r-l-W)/2)+1;
        for(let y=Math.floor(b-D);y>=t&&!hit;y--)for(let k=0;k<=span&&!hit;k++)for(const x of k?[mid-k,mid+k]:[mid])
          if(P.fitsOutline(build,{x,y,w:W,d:D})){hit={x,y};break;}
      }
      seen.set(key,hit);return hit;
    };
    return Object.assign(seat,{w:r-l,d:b-t});
  }

  function search(n,ctx,garage){
    const {seat,limits}=ctx,two=n.stories===2,half=n.baths%1?1:0,baths=Math.floor(n.baths);
    // T25: "fill" = the person picked the largest house the law allows. The garage then takes its share of the
    // floor area (only the part the zone does not exclude), so the living area is what is left, not the whole cap.
    const fill=n.fill&&limits.maxFloor!=null;
    const target=(A,g)=>fill?Math.min(n.area,limits.maxFloor+Math.min(A*g,limits.garageExclusion||0)-A*g):n.area;
    const down=two&&baths>1&&!half?1:0;
    let best=null;
    const keep=c=>{if((!best||c.cost<best.cost)&&!check(compose(n,c)).length)best=c;};
    // T28: the three standard sizes the person picks from, exactly: 12 × 22, 20 × 22, 32 × 22 ft.
    const cars={3:[[32],[22]],2:[[20],[22]],1:[[12],[22]],0:[[11,12,13,14,16,18,20],[0]]}[garage];
    // On floor 2 all bedrooms first; one or two go downstairs only when they do not all fit above.
    for(const low of two?[0,1,2]:[0]){
      if(best||low&&low>=n.beds)break;
      for(const A of cars[0])for(let B=11;B<=20;B++){
        const W=A+HALL+B;if(W>seat.w)break;
        for(const g of cars[1])for(let D=Math.max(20,g);D<=Math.min(100,seat.d);D++){
          const T=target(A,g);if(!(T>0))continue;
          const D2=two?Math.round((T+A*g)/W-D):0;
          if(two&&(D2>D||D2<Math.max(18,D*.55)))continue;
          const got=W*(D+D2)-A*g;
          // In fill mode the house may come out smaller than the target (the lot or garage can limit it), never larger.
          const miss=fill?(got>T+.5?1:(T-got)/T):Math.abs(got-T)/T;
          if(miss>(fill?.2:.02))continue;
          if(limits.maxFootprint!=null&&W*D>limits.maxFootprint||limits.maxFloor!=null&&W*(D+D2)-Math.min(A*g,limits.garageExclusion||0)>limits.maxFloor)continue;
          const at=seat(W,D);if(!at)continue;
          const base=miss*40+Math.abs(Math.log(D/W))*.15+(two?(D-D2)/D*.5:0);
          if(best&&base>=best.cost)continue;
          if(!two){
            const f=single({A,B,D,g,beds:n.beds,full:baths,half});
            if(f)keep({cost:base+f.cost,A,B,D,at,one:f});
            continue;
          }
          const one=floorOne({A,B,D,g,down:low,half,full:down});
          if(!one)continue;
          const up=floorTwo(A,B,D2,one.stair,n.beds-low,baths-down);
          if(up)keep({cost:base+one.cost+up.cost,A,B,D,D2,at,one,two:up});
        }
      }
    }
    return best;
  }
  // Small homes (one floor, up to 2 bedrooms, 1 bath) where a full-length hall would take too much: living room and
  // kitchen across the front, and behind them the bedrooms on each side of a short hall with the bath at its end.
  function compact(n,{seat,limits}){
    if(n.stories>1||n.beds>2||n.baths!==1)return null;
    const T=n.area,most=Math.min(limits.maxFootprint??Infinity,limits.maxFloor??Infinity),off=(v,best)=>((v-best)/best)**2;
    let best=null;
    for(let M=n.beds?6:8;M<=(n.beds?9:10);M++)for(let L=n.beds?10:6;L<=16;L++)for(let R=n.beds===2?10:0;R<=(n.beds===2?L:0);R++)for(let back=n.beds?11:6;back<=(n.beds?17:8);back++){
      const W=L+M+R,D=Math.round(T/W),front=D-back;
      if(W<16||W>seat.w||front<10||front>20||W*D>most||Math.abs(W*D-T)/T>.03)continue;
      if(n.beds&&(L*back<110||L*back>240||R&&R*back<110||M*(back-HALL)<40||M*(back-HALL)>90))continue;
      const K=Math.max(7,Math.round(W*.4)),kitchen=K*front;
      if(W-K<9||kitchen>280||(W-K)*front>420)continue;
      const at=seat(W,D);if(!at)continue;
      const cost=Math.abs(W*D-T)/T*40+Math.abs(Math.log(D/W))*.3+off((W-K)*front,200)*.5+(n.beds?off(L*back,150)+(R?off(R*back,130):0)+off(M*(back-HALL),50)*.3:0);
      if(!best||cost<best.cost)best={cost,at,D,small:{W,M,L,R,K,back,front}};
    }
    return best;
  }
  function small(n,{W,M,L,R,K,back,front}){
    let id=1;const rooms=[],links=[],D=front+back;
    const add=(type,name,x,y,w,d)=>{const r={id:id++,type,name,x,y,w,d};rooms.push(r);return r.id;},link=(a,b,kind,side)=>links.push(side?{a,b,kind,side}:{a,b,kind});
    // The kitchen sits on the bath side, away from the first bedroom.
    const living=add('living',NAMES.living,0,back,W-K,front),kitchen=add('kitchen',NAMES.kitchen,W-K,back,K,front);
    link(living,'out','entry','bottom');link(living,kitchen,'open');
    if(!n.beds){
      link(living,add('closet',NAMES.closet,0,0,L,back),'door');
      const bath=add('bath',NAMES.bath,L,0,M,back);link(Math.min(W,L+M)-Math.max(L,W-K)>=DOOR?kitchen:living,bath,'door');
      return {rooms,links};
    }
    const hall=add('hall',NAMES.hall,L,back-HALL,M,HALL);
    link(Math.min(W-K,L+M)-L>=DOOR?living:kitchen,hall,'open');
    link(hall,add('bath',NAMES.bath,L,0,M,back-HALL),'door');
    link(hall,add('bedroom',R?'Phòng ngủ chính':'Phòng ngủ',0,0,L,back),'door');
    if(R)link(hall,add('bedroom','Phòng ngủ 2',L+M,0,R,back),'door');
    return {rooms,links};
  }
  function compose(n,b){
    if(b.small){
      const {rooms,links}=small(n,b.small);
      return {service:n.service,stories:1,roof:'gable',rooms:rooms.map(r=>({...r,x:r.x+b.at.x,y:r.y+b.at.y})),layout:{version:1,upper:[],links:{1:links},needs:{area:n.area,stories:1,beds:n.beds,baths:n.baths}}};
    }
    const count={bed:0,primary:n.beds>0?1:0},one=build(1,b.one,b.A,b.B,b.D,1,count),move=rs=>rs.map(r=>({...r,x:r.x+b.at.x,y:r.y+b.at.y}));
    const layout={version:1,upper:[],links:{1:one.links},needs:{area:n.area,stories:n.stories,beds:n.beds,baths:n.baths}};
    if(b.two){
      const two=build(2,b.two,b.A,b.B,b.D2,101,count);
      // Floor 2 starts at the front wall, like floor 1.
      layout.upper=move(two.rooms.map(r=>({...r,y:r.y+b.D-b.D2})));layout.links[2]=two.links;
    }
    return {service:n.service,stories:n.stories,roof:'gable',rooms:move(one.rooms),layout};
  }

  // Blank answers get a usual value; the result lists which ones were assumed.
  function complete(needs,afford,limits){
    const assumed=[],num=v=>v===''||v==null||!Number.isFinite(Number(v))?null:Number(v);
    let area=num(needs.area)||null,beds=num(needs.beds),baths=num(needs.baths),stories=num(needs.stories)||null;
    if(area==null){
      area=beds==null?1800:[600,800,1200,1700,2300,2900][Math.min(5,beds)]+Math.max(0,beds-5)*350;assumed.push('area');
      if(afford&&afford<area)area=Math.max(500,Math.floor(afford/50)*50);
      area=Math.min(area,limits.adu?.max??Infinity,limits.maxFloor??Infinity);
    }
    if(beds==null){beds=area<900?1:area<1400?2:area<2300?3:4;assumed.push('beds');}
    if(stories==null){stories=area>1700&&!(limits.adu?.stories<2)?2:1;assumed.push('stories');}
    if(!baths){baths=stories>1?(beds>2?2.5:1.5):beds>2?2:1;assumed.push('baths');}
    return {area,beds,baths,stories:Math.min(2,stories),assumed};
  }
  const LIMIT={beds:8,baths:7};
  // needs: {area,stories,beds,baths}. site: {build,limits,service}. afford: floor area the budget covers, if known.
  // Returns {ok:true,plan,summary,assumed,notes} or {ok:false,code,...numbers}. Codes are explained by the page.
  function design(needs,{build:space,limits={},service='newbuild',afford=null}={}){
    memo=new Map();upMemo.clear();
    const n={...complete(needs,afford,limits),service,fill:!!needs.fill,garage:needs.garage===''||needs.garage==null?null:Number(needs.garage)},fail=(code,more={})=>({ok:false,code,needs:n,...more});
    if(!(space?.length>2))return fail('no-area');
    if(n.beds>LIMIT.beds||n.baths>LIMIT.baths)return fail('program',LIMIT);
    if(limits.adu){
      if(n.area<limits.adu.min||n.area>limits.adu.max)return fail('adu-size',{min:limits.adu.min,max:limits.adu.max});
      if(n.stories>limits.adu.stories)return fail('adu-stories',{max:limits.adu.stories});
    }
    // Rounded like everywhere else on the page. The search itself still keeps to the exact limit.
    if(limits.maxFloor!=null&&n.area>Math.round(limits.maxFloor))return fail('floor-limit',{max:Math.round(limits.maxFloor)});
    // T25: the garage the person chose comes first; smaller ones only if it does not fit.
    const want=service==='adu'?0:n.garage??2,ctx={seat:seatFor(space),limits},garages=[3,2,1,0].filter(g=>g<=want);
    const attempt=m=>{for(const g of garages){const b=search(m,ctx,g);if(b)return {b,g};}const b=compact(m,ctx);return b&&{b,g:0};};
    // T28: a detached garage is its own building behind the house, with a driveway along one side.
    // Rooms first keep to 2 : 1. An attached garage that only fits with long, hall-like rooms moves behind the house
    // when there is room; only when nothing fits that way does the old, looser rule come back.
    let det=null,detNote=null,hit=null;
    const tryAll=()=>{
      det=null;
      if(want>0&&needs.detached){det=detached(n,space,limits,want);if(det)return {b:null,g:want};detNote='detached-nofit';}
      const b=want>0?search(n,ctx,want):null;if(b)return {b,g:want};
      if(want===3&&!needs.detached&&!needs.attached){det=detached(n,space,limits,want);if(det){det.notes.push('detached-auto');return {b:null,g:want};}}
      return attempt(n);
    };
    ASPECT=2;hit=tryAll();
    if(!hit){ASPECT=Infinity;detNote=null;hit=tryAll();}
    ASPECT=Infinity;
    if(!hit)return explain(n,ctx,attempt,fail);
    const plan=det?det.plan:compose(n,hit.b),fs=floors(plan),problems=check(plan,space);
    // Never hand over a plan that does not pass its own checks.
    if(problems.length)return fail('internal',{problems});
    const rooms=fs.flatMap(f=>f.rooms),sum=k=>fs.reduce((t,f)=>t+f.areas[k],0),low=fs[0].rooms.filter(r=>r.type==='bedroom').length;
    const notes=det?det.notes:detNote?[detNote]:[];
    if(service!=='adu'&&hit.g<want)notes.push(hit.g===2?'garage-two':hit.g?'garage-one':'garage-none');
    if(n.stories>1&&low)notes.push('bed-down');
    if(n.stories>1&&!fs[0].rooms.some(r=>r.type==='bath'))notes.push('no-bath-down');
    return {ok:true,plan,assumed:n.assumed,needs:n,notes,summary:{floors:fs.map(f=>({level:f.level,...f.areas})),living:sum('living'),garage:sum('garage'),gross:sum('gross'),
      footprint:fs[0].areas.gross,beds:rooms.filter(r=>r.type==='bedroom').length,baths:rooms.reduce((t,r)=>t+(r.type==='bath'?r.half?.5:1:0),0)}};
  }
  // T28: house first, on the buildable area minus a strip at the back for the garage; then the house slides to one side
  // to open a driveway lane, and the garage goes at the back on the lane side. Null when any of that does not fit.
  // The open apron in front of the garage doors (24 ft, or 20 ft when 24 does not fit), for backing out and turning, and
  // the 10 ft lane are design choices (usual sizes), not code numbers.
  const APRONS=[24,20],LANE=10,GSIZE={1:[12,22],2:[20,22],3:[32,22]};
  // The part of a polygon on one side of a line: k 'x' or 'y', keep values >= v (more=true) or <= v.
  function clip(poly,k,v,more){
    const ins=p=>more?p[k]>=v:p[k]<=v,out=[];
    for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];
      if(ins(a))out.push(a);if(ins(a)!==ins(b)){const t=(v-a[k])/(b[k]-a[k]);out.push({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),[k]:v});}}
    return out.length>2?out:null;
  }
  function detached(n,space,limits,cars){
    for(const apron of APRONS){const d=detachedAt(n,space,limits,cars,apron);if(d)return d;}
    return null;
  }
  function detachedAt(n,space,limits,cars,APRON){
    const [gw,gd]=GSIZE[cars],ga=gw*gd,ex=Math.min(ga,limits.garageExclusion||0);
    const xs=space.map(p=>p.x),ys=space.map(p=>p.y),l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys);
    const back=clip(space,'y',t+gd+APRON,true);if(!back)return null;
    const lim={...limits};if(lim.maxFloor!=null)lim.maxFloor-=ga-ex;if(lim.maxFootprint!=null)lim.maxFootprint-=ga;
    const notes=[],m={...n,garage:0};
    if(lim.maxFloor!=null&&m.area>lim.maxFloor){m.area=Math.floor(lim.maxFloor);if(!n.fill)notes.push('area-cut');}
    // The lane goes on the side that leaves the house the most room; the house is drawn on what is left.
    for(const side of ['right','left']){
      const body=clip(back,'x',side==='right'?r-LANE:l+LANE,side==='left');if(!body)continue;
      const ctx={seat:seatFor(body),limits:lim},b=search(m,ctx,0)||compact(m,ctx);if(!b)continue;
      const plan=compose(m,b),all=[...plan.rooms,...plan.layout.upper],hb=box(plan.rooms);
      // Push the house away from the lane, so the lane is as wide as it can be.
      let dx=0;const ok=d=>all.every(q=>P.fitsOutline(body,{...q,x:q.x+d}));
      const step=side==='right'?-1:1;while(ok(dx+step))dx+=step;
      for(const q of all)q.x+=dx;
      // Garage at the back, on the lane side, as far toward that side as it fits.
      let g=null;
      for(let x=side==='right'?Math.floor(r-gw):Math.ceil(l);x>=l&&x+gw<=r;x+=side==='right'?-1:1){
        const c={x,y:Math.ceil(t),w:gw,d:gd};if(P.fitsOutline(space,c)&&!plan.rooms.some(q=>P.intersects(q,c))){g=c;break;}}
      if(!g)continue;
      const id=90;
      plan.rooms.push({id,type:'garage',name:(cars===3?'Gara 3 xe':cars===2?'Gara 2 xe':'Gara')+' (tách rời)',detached:true,...g});
      plan.layout.links[1].push({a:id,b:'out',kind:'garage',side:'bottom'});
      plan.layout.detached={id,lane:side,apron:APRON,laneW:LANE};
      plan.layout.needs.garage=cars;
      return {plan,notes:[...notes,'detached']};
    }
    return null;
  }
  function explain(n,ctx,attempt,fail){
    const {seat,limits}=ctx;
    // Largest house footprint these column widths can use on the buildable area.
    let print=0;
    for(let W=26;W<=Math.min(46,seat.w);W++)for(let D=Math.floor(Math.min(100,seat.d));D>=18&&W*D>print;D--)if(seat(W,D)){print=W*D;break;}
    if(limits.maxFootprint!=null)print=Math.min(print,limits.maxFootprint);
    if(!print)return fail('narrow',{width:Math.floor(seat.w),depth:Math.floor(seat.d)});
    if(n.area>print*n.stories)return fail('footprint',{max:Math.floor(print*n.stories),stories:n.stories});
    for(let k=1;k<=15;k++){
      const up=Math.round(n.area/50)*50+k*100;
      if(up<=print*n.stories&&(limits.maxFloor==null||up<=limits.maxFloor)&&attempt({...n,area:up}))return fail('rooms-tight',{need:up});
      const less=Math.round(n.area/50)*50-k*100;
      if(less>=400&&attempt({...n,area:less}))return fail('rooms-few',{most:less});
    }
    return fail('no-plan',{});
  }
  return {design,floors,check,furnish,slides,landing,doors,areas,edge};
})();
if(typeof module!=='undefined')module.exports=LayoutEngine;
