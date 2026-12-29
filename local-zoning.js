// Only San Diego County parcel rings in geographic coordinates are accepted.
const LocalZoning=(()=>{
  let pending;
  function load(){
    if(globalThis.BeehiveSDZones)return Promise.resolve(globalThis.BeehiveSDZones);
    if(!pending)pending=new Promise((resolve,reject)=>{
      const tag=document.createElement('script');
      tag.src='housing-data/sd-zones.data.js';
      tag.onload=()=>Array.isArray(globalThis.BeehiveSDZones)?resolve(globalThis.BeehiveSDZones):reject(Error('Invalid zoning index'));
      tag.onerror=()=>reject(Error('Missing zoning index'));
      document.head.append(tag);
    }).catch(e=>{pending=null;throw e;});
    return pending;
  }
  async function unpack(encoded){
    const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).json();
  }
  function inside([x,y],ring){
    let odd=false;
    for(let i=1;i<ring.length;i++){
      const [a,b]=ring[i-1],[c,d]=ring[i];
      if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))odd=!odd;
    }
    return odd;
  }
  const turn=([x,y],[u,v],[a,b])=>Math.sign((u-x)*(b-y)-(v-y)*(a-x));
  const disjoint=(a,b,c,d)=>Math.max(a,b)<Math.min(c,d)||Math.max(c,d)<Math.min(a,b);
  function touches(a,b,c,d){
    return !disjoint(a[0],b[0],c[0],d[0])&&!disjoint(a[1],b[1],c[1],d[1])&&
      turn(a,b,c)*turn(a,b,d)<=0&&turn(c,d,a)*turn(c,d,b)<=0;
  }
  // Boundary contact, a zone island or a hole inside the lot requires review.
  function relation(lot,poly){
    for(const ring of poly){
      if(inside(ring[0],lot))return 'boundary';
      for(let i=1;i<ring.length;i++){
        for(let j=1;j<lot.length;j++){
          if(touches(ring[i-1],ring[i],lot[j-1],lot[j]))return 'boundary';
        }
      }
    }
    return inside(lot[0],poly[0])&&!poly.slice(1).some(h=>inside(lot[0],h))?'within':'outside';
  }
  async function match(lot){
    if(!Array.isArray(lot)||lot.length<4||lot[0].join()!==lot.at(-1).join())throw Error('Invalid lot');
    let west=180,east=-180,south=90,north=-90;
    for(const [x,y] of lot){
      if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Invalid coordinates');
      west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);
    }
    const boxes=(await load()).filter(([l,b,r,t])=>!(l>east||r<west||b>north||t<south));
    const hits=new Set();
    let boundary=false;
    for(const entry of boxes){
      const kind=relation(lot,await unpack(entry[5]));
      if(kind!=='outside')hits.add(entry[4]);
      if(kind==='boundary')boundary=true;
    }
    return {codes:[...hits].sort(),boundary};
  }
  return {match,relation,preload:load};
})();
if(typeof module!=='undefined')module.exports=LocalZoning;
