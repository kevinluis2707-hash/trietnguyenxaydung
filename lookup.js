// Address -> coordinates -> jurisdiction -> parcel/APN -> zoning. Runs only after the person presses the button.
// Census services are free and need no key. Parcel and zoning services stay off until marked verified in sources.json.
const Lookup=(()=>{
  const GEOCODER='https://geocoding.geo.census.gov/geocoder/locations/onelineaddress';
  const PLACES='https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer/4';
  const fail=code=>Object.assign(Error(code),{code});
  // The geocoder has no CORS, only JSONP. A sandboxed frame keeps its script away from this page and its data.
  function jsonp(url,ms=15000){
    return new Promise((resolve,reject)=>{
      const frame=document.createElement('iframe');
      frame.hidden=true;frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';
      const finish=(fn,v)=>{clearTimeout(timer);removeEventListener('message',receive);frame.remove();fn(v);};
      const receive=e=>{
        if(e.source!==frame.contentWindow)return;
        if(e.data?.ok)finish(resolve,e.data.data);else finish(reject,fail('network'));
      };
      const timer=setTimeout(()=>finish(reject,fail('network')),ms);
      addEventListener('message',receive);
      frame.srcdoc='<script>function cb(d){parent.postMessage({ok:true,data:d},"*")}<\/script><script src="'+
        (url+'&format=jsonp&callback=cb').replaceAll('&','&amp;').replaceAll('"','&quot;')+'" onerror="parent.postMessage({ok:false},\'*\')"><\/script>';
      document.body.append(frame);
    });
  }
  async function arcgis(layer,params,post=false){
    let r;
    const body=new URLSearchParams({f:'json',...params});
    try{r=await fetch(layer+'/query'+(post?'':'?'+body),{...(post?{method:'POST',body}:{}),signal:AbortSignal.timeout(post?6500:15000),referrerPolicy:'no-referrer'});}
    catch{throw fail('network');}
    if(!r.ok)throw fail('refused');
    const d=await r.json().catch(()=>null);
    if(!d||d.error||!Array.isArray(d.features))throw fail('refused');
    if(d.exceededTransferLimit)throw fail('ambiguous');
    return d.features;
  }
  const at=({lat,lng})=>({geometry:lng+','+lat,geometryType:'esriGeometryPoint',inSR:'4326',spatialRel:'esriSpatialRelIntersects'});
  async function geocode(address){
    const d=await jsonp(GEOCODER+'?benchmark=Public_AR_Current&address='+encodeURIComponent(address));
    const list=d?.result?.addressMatches;
    if(!Array.isArray(list))throw fail('refused');
    return list.map(m=>({address:String(m.matchedAddress),zip:/^\d{5}$/.test(m.addressComponents?.zip)?m.addressComponents.zip:String(m.matchedAddress).match(/\b(\d{5})(?:-\d{4})?\s*$/)?.[1]||'',
      lat:Number(m.coordinates?.y),lng:Number(m.coordinates?.x)}))
      .filter(m=>Number.isFinite(m.lat)&&Number.isFinite(m.lng));
  }
  // Null means outside every incorporated city, so county rules apply.
  async function jurisdiction(point){
    const f=await arcgis(PLACES,{...at(point),outFields:'GEOID,BASENAME,STATE',returnGeometry:'false'});
    const a=f[0]?.attributes;
    return a?{geoid:String(a.GEOID),name:String(a.BASENAME),state:String(a.STATE)}:null;
  }
  const attribute=(f,field)=>Object.entries(f.attributes||{}).find(([k])=>k.toLowerCase()===field.toLowerCase())?.[1];
  // Census points fall on the street. A local locator is needed to land on the parcel itself.
  async function locate(service,address,near){
    if(!service?.verified)throw fail('off');
    let d;
    try{
      const r=await fetch(service.url+'/findAddressCandidates?'+new URLSearchParams({f:'json',SingleLine:address,outSR:'4326',maxLocations:'1'}),{signal:AbortSignal.timeout(15000),referrerPolicy:'no-referrer'});
      if(!r.ok)throw 0;d=await r.json();
    }catch{throw fail('network');}
    const c=d?.candidates?.[0],lat=Number(c?.location?.y),lng=Number(c?.location?.x);
    // About 500 m from the Census point means the two services found different places.
    if(!c||!(c.score>=90)||!Number.isFinite(lat)||Math.hypot((lat-near.lat)*111,(lng-near.lng)*111*Math.cos(lat*Math.PI/180))>.5)throw fail('none');
    return {lat,lng};
  }
  // Requests the parcel number and property address only. Owner fields are never requested.
  // exact is set only when one shape carries the same house number and street as the address.
  // meters > 0 widens the search to every parcel within that distance (used when the house number is not on file).
  async function parcel(service,point,address='',meters=0){
    if(!service?.verified)throw fail('off');
    const near=meters>0?{distance:String(meters),units:'esriSRUnit_Meter'}:{};
    const f=await arcgis(service.url,{...at(point),...near,outFields:service.field+',SITUS_ADDRESS,SITUS_STREET',outSR:'4326',returnGeometry:'true'});
    const text=address.toUpperCase(),number=Number(text.match(/^\s*(\d+)/)?.[1]);
    const list=[];
    for(const x of f){
      const rings=x.geometry?.rings;if(!rings?.length)continue;
      const no=Number(attribute(x,'SITUS_ADDRESS')),street=String(attribute(x,'SITUS_STREET')??'').trim().toUpperCase();
      const item={apns:[String(attribute(x,service.field)??'')],situs:no>0&&street?no+' '+street:'',
        ring:rings.length===1?rings[0]:null,match:no>0&&no===number&&!!street&&(' '+text+' ').replaceAll(',',' ').includes(' '+street+' ')};
      // Condominium units share one shape under many parcel numbers.
      const same=list.find(o=>JSON.stringify(o.ring)===JSON.stringify(item.ring)&&o.ring);
      if(same){same.apns.push(...item.apns);if(item.match&&!same.match)Object.assign(same,{match:true,situs:item.situs});}else list.push(item);
    }
    if(!list.length)throw fail('none');
    const hits=list.filter(o=>o.match);
    return {list,exact:hits.length===1&&hits[0].ring?hits[0]:null};
  }
  // True means the point is inside the mapped area. Anything else stays unknown, never "no".
  async function inside(hint,point){
    const ask=h=>arcgis(h.url,{...at(point),where:h.where,outFields:'',returnGeometry:'false'}).then(f=>f.length>0);
    // T24: when the first map does not answer, the second map (if any) answers instead.
    try{return await ask(hint);}
    catch(e){if(!hint.second)throw e;return ask(hint.second);}
  }
  // FEMA National Flood Hazard Layer, Flood Hazard Zones. Returns the zone at the point, or null where FEMA has no map.
  async function flood(point){
    const f=await arcgis('https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28',{...at(point),outFields:'FLD_ZONE,SFHA_TF,ZONE_SUBTY',returnGeometry:'false'});
    if(!f.length)return null;
    const rows=f.map(x=>({zone:String(attribute(x,'FLD_ZONE')??'').trim(),sfha:attribute(x,'SFHA_TF')==='T',sub:String(attribute(x,'ZONE_SUBTY')??'').trim()}));
    // The worst zone wins when the point sits on a line between two.
    return rows.find(r=>r.sfha)||rows.find(r=>/0\.2/.test(r.sub))||rows[0];
  }
  // ZAPP map 6b74be52a8dd4488b56127c7916889d4, Zone Designation (OZM).
  // Only send the County polygon. Even touching a second zone needs review.
  async function cityZones(ring){
    const url='https://webmaps.sandiego.gov/arcgis/rest/services/DSD/Zoning_Base/MapServer/0';
    const rows=await arcgis(url,{geometry:JSON.stringify({rings:[ring],spatialReference:{wkid:4326}}),
      geometryType:'esriGeometryPolygon',inSR:'4326',spatialRel:'esriSpatialRelIntersects',
      outFields:'ZONE_NAME',returnGeometry:'false'},true);
    const codes=rows.map(f=>String(attribute(f,'ZONE_NAME')??'').trim().toUpperCase());
    if(!codes.length||codes.includes(''))throw fail('none');
    return [...new Set(codes)];
  }
  async function zoning(service,point){
    if(!service?.verified)throw fail('off');
    const f=await arcgis(service.url,{...at(point),outFields:service.field,returnGeometry:'false'});
    const names=[...new Set(f.map(x=>String(attribute(x,service.field)??'').trim()).filter(Boolean))];
    if(!names.length)throw fail('none');
    if(names.length>1)throw fail('ambiguous');
    return names[0];
  }
  // Accepts a GeoJSON polygon, feature or one-feature collection in longitude/latitude.
  function geojson(text){
    let g;
    try{g=JSON.parse(text);}catch{throw fail('format');}
    if(g?.type==='FeatureCollection'){if(g.features?.length!==1)throw fail('ambiguous');g=g.features[0];}
    if(g?.type==='Feature')g=g.geometry;
    if(g?.type==='MultiPolygon'&&g.coordinates?.length===1)g={type:'Polygon',coordinates:g.coordinates[0]};
    if(g?.type!=='Polygon'||g.coordinates?.length!==1)throw fail('format');
    const ring=g.coordinates[0];
    if(!Array.isArray(ring)||ring.length<4||ring.length>500||!ring.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=85))throw fail('format');
    return ring;
  }
  // T23: with ?timing=1 in the page address, each call records when it started and how long it took.
  const log=[],timed=(name,fn)=>async(...a)=>{const s=performance.now();try{return await fn(...a);}finally{log.push({name:name==='inside'?(a[0]?.overlay||name):name,start:s,ms:performance.now()-s});}};
  return {geocode:timed('geocode',geocode),jurisdiction:timed('jurisdiction',jurisdiction),locate:timed('locate',locate),inside:timed('inside',inside),
    parcel:timed('parcel',parcel),zoning,cityZones:timed('cityZones',cityZones),geojson,flood:timed('flood',flood),log,timed};
})();
if(typeof module!=='undefined')module.exports=Lookup;
