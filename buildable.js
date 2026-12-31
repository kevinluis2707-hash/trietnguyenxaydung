// Buildable-area calculator. Units are feet. A missing input or rule gives null plus a reason, never a guess.
const Buildable=(()=>{
  const P=typeof Parcel!=='undefined'?Parcel:require('./parcel.js');
  const len=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
  const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  const signed=poly=>poly.reduce((s,a,i)=>{const b=poly[(i+1)%poly.length];return s+a.x*b.y-a.y*b.x;},0)/2;
  function segDist(p,a,b){
    const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
    return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
  }
  // Drop duplicate and nearly straight vertices (survey noise under 3 inches).
  function clean(poly,tol=.25){
    const out=poly.filter((p,i)=>len(p,poly[(i+1)%poly.length])>.01);
    for(let i=0;i<out.length&&out.length>3;){
      const n=out.length;
      if(segDist(out[i],out[(i+n-1)%n],out[(i+1)%n])<tol){out.splice(i,1);i=0;}else i++;
    }
    return out;
  }
  // Keep points at signed distance >= d from the inward side of line a-b.
  function clip(poly,a,b,d,sign){
    const l=len(a,b),side=p=>sign*((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x))/l-d,out=[];
    poly.forEach((p,i)=>{
      const q=poly[(i+1)%poly.length],u=side(p),v=side(q);
      if(u>=0)out.push(p);
      if(u*v<0){const t=u/(u-v);out.push({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t});}
    });
    return out;
  }
  const convex=poly=>{
    const s=Math.sign(signed(poly)),n=poly.length;
    return poly.every((a,i)=>{const b=poly[(i+1)%n],c=poly[(i+2)%n];return s*((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x))>=-1e-9;});
  };
  // Returns the area left after each edge's setback: [] when nothing is left, null when a concave lot needs manual review.
  function envelope(poly,d){
    const sign=Math.sign(signed(poly)),n=poly.length;
    if(convex(poly)){
      let out=poly;
      for(let i=0;i<n&&out.length;i++)out=clip(out,poly[i],poly[(i+1)%n],d[i],sign);
      out=out.filter((p,i)=>len(p,out[(i+1)%out.length])>1e-6);
      return out.length>2&&P.surface(out)>=1?out:[];
    }
    const lines=poly.map((a,i)=>{
      const b=poly[(i+1)%n],l=len(a,b),u=(b.x-a.x)/l,v=(b.y-a.y)/l;
      return {x:a.x-sign*v*d[i],y:a.y+sign*u*d[i],u,v};
    });
    const out=lines.map((m,i)=>{
      const k=lines[(i+n-1)%n],det=k.u*m.v-k.v*m.u;
      if(Math.abs(det)<1e-3)return null;
      const t=((m.x-k.x)*m.v-(m.y-k.y)*m.u)/det;
      return {x:k.x+k.u*t,y:k.y+k.v*t};
    });
    if(out.includes(null)||!P.simple(out))return null;
    for(let i=0;i<n;i++){
      const a=out[i],b=out[(i+1)%n],m=lines[i];
      if((b.x-a.x)*m.u+(b.y-a.y)*m.v<=0||!P.contains(poly,a)&&!poly.some((p,j)=>segDist(a,p,poly[(j+1)%n])<1e-6))return null;
      for(let j=0;j<n;j++){
        const p=poly[j],q=poly[(j+1)%n];
        if(Math.min(segDist(a,p,q),segDist(p,a,b),segDist(q,a,b))<d[j]-1e-6)return null;
      }
    }
    return out;
  }
  // The rear line is the one opposite and most distant from the front line. The person can correct every edge.
  function guessRoles(poly,front){
    const n=poly.length,a=poly[front],b=poly[(front+1)%n],l=len(a,b);
    const far=poly.map((p,i)=>{
      const q=poly[(i+1)%n],m=mid(p,q);
      const facing=((b.x-a.x)*(q.x-p.x)+(b.y-a.y)*(q.y-p.y))/l/len(p,q);
      return i===front||facing>-.5?-1:Math.abs((b.x-a.x)*(m.y-a.y)-(b.y-a.y)*(m.x-a.x))/l;
    });
    const rear=Math.max(...far)>0?far.indexOf(Math.max(...far)):-1;
    const roles=poly.map((_,i)=>i===front?'front':i===rear?'rear':'side');
    // Map data draws a curved line as many short edges. Follow the curve while it stays within 35 degrees.
    const dir=i=>{const p=poly[i],q=poly[(i+1)%n];return Math.atan2(q.y-p.y,q.x-p.x);};
    const turn=(i,j)=>{const t=Math.abs(dir(i)-dir(j));return Math.min(t,2*Math.PI-t)*180/Math.PI;};
    for(const [start,role] of [[front,'front'],[rear,'rear']])if(start>=0)for(const step of [1,n-1])
      for(let i=start,j=(i+step)%n;roles[j]==='side'&&turn(i,j)<20&&turn(start,j)<35;i=j,j=(j+step)%n)roles[j]=role;
    return roles;
  }
  // One continuous run of edges with this role, as a chord.
  function run(poly,roles,role){
    const n=poly.length,starts=roles.map((r,i)=>r===role&&roles[(i+n-1)%n]!==role?i:-1).filter(i=>i>=0);
    if(starts.length!==1)return null;
    let end=starts[0];
    while(roles[end%n]===role)end++;
    return {a:poly[starts[0]],b:poly[end%n]};
  }
  function measure(poly,roles){
    const front=run(poly,roles,'front'),rear=run(poly,roles,'rear');
    if(!front||!rear)return null;
    const depth=len(mid(front.a,front.b),mid(rear.a,rear.b)),sign=Math.sign(signed(poly));
    // For a rectangle this equals its width. For other lots it is the average over the first 50 ft of depth.
    // On a curved street the strip starts behind the curve, so the bulge does not change the width.
    const {a,b}=front,l=len(a,b);
    const start=Math.max(0,...poly.filter((_,i)=>roles[i]==='front').map(p=>sign*((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x))/l));
    const strip=Math.min(50,depth-start);
    if(strip<=0)return null;
    const from=d=>{const c=clip(poly,a,b,d,sign);return c.length>2?P.surface(c):0;};
    return {depth,width:(from(start)-from(start+strip))/strip,front};
  }
  const zoneCodes=data=>[...Object.keys(data.zoning.zones),...Object.keys(data.residential?.zones||{})];
  // Decide whether map evidence allows a residential calculation.
  // detected: {codes,boundary,unavailable} from LocalZoning.match, cityCodes: codes from the city map, zone: the code chosen by the person.
  // zone left undefined means: apply the detected code. block is null or a reason code. No evidence never blocks a manual choice.
  function resolveZone({zone,detected=null,cityCodes=null},data){
    const industrial=new Set(data.zoning.industrial?.zones),rules=z=>zoneCodes(data).includes(z);
    const local=detected?.codes||[],codes=[...new Set([...local,...(cityCodes||[])])];
    const done=(z,block=null)=>({zone:block?'':z,block,codes});
    if(codes.length?codes.every(c=>industrial.has(c)):industrial.has(zone))return done('','zone-industrial');
    // T30: only homes are in scope. A parcel whose zones are all non-residential (commercial, downtown CCPD, office…) says so.
    const homes=c=>/^R[SXTM]-/.test(c);
    if(codes.length&&codes.every(c=>!homes(c)))return done('','zone-commercial');
    // T30: a parcel on two residential zones that both have rules: the person picks the zone where the building goes, and the
    // estimate runs on it, unconfirmed (the City decides which part of the lot is in which zone).
    if(zone&&codes.length>1&&codes.every(c=>homes(c)&&rules(c))&&codes.includes(zone))return {...done(zone),split:true};
    if(detected?.boundary||new Set(local).size>1||new Set(cityCodes).size>1)return done('','zone-split');
    if(codes.length>1)return done('','zone-mismatch');
    if(codes.length&&!rules(codes[0]))return done('','zone-no-rules');
    if(codes.length&&zone&&zone!==codes[0])return done('','zone-mismatch');
    return done(zone===undefined?codes[0]||'':zone);
  }
  function calculate({poly,roles,zone:chosen,detected,cityCodes,service,answers={},heightFt=null,data}){
    const out={missing:[],notes:[],sources:[],setbacks:null,envelope:null,envelopeArea:null,far:null,maxFloor:null,maxFootprint:null,maxHeight:null,zone:'',stories:null};
    const need=code=>{if(!out.missing.includes(code))out.missing.push(code);};
    const cite=s=>{if(s&&!out.sources.some(x=>x.id===s.id&&x.section===s.section))out.sources.push(s);};
    const say=(code,source)=>{out.notes.push(code);cite(source);};
    if(!data){need('jurisdiction');return out;}
    const {zone,block}=resolveZone({zone:chosen,detected,cityCodes},data);
    const own=(o,k)=>Object.hasOwn(o,k)?o[k]:null,z=own(data.zoning.zones,zone),sb=own(data.setbacks.zones,zone);
    const profile=own(data.residential?.zones||{},zone);
    out.zone=(z&&sb)||profile?zone:'';
    if(block){need(block);if(block==='zone-industrial')cite(data.zoning.industrial.source);}
    else if(!profile&&(!z||!sb))need('zone');
    if(!['newbuild','adu'].includes(service))need('service');
    if(!poly||!P.simple(poly))need('boundary');
    else out.lotArea=P.surface(poly);
    if(out.missing.length)return out;
    if(service==='newbuild'){
      cite({id:'sdmc-129-02',section:'§129.0202',page:1});
      cite({id:'sdmc-131-04',section:'§131.0430',page:32});
    }
    if(profile)return residential(out,profile,poly,roles,answers,heightFt,service,data);
    cite(z.source);cite(sb.source);
    if(service==='newbuild')out.baseUnits=1;
    const yes=k=>answers[k]==='yes',known=k=>['yes','no'].includes(answers[k]);
    const adu=service==='adu'&&data.adu,size=poly.length===roles?.length&&roles.every(r=>['front','side','rear','street'].includes(r))?measure(poly,roles):null;
    if(!size)need('edges');
    else{
      out.depth=size.depth;out.width=size.width;
      cite(data.sources.measurement.width);cite(data.sources.measurement.depth);
      const s={front:sb.frontFt,side:sb.sideFt,rear:sb.rearFt,street:sb.streetSideFt},rules=data.setbacks.rules;
      const corner=roles.includes('street'),minWidth=corner?z.minCornerWidthFt:z.minWidthFt;
      // Width and depth thresholds use values rounded to 0.01 ft so floating-point noise cannot flip a rule.
      const width=+size.width.toFixed(2),depth=+size.depth.toFixed(2);
      if(sb.rearRule==='depth-share'){
        const r=rules.rearDepthShare;
        if(depth<r.shortBelowFt){s.rear=Math.max(r.minFt,depth*r.share);say('rear-short',r.source);}
        else if(depth>r.longAboveFt){s.rear=Math.max(sb.rearFt,depth*r.share);say('rear-long',r.source);}
      }
      if(width<minWidth){
        s.side=width*rules.narrowSide.share;say('side-narrow',rules.narrowSide.source);
        if(corner)say('street-narrow',rules.narrowSide.source);
      }
      if(adu){
        const a=data.adu.setbacks;
        s.street=Math.min(a.streetSide.maxFt,s.street);cite(a.streetSide.source);cite(a.front.source);
        let other=null;
        if(!known('fire'))need('fire');
        else if(yes('fire')){other=a.fireZone.ft;cite(a.fireZone.source);}
        else if(!(heightFt>0))need('height');
        else if(heightFt<=a.lowHeightFt){other=a.low.ft;cite(a.low.source);}
        else if(!known('residentialNext'))need('residentialNext');
        else{
          cite(a.tall.source);
          // The lesser of 4 ft and the base zone applies next to residential property.
          s.side=yes('residentialNext')?Math.min(a.tall.nextToResidentialFt,s.side):a.tall.ft;
          s.rear=yes('residentialNext')?Math.min(a.tall.nextToResidentialFt,s.rear):a.tall.ft;
          other=undefined;
        }
        if(other===null)s.side=s.rear=null;
        else if(other!==undefined)s.side=s.rear=other;
        say('adu-front',data.adu.smallExemption.source);say('adu-fire-official');
      }
      out.setbacks=s;
      if(!Object.values(s).includes(null)){
        const env=envelope(poly,roles.map(r=>s[r]));
        if(!env)need('concave');
        else{out.envelope=env;out.envelopeArea=env.length?P.surface(env):0;}
      }
      out.sizeIssues=[];
      if(!adu){
        if(+out.lotArea.toFixed(2)<z.minLotSqFt)out.sizeIssues.push('area');
        if(width<minWidth)out.sizeIssues.push('width');
        if(depth<z.minDepthFt)out.sizeIssues.push('depth');
      }
    }
    const area=+out.lotArea.toFixed(2),steep=data.zoning.steepHillside;
    const table=z.far.table&&data.zoning.farTables[z.far.table];
    const far=table?table.rows.find(r=>r.upToSqFt===null||area<=r.upToSqFt).far:z.far.value;
    if(steep.farAppliesTo.includes(zone)&&area>z.minLotSqFt&&answers.steep!=='no'){
      need(yes('steep')?'steepArea':'steep');cite(steep.farSource);
    }else{out.far=far;out.maxFloor=out.lotArea*far;cite(table?.source);cite(data.sources.measurement.grossFloorArea);}
    if(steep.appliesTo.includes(zone)){
      cite(steep.source);
      if(!known('steep'))need('steep');
      else if(out.envelopeArea!=null)out.maxFootprint=yes('steep')?Math.min(out.envelopeArea,out.lotArea*steep.maxCoverage):out.envelopeArea;
    }else if(out.envelopeArea!=null)out.maxFootprint=out.envelopeArea;
    out.coverageCap=steep.appliesTo.includes(zone)&&yes('steep')?steep.maxCoverage:null;
    const coast=data.overlays.overlays.find(o=>o.id==='coastalHeight');
    if(z.heightFt.max<=coast.maxHeightFt||answers.coastalHeight==='no')out.maxHeight=z.heightFt.max;
    else if(yes('coastalHeight')){out.maxHeight=coast.maxHeightFt;}
    else need('coastalHeight');
    if(z.heightFt.max>coast.maxHeightFt||yes('coastalHeight'))cite(coast.source);
    out.heightAtSetback=z.heightFt.atSetback??null;
    if(out.heightAtSetback)say('angled-plane',data.zoning.angledPlane.source);
    out.heightState=!(heightFt>0)||out.maxHeight==null?'unknown':heightFt>out.maxHeight?'high':out.heightAtSetback&&heightFt>out.heightAtSetback?'review':'within';
    // The RS tables set no story count for a house, so max stays null. The third story has its own size limits.
    if(!adu){
      const t=data.zoning.thirdStory,limited=t.appliesTo.includes(zone);
      out.stories={max:null,capped:false,third:null};
      if(limited){
        cite(t.source);
        if(size){const width=size.width*t.maxWidthShare;out.stories.third={width,depth:Math.max(size.depth*t.maxDepthShare,width)};}
      }
    }
    if(adu)out.adu={min:data.adu.floorArea.minSqFt,max:data.adu.floorArea.maxSqFt,stories:data.adu.detachedMaxStories.value,exempt:data.adu.smallExemption.maxSqFt};
    if(adu)cite(data.adu.floorArea.source);
    if(yes('coastal'))say('coastal',data.overlays.overlays.find(o=>o.id==='coastal').source);
    out.garageExclusion=z.garageExclusionSqFt||0;
    return out;
  }
  // SDMC §131.0431 E–G. Additional residential zones have distinct density,
  // setback and FAR inputs. Never inherit the RS narrow-lot or ADU defaults.
  function residential(out,z,poly,roles,a,height,service,data){
    const code=out.zone,rx=code.startsWith('RX'),rt=code.startsWith('RT'),rm=code.startsWith('RM');
    const group=Number(code[3]),area=+out.lotArea.toFixed(2);
    const cite=(section,page)=>out.sources.push({id:'sdmc-131-04',section,page});
    const ask=k=>out.missing.push(k);
    const known=k=>a[k]==='yes'||a[k]==='no';
    const yes=k=>a[k]==='yes';
    out.profile=rx?'RX':rt?'RT':'RM';
    out.minimumLot=z.minLot;
    cite('§131.0431, Table 131-04'+(rx?'E':rt?'F':'G'),z.page);
    if(service!=='newbuild'){ask('otherADU');return out;}
    const size=roles?.length===poly.length&&roles.every(r=>['front','side','street','rear'].includes(r))?measure(poly,roles):null;
    const corner=roles?.includes('street');
    const width=size?+size.width.toFixed(2):0,depth=size?+size.depth.toFixed(2):0;
    if(!size)ask('edges');
    else{
      out.width=width;out.depth=depth;
      out.sources.push(data.sources.measurement.width,data.sources.measurement.depth);
      const minW=code==='RX-1-2'&&yes('alley')?25:corner?z.corner:z.width;
      out.sizeIssues=[];
      if(area<z.minLot)out.sizeIssues.push('area');
      if(width<minW)out.sizeIssues.push('width');
      if(depth<z.depth)out.sizeIssues.push('depth');
    }
    let s=null,far=z.far,base=area,cap=z.coverage??null,limit=z.height??null;
    out.baseUnits=1;out.garageExclusion=0;
    if(rx){
      cite('§131.0442(b)–(c)',47);cite('§131.0443(b)',50);cite('§131.0446(c)',66);
      if(!known('alley'))ask('alley');
      if(!yes('detachedRX'))ask('detachedRX');
      if(size&&known('alley')&&yes('detachedRX')){
        const side=Math.min(5,Math.max(3,width*.10));
        s={front:15,side,street:side,rear:yes('alley')?4:10};
      }
      // §131.0446(c) uses the larger of minimum lot area and area below 10% grade.
      if(area>z.minLot&&!(Number.isFinite(a.lowSlope)&&a.lowSlope>=0&&a.lowSlope<=area)){
        base=null;ask('lowSlope');
      }else base=Math.max(z.minLot,Math.min(area,a.lowSlope||0));
    }else if(rt){
      cite('§131.0443(c)',52);cite('§131.0444(d)',62);cite('§131.0445(b)',64);cite('§131.0446(d)',66);
      if(!known('rtAdjacent'))ask('rtAdjacent');
      if(size&&known('rtAdjacent')){
        const front=Math.max(5,Math.min(15,depth*.10));
        if(code==='RT-1-5'&&front>10)ask('rtFront');
        else if(yes('rtAdjacent'))s={front,side:0,street:5,rear:3};
        else ask('rtSides');
      }
      if(!['low','three'].includes(a.rtStories)){far=null;ask('rtStories');}
      else if(a.rtStories==='three')far=z.far3;
      if(!['raised','slab'].includes(a.rtFloor))ask('rtFloor');
      if(!known('rtPitch'))ask('rtPitch');
      if(far&&known('rtPitch')&&['raised','slab'].includes(a.rtFloor))
        limit=(a.rtStories==='three'?31:21)+(a.rtFloor==='raised'?4:0)+(yes('rtPitch')?5:0);
      out.garageExclusion=525;
    }else if(rm){
      out.sources.push({id:'sdmc-113-02',section:'§113.0222(a)',page:6});
      cite('Table 131-04G, notes 29–39',44);
      out.perUnit=z.perUnit;
      if(group===5){
        if(!known('rmCoastPlan')){out.perUnit=null;ask('rmCoastPlan');}
        else if(yes('rmCoastPlan'))out.perUnit=1500;
      }
      out.baseUnits=out.perUnit?Math.round(area/out.perUnit):null;
      if(group<=2){
        cite('Table 131-04G',41);
        if(!['oneTwo','threeSeven','eight'].includes(a.rmUnits)){far=null;ask('rmUnits');}
        else{
          far=a.rmUnits==='eight'?z.far8:a.rmUnits==='threeSeven'?z.far3:z.far;
          if(out.baseUnits<({oneTwo:1,threeSeven:3,eight:8})[a.rmUnits]){far=null;ask('rmDensity');}
          if(far&&code==='RM-2-4'&&a.rmUnits!=='eight'){
            if(!known('rmPlan')){far=null;ask('rmPlan');}
            else if(yes('rmPlan'))far=a.rmUnits==='oneTwo'?0.7:1;
          }
          if(far&&far>z.far&&code!=='RM-1-2'){
            if(!known('rmHistoric')){far=null;ask('rmHistoric');}
            else if(yes('rmHistoric'))far=z.far;
          }
        }
      }
      if(group<=3){
        cite('§131.0443('+['','d','e','f'][group]+')',[0,54,56,57][group]);
        if(size){
          // Use full-length standard yards. Do not extend partial facade allowances over the whole lot.
          let side=Math.max(5,width*.10);
          if(group===1)side=width<=25?3:width<50?4:Math.max(8,width*.10);
          if(group===2&&width<=50)side=width>=40?4:Math.max(3,width*.10);
          s={front:20,side,street:Math.max(10,width*.10),rear:group===3?5:15};
        }
      }else if(group===4){
        cite('§131.0443(g)',59);ask('rmOrientation');
      }else{
        cite('§131.0443(h)',59);cite('Table 131-04I',64);cite('Table 131-04K',67);
        if(!known('rmLowRise')||!yes('rmLowRise')||height>48){far=null;ask('rmLowRise');}
        else if(size)cap=corner?0.6:0.5;
        if(!(height>0))ask('height');
        else if(size&&height<=48){
          const extra=3*Math.ceil(Math.max(0,height-24)/12);
          s={front:15,side:4+extra,rear:15+extra,street:Math.min(10,Math.max(5,Math.floor(width/5)))};
        }
      }
    }
    out.setbacks=s;
    if(s){
      out.envelope=envelope(poly,roles.map(role=>s[role]));
      if(out.envelope===null)ask('concave');
      else out.envelopeArea=out.envelope.length?P.surface(out.envelope):0;
    }
    out.far=far;
    if(far!=null&&base!=null){out.maxFloor=base*far;out.sources.push(data.sources.measurement.grossFloorArea);}
    out.coverageCap=cap;
    if(out.envelopeArea!=null&&!(rm&&group===5&&cap===null))
      out.maxFootprint=cap==null?out.envelopeArea:Math.min(out.envelopeArea,area*cap);
    const coast=data.overlays.overlays.find(o=>o.id==='coastalHeight');
    if(limit!=null&&limit<=coast.maxHeightFt)out.maxHeight=limit;
    else{
      out.sources.push(coast.source);
      if(!known('coastalHeight'))ask('coastalHeight');
      else out.maxHeight=yes('coastalHeight')?coast.maxHeightFt:limit;
    }
    if(yes('coastal')){
      out.notes.push('coastal');
      out.sources.push(data.overlays.overlays.find(o=>o.id==='coastal').source);
    }
    if(limit==null&&rt)out.maxHeight=null;
    if(limit==null&&rm&&!yes('coastalHeight'))ask('noBaseHeight');
    if(rx||rt||group<=2)cite('§131.0444',61);
    out.heightState=!(height>0)||out.maxHeight==null?'unknown':height>out.maxHeight?'high':(rx||rt||group<=2)?'review':'within';
    return out;
  }
  // Rotate so the street is at the bottom of the 2D sheet, then move the lot to the sheet's origin.
  // Without one clear front line the lot keeps its own direction.
  function toSheet(poly,roles,extra){
    const line=run(poly,roles,'front');
    let f=p=>p;
    if(line){
      const {a,b}=line,t=Math.atan2(b.y-a.y,b.x-a.x);
      const turn=k=>p=>({x:p.x*Math.cos(k)+p.y*Math.sin(k),y:p.y*Math.cos(k)-p.x*Math.sin(k)});
      const mean=ps=>ps.reduce((s,p)=>s+p.y,0)/ps.length;
      f=turn(t);
      if(mean(poly.map(f))>f(mid(a,b)).y)f=turn(t+Math.PI);
    }
    const all=poly.map(f),x0=Math.min(...all.map(p=>p.x)),y0=Math.min(...all.map(p=>p.y));
    const fix=ps=>ps.map(f).map(p=>({x:+Math.max(0,p.x-x0).toFixed(3),y:+Math.max(0,p.y-y0).toFixed(3)}));
    const outline=fix(poly),up=v=>Math.ceil(+v.toFixed(2));
    return {outline,extra:extra?.length?fix(extra):null,lotW:up(Math.max(...outline.map(p=>p.x))),lotD:up(Math.max(...outline.map(p=>p.y)))};
  }
  // Feet per degree at the first point of a WGS84 ring, which is the local origin.
  function origin(ring){
    const [lng0,lat0]=ring[0],r=lat0*Math.PI/180;
    return {lng0,lat0,ky:(111132.92-559.82*Math.cos(2*r)+1.175*Math.cos(4*r))/.3048,kx:(111412.84*Math.cos(r)-93.5*Math.cos(3*r))/.3048};
  }
  // WGS84 ring [[lng,lat],...] to local feet, y pointing south like the 2D sheet.
  function fromLngLat(ring){
    const {lng0,lat0,kx,ky}=origin(ring);
    return clean(ring.map(([lng,lat])=>({x:(lng-lng0)*kx,y:(lat0-lat)*ky})));
  }
  // Local feet back to a closed WGS84 ring. originRing must be the ring given to fromLngLat. Nothing to draw gives null.
  function toLngLat(poly,originRing){
    if(!(poly?.length>2)||!originRing?.length)return null;
    const {lng0,lat0,kx,ky}=origin(originRing),out=poly.map(p=>[lng0+p.x/kx,lat0-p.y/ky]);
    return [...out,[...out[0]]];
  }
  // Compare the current drawing with a result on the same sheet.
  function checkPlan(s,result,env){
    const above=P.upper(s)||[],crossed=rs=>rs.some((r,i)=>rs.slice(i+1).some(q=>P.intersects(r,q)));
    const ev=P.evaluate(s,null,crossed(s.rooms)||crossed(above));
    const built=[...s.rooms.filter(P.isBuilding),...above],state=(v,max)=>v==null||max==null?'unknown':v>max+.5?'high':'within';
    const adu=result.adu&&ev.aduArea!=null?(ev.aduArea<result.adu.min?'low':state(ev.aduArea,result.adu.max)):'unknown';
    const garage=s.rooms.filter(r=>r.type==='garage').reduce((a,r)=>a+r.w*r.d,0);
    const total=result.adu?(s.primaryFt>0&&ev.floor!=null?ev.floor+s.primaryFt:null):ev.floor;
    return {
      outside:env?built.filter(r=>!P.fitsOutline(env,r)).length:null,
      footprint:ev.footprint,footprintState:state(ev.footprint,result.adu?null:result.maxFootprint),
      floor:total,floorState:result.adu&&ev.aduArea!=null&&ev.aduArea<=result.adu.exempt?'exempt':state(total,result.maxFloor==null?null:result.maxFloor+Math.min(garage,result.garageExclusion)),
      aduArea:ev.aduArea,aduState:adu,overlap:ev.overlap
    };
  }
  return {calculate,resolveZone,zoneCodes,envelope,guessRoles,measure,toSheet,fromLngLat,toLngLat,clean,checkPlan};
})();
if(typeof module!=='undefined')module.exports=Buildable;
