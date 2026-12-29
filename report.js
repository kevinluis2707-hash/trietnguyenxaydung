// Offline US Letter report. JPEG pages preserve Vietnamese glyphs; source links are PDF annotations.
const Report=(()=>{
  const W=1275,H=1650;
  const canvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  function encode(pages){
    const bytes=new TextEncoder(),chunks=[],offsets=[0];
    let size=0;
    function add(item){
      const b=typeof item==='string'?bytes.encode(item):item;
      size+=b.length;chunks.push(b);
    }
    function obj(n){offsets[n]=size;add(n+' 0 obj\n');}
    add('%PDF-1.4\n');
    obj(1);add('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    obj(2);add('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>\nendobj\n');
    pages.forEach(({jpg,links},i)=>{
      const n=3+i*3;
      const annots=links.map(({url,y})=>{
        const uri=new URL(url);
        if(uri.protocol!=='https:')return '';
        const top=792-y*792/H;
        const safe=uri.href.replace(/[()\\]/g,s=>'\\'+s);
        return '<< /Type /Annot /Subtype /Link /Rect [35 '+(top-29)+' 576 '+top+'] /Border [0 0 0] /A << /S /URI /URI ('+safe+') >> >>';
      }).join(' ');
      obj(n);add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Annots ['+annots+'] /Resources << /XObject << /Photo '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>\nendobj\n');
      obj(n+1);add('<< /Type /XObject /Subtype /Image /Width '+W+' /Height '+H+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n');
      add(jpg);add('\nendstream\nendobj\n');
      const draw='q 612 0 0 792 0 0 cm /Photo Do Q\n';
      obj(n+2);add('<< /Length '+draw.length+' >>\nstream\n'+draw+'endstream\nendobj\n');
    });
    const xref=size;
    add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
    offsets.slice(1).forEach(offset=>add(String(offset).padStart(10,'0')+' 00000 n \n'));
    add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
    return new Blob(chunks,{type:'application/pdf'});
  }

  function perspectives(){
    if(ws3Step===1)buildCustom3DFromCAD();
    const root=custom3DGroup,layer=custom3DLayers;
    const display=new THREE.Scene();
    display.background=new THREE.Color('#e8eef3');
    const light=new THREE.DirectionalLight(0xfff1d4,1.35);
    light.position.set(8,15,6);
    display.add(new THREE.HemisphereLight(0xffffff,0xd0e4fc,1.15),light);
    const previous=root.visible;
    const saved=root.children.map(o=>[o,o.visible,o.position.y]);
    const before=renderer.getRenderTarget();
    function shot(x,y,z,inside,width,height){
      layer.interior.visible=inside;layer.envelope.visible=!inside;
      const cam=new THREE.OrthographicCamera(-1,1,1,-1,.1,550);
      const box=new THREE.Box3().setFromObject(root),center=box.getCenter(new THREE.Vector3());
      cam.position.copy(center).add(new THREE.Vector3(x,y,z).normalize().multiplyScalar(190));
      cam.lookAt(center);cam.updateMatrixWorld();
      const v=new THREE.Vector3(),span=new THREE.Box3();
      for(const a of [box.min.x,box.max.x])for(const b of [box.min.y,box.max.y])for(const c of [box.min.z,box.max.z]){
        span.expandByPoint(v.set(a,b,c).applyMatrix4(cam.matrixWorldInverse));
      }
      const half=Math.max(span.max.y,span.max.x*height/width)*1.08;
      cam.left=-half*width/height;cam.right=-cam.left;cam.top=half;cam.bottom=-half;cam.updateProjectionMatrix();
      if(window.BEEHIVE_NO_3D){
        // No WebGL: a plain placeholder instead of an empty picture.
        const pic=canvas(width,height),ctx=pic.getContext('2d');
        ctx.fillStyle='#e8eef3';ctx.fillRect(0,0,width,height);
        ctx.fillStyle='#47617a';ctx.font='600 26px Arial';ctx.textAlign='center';
        ctx.fillText(L('Thiết bị này không hiển thị được hình 3D','3D is not available on this device'),width/2,height/2);
        return pic;
      }
      const target=new THREE.WebGLRenderTarget(width,height);
      try{
        renderer.setRenderTarget(target);renderer.render(display,cam);
        const raw=new Uint8Array(width*height*4);
        renderer.readRenderTargetPixels(target,0,0,width,height,raw);
        const pic=canvas(width,height),ctx=pic.getContext('2d'),image=ctx.createImageData(width,height);
        for(let row=0;row<height;row++)image.data.set(raw.subarray(row*width*4,(row+1)*width*4),(height-1-row)*width*4);
        ctx.putImageData(image,0,0);
        return pic;
      }finally{renderer.setRenderTarget(before);target.dispose();}
    }
    try{
      display.add(root);root.visible=true;
      layer.envelope.position.y=.12;layer.foundation.visible=true;
      layer.framing.visible=layer.mep.visible=layer.errorGroup.visible=false;
      applyXray(layer.envMats,false);
      const ext1=shot(.85,.84,1,false,1125,820),ext2=shot(-1,.65,-.75,false,1125,545);
      (layer.roomLabels||[]).forEach(r=>{if(r.mesh)r.mesh.visible=false;});
      const int1=shot(0,1,.24,true,1125,545);
      (layer.roomLabels||[]).forEach(r=>{if(r.mesh)r.mesh.visible=true;});
      return [ext1,ext2,int1];
    }finally{
      scene.add(root);root.visible=previous;
      for(const [node,visible,y] of saved){node.visible=visible;node.position.y=y;}
      syncCustom3DLayers();
    }
  }

  function compose(){
    const s=cadState,e=evalCAD(),p=e.parcel,g=currentGuide(),site=s.site;
    const images=perspectives(),pages=[];
    const sheet=canvas(W,H),ctx=sheet.getContext('2d');
    const ink='#122b45',blue='#1e5bc4',muted='#47617a',amber='#a44216';
    let links=[],y;
    const n=v=>Number(v.toFixed(2)).toLocaleString('en-US');
    const stamp=new Date().toLocaleDateString(L('vi-VN','en-US'),{day:'numeric',month:'long',year:'numeric'});
    function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
    function text(t,x,y,size,color=ink,bold=false,width=1125){
      ctx.font=(bold?'700 ':'400 ')+size+'px Arial';ctx.fillStyle=color;ctx.textAlign='left';
      ctx.fillText(String(t),x,y,width);
    }
    function start(title){
      links=[];rect(0,0,W,H,'#ffffff');rect(0,0,W,14,blue);
      rect(75,66,34,34,'#efaa31');rect(84,75,16,16,'#fff');
      text('THE BEEHIVE BUILDERS',124,94,27,ink,true);
      text(stamp,915,94,22,muted,false,285);
      rect(75,134,1125,2,'#dae3ed');text(title,75,222,52,ink,true);
      y=275;
    }
    function finish(){
      rect(75,1544,1125,2,'#d7e3ee');
      text(L('THIẾT KẾ SƠ BỘ  /  Không dùng để thi công hoặc xin phép','CONCEPT ONLY  /  Not for construction or permitting'),75,1590,22,muted,true,980);
      text(String(pages.length+1).padStart(2,'0')+' / '+String(TOTAL).padStart(2,'0'),1105,1590,23,blue,true,95);
      const raw=atob(sheet.toDataURL('image/jpeg',.93).split(',')[1]);
      pages.push({jpg:Uint8Array.from(raw,c=>c.charCodeAt(0)),links});
    }
    function row(key,value,bad=false){
      rect(75,y,1125,66,bad?'#fff0e6':'#f1f5fa');
      text(key,97,y+43,24,muted,false,415);
      text(value,540,y+43,25,bad?amber:ink,true,632);y+=76;
    }
    function line(value,color=muted){
      ctx.font='400 25px Arial';
      let part='';
      for(const word of String(value).split(/\s+/)){
        if(ctx.measureText(part+' '+word).width>1090){text(part,75,y+26,25,color);y+=35;part='';}
        part+=(part?' ':'')+word;
      }
      text(part,75,y+26,25,color);y+=54;
    }
    function source(url,label){
      links.push({y,url});text(label+'  ↗',75,y+32,25,blue,true,570);
      text(new URL(url).hostname,690,y+32,23,muted,false,505);
      rect(75,y+50,1125,1,'#dbe4ed');y+=65;
    }
    // T21: 7 pages, or 8 with the budget page when costs are shown.
    const TOTAL=document.body.classList.contains('show-cost')?8:7;
    const project=site?.label||L('Hồ sơ thiết kế nhà ở','Residential design study');
    const lot=Studio.lotSummary(s),county=!!(lot.apn&&s.outline);
    const zone=g?g.city+' · '+guideScope(g):L('Chưa chọn khu mẫu','No sample district selected');
    const area=n(p.area)+' ft²';
    const unknown=L('Cần xác minh','Unverified');
    start(project);
    line(zone);
    ctx.drawImage(images[0],75,345);
    y=1210;row(L('Diện tích lô','Lot area'),area);
    row(L('Loại dự án','Project type'),tr(document.getElementById('cad-service').selectedOptions[0]?.textContent)||s.service);
    row(L('Số tầng đề xuất','Proposed stories'),s.stories);
    line(L('Hình minh họa từ bản vẽ của khách hàng.','Illustrations generated from your design.'));
    finish();
    start(L('Khu đất và thông số','Site & specifications'));
    row(L('Khu mẫu','Sample zone'),zone);
    row(L('Hình dạng','Geometry'),s.outline?s.outline.length+L(' đỉnh',' vertices'):L('Chữ nhật','Rectangle'));
    row(L('Khung bản vẽ','Drawing frame'),s.lotW+' × '+s.lotD+' ft');
    row(L('Diện tích lô','Lot area'),area);
    row(L('Mặt tiền trên bản vẽ','Front edge'),s.outline?(county&&lot.validEnv?L('Đã chọn khi tra lô','Set during the lot lookup'):unknown):document.getElementById('cad-front').selectedOptions[0]?.textContent);
    row(L('Ghim bản đồ','Map pin'),site?site.lat+', '+site.lng:L('Chưa ghim','No pin'));
    if(site)source('https://www.google.com/maps/search/?api=1&query='+site.lat+','+site.lng,L('Xem vị trí','Open location'));
    row(L('Chiều cao đã nhập','Entered height'),s.heightFt?s.heightFt+' ft':L('Chưa nhập','Not entered'));
    row(L('Nền móng','Foundation'),tr(s.foundation));
    row(L('Hệ khung','Framing'),tr(s.framing));
    row(L('Kiểu mái','Roof'),document.getElementById('cad-roof').selectedOptions[0]?.textContent||unknown);
    if(cadState.style&&window.Real?.STYLES?.[cadState.style]){const st=Real.STYLES[cadState.style];row(L('Phong cách (minh họa)','Style (illustration)'),L(st.vi,st.en));}
    row(L('Diện tích ở ước tính','Estimated living area'),p.overlap?unknown:n(e.condSf)+' ft²');
    // Real floors from layout-engine.js, when the page has it and the plan was drawn by it.
    const real=typeof LayoutSync==='undefined'?null:LayoutSync.floors();
    if(real)row(L('Từng tầng','Each floor'),real.map(LayoutSync.areaText).join(' · '));
    if(lot.apn)row('APN · Zoning',lot.apn+' · '+(lot.zone||unknown)+(lot.unconfirmed?L(' (chưa xác nhận)',' (unconfirmed)'):''));
    line(county?L('Ranh lô lấy từ dữ liệu thửa đất của County (APN '+lot.apn+'), không phải bản đo đạc.','Lot lines come from County parcel data (APN '+lot.apn+'), not a survey.'):L('Điểm ghim và đường ranh tự vẽ chưa được đối chiếu với hồ sơ địa chính.','Map pin and drawn outline have not been surveyed or matched to parcel records.'));
    finish();
    start(L('Mặt bằng 2D','Floor plan'));
    const drawing=canvas(1125,1030);if(real)LayoutSync.sheet(drawing);else Studio.preview(drawing,s,true);ctx.drawImage(drawing,75,267);y=1325;
    line(L('Kích thước phòng theo feet. Đường nét đứt (nếu có) là khoảng lùi mẫu. Vùng đỏ cần kiểm tra.','Room dimensions in feet. Dashed lines show sample setbacks where available. Review red areas.'));
    line(L('Vách tự vẽ','Custom partitions')+' · '+Studio.walls(s).length+'     /     '+L('Cửa tự vẽ','Custom doors')+' · '+Studio.walls(s).filter(w=>w.data.door!=null).length);
    finish();
    start(L('Góc nhìn 3D','3D perspectives'));
    text(L('Ngoại thất','Exterior'),75,285,24,blue,true);ctx.drawImage(images[1],75,303);
    text(L('Mặt cắt nội thất','Interior cutaway')+(real?.length>1?L(' · tầng 2 được vẽ cạnh tầng 1',' · floor 2 is drawn next to floor 1'):''),75,907,24,blue,true);ctx.drawImage(images[2],75,929);finish();

    start(L('Đối chiếu quy định','Rule comparisons'));
    line(zone);
    row(L('Ranh tham khảo','Boundary check'),p.status,!!p.flagged.size);
    if(!s.outline && p.hasHouse)for(const [edge,m] of Object.entries(p.margins)){
      const name=({top:L('Trên','Top'),bottom:L('Dưới','Bottom'),left:L('Trái','Left'),right:L('Phải','Right')})[edge];
      const role=m.role==='front'?L(' (mặt tiền)',' (front)'):m.role==='rear'?L(' (phía sau)',' (rear)'):'';
      row(name+role+' · '+L('thực tế / tối thiểu','actual / minimum'),n(m.actual)+' ft / '+(m.min==null?unknown:m.min+' ft'),m.min!=null&&m.actual<m.min);
    }
    const names={lot:L('Diện tích đất','Lot area'),coverage:L('Chiếm đất','Footprint'),height:L('Chiều cao','Height'),floor:L('Diện tích sàn mẫu','Estimated floor area'),adu:'ADU'};
    for(const c of p.checks){
      const range=c.max==null?'≥ '+n(c.min):c.min?n(c.min)+'–'+n(c.max):'≤ '+n(c.max);
      row(names[c.key],(c.value==null?'?':n(c.value))+' '+c.unit+'  /  '+range+' '+c.unit,['low','high'].includes(c.state));
    }
    // T21: for a studied County lot, compare the drawn house with the lot's legal limits.
    const lim=lot.limits;let ruled=0;
    if(lim&&real){
      const sum=k=>real.reduce((t,f)=>t+(f.areas?.[k]||0),0),living=sum('living'),garage=sum('garage'),ex=Math.min(garage,lim.garageExclusion||0),counted=living+garage-ex;
      if(lim.maxFloor!=null){row(L('Tổng sàn tính FAR','Floor area for FAR')+(ex?L(' (đã trừ '+n(ex)+' ft² gara)',' ('+n(ex)+' ft² garage excluded)'):''),n(counted)+' ft²  /  ≤ '+n(Math.floor(lim.maxFloor))+' ft²',counted>lim.maxFloor+.5);ruled++;}
      const foot=(real[0]?.areas?.gross)||null;
      if(foot&&lim.maxFootprint!=null){row(L('Chiếm đất tầng 1','Ground floor footprint'),n(foot)+' ft²  /  ≤ '+n(Math.floor(lim.maxFootprint))+' ft²',foot>lim.maxFootprint+.5);ruled++;}
      if(lim.maxHeight){row(L('Chiều cao tối đa','Maximum height'),lim.maxHeight+' ft'+(s.heightFt?L(' · đã nhập ',' · entered ')+s.heightFt+' ft':L(' · chưa nhập chiều cao',' · height not entered')),!!(s.heightFt&&s.heightFt>lim.maxHeight));ruled++;}
      const k=lim.setbacks;if(k){row(L('Khoảng lùi đã áp dụng','Setbacks applied'),L('trước ','front ')+n(k.front)+' · '+L('bên ','side ')+n(k.side)+' · '+L('giáp đường ','street ')+n(k.street)+' · '+L('sau ','rear ')+n(k.rear)+' ft');ruled++;}
      row(L('Nhà nằm trong vùng xây','House inside the buildable area'),p.outside>0?L('Không','No'):L('Có','Yes'),p.outside>0);ruled++;
    }
    if(!p.checks.length&&!ruled)line(L('Chưa có đủ quy tắc định lượng cho lựa chọn này.','No quantitative checks available for this selection.'));
    line(L('Chỉ đối chiếu tiêu chí có dữ liệu. Kiểm tra từng ngoại lệ và phạm vi áp dụng ở trang nguồn.','Only available criteria are compared. Check exceptions and applicability using the linked sources.'));
    finish();
    start(L('Điểm cần xem lại','Items to review'));
    row(L('Vượt ranh đất','Outside lot'),p.outside,p.outside>0);
    row(L('Cặp phòng chồng lấn','Overlapping pairs'),e.overlaps.length,p.overlap);
    row(L('Không gian vượt nhịp 20 ft','Spans above 20 ft'),e.spanWarnings.length);
    if(p.markup && p.flagged.size)line([...p.flagged].slice(0,6).map(r=>tr(r.name).slice(0,32)).join(' · '),amber);
    for(const c of p.checks){
      if(c.state==='low'||c.state==='high'){
        const diff=c.state==='low'?c.min-c.value:c.value-c.max;
        row(names[c.key],(c.state==='low'?L('Thiếu ','Short by '):L('Vượt ','Over by '))+n(diff)+' '+c.unit,true);
      }
    }
    for(const note of p.notes.slice(1))if(y<1380&&!/^(Thực tế|Measured) \//.test(note))line(note);
    if(!g)line(L('Cần xác nhận cơ quan cấp phép và mã khu đất.','Confirm the permitting authority and property district.'));
    if(s.outline)line(county?L('Ranh County không phải bản đo đạc: cần đo đạc khi xin phép.','County lines are not a survey: a survey is needed for the permit.'):L('Thửa đất tự vẽ cần được đo và kiểm tra khoảng lùi riêng.','Verify setbacks separately for a custom outline.'));
    finish();
    // T10: the budget page follows SHOW_COST (index.html). v1 has no sourced local rates, so it is skipped.
    if(document.body.classList.contains('show-cost')){
    start(L('Dự toán sơ bộ','Preliminary budget'));
    if(e.total!=null){
      line('ZIP '+s.zip+' · '+e.zipInfo.name);
      for(const [name,key] of [[L('Xây dựng','Construction'),'hard'],[L('Thiết kế và chi phí mềm','Design and soft costs'),'soft'],[L('Giấy phép dự kiến','Permit allowance'),'permits'],[L('Phí tác động dự kiến','Impact allowance'),'impact'],[L('Hạng mục bổ sung','Extras'),'addons']])row(name,fmt(e[key]));
      y+=65;rect(75,y,1125,154,ink);
      text(L('TỔNG ƯỚC TÍNH','ESTIMATED TOTAL'),108,y+53,25,'#bfd3ea',true);
      text(fmt(e.total),108,y+118,49,'white',true);y+=207;
      line(L('Mô hình tính theo diện tích ở và hệ số ZIP California. Các khoản phí là giả định, chưa xác nhận với địa phương.','Based on living area and a California ZIP multiplier. Fee assumptions require local confirmation.'));
    }else{
      line(L('Chưa thể báo chi phí phù hợp.','No applicable estimate available.'),amber);
      row(L('Mã ZIP','ZIP code'),s.zip&&ZIP_DATA[s.zip]?s.zip:L('Thiếu hoặc không hợp lệ','Missing or unsupported'));
      row(L('Vùng đơn giá','Pricing region'),g?.city||L('Chưa chọn','Not selected'));
      if(!ZIP_DATA[s.zip])line(L('Cần mã ZIP có trong bảng giá.','Choose a ZIP with available pricing.'));
      if(g&&g.state!=='CA')line(L('Mô hình giá hiện chỉ áp dụng tại California.','The current pricing model only covers California.'));
      else if(g&&ZIP_DATA[s.zip]&&!ZIP_DATA[s.zip].name.startsWith(g.city))line(L('Mã ZIP không khớp thành phố.','ZIP and city do not match.'));
      if(p.overlap)line(L('Cần xử lý các phòng chồng lấn.','Resolve overlapping rooms.'));
      if(!e.condSf)line(L('Cần thêm phòng ở để ước tính.','Add living space to estimate costs.'));
    }
    line(L('Cần xác nhận phạm vi thi công, vật liệu và báo giá nhà thầu trước khi lập ngân sách.','Confirm contractor pricing, material choices and project scope before budgeting.'));
    finish();
    }
    start(L('Nguồn và bước tiếp theo','References & next steps'));
    line(L('Mở liên kết để kiểm tra văn bản gốc và ngày hiệu lực.','Open a link to check official details and effective dates.'));
    const refs=new Set();
    for(const t of g?.topics||[])if(t.url&&!refs.has(t.url)){
      if(t.topic==='Accessory dwellings'&&!['adu','jadu'].includes(s.service))continue;
      if(t.topic==='Permit exemptions'&&s.service==='newbuild')continue;
      refs.add(t.url);source(t.url,topicLabel(t.topic));
    }
    if(!refs.size)line(L('Chưa chọn khu vực có tài liệu.','No local reference selected.'));
    y=Math.max(y+25,1185);
    text('The Beehive Builders',75,y,34,ink,true);y+=35;
    line(L('Để nhận báo giá, mở thiết kế trong Beehive và chọn “Gửi thiết kế này để nhận báo giá”.','To request pricing, open the design in Beehive and choose “Send this design for a quote”.'));
    line(L('Xác minh hồ sơ đất, quy chuẩn, giấy phép và thiết kế kết cấu với cơ quan có thẩm quyền cùng chuyên gia địa phương.','Verify property records, applicable codes, permits and structural design with the local authority and qualified professionals.'));
    finish();
    return pages;
  }
  let busy=false;
  async function download(){
    if(busy)return;
    if(!cadState.rooms.length){showToast(L('Thêm phòng trước khi xuất.','Add rooms before exporting.'));return;}
    busy=true;Studio.cancel();
    const buttons=[...document.querySelectorAll('[data-report]')];
    for(const b of buttons)b.disabled=true;
    showToast(L('Đang dựng báo cáo PDF…','Rendering the PDF report…'));
    try{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const blob=encode(compose());
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);
      const apn=Studio.lotSummary(cadState).apn;
      a.download='Beehive-'+(apn?'APN-'+apn:(currentGuide()?.city||'Plan').replaceAll(' ','-'))+'.pdf';
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      showToast(L('Đã tạo báo cáo PDF.','PDF report created.'));
    }catch(err){
      console.error(err);showToast(L('Không tạo được PDF. Kiểm tra WebGL và thử lại.','Could not create PDF. Check WebGL and retry.'));
    }finally{busy=false;for(const b of buttons)b.disabled=false;}
  }
  document.querySelectorAll('#ws3-step2-hud [data-report]').forEach(button=>button.addEventListener('click',download));
  return {download,compose,encode};
})();
